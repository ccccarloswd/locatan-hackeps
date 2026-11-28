/**
 * Prueba real del cliente de Locatan (solo Fetch, GRATIS).
 * Uso: npm run smoke:locatan
 */
import { readFileSync } from "node:fs";
import { getLocatanData } from "../src/lib/locatan/client.ts";

const sample = JSON.parse(readFileSync("data/sample/locatan-raw.json", "utf-8")).results.slice(0, 2);
const points = [
  ...sample.map((r: any) => ({ id: `cache-${r.h3}`, lat: r.lat, lng: r.lng })), // ya en caché
  { id: "nuevo-1", lat: 41.6176, lng: 0.62 }, // Lleida ciudad
  { id: "nuevo-2", lat: 41.5521, lng: 0.8301 }, // Les Borges Blanques
];
const fields = ["municipality", "elevation_m", "slope_deg", "grid_capacity_available_mw", "flood_zone", "intersects_natura2000"];

const t0 = Date.now();
const { values, stats } = await getLocatanData(points, fields, { onProgress: (p) => console.log(`  [progreso] ${p.message}`) });
console.log(`\n${Date.now() - t0} ms`, stats);
for (const p of points) {
  const v = values.get(p.id)!;
  console.log(`${p.id.padEnd(22)} ${Object.entries(v).map(([k, fv]) => `${k}=${fv.status === "ok" ? fv.value : fv.status}`).join("  ")}`);
}
