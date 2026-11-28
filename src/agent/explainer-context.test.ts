import { describe, expect, it } from "vitest";
import type { Criterion, CriterionGroup, FieldValue } from "../domain/criteria/types";
import { scoreSites } from "../domain/scoring/score";
import { buildSiteBrief, formatSiteBrief, formatValue } from "./explainer-context";

const ok = (value: number, unit: string | null = null, source = "OSM"): FieldValue => ({ status: "ok", value, unit, source, vintage: "2026", confidence: "high" });
const absent: FieldValue = { status: "absent", value: null, unit: null, source: "X", vintage: null, confidence: null };

const groups: CriterionGroup[] = [
  { id: "logistics", label: "Logística", importance: "critical", rationale: "" },
  { id: "energy", label: "Energía", importance: "high", rationale: "" },
];
const soft = (id: string, group: string, direction: Criterion["direction"], importance: Criterion["importance"] = "high"): Criterion => ({
  id, field: id, label: id.toUpperCase(), kind: "soft", group, direction, importance, rationale: "", origin: "ai",
});
const criteria = [
  soft("road", "logistics", "lower_better", "critical"),
  soft("rail", "logistics", "lower_better", "low"),
  soft("grid", "energy", "higher_better"),
  soft("crime", "energy", "lower_better", "low"),
];
const site = (id: string, v: Record<string, FieldValue>) => ({ id, lat: 0, lng: 0, municipality: `M-${id}`, comarca: "C", values: v });
const { sites } = scoreSites(
  [
    site("A", { road: ok(300, "m"), rail: ok(9000, "m"), grid: ok(0, "MW", "CNMC"), crime: ok(30) }),
    site("B", { road: ok(5000, "m"), rail: ok(500, "m"), grid: ok(24.8, "MW", "CNMC"), crime: absent }),
    site("C", { road: ok(2000, "m"), rail: ok(2000, "m"), grid: ok(5, "MW", "CNMC"), crime: ok(60) }),
  ],
  criteria,
  groups,
);
const get = (id: string) => sites.find((s) => s.id === id)!;

describe("formatValue", () => {
  it("metros a km a partir de 1.000, coma decimal, unidades", () => {
    expect(formatValue(ok(643, "m"))).toBe("643 m");
    expect(formatValue(ok(2340, "m"))).toBe("2,3 km");
    expect(formatValue(ok(24.76, "MW"))).toBe("24,8 MW");
    expect(formatValue(ok(12345, "EUR"))).toBe("12.345 €");
    expect(formatValue(ok(4.5, "EUR/m2/month"))).toBe("4,5 €/m²/mes");
    expect(formatValue(ok(52.5, "permille"))).toBe("52,5‰");
    expect(formatValue(ok(8, "deg"))).toBe("8°");
  });
});

describe("buildSiteBrief", () => {
  it("lo que más suma va primero y viene con valor, fuente y % de zonas que mejora", () => {
    const b = buildSiteBrief(get("A"), criteria, groups);
    expect(b.strengths[0]).toMatchObject({ field: "road", value: "300 m", source: "OSM", vintage: "2026", betterThanPct: 100 });
    expect(b.weaknesses.map((w) => w.field)).toContain("grid");
  });

  it("lo que más resta, avisos y datos que faltan", () => {
    const b = buildSiteBrief(get("B"), criteria, groups);
    expect(b.weaknesses[0].field).toBe("road");
    expect(b.missing).toEqual(["CRIME"]);
    expect(b.warnings).toEqual([]);
  });

  it("notas por criterio con su nombre", () => {
    const b = buildSiteBrief(get("A"), criteria, groups);
    expect(b.groupScores.map((g) => g.label)).toEqual(["Logística", "Energía"]);
  });

  it("el texto para la IA incluye la clave de cada dato entre corchetes (para poder citarlo)", () => {
    const text = formatSiteBrief(buildSiteBrief(get("A"), criteria, groups));
    expect(text).toContain("### Sitio A — #");
    expect(text).toContain("[road] ROAD: 300 m");
    expect(text).toContain("fuente: OSM (2026)");
  });
});
