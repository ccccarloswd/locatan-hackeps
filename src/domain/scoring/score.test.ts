import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Analysis, type Criterion, type CriterionGroup, type FieldValue } from "../criteria/types";
import { scoreSites, type BaseSite } from "./score";

const ok = (value: number | string): FieldValue => ({ status: "ok", value, unit: null, source: "t", vintage: null, confidence: "high" });
const absent: FieldValue = { status: "absent", value: null, unit: null, source: "t", vintage: null, confidence: null };
const site = (id: string, values: Record<string, FieldValue>): BaseSite => ({
  id, lat: 0, lng: 0, municipality: id, comarca: null, values,
});
const soft = (id: string, group: string, importance: Criterion["importance"], direction: Criterion["direction"]): Criterion => ({
  id, field: id, label: id, kind: "soft", group, importance, direction, rationale: "", origin: "ai",
});

// Ejemplo explicado al equipo: Logística (crítica) y Energía (alta)
const groups: CriterionGroup[] = [
  { id: "logistics", label: "Logística", importance: "critical", rationale: "" },
  { id: "energy", label: "Energía", importance: "high", rationale: "" },
];
const criteria: Criterion[] = [
  soft("road", "logistics", "critical", "lower_better"),
  soft("grid", "energy", "critical", "higher_better"),
  soft("substation", "energy", "medium", "lower_better"),
];
const A = site("A", { road: ok(100), grid: ok(0), substation: ok(500) });
const B = site("B", { road: ok(500), grid: ok(10), substation: ok(100) });
const C = site("C", { road: ok(900), grid: absent, substation: ok(900) });

describe("scoreSites — ejemplo de referencia", () => {
  const { sites } = scoreSites([A, B, C], criteria, groups);
  const get = (id: string) => sites.find((s) => s.id === id)!;

  it("puntuaciones finales", () => {
    expect(get("A").score).toBeCloseTo(64.29, 1);
    expect(get("B").score).toBeCloseTo(71.43, 1);
    expect(get("C").score).toBeCloseTo(12.65, 1);
  });

  it("confianza = peso de las métricas con dato", () => {
    expect(get("A").confidence).toBe(1);
    expect(get("C").confidence).toBeCloseTo(0.71, 2);
  });

  it("ranking y percentil para el mapa", () => {
    expect(sites.map((s) => s.id)).toEqual(["B", "A", "C"]);
    expect(sites.map((s) => s.rank)).toEqual([1, 2, 3]);
    expect(sites.map((s) => s.percentile)).toEqual([1, 0.5, 0]);
  });

  it("nota por criterio (grupo)", () => {
    expect(get("A").groupScores).toEqual({ logistics: 100, energy: 16.67 });
    expect(get("B").groupScores).toEqual({ logistics: 50, energy: 100 });
  });

  it("dato que falta: null en el desglose, neutro en el cálculo y aviso de dato clave", () => {
    const grid = get("C").breakdown.find((b) => b.criterionId === "grid")!;
    expect(grid.normalized).toBeNull();
    expect(grid.weighted).toBeCloseTo(14.29, 1); // 0,2857 × 0,5 × 100
    expect(get("C").warnings).toContainEqual({ kind: "missing_key_data", criterionId: "grid", message: "Falta un dato clave: grid" });
    expect(get("A").warnings).toEqual([]);
  });
});

describe("scoreSites — restricciones", () => {
  const withConstraints: Criterion[] = [
    ...criteria,
    { id: "slope-max", field: "slope", label: "Pendiente", kind: "hard", op: "lte", threshold: 15, severity: "exclude", rationale: "", origin: "ai" },
    { id: "slope", field: "slope", label: "Pendiente", kind: "hard", op: "lte", threshold: 5, severity: "warn", rationale: "", origin: "ai" },
  ];

  it("descarta solo lo evidente, cuenta los descartes y no deja que los descartados afecten a la normalización", () => {
    const D = site("D", { road: ok(1), grid: ok(999), substation: ok(1), slope: ok(30) }); // sería el mejor, pero 30°
    const { sites, exclusionsByCriterion } = scoreSites(
      [{ ...A, values: { ...A.values, slope: ok(2) } }, { ...B, values: { ...B.values, slope: ok(8) } }, D],
      withConstraints,
      groups,
    );
    const d = sites.find((s) => s.id === "D")!;
    expect(d).toMatchObject({ excludedBy: ["slope-max"], score: 0, rank: null });
    expect(exclusionsByCriterion).toEqual({ "slope-max": 1 });
    // Sin D, A sigue siendo el mejor en carretera (1) y B el mejor en red (1)
    expect(sites.find((s) => s.id === "A")!.breakdown[0].normalized).toBe(1);
    // B tiene 8°: no se descarta, pero avisa
    expect(sites.find((s) => s.id === "B")!.warnings![0]).toMatchObject({ kind: "constraint", criterionId: "slope" });
  });

  it("si todos se descartan, no hay ranking", () => {
    const { sites } = scoreSites([site("X", { slope: ok(40) })], withConstraints, groups);
    expect(sites[0].rank).toBeNull();
  });
});

describe("scoreSites — desempate y casos límite", () => {
  it("sitios idénticos: orden determinista por id", () => {
    const vals = { road: ok(1), grid: ok(1), substation: ok(1) };
    const r1 = scoreSites([site("z", vals), site("a", vals), site("m", vals)], criteria, groups);
    const r2 = scoreSites([site("m", vals), site("z", vals), site("a", vals)], criteria, groups);
    expect(r1.sites.map((s) => s.id)).toEqual(["a", "m", "z"]);
    expect(r2.sites.map((s) => s.id)).toEqual(["a", "m", "z"]);
  });

  it("un solo sitio: rank 1, percentil 1", () => {
    const { sites } = scoreSites([A], criteria, groups);
    expect(sites[0]).toMatchObject({ rank: 1, percentile: 1 });
  });

  it("sin sitios: resultado vacío", () => {
    expect(scoreSites([], criteria, groups)).toEqual({ sites: [], exclusionsByCriterion: {} });
  });
});

describe("scoreSites — con el mock real", () => {
  it("devuelve un Analysis válido y puntuaciones entre 0 y 100", () => {
    const a = JSON.parse(readFileSync("data/sample/mocks/analysis.agrifood.json", "utf-8"));
    const { sites, exclusionsByCriterion } = scoreSites(a.sites, a.interpretation.criteria, a.interpretation.groups);
    expect(() => Analysis.parse({ ...a, sites, stats: { ...a.stats, exclusionsByCriterion } })).not.toThrow();
    for (const s of sites) {
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
    }
    const ranks = sites.filter((s) => s.rank !== null).map((s) => s.rank);
    expect(ranks).toEqual(ranks.map((_, i) => i + 1));
  });
});
