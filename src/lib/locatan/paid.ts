/**
 * DATOS EXTRA PARA EL ESTUDIO EN PDF (solo servidor).
 *  - Cuenca laboral (proximity labor_shed): población en un radio. En línea recta es GRATIS.
 *    (El modo en coche es de pago y el 29/11 Locatan respondía 503: sin motor de rutas.)
 *  - Enrich (parcela catastral, de pago) no está disponible en España: 403 licence_restricted
 *    ("Spanish cadastral outlines are internal-only pending redistribution rights review").
 * Cada resultado se guarda en disco: repetir la exportación no vuelve a llamar.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const FILE = path.join(process.cwd(), ".cache", "locatan", "paid.json");

export type LaborShed = {
  km: number;
  population: number | null;
  source: string | null;
  licence: string | null;
  confidence: string | null;
  notes: string | null;
};

function readCache(): Record<string, LaborShed> {
  try {
    return existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf-8")) : {};
  } catch {
    return {};
  }
}

/** Población que vive a menos de `km` km (línea recta) de un punto. null si Locatan no lo puede calcular. */
export async function laborShed(key: string, lat: number, lng: number, km: number): Promise<LaborShed | null> {
  const id = `lsr-${key}-${km}`;
  const cache = readCache();
  if (cache[id]) return cache[id];
  const apiKey = process.env.LOCATAN_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch(`${process.env.LOCATAN_API ?? "https://www.locatan.com"}/v1/proximity`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ op: "labor_shed", mode: "straightline", origin: { lat, lng }, threshold_m: km * 1000 }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const p = (await res.json())?.labor_shed?.population;
    if (!p) return null;
    const out: LaborShed = {
      km,
      population: p.status === "ok" && typeof p.value === "number" ? Math.round(p.value) : null,
      source: p.source ?? null,
      licence: p.licence ?? null,
      confidence: p.confidence ?? null,
      notes: p.notes ?? null,
    };
    mkdirSync(path.dirname(FILE), { recursive: true });
    writeFileSync(FILE, JSON.stringify({ ...readCache(), [id]: out }, null, 1));
    return out;
  } catch {
    return null;
  }
}
