/**
 * CONTORNOS DE COMARCA para el mapa.
 *
 * El mapa base no trae comarcas y Locatan no da su geometría, pero cada una de nuestras zonas (celda H3)
 * sabe a qué comarca pertenece: se unen las celdas de cada comarca, se toma el contorno exterior y se
 * suaviza (Chaikin) para que no se vea el dentado de los hexágonos.
 *
 * Devuelve un GeoJSON con líneas (contornos) y puntos (nombre de la comarca en su centro).
 */
import { cellsToMultiPolygon, gridDisk } from "h3-js";
import { readFileSync } from "node:fs";
import { getCatalonia, GRID_FILE } from "../lib/locatan/dataset";

type Position = [number, number];
export type ComarquesGeoJSON = {
  type: "FeatureCollection";
  features: (
    | { type: "Feature"; properties: { kind: "outline"; name: string }; geometry: { type: "MultiLineString"; coordinates: Position[][] } }
    | { type: "Feature"; properties: { kind: "label"; name: string }; geometry: { type: "Point"; coordinates: Position } }
  )[];
};

/** Suaviza una línea cerrada cortando las esquinas (algoritmo de Chaikin). */
export function chaikin(ring: Position[], iterations = 2): Position[] {
  let pts = ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1] ? ring.slice(0, -1) : ring;
  for (let it = 0; it < iterations; it++) {
    const out: Position[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      out.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1], [0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
    }
    pts = out;
  }
  const r = (n: number) => Math.round(n * 1e4) / 1e4; // ~10 m: suficiente y mucho más ligero
  return [...pts, pts[0]].map(([x, y]) => [r(x), r(y)] as Position);
}

const MIN_CELLS = 8; // trozos sueltos más pequeños no se dibujan

let cache: { key: string; data: ComarquesGeoJSON } | null = null;

export function getComarques(): ComarquesGeoJSON {
  const { zones, loadedAt } = getCatalonia();
  if (cache?.key === loadedAt) return cache.data;

  // Celda -> comarca de las zonas con datos
  const comarcaOf = new Map<string, string>();
  for (const z of zones) if (z.comarca) comarcaOf.set(z.id, z.comarca);

  // Rellenar las celdas aún sin descargar con la comarca más votada entre sus vecinas (2 anillos), para que
  // el contorno sea una línea limpia y no un montón de trozos. Nunca las que sabemos que están fuera de Cataluña.
  const { outsideIds } = getCatalonia();
  const outside = new Set(outsideIds);
  const grid = JSON.parse(readFileSync(GRID_FILE, "utf-8")) as { points: { id: string }[] };
  // Crecimiento por anillos: en cada pasada, las celdas pendientes toman la comarca más votada entre sus
  // 6 vecinas. Así las franjas sin descargar se reparten por cercanía y no quedan "fiordos" en los contornos.
  for (let pass = 0; pass < 12; pass++) {
    const fills: [string, string][] = [];
    for (const { id } of grid.points) {
      if (comarcaOf.has(id) || outside.has(id)) continue;
      const counts = new Map<string, number>();
      for (const n of gridDisk(id, 1)) {
        const c = comarcaOf.get(n);
        if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
      }
      const best = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0];
      if (best) fills.push([id, best[0]]);
    }
    if (!fills.length) break;
    for (const [id, c] of fills) comarcaOf.set(id, c);
  }

  const byComarca = new Map<string, string[]>();
  for (const [id, c] of comarcaOf) byComarca.set(c, [...(byComarca.get(c) ?? []), id]);
  const zoneById = new Map(zones.map((z) => [z.id, z]));

  const features: ComarquesGeoJSON["features"] = [];
  for (const [name, ids] of byComarca) {
    // cellsToMultiPolygon(..., true) -> [polígono][anillo][punto] en [lng, lat]
    const polygons = cellsToMultiPolygon(ids, true) as Position[][][];
    const list = ids.map((id) => zoneById.get(id)).filter((z): z is NonNullable<typeof z> => !!z);
    const outlines = polygons.filter((poly) => poly[0].length >= MIN_CELLS * 3).map((poly) => chaikin(poly[0]));
    if (outlines.length) features.push({ type: "Feature", properties: { kind: "outline", name }, geometry: { type: "MultiLineString", coordinates: outlines } });
    const lng = list.reduce((a, z) => a + z.lng, 0) / list.length;
    const lat = list.reduce((a, z) => a + z.lat, 0) / list.length;
    features.push({ type: "Feature", properties: { kind: "label", name }, geometry: { type: "Point", coordinates: [lng, lat] } });
  }
  cache = { key: loadedAt, data: { type: "FeatureCollection", features } };
  return cache.data;
}
