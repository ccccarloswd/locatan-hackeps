/**
 * Precalcula los datos de Locatan para TODA Cataluña (H3 res 7, ~5 km² por celda) con los
 * campos de PRECOMPUTED_FIELDS. Solo usa Fetch (GRATIS). Se guarda en la caché
 * (.cache/locatan), así que se puede interrumpir y relanzar: continúa donde se quedó.
 *
 * Uso: npm run precompute            (descarga)
 *      npm run precompute -- --grid  (solo genera la cuadrícula y dice cuántas celdas hay)
 */
import { polygonToCells, cellToLatLng } from "h3-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { getLocatanData } from "../src/lib/locatan/client.ts";
import { PRECOMPUTED_FIELDS } from "../src/lib/locatan/fields.ts";

const RES = 7;
const CHUNK = 200; // puntos por tanda (la caché se guarda tras cada lote de 25)

// Contorno APROXIMADO de Cataluña [lat, lng]. Las celdas que caen fuera (Aragón, Francia, mar)
// se detectan después porque Locatan devuelve municipality = out_of_coverage o land_cover = water.
const CATALONIA: [number, number][] = [
  [42.86, 0.66], [42.80, 0.95], [42.68, 1.15], [42.60, 1.40], [42.45, 1.45], [42.43, 1.75],
  [42.50, 2.00], [42.42, 2.25], [42.45, 2.60], [42.45, 3.20], [42.32, 3.33], [42.10, 3.25],
  [41.85, 3.22], [41.65, 2.85], [41.45, 2.35], [41.30, 2.10], [41.20, 1.70], [41.10, 1.30],
  [40.95, 1.00], [40.72, 0.95], [40.55, 0.62], [40.52, 0.45], [40.60, 0.25], [40.80, 0.20],
  [41.10, 0.25], [41.30, 0.33], [41.55, 0.33], [41.80, 0.40], [42.05, 0.55], [42.30, 0.65],
  [42.55, 0.68], [42.70, 0.60],
];

const cells = polygonToCells(CATALONIA, RES);
const points = cells.map((h3) => {
  const [lat, lng] = cellToLatLng(h3);
  return { id: h3, lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
});
mkdirSync("data/catalonia", { recursive: true });
writeFileSync("data/catalonia/grid.json", JSON.stringify({ h3Res: RES, polygon: CATALONIA, points }));
console.log(`Cuadrícula: ${points.length} celdas H3 res ${RES} · ${PRECOMPUTED_FIELDS.length} campos`);
if (process.argv.includes("--grid")) process.exit(0);

const t0 = Date.now();
let failed = 0;
for (let i = 0; i < points.length; i += CHUNK) {
  const chunk = points.slice(i, i + CHUNK);
  const { stats } = await getLocatanData(chunk, [...PRECOMPUTED_FIELDS], { concurrency: 3 });
  failed += stats.failedFields;
  const done = Math.min(i + CHUNK, points.length);
  const min = (Date.now() - t0) / 60000;
  const eta = stats.requested ? (min / done) * (points.length - done) : 0;
  console.log(`[${new Date().toLocaleTimeString()}] ${done}/${points.length} celdas · ${stats.fromCache} ya en caché · ${min.toFixed(1)} min · quedan ~${eta.toFixed(0)} min · campos failed: ${failed}`);
}
console.log("Descarga completa");
