import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Criterion, CriterionGroup } from "../criteria/types";
import { computeWeights } from "./weights";

const metric = (id: string, extra: Partial<Criterion> = {}): Criterion => ({
  id,
  field: id,
  label: id,
  kind: "soft",
  direction: "higher_better",
  rationale: "",
  origin: "template",
  ...extra,
});
const group = (id: string, importance: CriterionGroup["importance"]): CriterionGroup => ({
  id,
  label: id,
  importance,
  rationale: "",
});
const sum = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0);

describe("computeWeights — modo jerárquico", () => {
  const groups = [group("logistics", "critical"), group("people", "medium")];

  it("peso = peso del grupo × peso de la métrica dentro del grupo", () => {
    // grupos: critical (4) + medium (2) -> logística 4/6, personas 2/6
    // logística: road critical (4) + rail low (1) -> road 4/5, rail 1/5
    const w = computeWeights(
      [
        metric("road", { group: "logistics", importance: "critical" }),
        metric("rail", { group: "logistics", importance: "low" }),
        metric("unemployment", { group: "people", importance: "high" }),
      ],
      groups,
    );
    expect(w.get("road")).toBeCloseTo((4 / 6) * (4 / 5));
    expect(w.get("rail")).toBeCloseTo((4 / 6) * (1 / 5));
    expect(w.get("unemployment")).toBeCloseTo(2 / 6);
    expect(sum(w)).toBeCloseTo(1);
  });

  it("un grupo no pesa más por tener muchas métricas", () => {
    const many = Array.from({ length: 10 }, (_, i) => metric(`p${i}`, { group: "people", importance: "high" }));
    const w = computeWeights(
      [metric("road", { group: "logistics", importance: "high" }), ...many],
      [group("logistics", "high"), group("people", "high")],
    );
    expect(w.get("road")).toBeCloseTo(0.5);
    expect(many.reduce((s, c) => s + w.get(c.id)!, 0)).toBeCloseTo(0.5);
  });

  it("los grupos sin métricas no cuentan", () => {
    const w = computeWeights([metric("road", { group: "logistics", importance: "high" })], [
      group("logistics", "low"),
      group("energy", "critical"), // sin métricas
    ]);
    expect(w.get("road")).toBeCloseTo(1);
  });

  it("métricas sin grupo o con grupo desconocido van a un grupo implícito de importancia media", () => {
    const w = computeWeights(
      [
        metric("road", { group: "logistics", importance: "high" }), // grupo critical (4)
        metric("crime", { importance: "high" }), // implícito, medium (2)
        metric("noise", { group: "no-existe", importance: "high" }), // implícito, medium (2)
      ],
      [group("logistics", "critical")],
    );
    expect(w.get("road")).toBeCloseTo(4 / 6);
    expect(w.get("crime")).toBeCloseTo(1 / 6);
    expect(w.get("noise")).toBeCloseTo(1 / 6);
  });

  it("una métrica sin importancia cuenta como media dentro de su grupo", () => {
    const w = computeWeights(
      [metric("a", { group: "logistics", importance: "medium" }), metric("b", { group: "logistics" })],
      groups,
    );
    expect(w.get("a")).toBeCloseTo(0.5);
    expect(w.get("b")).toBeCloseTo(0.5);
  });

  it("ignora los criterios hard", () => {
    const w = computeWeights(
      [
        metric("road", { group: "logistics", importance: "high" }),
        { ...metric("slope"), kind: "hard", op: "lte", threshold: 5, direction: undefined },
      ],
      groups,
    );
    expect(w.has("slope")).toBe(false);
    expect(sum(w)).toBeCloseTo(1);
  });
});

describe("computeWeights — modo legado (mocks actuales)", () => {
  it("usa los weight existentes reescalados a 1", () => {
    const w = computeWeights([metric("a", { weight: 0.3 }), metric("b", { weight: 0.9 })]);
    expect(w.get("a")).toBeCloseTo(0.25);
    expect(w.get("b")).toBeCloseTo(0.75);
  });

  it("sin weight en ninguno: reparto a partes iguales", () => {
    const w = computeWeights([metric("a"), metric("b")]);
    expect(w.get("a")).toBeCloseTo(0.5);
  });

  it("sin métricas soft: mapa vacío", () => {
    expect(computeWeights([]).size).toBe(0);
  });

  it("los pesos de los mocks actuales suman 1 y no cambian", () => {
    const a = JSON.parse(readFileSync("data/sample/mocks/analysis.agrifood.json", "utf-8"));
    const criteria: Criterion[] = a.interpretation.criteria;
    const w = computeWeights(criteria, a.interpretation.groups);
    expect(sum(w)).toBeCloseTo(1);
    for (const c of criteria.filter((c) => c.kind === "soft")) expect(w.get(c.id)).toBeCloseTo(c.weight!);
  });
});
