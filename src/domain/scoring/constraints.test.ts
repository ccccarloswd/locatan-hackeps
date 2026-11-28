import { describe, expect, it } from "vitest";
import type { Criterion, FieldValue } from "../criteria/types";
import { checkConstraint, evaluateConstraints } from "./constraints";

const ok = (value: number | string, unit: string | null = null): FieldValue => ({
  status: "ok", value, unit, source: "test", vintage: null, confidence: "high",
});
const absent: FieldValue = { status: "absent", value: null, unit: null, source: "test", vintage: null, confidence: null };
const hard = (id: string, field: string, op: Criterion["op"], threshold: Criterion["threshold"], severity?: "exclude" | "warn"): Criterion => ({
  id, field, label: id === "slope" ? "Pendiente del terreno" : id, kind: "hard", op, threshold, severity, rationale: "", origin: "ai",
});

describe("checkConstraint", () => {
  it("compara números", () => {
    expect(checkConstraint(hard("s", "slope_deg", "lte", 5), ok(5))).toBe("pass");
    expect(checkConstraint(hard("s", "slope_deg", "lte", 5), ok(5.1))).toBe("fail");
    expect(checkConstraint(hard("s", "x", "gt", 10), ok(11))).toBe("pass");
    expect(checkConstraint(hard("s", "x", "gte", 10), ok(9.99))).toBe("fail");
  });

  it("compara listas de categorías", () => {
    expect(checkConstraint(hard("f", "flood_zone", "not_in", ["high"]), ok("low"))).toBe("pass");
    expect(checkConstraint(hard("f", "flood_zone", "not_in", ["high"]), ok("high"))).toBe("fail");
    expect(checkConstraint(hard("l", "land_cover_class", "in", ["cropland"]), ok("water"))).toBe("fail");
  });

  it("sin dato o con dato fallido: unknown (nunca fail)", () => {
    expect(checkConstraint(hard("s", "slope_deg", "lte", 5), absent)).toBe("unknown");
    expect(checkConstraint(hard("s", "slope_deg", "lte", 5), undefined)).toBe("unknown");
    expect(checkConstraint(hard("s", "slope_deg", "lte", 5), { ...absent, status: "failed" })).toBe("unknown");
  });

  it("tipos que no encajan (texto con umbral numérico): unknown, no fail", () => {
    expect(checkConstraint(hard("s", "slope_deg", "lte", 5), ok("llano"))).toBe("unknown");
  });
});

describe("evaluateConstraints", () => {
  const criteria = [
    hard("slope-max", "slope_deg", "lte", 15, "exclude"), // lo evidente: descarta
    hard("slope", "slope_deg", "lte", 5, "warn"), // zona dudosa: avisa
    hard("flood", "flood_zone", "not_in", ["high"]), // sin severity -> exclude
  ];

  it("terreno llano y sin inundación: ni descartes ni avisos", () => {
    const r = evaluateConstraints(criteria, { slope_deg: ok(2, "deg"), flood_zone: ok("low") });
    expect(r).toEqual({ excludedBy: [], warnings: [] });
  });

  it("pendiente de 8°: no se descarta, pero avisa con el valor", () => {
    const r = evaluateConstraints(criteria, { slope_deg: ok(8, "deg"), flood_zone: ok("low") });
    expect(r.excludedBy).toEqual([]);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toMatchObject({ kind: "constraint", criterionId: "slope" });
    expect(r.warnings[0].message).toBe("Pendiente del terreno: 8 deg (recomendado ≤ 5)");
  });

  it("pendiente de 20°: se descarta (y también avisa del umbral recomendado)", () => {
    const r = evaluateConstraints(criteria, { slope_deg: ok(20, "deg"), flood_zone: ok("low") });
    expect(r.excludedBy).toEqual(["slope-max"]);
  });

  it("restricción sin severity se comporta como exclude", () => {
    const r = evaluateConstraints(criteria, { slope_deg: ok(1), flood_zone: ok("high") });
    expect(r.excludedBy).toEqual(["flood"]);
  });

  it("sin dato: nunca descarta, avisa de que no se ha podido comprobar", () => {
    const r = evaluateConstraints(criteria, { slope_deg: ok(1), flood_zone: absent });
    expect(r.excludedBy).toEqual([]);
    expect(r.warnings).toEqual([
      { kind: "unknown_constraint", criterionId: "flood", message: "Sin dato para comprobar: flood (ninguno de high)" },
    ]);
  });

  it("ignora los criterios soft", () => {
    const soft: Criterion = { id: "road", field: "x", label: "x", kind: "soft", direction: "lower_better", rationale: "", origin: "ai" };
    expect(evaluateConstraints([soft], {})).toEqual({ excludedBy: [], warnings: [] });
  });
});
