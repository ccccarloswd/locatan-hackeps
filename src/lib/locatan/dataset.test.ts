import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Criterion, CriterionGroup, FieldValue } from "../../domain/criteria/types";
import { scoreSites } from "../../domain/scoring/score";
import { pointKey } from "./cache";
import { loadCatalonia } from "./dataset";
import { PRECOMPUTED_FIELDS } from "./fields";

const ok = (value: number | string): FieldValue => ({ status: "ok", value, unit: null, source: "t", vintage: "2025", confidence: "high" });
const outside: FieldValue = { status: "out_of_coverage", value: null, unit: null, source: "t", vintage: null, confidence: null };

/** Crea una cuadrícula y una caché sintéticas de n celdas en una carpeta temporal. */
function fixture(n: number, fields: readonly string[] = ["municipality", "comarca", "slope_deg"]) {
  const dir = mkdtempSync(path.join(tmpdir(), "cat-"));
  const points = Array.from({ length: n }, (_, i) => ({ id: `h3-${i}`, lat: 41 + i / 10000, lng: 1 + i / 10000 }));
  const store: Record<string, Record<string, FieldValue>> = {};
  points.forEach((p, i) => {
    if (i % 10 === 9) return; // 1 de cada 10 sin descargar todavía
    const values: Record<string, FieldValue> = {};
    for (const f of fields) values[f] = f === "municipality" ? (i % 10 === 8 ? outside : ok(`Mun${i % 50}`)) : f === "comarca" ? ok(`Com${i % 5}`) : ok((i * 7) % 1000);
    store[pointKey(p.lat, p.lng)] = values;
  });
  const gridFile = path.join(dir, "grid.json");
  const cacheFile = path.join(dir, "cache.json");
  writeFileSync(gridFile, JSON.stringify({ h3Res: 7, points }));
  writeFileSync(cacheFile, JSON.stringify(store));
  return { gridFile, cacheFile };
}

describe("loadCatalonia", () => {
  it("junta cuadrícula y caché; ignora las no descargadas y las de fuera de Cataluña", () => {
    const d = loadCatalonia(fixture(100));
    expect(d.stats).toMatchObject({ gridCells: 100, withData: 90, outsideCatalonia: 10 });
    expect(d.zones).toHaveLength(80);
    expect(d.zones[0]).toMatchObject({ id: "h3-0", municipality: "Mun0", comarca: "Com0" });
    expect(d.zones[0].values.slope_deg.value).toBe(0);
  });

  it("sin cuadrícula: error claro", () => {
    expect(() => loadCatalonia({ gridFile: "/no/existe.json" })).toThrow(/npm run precompute/);
  });
});

describe("rendimiento con el tamaño real de Cataluña (7.029 celdas × 86 campos)", () => {
  const files = fixture(7029, PRECOMPUTED_FIELDS);

  it("cargar los datos tarda menos de 5 s (se hace una sola vez)", () => {
    const d = loadCatalonia(files);
    expect(d.zones.length).toBeGreaterThan(5000);
    expect(d.stats.ms).toBeLessThan(5000);
  });

  it("una búsqueda (puntuar todas las zonas con 30 métricas) tarda menos de 1 s", () => {
    const { zones } = loadCatalonia(files);
    const groups: CriterionGroup[] = [{ id: "g", label: "g", importance: "high", rationale: "" }];
    const criteria: Criterion[] = PRECOMPUTED_FIELDS.slice(2, 32).map((f) => ({
      id: f, field: f, label: f, kind: "soft", direction: "higher_better", importance: "high", group: "g", rationale: "", origin: "ai",
    }));
    const t0 = performance.now();
    const { sites } = scoreSites(zones, criteria, groups);
    const ms = performance.now() - t0;
    expect(sites).toHaveLength(zones.length);
    expect(ms).toBeLessThan(1000);
  });
});
