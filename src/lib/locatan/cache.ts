import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FieldValue } from "../../domain/criteria/types";
import { toFieldValue, type RawField } from "./convert";

/**
 * Caché en disco de respuestas de Locatan: punto -> campo -> FieldValue.
 * - Clave del punto: lat/lng redondeados a 5 decimales (~1 m).
 * - No se guardan los "failed" (para reintentarlos la próxima vez).
 * - Al crearse por primera vez se precarga con data/sample/locatan-raw.json.
 */
export type PointKey = string;
export const pointKey = (lat: number, lng: number): PointKey => `${lat.toFixed(5)},${lng.toFixed(5)}`;

type Store = Record<PointKey, Record<string, FieldValue>>;

/** Lee el fichero de caché. Si otro proceso lo está escribiendo justo ahora, reintenta. */
function readStore(file: string): Store {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!existsSync(file)) return {};
    try {
      return JSON.parse(readFileSync(file, "utf-8"));
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); // espera 300 ms
    }
  }
  throw new Error(`No se puede leer la caché de Locatan (${file}): el fichero está corrupto`);
}

export class LocatanCache {
  private store: Store = {};
  private dirty = false;

  constructor(private file: string | null) {
    if (file) this.store = readStore(file);
  }

  get(key: PointKey, field: string): FieldValue | undefined {
    return this.store[key]?.[field];
  }

  set(key: PointKey, field: string, fv: FieldValue) {
    if (fv.status === "failed") return;
    (this.store[key] ??= {})[field] = fv;
    this.dirty = true;
  }

  get size() {
    return Object.keys(this.store).length;
  }

  /** Todos los campos guardados de un punto. */
  getPoint(key: PointKey): Record<string, FieldValue> | undefined {
    return this.store[key];
  }

  /** Todas las zonas guardadas: [clave "lat,lng", campos]. */
  entries(): [PointKey, Record<string, FieldValue>][] {
    return Object.entries(this.store);
  }

  /**
   * Guarda en disco. Antes junta lo que otro proceso haya guardado mientras tanto (p. ej. la
   * descarga de Cataluña en segundo plano) y escribe de forma atómica (fichero temporal + rename),
   * para no pisar datos ni dejar el fichero a medias.
   */
  save() {
    if (!this.file || !this.dirty) return;
    mkdirSync(path.dirname(this.file), { recursive: true });
    const onDisk = readStore(this.file);
    for (const [key, fields] of Object.entries(onDisk)) this.store[key] = { ...fields, ...this.store[key] };
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.store));
    renameSync(tmp, this.file);
    this.dirty = false;
  }

  /** Importa un fichero con el formato de data/sample/locatan-raw.json. */
  seedFromSample(sampleFile: string): number {
    if (!existsSync(sampleFile)) return 0;
    const raw = JSON.parse(readFileSync(sampleFile, "utf-8"));
    let n = 0;
    for (const r of raw.results ?? []) {
      if (!r.ok) continue;
      const key = pointKey(r.lat, r.lng);
      for (const [field, v] of Object.entries(r.result?.fields ?? {})) {
        this.set(key, field, toFieldValue(v as RawField));
        n++;
      }
    }
    return n;
  }
}

export const DEFAULT_CACHE_FILE = path.join(process.cwd(), ".cache", "locatan", "fetch-cache.json");
export const SAMPLE_FILE = path.join(process.cwd(), "data", "sample", "locatan-raw.json");

let shared: LocatanCache | null = null;

/** Caché compartida del proceso (se crea y precarga la primera vez). */
export function getSharedCache(): LocatanCache {
  if (!shared) {
    const isNew = !existsSync(DEFAULT_CACHE_FILE);
    shared = new LocatanCache(DEFAULT_CACHE_FILE);
    if (isNew) {
      shared.seedFromSample(SAMPLE_FILE);
      shared.save();
    }
  }
  return shared;
}
