/**
 * Descarga datos REALES de Locatan (POST /v1/fetch/batch, GRATIS) sobre cuadrículas H3
 * de varias zonas de Cataluña, para construir los datos de prueba.
 * Uso: npm run sample:fetch   -> data/sample/locatan-raw.json
 */
import { polygonToCells, cellToLatLng } from "h3-js";
import { writeFileSync, mkdirSync } from "node:fs";

const API = process.env.LOCATAN_API ?? "https://www.locatan.com";
const KEY = process.env.LOCATAN_API_KEY;
if (!KEY) throw new Error("Falta LOCATAN_API_KEY");

const RES = 7; // ~5 km² por celda

// Zonas [lat, lng]. Lleida: rural/agro. Camp de Tarragona: industrial/costa/urbano.
const ZONES: { id: string; name: string; polygon: [number, number][]; maxCells: number }[] = [
  {
    id: "lleida",
    name: "Segrià, Noguera, Pla d'Urgell, Garrigues",
    polygon: [[41.85, 0.45], [41.85, 1.0], [41.5, 1.0], [41.5, 0.45]],
    maxCells: 200,
  },
  {
    id: "tarragona",
    name: "Camp de Tarragona",
    polygon: [[41.25, 0.95], [41.25, 1.35], [41.05, 1.35], [41.05, 0.95]],
    maxCells: 100,
  },
];

// Campos útiles para muchos tipos de negocio
export const FIELDS = [
  // situación
  "municipality", "comarca",
  // terreno y suelo
  "elevation_m", "slope_deg", "land_cover_class", "land_use_class", "tree_cover_pct", "water_distance_m",
  // riesgos
  "flood_depth_100y_jrc_m", "flood_zone", "wildfire_risk_class", "seismic_pga_eshm20_g", "intersects_natura2000",
  "distance_to_nearest_seveso_m",
  // energía
  "grid_capacity_available_mw", "grid_capacity_substation_name", "nearest_substation_distance_m", "nearest_hv_line_distance_m",
  // clima
  "solar_mj_m2_year", "rainfall_mm_year", "temp_avg_c",
  // mercado
  "sale_price_mean_eur_m2", "rent_est_eur_m2_month", "land_value_eur_m2",
  // personas
  "population", "population_density_km2", "unemployment_rate_pct", "mean_age_years", "gross_income_per_household_eur",
  // conectividad
  "nearest_major_road_distance_m", "nearest_major_road_name", "nearest_rail_line_distance_m",
  "nearest_airport_distance_m", "nearest_port_distance_m",
  // servicios
  "nearest_school_distance_m", "nearest_pharmacy_distance_m", "nearest_grocery_store_distance_m", "poi_count_1km",
  // seguridad
  "crime_rate_permille",
];

type Loc = { zone: string; h3: string; lat: number; lng: number };
const locations: Loc[] = [];
for (const z of ZONES) {
  const all = polygonToCells(z.polygon, RES);
  const step = Math.max(1, Math.ceil(all.length / z.maxCells));
  const cells = all.filter((_, i) => i % step === 0).slice(0, z.maxCells);
  console.log(`${z.id}: ${all.length} celdas en la zona, muestreo ${cells.length}`);
  for (const h3 of cells) {
    const [lat, lng] = cellToLatLng(h3);
    locations.push({ zone: z.id, h3, lat: +lat.toFixed(5), lng: +lng.toFixed(5) });
  }
}

const results: unknown[] = [];
for (let i = 0; i < locations.length; i += 25) {
  const chunk = locations.slice(i, i + 25);
  const t0 = Date.now();
  const res = await fetch(`${API}/v1/fetch/batch`, {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: FIELDS, locations: chunk.map(({ lat, lng }) => ({ lat, lng })) }),
  });
  const data: any = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(data));
  for (const r of data.results) results.push({ ...chunk[r.index], ok: r.ok, error: r.error, result: r.result });
  console.log(`  lote ${i / 25 + 1}/${Math.ceil(locations.length / 25)}: ${Date.now() - t0} ms`);
}

mkdirSync("data/sample", { recursive: true });
writeFileSync(
  "data/sample/locatan-raw.json",
  JSON.stringify({ fetched_at: new Date().toISOString(), h3_res: RES, zones: ZONES, fields: FIELDS, results }, null, 1),
);
console.log(`Guardado data/sample/locatan-raw.json (${results.length} puntos)`);
