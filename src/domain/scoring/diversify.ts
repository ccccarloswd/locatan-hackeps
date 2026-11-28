import type { Site } from "../criteria/types";

/** Distancia en km entre dos puntos (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Elige los mejores sitios SEPARADOS entre sí: recorre el ranking y descarta los que estén a menos de
 * `minKm` de uno ya elegido. Los elegidos se renumeran 1..n (rank). No modifica los originales.
 */
export function pickSpreadTop(ranked: Site[], n: number, minKm = 10): Site[] {
  const picked: Site[] = [];
  for (const s of [...ranked].sort((a, b) => a.rank! - b.rank!)) {
    if (s.rank === null) continue;
    if (picked.some((p) => distanceKm(p, s) < minKm)) continue;
    picked.push(s);
    if (picked.length === n) break;
  }
  return picked.map((s, i) => ({ ...s, rank: i + 1 }));
}
