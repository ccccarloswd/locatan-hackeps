import { describe, expect, it } from "vitest";
import { Interpretation, type FieldValue } from "../domain/criteria/types";
import type { AiInterpretation, AiMetric } from "./interpreter-schema";
import { validateInterpretation } from "./validate-interpretation";

const ok = (value: number | string): FieldValue => ({ status: "ok", value, unit: null, source: "t", vintage: null, confidence: "high" });
const absent: FieldValue = { status: "absent", value: null, unit: null, source: "t", vintage: null, confidence: null };

// 10 zonas sintéticas
const zones: Record<string, FieldValue>[] = Array.from({ length: 10 }, (_, i) => ({
  slope_deg: ok(i * 3), // 0..27
  nearest_major_road_distance_m: ok(100 + i * 500),
  population_density_km2: ok(10 + i * 50),
  unemployment_rate_pct: ok(3 + i),
  crime_rate_permille: ok(30 + i),
  grid_capacity_available_mw: ok(i === 9 ? 25 : 0),
  land_cover_class: ok(i < 7 ? "cropland" : "built_up"),
  flood_zone: i === 0 ? ok("high") : absent, // absent = sin zona inundable cartografiada
  land_value_eur_m2: i === 0 ? ok(834) : absent, // casi sin datos
  rainfall_mm_year: ok(400 + i * 10), // campo especializado (solo contexto)
  comarca: ok(i < 5 ? "Segrià" : "Noguera"),
  // relleno: más métricas numéricas para llegar al mínimo de 12
  nearest_rail_line_distance_m: ok(200 + i * 100),
  nearest_airport_distance_m: ok(5000 + i * 1000),
  nearest_port_distance_m: ok(9000 + i * 1000),
  nearest_school_distance_m: ok(300 + i * 50),
  nearest_pharmacy_distance_m: ok(200 + i * 60),
  poi_count_1km: ok(i),
  mean_age_years: ok(38 + i),
  gross_income_per_household_eur: ok(30000 + i * 1000),
}));
const FILLER = [
  "nearest_rail_line_distance_m", "nearest_airport_distance_m", "nearest_port_distance_m", "nearest_school_distance_m",
  "nearest_pharmacy_distance_m", "poi_count_1km", "mean_age_years",
];
const ctx = { zones, comarques: ["Noguera", "Segrià"] };

const metric = (field: string, extra: Partial<AiMetric> = {}): AiMetric => ({
  field, label: field, group: "logistics", importance: "high", direction: "lower_better", rationale: "porque sí", ...extra,
});
const base = (): AiInterpretation => ({
  summary: "Planta de fruta", businessType: "agrifood", templateId: "agrifood-processing",
  assumptions: [], clarifyingQuestions: [], comarques: ["Segrià"],
  groups: [
    { id: "logistics", importance: "critical", rationale: "camiones" },
    { id: "people", importance: "high", rationale: "plantilla" },
    { id: "energy", importance: "medium", rationale: "frío" },
  ],
  metrics: [
    metric("nearest_major_road_distance_m"),
    metric("population_density_km2", { group: "people", direction: "higher_better" }),
    metric("unemployment_rate_pct", { group: "people", direction: "higher_better" }),
    metric("crime_rate_permille", { group: "people" }),
    metric("grid_capacity_available_mw", { group: "energy", direction: "higher_better" }),
    ...FILLER.map((f) => metric(f)),
  ],
  constraints: [
    { field: "slope_deg", label: "Pendiente máxima", op: "lte", threshold: 20, severity: "exclude", rationale: "nave" },
    { field: "flood_zone", label: "Inundable", op: "not_in", threshold: ["high"], severity: "exclude", rationale: "frío" },
  ],
});

describe("validateInterpretation — respuesta correcta", () => {
  const r = validateInterpretation(base(), ctx);

  it("devuelve una Interpretation válida según el contrato", () => {
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(() => Interpretation.parse(r.interpretation)).not.toThrow();
    expect(r.interpretation.comarques).toEqual(["Segrià"]);
    expect(r.interpretation.groups!.map((g) => g.label)).toEqual(["Logística", "Personas y talento", "Energía"]);
  });

  it("las métricas son soft con grupo, importancia y origen ai; las restricciones hard", () => {
    if (!r.ok) return;
    const road = r.interpretation.criteria.find((c) => c.field === "nearest_major_road_distance_m")!;
    expect(road).toMatchObject({ kind: "soft", group: "logistics", importance: "high", origin: "ai" });
    const slope = r.interpretation.criteria.find((c) => c.field === "slope_deg")!;
    expect(slope).toMatchObject({ kind: "hard", op: "lte", threshold: 20, severity: "exclude" });
  });

  it("la categoría 'none' de flood_zone (absent interpretado) es válida", () => {
    const ai = base();
    ai.constraints[1].threshold = ["high", "none"];
    expect(validateInterpretation(ai, ctx).ok).toBe(true);
  });
});

describe("validateInterpretation — errores que la IA debe corregir", () => {
  const errorsOf = (ai: AiInterpretation) => {
    const r = validateInterpretation(ai, ctx);
    return r.ok ? [] : r.errors;
  };

  it("restricción con un campo inventado", () => {
    const ai = base();
    ai.constraints.push({ field: "vineyards_nearby_count", label: "x", op: "gt", threshold: 1, severity: "exclude", rationale: "" });
    expect(errorsOf(ai).join()).toMatch(/vineyards_nearby_count.*no existe/);
  });

  it("comarca inventada (pero acepta mayúsculas/acentos distintos)", () => {
    const ai = base();
    ai.comarques = ["segria", "Lleidanet"];
    const errs = errorsOf(ai);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatch(/Lleidanet/);
  });


  it("operador numérico sobre una categoría y viceversa", () => {
    const ai = base();
    ai.constraints.push({ field: "land_cover_class", label: "x", op: "lte", threshold: 3, severity: "warn", rationale: "" });
    ai.constraints.push({ field: "slope_deg", label: "x", op: "in", threshold: ["llano"], severity: "warn", rationale: "" });
    const errs = errorsOf(ai).join(" | ");
    expect(errs).toMatch(/land_cover_class" es una categoría/);
    expect(errs).toMatch(/slope_deg" es numérico/);
  });

  it("categorías inexistentes en la restricción, indicando las válidas", () => {
    const ai = base();
    ai.constraints.push({ field: "land_cover_class", label: "x", op: "in", threshold: ["vineyard"], severity: "exclude", rationale: "" });
    // las válidas se miran en toda Cataluña, aunque en el Segrià solo haya cropland
    expect(errorsOf(ai).join()).toMatch(/vineyard.*Valores válidos: cropland, built_up/);
  });

  it("muy pocas métricas (menos de 8)", () => {
    const ai = base();
    ai.metrics = ai.metrics.slice(0, 7);
    expect(errorsOf(ai).join()).toMatch(/al menos 8/);
  });
});

describe("validateInterpretation — tolerancia a fallos típicos de la IA", () => {
  const validate = (ai: AiInterpretation) => {
    const r = validateInterpretation(ai, ctx);
    if (!r.ok) throw new Error(r.errors.join());
    return r;
  };

  it("errata en el nombre del campo: se corrige sola (caso real: wildlife_ por wildfire_)", () => {
    const ai = base();
    ai.metrics.push(metric("nearest_shoool_distance_m"));
    const r = validate(ai);
    expect(r.notes.join()).toMatch(/Errata corregida: "nearest_shoool_distance_m" → "nearest_school_distance_m"/);
  });

  it("métrica inventada sin parecido: se quita con nota (no rompe el análisis)", () => {
    const ai = base();
    ai.metrics.push(metric("vineyards_nearby_count"));
    const r = validate(ai);
    expect(r.notes.join()).toMatch(/Métrica quitada: "vineyards_nearby_count" no existe/);
  });

  it("categoría usada como métrica: se quita con nota", () => {
    const ai = base();
    ai.metrics.push(metric("land_cover_class"));
    expect(validate(ai).notes.join()).toMatch(/no es numérico/);
  });
});

describe("validateInterpretation — política de campos", () => {
  const validate = (ai: AiInterpretation) => {
    const r = validateInterpretation(ai, ctx);
    if (!r.ok) throw new Error(r.errors.join());
    return r;
  };

  it("criterio no declarado: se añade automáticamente con importancia media (no se pierde la métrica)", () => {
    const ai = base();
    ai.metrics.push(metric("slope_deg", { group: "environment" }));
    const r = validate(ai);
    expect(r.interpretation.groups!.find((g) => g.id === "environment")).toMatchObject({ importance: "medium", label: "Entorno y terreno" });
    expect(r.interpretation.criteria.some((c) => c.field === "slope_deg" && c.kind === "soft")).toBe(true);
  });

  it("campos especializados (lluvia, pH...) no puntúan: solo contexto", () => {
    const ai = base();
    ai.metrics.push(metric("rainfall_mm_year", { direction: "higher_better" }));
    const r = validate(ai);
    expect(r.interpretation.criteria.some((c) => c.field === "rainfall_mm_year")).toBe(false);
    expect(r.notes.join()).toMatch(/especializada.*rainfall_mm_year/);
  });

  it("dirección fija: la criminalidad siempre es menos es mejor, aunque la IA diga lo contrario", () => {
    const ai = base();
    ai.metrics[3] = metric("crime_rate_permille", { group: "people", direction: "higher_better" });
    const r = validate(ai);
    expect(r.interpretation.criteria.find((c) => c.field === "crime_rate_permille")!.direction).toBe("lower_better");
    expect(r.notes.join()).toMatch(/Dirección corregida en crime_rate_permille/);
  });
});

describe("validateInterpretation — arreglos automáticos", () => {
  it("quita métricas sin datos suficientes y lo anota", () => {
    const ai = base();
    ai.comarques = []; // toda Cataluña: land_value solo en 1 de 10 zonas
    ai.metrics.push(metric("land_value_eur_m2", { group: "people" }));
    const r = validateInterpretation(ai, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.interpretation.criteria.some((c) => c.field === "land_value_eur_m2")).toBe(false);
    expect(r.notes.join()).toMatch(/falta de datos.*land_value_eur_m2/);
  });

  it("un requisito que descarta casi todo SE MANTIENE como exclude (solo se informa)", () => {
    const ai = base();
    ai.comarques = []; // toda Cataluña
    ai.constraints[0] = { ...ai.constraints[0], threshold: 5 }; // pendiente ≤ 5 deja 2 de 10 zonas
    const r = validateInterpretation(ai, ctx);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.interpretation.criteria.find((c) => c.field === "slope_deg")!.severity).toBe("exclude");
    expect(r.notes.join()).toMatch(/no la cumplen 8 de 10 zonas \(80%\)/);
  });

  it("el recuento de zonas que no cumplen se hace solo dentro de las comarcas elegidas", () => {
    // Segrià = zonas 0-4 (pendiente 0, 3, 6, 9, 12). Pendiente ≤ 7 -> no la cumplen 2 de 5.
    const ai = base();
    ai.constraints[0] = { ...ai.constraints[0], threshold: 7 };
    const r = validateInterpretation(ai, ctx);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.notes.join()).toMatch(/no la cumplen 2 de 5 zonas \(40%\)/);
  });

  it("métricas repetidas: se queda la primera", () => {
    const ai = base();
    ai.metrics.push(metric("nearest_major_road_distance_m"));
    const r = validateInterpretation(ai, ctx);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.interpretation.criteria.filter((c) => c.field === "nearest_major_road_distance_m")).toHaveLength(1);
  });

  it("sin comarcas = toda Cataluña", () => {
    const ai = base();
    ai.comarques = [];
    const r = validateInterpretation(ai, ctx);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.interpretation.region).toBe("Catalunya");
  });
});
