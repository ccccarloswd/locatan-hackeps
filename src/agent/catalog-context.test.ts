import { describe, expect, it } from "vitest";
import type { FieldValue } from "../domain/criteria/types";
import { PRECOMPUTED_FIELDS } from "../lib/locatan/fields";
import { buildCatalogContext, computeDistribution, formatFieldLine, getFieldInfos, listComarques } from "./catalog-context";

const ok = (value: number | string): FieldValue => ({ status: "ok", value, unit: null, source: "t", vintage: null, confidence: "high" });
const absent: FieldValue = { status: "absent", value: null, unit: null, source: "t", vintage: null, confidence: null };

describe("getFieldInfos", () => {
  const infos = getFieldInfos();
  it("hay una ficha por cada campo precalculado, en el mismo orden", () => {
    expect(infos.map((i) => i.key)).toEqual([...PRECOMPUTED_FIELDS]);
  });
  it("todos los campos existen en el catálogo oficial (tienen capa y descripción)", () => {
    const missing = infos.filter((i) => i.layer === "unknown" || !i.description).map((i) => i.key);
    expect(missing).toEqual([]);
  });
  it("las descripciones largas se recortan", () => {
    for (const i of infos) expect(i.description.length).toBeLessThanOrEqual(220);
  });
});

describe("computeDistribution", () => {
  it("numérica: min, p10, mediana, p90, max y cobertura", () => {
    const vals = [...Array.from({ length: 11 }, (_, i) => ok(i * 10)), absent]; // 0..100 + 1 sin dato
    expect(computeDistribution(vals)).toEqual({ kind: "number", coverage: 11 / 12, min: 0, p10: 10, median: 50, p90: 90, max: 100 });
  });
  it("categórica: categorías más frecuentes con su proporción", () => {
    const d = computeDistribution([ok("cropland"), ok("cropland"), ok("cropland"), ok("built_up"), absent]);
    expect(d).toEqual({ kind: "category", coverage: 0.8, top: [{ value: "cropland", share: 0.75 }, { value: "built_up", share: 0.25 }] });
  });
  it("sin ningún dato: null", () => {
    expect(computeDistribution([absent, undefined])).toBeNull();
    expect(computeDistribution([])).toBeNull();
  });
});

describe("formatFieldLine", () => {
  const info = { key: "slope_deg", layer: "terrain", type: "number", unit: "deg", description: "Terrain slope." };
  it("incluye clave, capa, unidad, descripción y datos", () => {
    expect(formatFieldLine(info, { kind: "number", coverage: 1, min: 0.1, p10: 0.5, median: 3.2, p90: 12, max: 27 })).toBe(
      "- slope_deg [terrain, deg] Terrain slope. | DATOS: min 0.1 · p10 0.5 · mediana 3.2 · p90 12 · max 27 · con dato 100%",
    );
  });
  it("avisa cuando no hay datos", () => {
    expect(formatFieldLine(info, null)).toContain("sin datos en la zona");
  });
});

describe("buildCatalogContext y listComarques", () => {
  const zones: Record<string, FieldValue>[] = [
    { slope_deg: ok(2), comarca: ok("Segrià"), land_cover_class: ok("cropland") },
    { slope_deg: ok(8), comarca: ok("Noguera"), land_cover_class: ok("shrubland") },
    { slope_deg: absent, comarca: ok("Segrià") },
  ];
  it("contiene todos los campos agrupados por capa", () => {
    const text = buildCatalogContext(zones);
    for (const k of PRECOMPUTED_FIELDS) expect(text).toContain(`- ${k} [`);
    expect(text).toContain("## terrain");
  });
  it("comarcas únicas y ordenadas", () => {
    expect(listComarques(zones)).toEqual(["Noguera", "Segrià"]);
  });
});
