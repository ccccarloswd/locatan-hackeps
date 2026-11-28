/**
 * CACHÉ DE RESPUESTAS DE LA IA: la misma pregunta -> exactamente la misma respuesta.
 *
 * La clave incluye TODO lo que influye en la respuesta (propuesta normalizada, modelo, instrucciones,
 * datos de entrada). Si cambia cualquier cosa (otro modelo, instrucciones nuevas, más zonas
 * descargadas...), la clave cambia y se vuelve a preguntar a la IA.
 *
 * Ventajas: resultados idénticos al repetir (ensayo = demo), respuesta instantánea y sin gastar cuota.
 * Se desactiva con AI_CACHE=off (para probar la estabilidad real de la IA).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), ".cache", "ai");

/** Normaliza el texto del cliente: espacios y mayúsculas no cambian la respuesta. */
export const normalizeBrief = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function aiCacheKey(kind: string, parts: unknown[]): string {
  return `${kind}-${createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 24)}`;
}

const enabled = () => process.env.AI_CACHE !== "off";

export function readAiCache<T>(key: string): T | null {
  if (!enabled()) return null;
  const file = path.join(DIR, `${key}.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf-8")) as T) : null;
}

export function writeAiCache(key: string, value: unknown) {
  mkdirSync(DIR, { recursive: true });
  const file = path.join(DIR, `${key}.json`);
  writeFileSync(`${file}.tmp`, JSON.stringify(value));
  renameSync(`${file}.tmp`, file);
}
