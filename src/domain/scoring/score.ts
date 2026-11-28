import type { Criterion, CriterionGroup, FieldValue, Site, SiteWarning } from "../criteria/types";
import { interpretAbsentValues } from "./absent";
import { evaluateConstraints } from "./constraints";
import { normalizeByPercentile } from "./normalize";
import { computeWeights, resolveGroupId } from "./weights";

/** Valor que se usa en el cálculo cuando falta un dato: neutro (ni premia ni castiga). */
export const MISSING_VALUE = 0.5;
/** Con confianza 0 la puntuación se multiplica por esto; con confianza 1, por 1. */
export const MIN_CONFIDENCE_FACTOR = 0.6;
/** Una métrica que pesa al menos esto es "dato clave": si falta, se avisa. */
export const KEY_DATA_WEIGHT = 0.15;

export type BaseSite = Pick<Site, "id" | "lat" | "lng" | "zone" | "municipality" | "comarca" | "values">;

export type ScoreResult = {
  sites: Site[];
  exclusionsByCriterion: Record<string, number>;
};

const numeric = (fv: FieldValue | undefined): number | null =>
  fv && fv.status === "ok" && typeof fv.value === "number" && Number.isFinite(fv.value) ? fv.value : null;

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Puntúa y ordena los sitios candidatos:
 *  1. Restricciones: "exclude" descarta; "warn" y datos desconocidos solo avisan.
 *  2. Normaliza cada métrica por percentil entre los sitios NO descartados.
 *  3. Dato que falta = 0,5 (neutro). Confianza = suma de pesos con dato.
 *  4. Puntuación = 100 × Σ(peso × valor) × (0,6 + 0,4 × confianza).
 *  5. Nota por criterio (grupo), avisos de dato clave, ranking con desempate determinista
 *     (puntuación, confianza, nota del grupo más importante, id) y percentil para el mapa.
 */
export function scoreSites(base: BaseSite[], criteria: Criterion[], groups: CriterionGroup[] = []): ScoreResult {
  const soft = criteria.filter((c) => c.kind === "soft");
  const weights = computeWeights(criteria, groups);

  // 0. "absent" con significado (zona inundable, Seveso...) -> valor interpretado con nota
  base = base.map((s) => ({ ...s, values: interpretAbsentValues(s.values) }));

  // 1. Restricciones
  const exclusionsByCriterion: Record<string, number> = {};
  const evaluated = base.map((s) => {
    const { excludedBy, warnings } = evaluateConstraints(criteria, s.values);
    for (const id of excludedBy) exclusionsByCriterion[id] = (exclusionsByCriterion[id] ?? 0) + 1;
    return { s, excludedBy, warnings };
  });
  const valid = evaluated.filter((e) => e.excludedBy.length === 0);

  // 2. Normalización entre los válidos
  const normalized = new Map(
    soft.map((c) => [c.id, normalizeByPercentile(valid.map((e) => numeric(e.s.values[c.field])), c.direction ?? "higher_better")]),
  );

  // Grupo más importante (para desempatar)
  const groupWeight = new Map<string, number>();
  for (const c of soft) {
    const gid = resolveGroupId(c, groups);
    groupWeight.set(gid, (groupWeight.get(gid) ?? 0) + weights.get(c.id)!);
  }
  const topGroup = [...groupWeight.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];

  // 3-4. Puntuación de cada sitio válido
  const scored: Site[] = valid.map((e, i) => {
    let total = 0;
    let confidence = 0;
    const warnings: SiteWarning[] = [...e.warnings];
    const groupSum = new Map<string, { value: number; weight: number }>();

    const breakdown = soft.map((c) => {
      const w = weights.get(c.id)!;
      const n = normalized.get(c.id)![i];
      const used = n ?? MISSING_VALUE;
      total += w * used;
      if (n !== null) confidence += w;
      else if (w >= KEY_DATA_WEIGHT)
        warnings.push({ kind: "missing_key_data", criterionId: c.id, message: `Falta un dato clave: ${c.label.toLowerCase()}` });

      const gid = resolveGroupId(c, groups);
      const g = groupSum.get(gid) ?? { value: 0, weight: 0 };
      groupSum.set(gid, { value: g.value + w * used, weight: g.weight + w });

      return { criterionId: c.id, normalized: n === null ? null : Math.round(n * 1000) / 1000, weighted: round2(w * used * 100) };
    });

    const factor = MIN_CONFIDENCE_FACTOR + (1 - MIN_CONFIDENCE_FACTOR) * confidence;
    const groupScores = Object.fromEntries(
      [...groupSum].map(([gid, g]) => [gid, g.weight > 0 ? round2((g.value / g.weight) * 100) : 0]),
    );

    return {
      ...e.s,
      excludedBy: [],
      score: round2(100 * total * factor),
      confidence: round2(confidence),
      rank: null,
      breakdown,
      explanation: null,
      warnings,
      groupScores,
    };
  });

  // 5. Ranking con desempate determinista
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.confidence - a.confidence ||
      (topGroup ? (b.groupScores![topGroup] ?? 0) - (a.groupScores![topGroup] ?? 0) : 0) ||
      a.id.localeCompare(b.id),
  );
  const k = scored.length;
  scored.forEach((s, idx) => {
    s.rank = idx + 1;
    s.percentile = k === 1 ? 1 : round2(1 - idx / (k - 1));
  });

  // Sitios descartados: sin puntuación ni ranking, con el motivo y sus avisos
  const excluded: Site[] = evaluated
    .filter((e) => e.excludedBy.length > 0)
    .map((e) => ({
      ...e.s,
      excludedBy: e.excludedBy,
      score: 0,
      confidence: 0,
      rank: null,
      breakdown: [],
      explanation: null,
      warnings: e.warnings,
    }));

  return { sites: [...scored, ...excluded], exclusionsByCriterion };
}
