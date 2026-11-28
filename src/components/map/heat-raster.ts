/**
 * GRADIENTE CONTINUO del mapa de calor.
 *
 * Genera una imagen (canvas) que cubre la región: cada píxel es la MEDIA PONDERADA (núcleo gaussiano)
 * de los percentiles de las zonas válidas cercanas. Resultado: un degradado limpio, sin cuadrícula,
 * que se desvanece suavemente donde no hay zonas válidas (descartadas o sin datos).
 */
import type { MapCell } from "@/domain/criteria/types";

export type HeatRaster = { canvas: HTMLCanvasElement; bounds: [number, number, number, number] };

const KM_PER_DEG_LAT = 111.32;

/**
 * Rampa SECUENCIAL de una sola tonalidad (azul, pasos 100-700 de la paleta validada): la aptitud es una
 * magnitud, así que más apto = más contraste con el fondo. Evita rojo-verde (no apto para daltónicos).
 * En tema oscuro: peor = azul oscuro (se funde con el fondo), mejor = azul muy claro.
 */
const BLUE: [number, number, number][] = [
  "#0d366b", "#184f95", "#256abf", "#3987e5", "#6da7ec", "#9ec5f4", "#cde2fb",
].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]);

export function rampColor(t: number, light = false): [number, number, number] {
  const ramp = light ? [...BLUE].reverse() : BLUE;
  const x = Math.max(0, Math.min(1, t)) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(x));
  const f = x - i;
  return [0, 1, 2].map((k) => Math.round(ramp[i][k] + (ramp[i + 1][k] - ramp[i][k]) * f)) as [number, number, number];
}

/** CSS del degradado para la leyenda. */
export const rampCss = (light = false) => `linear-gradient(90deg, ${(light ? [...BLUE].reverse() : BLUE).map((c) => `rgb(${c.join(",")})`).join(", ")})`;

export function buildHeatRaster(
  cells: MapCell[],
  opts: { sigmaKm?: number; pixelKm?: number; maxAlpha?: number; light?: boolean } = {},
): HeatRaster | null {
  const pts = cells.filter((c) => !c.excluded && c.percentile !== null);
  if (pts.length === 0) return null;
  const sigma = opts.sigmaKm ?? 2.6; // suavizado
  const cutoff = sigma * 2.8; // más allá no influye
  const pixelKm = opts.pixelKm ?? 0.35; // resolución de la imagen
  const maxAlpha = opts.maxAlpha ?? 255;

  // Extensión con margen
  const lat0 = pts.reduce((a, c) => a + c.lat, 0) / pts.length;
  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);
  const marginLat = cutoff / KM_PER_DEG_LAT;
  const marginLng = cutoff / kmPerDegLng;
  const minLat = Math.min(...pts.map((c) => c.lat)) - marginLat;
  const maxLat = Math.max(...pts.map((c) => c.lat)) + marginLat;
  const minLng = Math.min(...pts.map((c) => c.lng)) - marginLng;
  const maxLng = Math.max(...pts.map((c) => c.lng)) + marginLng;
  const width = Math.min(1400, Math.ceil(((maxLng - minLng) * kmPerDegLng) / pixelKm));
  const height = Math.min(1400, Math.ceil(((maxLat - minLat) * KM_PER_DEG_LAT) / pixelKm));

  // Rejilla de búsqueda (celdas del tamaño del corte) para no recorrer todos los puntos en cada píxel
  const bins = new Map<string, MapCell[]>();
  const binOf = (lat: number, lng: number) => `${Math.floor(((lat - minLat) * KM_PER_DEG_LAT) / cutoff)},${Math.floor(((lng - minLng) * kmPerDegLng) / cutoff)}`;
  for (const p of pts) {
    const k = binOf(p.lat, p.lng);
    bins.set(k, [...(bins.get(k) ?? []), p]);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(width, height);
  const twoSigma2 = 2 * sigma * sigma;
  // Peso de un punto a distancia típica entre zonas (~2,4 km): referencia para la opacidad
  const fullWeight = Math.exp(-(1.2 * 1.2) / twoSigma2) * 2;

  for (let y = 0; y < height; y++) {
    const lat = maxLat - ((y + 0.5) / height) * (maxLat - minLat);
    const by = Math.floor(((lat - minLat) * KM_PER_DEG_LAT) / cutoff);
    for (let x = 0; x < width; x++) {
      const lng = minLng + ((x + 0.5) / width) * (maxLng - minLng);
      const bx = Math.floor(((lng - minLng) * kmPerDegLng) / cutoff);
      let wSum = 0;
      let vSum = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const list = bins.get(`${by + dy},${bx + dx}`);
          if (!list) continue;
          for (const p of list) {
            const ky = (p.lat - lat) * KM_PER_DEG_LAT;
            const kx = (p.lng - lng) * kmPerDegLng;
            const d2 = kx * kx + ky * ky;
            if (d2 > cutoff * cutoff) continue;
            const w = Math.exp(-d2 / twoSigma2);
            wSum += w;
            vSum += w * p.percentile!;
          }
        }
      if (wSum < 1e-4) continue;
      const [r, g, b] = rampColor(vSum / wSum, opts.light);
      const i = (y * width + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      // Opacidad UNIFORME donde hay zonas cerca (aspecto sólido) y borde corto y limpio donde se acaban
      img.data[i + 3] = Math.round(maxAlpha * smoothstep(0.12, 0.3, wSum / fullWeight));
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, bounds: [minLng, minLat, maxLng, maxLat] };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
