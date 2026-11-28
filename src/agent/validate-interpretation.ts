/**
 * VALIDACIÓN de la respuesta de la IA (determinista, sin IA).
 *
 * Dos tipos de problemas:
 *  - ERRORES: la IA tiene que corregirlos (se le devuelven para un único reintento).
 *    Campo inexistente, tipo que no encaja, categoría inventada, comarca inventada...
 *  - ARREGLOS AUTOMÁTICOS (notes): los corregimos nosotros y lo anotamos.
 *    Métrica sin datos -> se quita; métrica repetida -> se ignora.
 *  - INFORMACIÓN (notes): cuántas zonas descarta cada restricción. Un requisito que descarta
 *    mucho NO se rebaja: si el negocio lo necesita, está bien que descarte.
 *
 * Si todo está bien, devuelve la `Interpretation` final (contrato) lista para puntuar.
 */
import { GROUPS } from "../domain/criteria/groups";
import type { Criterion, CriterionGroup, FieldValue, Interpretation } from "../domain/criteria/types";
import { interpretAbsent } from "../domain/scoring/absent";
import { checkConstraint } from "../domain/scoring/constraints";
import { PRECOMPUTED_FIELDS } from "../lib/locatan/fields";
import { computeDistribution, getFieldInfos, type Distribution } from "./catalog-context";
import { CONTEXT_ONLY, FIXED_DIRECTION } from "./field-policy";
import type { AiInterpretation } from "./interpreter-schema";

export const MIN_METRICS = 8; // las instrucciones piden 15-35; por debajo de 8 se pide a la IA que corrija
export const MAX_METRICS = 40;
/** Una métrica con dato en menos de esta proporción de zonas no sirve para comparar. */
export const MIN_COVERAGE = 0.2;

export type ValidationContext = {
  zones: Record<string, FieldValue>[]; // zonas con datos (para distribuciones y simular restricciones)
  comarques: string[]; // comarcas válidas
};

export type ValidationResult =
  | { ok: true; interpretation: Interpretation; notes: string[] }
  | { ok: false; errors: string[]; notes: string[] };

const NUMERIC_OPS = new Set(["lt", "lte", "gt", "gte"]);
const LIST_OPS = new Set(["in", "not_in"]);

export function validateInterpretation(ai: AiInterpretation, ctx: ValidationContext): ValidationResult {
  const errors: string[] = [];
  const notes: string[] = [];
  const infos = new Map(getFieldInfos().map((i) => [i.key, i]));
  const known = new Set<string>(PRECOMPUTED_FIELDS);
  // --- Comarcas ---
  const comarques: string[] = [];
  for (const c of ai.comarques) {
    const match = ctx.comarques.find((v) => v.localeCompare(c, "ca", { sensitivity: "base" }) === 0);
    if (match) comarques.push(match);
    else errors.push(`La comarca "${c}" no existe. Elige solo de la lista de comarcas.`);
  }

  // Las comprobaciones (cobertura de datos, % de zonas descartadas) se hacen sobre la REGIÓN elegida
  const inRegion = comarques.length ? ctx.zones.filter((z) => comarques.includes(String(z.comarca?.value))) : ctx.zones;
  const zones = inRegion.length ? inRegion : ctx.zones;
  if (comarques.length && !inRegion.length) notes.push(`No hay zonas con datos en ${comarques.join(", ")}; se comprueba con toda Cataluña.`);

  const distCache = new Map<string, Distribution | null>();
  const dist = (field: string) => {
    if (!distCache.has(field)) distCache.set(field, computeDistribution(zones.map((z) => interpretAbsent(field, z[field]))));
    return distCache.get(field)!;
  };
  // Las categorías VÁLIDAS de un campo se miran en toda Cataluña (que no haya "high" en el Priorat
  // no hace inválida la categoría)
  const allCategories = (field: string) => {
    const d = computeDistribution(ctx.zones.map((z) => interpretAbsent(field, z[field])));
    return d?.kind === "category" ? d.top.map((t) => t.value) : [];
  };

  // --- Criterios (grupos) ---
  const groupMap = new Map<string, CriterionGroup>();
  for (const g of ai.groups) {
    if (groupMap.has(g.id)) continue;
    groupMap.set(g.id, { id: g.id, label: GROUPS.find((x) => x.id === g.id)!.label, importance: g.importance, rationale: g.rationale });
  }

  // --- Métricas ---
  const metrics: Criterion[] = [];
  const seen = new Set<string>();
  for (const raw of ai.metrics) {
    // Campo con errata (p. ej. "wildlife_" por "wildfire_"): se corrige si hay uno muy parecido; si no, se quita
    let m = raw;
    if (!known.has(m.field)) {
      const fix = closestField(m.field, known);
      if (!fix) {
        notes.push(`Métrica quitada: "${m.field}" no existe en el catálogo.`);
        continue;
      }
      notes.push(`Errata corregida: "${m.field}" → "${fix}".`);
      m = { ...m, field: fix };
    }
    if (seen.has(m.field)) {
      notes.push(`Métrica repetida ignorada: ${m.field}`);
      continue;
    }
    const d = dist(m.field);
    if (infos.get(m.field)!.type !== "number" || d?.kind === "category") {
      notes.push(`Métrica quitada: "${m.field}" no es numérico (solo puede usarse como restricción).`);
      continue;
    }
    if (!d || d.coverage < MIN_COVERAGE) {
      notes.push(`Métrica quitada por falta de datos (${d ? Math.round(d.coverage * 100) : 0}% de zonas): ${m.field}`);
      continue;
    }
    if (CONTEXT_ONLY.has(m.field)) {
      notes.push(`Métrica quitada por ser especializada (se muestra solo como contexto): ${m.field}`);
      continue;
    }
    let direction = m.direction;
    const fixed = FIXED_DIRECTION[m.field];
    if (fixed && fixed !== direction) {
      notes.push(`Dirección corregida en ${m.field}: siempre es ${fixed === "lower_better" ? "menos es mejor" : "más es mejor"}.`);
      direction = fixed;
    }
    // Criterio no declarado: lo añadimos nosotros (importancia media) en vez de perder la métrica
    if (!groupMap.has(m.group)) {
      const g = GROUPS.find((x) => x.id === m.group)!;
      groupMap.set(m.group, { id: g.id, label: g.label, importance: "medium", rationale: `${g.label}: añadido automáticamente porque la IA le asignó métricas.` });
      notes.push(`Criterio "${g.label}" añadido con importancia media (la IA lo usó sin declararlo).`);
    }
    seen.add(m.field);
    metrics.push({
      id: m.field, field: m.field, label: m.label, kind: "soft", direction,
      importance: m.importance, group: m.group, rationale: m.rationale, origin: "ai",
    });
  }
  if (metrics.length < MIN_METRICS)
    errors.push(`Hay ${metrics.length} métricas válidas; usa al menos ${MIN_METRICS} cubriendo todos los aspectos del negocio (clientes, plantilla, acceso, servicios, riesgos, costes).`);
  if (metrics.length > MAX_METRICS) errors.push(`Hay ${metrics.length} métricas; usa como máximo ${MAX_METRICS}.`);

  // --- Restricciones ---
  const constraints: Criterion[] = [];
  for (const [i, rawC] of ai.constraints.entries()) {
    let c = rawC;
    if (!known.has(c.field)) {
      const fix = closestField(c.field, known);
      if (!fix) {
        errors.push(`La restricción sobre "${c.field}" usa un campo que no existe en el catálogo.`);
        continue;
      }
      notes.push(`Errata corregida: "${c.field}" → "${fix}".`);
      c = { ...c, field: fix };
    }
    const isCategory = infos.get(c.field)!.type !== "number";
    let threshold = c.threshold;

    if (NUMERIC_OPS.has(c.op)) {
      if (isCategory) { errors.push(`"${c.field}" es una categoría: usa in / not_in, no ${c.op}.`); continue; }
      if (typeof threshold !== "number") { errors.push(`El umbral de "${c.field}" debe ser un número.`); continue; }
    }
    if (LIST_OPS.has(c.op)) {
      if (!isCategory) { errors.push(`"${c.field}" es numérico: usa lt / lte / gt / gte, no ${c.op}.`); continue; }
      if (typeof threshold === "string") { threshold = [threshold]; }
      if (!Array.isArray(threshold)) { errors.push(`El umbral de "${c.field}" debe ser una lista de categorías.`); continue; }
      const valid = allCategories(c.field);
      const invalid = threshold.filter((v) => !valid.includes(v));
      if (invalid.length) { errors.push(`Categorías inexistentes en "${c.field}": ${invalid.join(", ")}. Valores válidos: ${valid.join(", ") || "(sin datos)"}.`); continue; }
    }

    const criterion: Criterion = {
      id: `${c.field}:${c.severity}:${i}`, field: c.field, label: c.label, kind: "hard", op: c.op,
      threshold, severity: c.severity, rationale: c.rationale, origin: "ai",
    };
    // Solo informamos de cuántas zonas descarta (para la traza y la interfaz); NO se rebaja.
    const outcomes = zones.map((z) => checkConstraint(criterion, interpretAbsent(c.field, z[c.field])));
    const fails = outcomes.filter((o) => o === "fail").length;
    notes.push(`"${c.label}" (${c.severity}) no la cumplen ${fails} de ${zones.length} zonas (${Math.round((fails / Math.max(1, zones.length)) * 100)}%).`);
    constraints.push(criterion);
  }

  if (errors.length) return { ok: false, errors, notes };

  const interpretation: Interpretation = {
    summary: ai.summary,
    businessType: ai.businessType,
    templateId: ai.templateId,
    region: comarques.length ? comarques.join(", ") : "Catalunya",
    comarques,
    assumptions: ai.assumptions,
    clarifyingQuestions: ai.clarifyingQuestions,
    groups: [...groupMap.values()],
    criteria: [...constraints, ...metrics],
  };
  return { ok: true, interpretation, notes };
}

/** Distancia de edición (Levenshtein) entre dos textos. */
function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Campo del catálogo más parecido a uno con errata (máx. 3 letras de diferencia y sin empates). */
export function closestField(field: string, known: Set<string>): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  let tie = false;
  for (const k of known) {
    const d = editDistance(field, k);
    if (d < bestD) [best, bestD, tie] = [k, d, false];
    else if (d === bestD) tie = true;
  }
  return bestD <= 3 && !tie ? best : null;
}
