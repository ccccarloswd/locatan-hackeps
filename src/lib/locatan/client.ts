/**
 * CLIENTE DE LOCATAN — la única puerta de entrada a los datos de Locatan del proyecto.
 *
 *   const { values } = await getLocatanData(puntos, campos, { onProgress })
 *   values.get(punto.id)  ->  { elevation_m: FieldValue, slope_deg: FieldValue, ... }
 *
 * Se encarga de: lotes de 25 (máximo de Locatan), 2 lotes en paralelo, caché en disco,
 * reintento de campos "failed" reintentables, reintento HTTP (429/5xx), progreso y conversión
 * a FieldValue. Solo usa POST /v1/fetch/batch, que es GRATIS.
 *
 * SOLO SERVIDOR: usa la clave de Locatan. No importar desde componentes de cliente.
 */
import type { FieldValue } from "../../domain/criteria/types";
import { getSharedCache, LocatanCache, pointKey } from "./cache";
import { missingField, toFieldValue, type RawField } from "./convert";

if (typeof window !== "undefined") throw new Error("src/lib/locatan/client.ts solo puede usarse en el servidor");

export const BATCH_SIZE = 25;
/** Locatan rechaza más de 50 campos por petición (too_many_fields). */
export const MAX_FIELDS_PER_REQUEST = 50;

/** Campos que no pedimos por defecto porque fallan siempre y ralentizan los lotes. */
export const DISABLED_FIELDS = new Set(["intersects_natura2000"]);

export type LocatanPoint = { id: string; lat: number; lng: number };

export type Progress = { done: number; total: number; fromCache: number; message: string };

export type GetDataOptions = {
  concurrency?: number; // lotes en paralelo (2 por defecto)
  cache?: LocatanCache | null; // null = sin caché
  onProgress?: (p: Progress) => void;
  fetchImpl?: typeof fetch; // para tests
  apiKey?: string;
  apiBase?: string;
  retryFailedFields?: boolean; // reintentar una vez los campos "failed" reintentables (sí por defecto)
};

export type GetDataResult = {
  values: Map<string, Record<string, FieldValue>>;
  stats: { points: number; requested: number; fromCache: number; batches: number; failedFields: number };
};

export class LocatanError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type BatchOutcome = { values: Record<string, FieldValue>[]; retryable: Set<string>[] };

/** Igual que fetchBatchOnce pero parte los campos en grupos de 50 y junta los resultados. */
async function fetchBatch(points: LocatanPoint[], fields: string[], o: Required<Pick<GetDataOptions, "apiKey" | "apiBase">> & { fetchImpl: typeof fetch }): Promise<BatchOutcome> {
  const merged: BatchOutcome = { values: points.map(() => ({})), retryable: points.map(() => new Set()) };
  for (let i = 0; i < fields.length; i += MAX_FIELDS_PER_REQUEST) {
    const part = await fetchBatchOnce(points, fields.slice(i, i + MAX_FIELDS_PER_REQUEST), o);
    part.values.forEach((v, j) => Object.assign(merged.values[j], v));
    part.retryable.forEach((s, j) => s.forEach((f) => merged.retryable[j].add(f)));
  }
  return merged;
}

/** Llama a /v1/fetch/batch (≤ 50 campos) con reintentos HTTP. */
async function fetchBatchOnce(points: LocatanPoint[], fields: string[], o: Required<Pick<GetDataOptions, "apiKey" | "apiBase">> & { fetchImpl: typeof fetch }): Promise<BatchOutcome> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await o.fetchImpl(`${o.apiBase}/v1/fetch/batch`, {
        method: "POST",
        headers: { Authorization: `Bearer ${o.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ fields, locations: points.map((p) => ({ lat: p.lat, lng: p.lng })) }),
        signal: AbortSignal.timeout(120_000),
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- respuesta JSON de Locatan, se valida campo a campo
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = data?.error ?? {};
        const retryable = res.status === 429 || res.status >= 500 || err.retryable === true;
        if (!retryable || attempt === 2) throw new LocatanError(err.message ?? `Locatan HTTP ${res.status}`, res.status, err.code);
        await sleep((err.retry_after_s ?? 2 ** attempt) * 1000);
        continue;
      }

      const values: Record<string, FieldValue>[] = points.map(() => ({}));
      const retryable: Set<string>[] = points.map(() => new Set());
      for (const r of data.results ?? []) {
        const i = r.index as number;
        if (i === undefined || !values[i]) continue;
        const res = r.ok ? r.result : null;
        for (const f of fields) values[i][f] = res ? toFieldValue(res.fields?.[f] as RawField) : missingField();
        for (const pf of res?.partial_failures ?? []) if (pf.retryable && pf.code !== "circuit_open") retryable[i].add(pf.field);
      }
      // Puntos que Locatan no devolvió
      values.forEach((v) => { if (Object.keys(v).length === 0) for (const f of fields) v[f] = missingField(); });
      return { values, retryable };
    } catch (e) {
      lastError = e;
      if (e instanceof LocatanError) throw e;
      if (attempt === 2) break;
      await sleep(2 ** attempt * 1000);
    }
  }
  throw lastError instanceof Error ? new LocatanError(`No se pudo conectar con Locatan: ${lastError.message}`) : new LocatanError("No se pudo conectar con Locatan");
}

/** Ejecuta tareas con un máximo de `limit` en paralelo. */
async function runPool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const out: T[] = new Array(tasks.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (next < tasks.length) {
      const i = next++;
      out[i] = await tasks[i]();
    }
  });
  await Promise.all(workers);
  return out;
}

export async function getLocatanData(points: LocatanPoint[], fields: string[], opts: GetDataOptions = {}): Promise<GetDataResult> {
  const apiKey = opts.apiKey ?? process.env.LOCATAN_API_KEY;
  if (!apiKey) throw new LocatanError("Falta LOCATAN_API_KEY en .env.local");
  const ctx = { apiKey, apiBase: opts.apiBase ?? process.env.LOCATAN_API ?? "https://www.locatan.com", fetchImpl: opts.fetchImpl ?? fetch };
  const cache = opts.cache === undefined ? getSharedCache() : opts.cache;
  const wanted = [...new Set(fields)].filter((f) => !DISABLED_FIELDS.has(f));

  const values = new Map<string, Record<string, FieldValue>>();
  let fromCache = 0;

  // 1. Lo que ya está en caché
  const pending: { point: LocatanPoint; fields: string[] }[] = [];
  for (const p of points) {
    const v: Record<string, FieldValue> = {};
    const missing: string[] = [];
    for (const f of wanted) {
      const hit = cache?.get(pointKey(p.lat, p.lng), f);
      if (hit) v[f] = hit;
      else missing.push(f);
    }
    values.set(p.id, v);
    if (missing.length === 0) fromCache++;
    else pending.push({ point: p, fields: missing });
  }

  // 2. Lotes para lo que falta (pedimos la unión de campos que faltan en el lote)
  const batches: (typeof pending)[] = [];
  for (let i = 0; i < pending.length; i += BATCH_SIZE) batches.push(pending.slice(i, i + BATCH_SIZE));
  const total = points.length;
  let done = fromCache;
  opts.onProgress?.({ done, total, fromCache, message: batches.length ? `${fromCache} zonas en caché, consultando ${pending.length} en ${batches.length} lotes` : `Las ${total} zonas estaban en caché` });

  let failedFields = 0;
  await runPool(
    batches.map((batch, bi) => async () => {
      const bFields = [...new Set(batch.flatMap((b) => b.fields))];
      const pts = batch.map((b) => b.point);
      const out = await fetchBatch(pts, bFields, ctx);

      // 3. Reintento único de los campos "failed" reintentables
      if (opts.retryFailedFields !== false) {
        const retryIdx = out.retryable.map((s, i) => (s.size ? i : -1)).filter((i) => i >= 0);
        if (retryIdx.length) {
          const rFields = [...new Set(retryIdx.flatMap((i) => [...out.retryable[i]]))];
          const again = await fetchBatch(retryIdx.map((i) => pts[i]), rFields, ctx).catch(() => null);
          again?.values.forEach((v, j) => {
            for (const [f, fv] of Object.entries(v)) if (fv.status !== "failed") out.values[retryIdx[j]][f] = fv;
          });
        }
      }

      batch.forEach((b, i) => {
        const target = values.get(b.point.id)!;
        for (const f of b.fields) {
          const fv = out.values[i][f] ?? missingField();
          target[f] = fv;
          if (fv.status === "failed") failedFields++;
          cache?.set(pointKey(b.point.lat, b.point.lng), f, fv);
        }
      });
      cache?.save();
      done += batch.length;
      opts.onProgress?.({ done, total, fromCache, message: `Lote ${bi + 1} de ${batches.length}: ${done}/${total} zonas` });
    }),
    opts.concurrency ?? 2,
  );

  return { values, stats: { points: total, requested: pending.length, fromCache, batches: batches.length, failedFields } };
}
