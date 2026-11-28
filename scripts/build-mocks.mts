/**
 * Genera los DATOS DE PRUEBA (Analysis completos) a partir de los datos reales de Locatan
 * guardados en data/sample/locatan-raw.json. No llama a ninguna API.
 *
 * Uso: npm run sample:mocks  ->  data/sample/mocks/*.json
 *
 * OJO: la puntuación de aquí es PROVISIONAL y solo sirve para que la interfaz tenga datos.
 * La de verdad se implementa en src/domain/scoring.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { Analysis, type Criterion, type FieldValue, type Site, type AgentStep } from "../src/domain/criteria/types.ts";
import { TEMPLATES } from "../src/domain/criteria/templates/index.ts";

const raw = JSON.parse(readFileSync("data/sample/locatan-raw.json", "utf-8"));
const OUT = "data/sample/mocks";
mkdirSync(OUT, { recursive: true });

/* ---------- Datos crudos -> valores citados ---------- */
type RawPoint = { zone: string; h3: string; lat: number; lng: number; result: any };
const points: RawPoint[] = raw.results.filter((r: any) => r.ok);

function toValues(r: RawPoint): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const [k, v] of Object.entries<any>(r.result?.fields ?? {})) {
    out[k] = {
      status: v.status,
      value: v.value ?? null,
      unit: v.unit ?? null,
      source: v.source ?? null,
      sourceUrl: v.source_url ?? null,
      vintage: v.dataset_vintage ?? null,
      confidence: v.confidence ?? null,
    };
  }
  return out;
}

/* ---------- Puntuación provisional ---------- */
const num = (fv?: FieldValue) => (fv?.status === "ok" && typeof fv.value === "number" ? fv.value : null);

function passesHard(c: Criterion, fv?: FieldValue): boolean {
  if (!fv || fv.status !== "ok") return true; // dato desconocido: no descartamos (se refleja en la confianza)
  const v = fv.value as any;
  const t = c.threshold as any;
  switch (c.op) {
    case "lt": return v < t;
    case "lte": return v <= t;
    case "gt": return v > t;
    case "gte": return v >= t;
    case "eq": return v === t;
    case "neq": return v !== t;
    case "in": return (t as string[]).includes(String(v));
    case "not_in": return !(t as string[]).includes(String(v));
    default: return true;
  }
}

function scoreSites(base: Omit<Site, "excludedBy" | "score" | "confidence" | "rank" | "breakdown" | "explanation">[], criteria: Criterion[]): Site[] {
  const hard = criteria.filter((c) => c.kind === "hard");
  const soft = criteria.filter((c) => c.kind === "soft");
  const sites: Site[] = base.map((s) => ({
    ...s,
    excludedBy: hard.filter((c) => !passesHard(c, s.values[c.field])).map((c) => c.id),
    score: 0, confidence: 0, rank: null, breakdown: [], explanation: null,
  }));
  const valid = sites.filter((s) => s.excludedBy.length === 0);
  const ranges = new Map(soft.map((c) => {
    const vals = valid.map((s) => num(s.values[c.field])).filter((x): x is number => x !== null);
    return [c.id, { min: Math.min(...vals), max: Math.max(...vals) }];
  }));
  for (const s of valid) {
    let total = 0, wAvail = 0;
    s.breakdown = soft.map((c) => {
      const v = num(s.values[c.field]);
      const r = ranges.get(c.id)!;
      if (v === null || !isFinite(r.min)) return { criterionId: c.id, normalized: null, weighted: 0 };
      let n = r.max === r.min ? 0.5 : (v - r.min) / (r.max - r.min);
      if (c.direction === "lower_better") n = 1 - n;
      wAvail += c.weight!;
      total += n * c.weight!;
      return { criterionId: c.id, normalized: +n.toFixed(3), weighted: +(n * c.weight! * 100).toFixed(2) };
    });
    s.confidence = +wAvail.toFixed(3);
    s.score = wAvail ? +((total / wAvail) * 100 * (0.7 + 0.3 * wAvail)).toFixed(1) : 0;
  }
  valid.sort((a, b) => b.score - a.score).forEach((s, i) => (s.rank = i + 1));
  return sites;
}

/* ---------- Explicaciones (imitan lo que redactará la IA) ---------- */
function fmt(fv: FieldValue): string {
  const v = fv.value;
  if (typeof v !== "number") return String(v);
  if (fv.unit === "m") return v >= 1000 ? `${(v / 1000).toFixed(1)} km` : `${Math.round(v)} m`;
  return `${Number.isInteger(v) ? v : v.toFixed(1)}${fv.unit ? " " + fv.unit : ""}`;
}

function explain(s: Site, criteria: Criterion[]): Site["explanation"] {
  const soft = criteria.filter((c) => c.kind === "soft");
  const items = s.breakdown.map((b) => ({ b, c: soft.find((c) => c.id === b.criterionId)! }));
  const good = items.filter((x) => (x.b.normalized ?? 0) >= 0.7).sort((a, b) => b.c.weight! - a.c.weight!);
  const bad = items.filter((x) => x.b.normalized !== null && x.b.normalized <= 0.3);
  const missing = items.filter((x) => x.b.normalized === null);
  const line = (c: Criterion) => `${c.label}: ${fmt(s.values[c.field])}`;
  const strengths = good.slice(0, 4).map((x) => line(x.c));
  const risks = [
    ...bad.slice(0, 3).map((x) => line(x.c)),
    ...missing.map((x) => `Sin dato de ${x.c.label.toLowerCase()} (${s.values[x.c.field]?.status ?? "no consultado"})`),
  ];
  const cited = [...good.slice(0, 4), ...bad.slice(0, 3)].map((x) => x.c.field);
  return {
    headline: good.length
      ? `${s.municipality}: ${good.slice(0, 2).map((x) => x.c.label.toLowerCase()).join(" y ")} destacan`
      : `${s.municipality}: equilibrado, sin puntos fuertes claros`,
    strengths,
    risks,
    text:
      `Este emplazamiento en ${s.municipality} (${s.comarca}) obtiene ${s.score} puntos. ` +
      (strengths.length ? `Sus puntos fuertes son ${strengths.slice(0, 2).join("; ")}. ` : "") +
      (risks.length ? `A vigilar: ${risks.slice(0, 2).join("; ")}. ` : "") +
      `La confianza del análisis es del ${Math.round(s.confidence * 100)} % según los datos disponibles.`,
    citations: cited.map((f) => ({ field: f, source: s.values[f]?.source ?? "?", vintage: s.values[f]?.vintage ?? null })),
  };
}

/* ---------- Traza del agente simulada ---------- */
function trace(t0: Date, tplName: string, n: number, excluded: number): AgentStep[] {
  const at = (s: number) => new Date(t0.getTime() + s * 1000).toISOString();
  return [
    { at: at(0), type: "thought", title: "Interpretando el encargo", detail: `Tipo de negocio detectado: ${tplName}. Extrayendo requisitos físicos, logísticos y de personal.` },
    { at: at(2), type: "tool_call", title: "Consultando el catálogo de campos de Locatan", tool: "locatan_list_fields" },
    { at: at(3), type: "thought", title: "Traduciendo requisitos a criterios medibles", detail: "Cada requisito se asocia a un campo citado de Locatan con su dirección y peso." },
    { at: at(5), type: "tool_call", title: `Leyendo datos de ${n} zonas candidatas`, tool: "locatan_fetch", detail: `${Math.ceil(n / 25)} lotes de 25 puntos` },
    { at: at(40), type: "tool_result", title: `${n} zonas analizadas`, detail: "Algunos campos no tienen dato en todas las zonas; se tratan como desconocidos, no como cero." },
    { at: at(41), type: "thought", title: `Descartadas ${excluded} zonas por restricciones`, detail: "Pendiente excesiva o zona inundable." },
    { at: at(42), type: "thought", title: "Puntuando y ordenando candidatas" },
    { at: at(44), type: "message", title: "Redactando la explicación de los mejores emplazamientos" },
  ];
}

/* ---------- Construcción de cada Analysis ---------- */
const now = new Date("2026-11-28T14:00:00Z");

function build(tplId: string, opts: { zones?: string[]; withChat?: boolean; edgeCases?: boolean; topExplained?: number }) {
  const tpl = TEMPLATES.find((t) => t.id === tplId)!;
  const criteria: Criterion[] = tpl.criteria.map((c) => ({ ...c, origin: "template" as const }));
  // La IA añade un criterio propio a partir del encargo (para que se vea que no es solo la plantilla)
  if (tplId === "agrifood-processing") {
    criteria.push({
      id: "cropland", field: "land_cover_class", label: "Suelo agrícola alrededor", kind: "hard", op: "in",
      threshold: ["cropland", "built_up"], origin: "ai",
      rationale: "Has dicho que quieres estar cerca de zonas de cultivo: descarto zonas de matorral o forestales.",
    });
  }

  const base = points
    .filter((p) => !opts.zones || opts.zones.includes(p.zone))
    .map((p) => {
      const values = toValues(p);
      return {
        id: p.h3, lat: p.lat, lng: p.lng, zone: p.zone,
        municipality: (values.municipality?.value as string) ?? null,
        comarca: (values.comarca?.value as string) ?? null,
        values,
      };
    });

  // Casos raros a propósito para probar la interfaz
  if (opts.edgeCases && base.length > 10) {
    const a = base[3], b = base[7], c = base[9];
    for (const f of ["grid_capacity_available_mw", "rent_est_eur_m2_month", "unemployment_rate_pct"])
      a.values[f] = { ...a.values[f], status: "absent", value: null }; // varios datos ausentes -> baja confianza
    b.values["nearest_major_road_distance_m"] = { ...b.values["nearest_major_road_distance_m"], status: "failed", value: null };
    for (const f of Object.keys(c.values)) if (c.values[f].status === "ok") c.values[f] = { ...c.values[f], confidence: "low" };
  }

  const sites = scoreSites(base, criteria);
  const top = opts.topExplained ?? 10;
  for (const s of sites) if (s.rank && s.rank <= top) s.explanation = explain(s, criteria);
  const excluded = sites.filter((s) => s.excludedBy.length).length;

  const analysis = {
    id: `mock-${tplId}`,
    createdAt: now.toISOString(),
    status: "done",
    brief: tpl.exampleBrief,
    interpretation: {
      summary: `${tpl.name}: ${tpl.description}`,
      businessType: tplId,
      templateId: tplId,
      region: opts.zones?.includes("tarragona") && !opts.zones.includes("lleida") ? "Camp de Tarragona" : "Lleida",
      assumptions: [
        "Se necesita una parcela de al menos 1 ha.",
        "La plantilla vendrá mayoritariamente de un radio de 30 km.",
        "No se requiere suelo calificado como industrial (se verificará después con el ayuntamiento).",
      ],
      clarifyingQuestions: [
        "¿Qué potencia eléctrica aproximada necesitáis (MW)?",
        "¿Tenéis un presupuesto máximo por m² de suelo?",
        "¿Hay alguna comarca que queráis descartar?",
      ],
      criteria,
    },
    h3Res: raw.h3_res,
    sites,
    agentTrace: trace(now, tpl.name, sites.length, excluded),
    chat: opts.withChat
      ? [
          { role: "user", content: tpl.exampleBrief, at: now.toISOString() },
          { role: "assistant", content: `He analizado ${sites.length} zonas y descartado ${excluded}. El mejor emplazamiento está en ${sites.find((s) => s.rank === 1)?.municipality}. ¿Quieres que priorice más la mano de obra o la capacidad eléctrica?`, at: now.toISOString() },
          { role: "user", content: "Prioriza la capacidad eléctrica, es lo más crítico para nosotros.", at: now.toISOString() },
          { role: "assistant", content: "Hecho: he subido el peso de la capacidad de red al 35 % y recalculado. El ranking cambia en 3 posiciones del top 10.", at: now.toISOString() },
        ]
      : [],
    stats: { candidates: sites.length, excluded, locatanCalls: Math.ceil(sites.length / 25) + 1, costEurCents: 0 },
  };
  return Analysis.parse(analysis);
}

const write = (name: string, data: unknown) => {
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(data, null, 1));
  console.log(`  ${name}.json`);
};

console.log("Generando mocks:");
// Principal (para desarrollar): agroalimentaria en Lleida, con chat y casos raros
const main = build("agrifood-processing", { zones: ["lleida"], withChat: true, edgeCases: true });
write("analysis.agrifood", main);
// Resto de sectores (variedad)
write("analysis.logistics", build("logistics-warehouse", { withChat: false }));
write("analysis.livestock", build("livestock-farm", { zones: ["lleida"] }));
write("analysis.residence", build("elderly-residence", { zones: ["tarragona"] }));
write("analysis.industry", build("light-industry", { zones: ["tarragona"] }));
write("analysis.tourism", build("rural-tourism", {}));
// Estados de la interfaz: en curso y error
write("analysis.in-progress", { ...main, id: "mock-in-progress", status: "screening", sites: [], agentTrace: main.agentTrace.slice(0, 4), chat: [] });
write("analysis.error", { ...main, id: "mock-error", status: "error", sites: [], agentTrace: [...main.agentTrace.slice(0, 4), { at: now.toISOString(), type: "message", title: "Locatan no responde (HTTP 500). Reintentando…" }], chat: [] });
// Análisis sin ningún sitio válido (restricciones imposibles)
const strict = build("agrifood-processing", { zones: ["tarragona"] });
write("analysis.no-results", { ...strict, id: "mock-no-results", sites: strict.sites.map((s) => ({ ...s, excludedBy: ["slope"], score: 0, rank: null, explanation: null, breakdown: [] })) });
console.log(`Principal: ${main.sites.length} sitios, ${main.stats.excluded} excluidos, top1 = ${main.sites.find((s) => s.rank === 1)?.municipality}`);
