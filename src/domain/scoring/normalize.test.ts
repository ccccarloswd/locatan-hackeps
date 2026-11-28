import { describe, expect, it } from "vitest";
import { normalizeByPercentile } from "./normalize";

describe("normalizeByPercentile", () => {
  it("reparte de 0 (peor) a 1 (mejor) cuando más alto es mejor", () => {
    expect(normalizeByPercentile([10, 20, 30], "higher_better")).toEqual([0, 0.5, 1]);
  });

  it("invierte la escala cuando más bajo es mejor", () => {
    expect(normalizeByPercentile([10, 20, 30], "lower_better")).toEqual([1, 0.5, 0]);
  });

  it("respeta el orden original de los sitios aunque vengan desordenados", () => {
    expect(normalizeByPercentile([30, 10, 20], "higher_better")).toEqual([1, 0, 0.5]);
  });

  it("no depende de la magnitud ni de la unidad (metros vs km)", () => {
    const metros = [51, 643, 3000, 7485];
    const km = metros.map((m) => m / 1000);
    expect(normalizeByPercentile(km, "lower_better")).toEqual(normalizeByPercentile(metros, "lower_better"));
  });

  it("un valor extremo no aplasta al resto", () => {
    const sinExtremo = normalizeByPercentile([100, 200, 300, 400], "higher_better");
    const conExtremo = normalizeByPercentile([100, 200, 300, 1_000_000], "higher_better");
    expect(conExtremo).toEqual(sinExtremo);
  });

  it("los empatados en el PEOR valor sacan 0 (caso real: muchas celdas con 0 MW)", () => {
    expect(normalizeByPercentile([0, 0, 0, 0, 0, 0, 24.76], "higher_better")).toEqual([0, 0, 0, 0, 0, 0, 1]);
  });

  it("los empatados en el MEJOR valor sacan 1", () => {
    expect(normalizeByPercentile([5, 10, 10], "higher_better")).toEqual([0, 1, 1]);
    expect(normalizeByPercentile([5, 5, 10], "lower_better")).toEqual([1, 1, 0]);
  });

  it("un empate en medio queda en medio", () => {
    // 1 < (2, 2) < 3 -> para el 2: 1 zona peor de 2 zonas distintas = 0.5
    expect(normalizeByPercentile([2, 1, 3, 2], "higher_better")).toEqual([0.5, 0, 1, 0.5]);
  });

  it("los datos que faltan devuelven null y no cuentan para el reparto", () => {
    expect(normalizeByPercentile([10, null, 30], "higher_better")).toEqual([0, null, 1]);
  });

  it("NaN o infinito se tratan como dato que falta", () => {
    expect(normalizeByPercentile([10, Number.NaN, 30, Infinity], "higher_better")).toEqual([0, null, 1, null]);
  });

  it("todos iguales o un solo dato: 0,5 (no hay nada que comparar)", () => {
    expect(normalizeByPercentile([7, 7, 7], "higher_better")).toEqual([0.5, 0.5, 0.5]);
    expect(normalizeByPercentile([null, 42, null], "lower_better")).toEqual([null, 0.5, null]);
  });

  it("sin ningún dato devuelve todo null", () => {
    expect(normalizeByPercentile([null, null], "higher_better")).toEqual([null, null]);
    expect(normalizeByPercentile([], "higher_better")).toEqual([]);
  });

  it("todos los valores quedan entre 0 y 1", () => {
    const vals = Array.from({ length: 200 }, (_, i) => Math.sin(i) * 1000);
    for (const v of normalizeByPercentile(vals, "higher_better")) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
