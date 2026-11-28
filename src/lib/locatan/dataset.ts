/**
 * DATOS PRECALCULADOS DE CATALUÑA en memoria.
 *
 *   const { zones } = getCatalonia()   // se carga la primera vez y luego se reutiliza
 *
 * Junta la cuadrícula (data/catalonia/grid.json: celdas H3 con su centro) con los datos de la
 * caché de Locatan. Solo incluye celdas con datos y que están en Cataluña (municipio conocido).
 * Funciona con lo que haya descargado: si la descarga va a medias, carga las que haya.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { BaseSite } from "../../domain/scoring/score";
import { DEFAULT_CACHE_FILE, LocatanCache, pointKey } from "./cache";

export type Zone = BaseSite & { id: string };

export type CataloniaDataset = {
  zones: Zone[];
  outsideIds: string[]; // celdas descargadas que están fuera de Cataluña (mar, Aragón, Francia...)
  h3Res: number;
  loadedAt: string;
  stats: { gridCells: number; withData: number; outsideCatalonia: number; ms: number };
};

export const GRID_FILE = path.join(process.cwd(), "data", "catalonia", "grid.json");

export function loadCatalonia(opts: { gridFile?: string; cacheFile?: string } = {}): CataloniaDataset {
  const t0 = performance.now();
  const gridFile = opts.gridFile ?? GRID_FILE;
  if (!existsSync(gridFile)) throw new Error(`Falta la cuadrícula de Cataluña (${gridFile}). Ejecuta: npm run precompute -- --grid`);
  const grid = JSON.parse(readFileSync(gridFile, "utf-8")) as { h3Res: number; points: { id: string; lat: number; lng: number }[] };
  const cache = new LocatanCache(opts.cacheFile ?? DEFAULT_CACHE_FILE);

  const zones: Zone[] = [];
  const outsideIds: string[] = [];
  let outside = 0;
  let withData = 0;
  for (const p of grid.points) {
    const key = pointKey(p.lat, p.lng);
    const municipality = cache.get(key, "municipality");
    if (!municipality) continue; // todavía sin descargar
    withData++;
    if (municipality.status !== "ok") {
      outside++; // fuera de Cataluña (Aragón, Francia, mar...)
      outsideIds.push(p.id);
      continue;
    }
    const all = cache.getPoint(key)!;
    zones.push({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      municipality: String(municipality.value),
      comarca: all.comarca?.status === "ok" ? String(all.comarca.value) : null,
      values: all,
    });
  }
  return {
    zones,
    outsideIds,
    h3Res: grid.h3Res,
    loadedAt: new Date().toISOString(),
    stats: { gridCells: grid.points.length, withData, outsideCatalonia: outside, ms: Math.round(performance.now() - t0) },
  };
}

// Se guarda en globalThis para que el modo desarrollo de Next (que recarga módulos) no lo vuelva a leer.
const g = globalThis as unknown as { __catalonia?: CataloniaDataset & { cacheMtime: number } };

/** Si la caché cambió en disco (la descarga avanza), se recarga; como mucho una vez por minuto. */
const RELOAD_EVERY_MS = 60_000;

const cacheMtime = () => (existsSync(DEFAULT_CACHE_FILE) ? statSync(DEFAULT_CACHE_FILE).mtimeMs : 0);

/** Datos de Cataluña en memoria (se cargan la primera vez). `reload` fuerza volver a leerlos. */
export function getCatalonia(opts: { reload?: boolean } = {}): CataloniaDataset {
  const current = g.__catalonia;
  const mtime = cacheMtime();
  const stale = current && mtime > (current.cacheMtime ?? 0) && Date.now() - Date.parse(current.loadedAt) > RELOAD_EVERY_MS;
  if (!current || opts.reload || stale) g.__catalonia = { ...loadCatalonia(), cacheMtime: mtime };
  return g.__catalonia!;
}
