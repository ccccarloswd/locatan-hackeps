import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { LocatanCache, pointKey } from "./cache";
import { getLocatanData, LocatanError } from "./client";
import { toFieldValue } from "./convert";

const pts = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, lat: 41 + i / 1000, lng: 0.5 }));
const okField = (value: number) => ({ status: "ok", value, unit: "m", source: "ICGC", dataset_vintage: "2024", confidence: "high" });

/** Simula /v1/fetch/batch: devuelve elevation = índice global del punto. Permite inyectar fallos. */
function fakeLocatan(opts: { failFieldOnce?: string; httpErrors?: number[] } = {}) {
  const calls: { locations: { lat: number }[]; fields: string[] }[] = [];
  let failed = false;
  const httpErrors = [...(opts.httpErrors ?? [])];
  const impl = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init!.body));
    calls.push(body);
    const status = httpErrors.shift();
    if (status) return new Response(JSON.stringify({ error: { message: "boom", retry_after_s: 0 } }), { status });
    const results = body.locations.map((loc: { lat: number }, index: number) => {
      const fields: Record<string, unknown> = {};
      const partial: unknown[] = [];
      for (const f of body.fields) {
        if (f === opts.failFieldOnce && !failed) {
          fields[f] = { status: "failed" };
          partial.push({ field: f, code: "timeout", retryable: true });
        } else fields[f] = okField(Math.round((loc.lat - 41) * 1000));
      }
      return { index, ok: true, result: { fields, partial_failures: partial } };
    });
    if (opts.failFieldOnce && body.fields.includes(opts.failFieldOnce)) failed = failed || body.fields.length > 1;
    return new Response(JSON.stringify({ results }), { status: 200 });
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

const base = { apiKey: "test", cache: null as LocatanCache | null };

describe("toFieldValue", () => {
  it("convierte al formato del contrato", () => {
    expect(toFieldValue(okField(12) as any)).toEqual({
      status: "ok", value: 12, unit: "m", source: "ICGC", sourceUrl: null, vintage: "2024", confidence: "high",
    });
  });
  it("lo raro pasa a failed (estado desconocido, ok sin valor, nada)", () => {
    expect(toFieldValue({ status: "rarísimo" }).status).toBe("failed");
    expect(toFieldValue({ status: "ok", value: null }).status).toBe("failed");
    expect(toFieldValue(undefined).status).toBe("failed");
  });
});

describe("getLocatanData", () => {
  it("parte en lotes de 25 y devuelve cada punto con sus campos", async () => {
    const { impl, calls } = fakeLocatan();
    const r = await getLocatanData(pts(60), ["elevation_m"], { ...base, fetchImpl: impl });
    expect(calls.map((c) => c.locations.length)).toEqual([25, 25, 10]);
    expect(r.values.get("p42")!.elevation_m).toMatchObject({ status: "ok", value: 42 });
    expect(r.stats).toMatchObject({ points: 60, batches: 3, fromCache: 0, failedFields: 0 });
  });

  it("parte los campos en grupos de 50 (límite de Locatan) y junta el resultado", async () => {
    const { impl, calls } = fakeLocatan();
    const fields = Array.from({ length: 97 }, (_, i) => `f${i}`);
    const r = await getLocatanData(pts(2), fields, { ...base, fetchImpl: impl });
    expect(calls.map((c) => c.fields.length)).toEqual([50, 47]);
    expect(Object.keys(r.values.get("p1")!)).toHaveLength(97);
  });

  it("no pide los campos desactivados (Natura 2000)", async () => {
    const { impl, calls } = fakeLocatan();
    await getLocatanData(pts(1), ["elevation_m", "intersects_natura2000"], { ...base, fetchImpl: impl });
    expect(calls[0].fields).toEqual(["elevation_m"]);
  });

  it("usa la caché: la segunda vez no llama a Locatan", async () => {
    const cache = new LocatanCache(null);
    const { impl, calls } = fakeLocatan();
    await getLocatanData(pts(3), ["elevation_m"], { ...base, cache, fetchImpl: impl });
    const r = await getLocatanData(pts(3), ["elevation_m"], { ...base, cache, fetchImpl: impl });
    expect(calls).toHaveLength(1);
    expect(r.stats.fromCache).toBe(3);
    expect(r.values.get("p2")!.elevation_m.value).toBe(2);
  });

  it("solo pide los campos que faltan en caché", async () => {
    const cache = new LocatanCache(null);
    const { impl, calls } = fakeLocatan();
    await getLocatanData(pts(2), ["elevation_m"], { ...base, cache, fetchImpl: impl });
    await getLocatanData(pts(2), ["elevation_m", "slope_deg"], { ...base, cache, fetchImpl: impl });
    expect(calls[1].fields).toEqual(["slope_deg"]);
  });

  it("reintenta una vez los campos failed reintentables, solo esos campos", async () => {
    const { impl, calls } = fakeLocatan({ failFieldOnce: "slope_deg" });
    const r = await getLocatanData(pts(2), ["elevation_m", "slope_deg"], { ...base, fetchImpl: impl });
    expect(calls).toHaveLength(2);
    expect(calls[1].fields).toEqual(["slope_deg"]);
    expect(r.values.get("p1")!.slope_deg.status).toBe("ok");
  });

  it("los failed no se guardan en caché", () => {
    const cache = new LocatanCache(null);
    cache.set(pointKey(41, 0.5), "x", toFieldValue({ status: "failed" }));
    expect(cache.get(pointKey(41, 0.5), "x")).toBeUndefined();
  });

  it("reintenta errores HTTP 5xx/429 y luego funciona", async () => {
    const { impl, calls } = fakeLocatan({ httpErrors: [503, 429] });
    const r = await getLocatanData(pts(1), ["elevation_m"], { ...base, fetchImpl: impl });
    expect(calls).toHaveLength(3);
    expect(r.values.get("p0")!.elevation_m.status).toBe("ok");
  });

  it("un error no reintentable (401) lanza LocatanError con el código HTTP", async () => {
    const { impl } = fakeLocatan({ httpErrors: [401] });
    await expect(getLocatanData(pts(1), ["elevation_m"], { ...base, fetchImpl: impl })).rejects.toMatchObject({ status: 401 });
    await expect(getLocatanData(pts(1), ["elevation_m"], { ...base, fetchImpl: fakeLocatan({ httpErrors: [401] }).impl })).rejects.toBeInstanceOf(LocatanError);
  });

  it("sin clave: error claro", async () => {
    const prev = process.env.LOCATAN_API_KEY;
    delete process.env.LOCATAN_API_KEY;
    await expect(getLocatanData(pts(1), ["x"], { cache: null })).rejects.toThrow(/LOCATAN_API_KEY/);
    if (prev) process.env.LOCATAN_API_KEY = prev;
  });

  it("avisa del progreso hasta completar", async () => {
    const { impl } = fakeLocatan();
    const progress: number[] = [];
    await getLocatanData(pts(30), ["elevation_m"], { ...base, fetchImpl: impl, onProgress: (p) => progress.push(p.done) });
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(30);
  });

  it("la caché se puede precargar con el formato de data/sample", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "loc-"));
    const sample = path.join(dir, "raw.json");
    writeFileSync(sample, JSON.stringify({ results: [{ ok: true, lat: 41.1, lng: 0.6, result: { fields: { elevation_m: okField(150) } } }] }));
    const cache = new LocatanCache(null);
    expect(cache.seedFromSample(sample)).toBe(1);
    expect(cache.get(pointKey(41.1, 0.6), "elevation_m")!.value).toBe(150);
  });
});
