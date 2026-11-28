/**
 * Colores del top 3: oro, plata y bronce (convención internacional de medallas). El resto del top, gris
 * neutro más oscuro para no confundirse con la plata. Refuerzo no cromático: número y tamaño.
 */
export const TOP3_COLORS: [number, number, number][] = [
  [212, 175, 55], // oro #D4AF37
  [192, 192, 192], // plata #C0C0C0
  [205, 127, 50], // bronce #CD7F32
];
export const REST_COLOR: [number, number, number] = [100, 116, 139];
export const pillarRgb = (rank: number | null) => (rank && rank <= 3 ? TOP3_COLORS[rank - 1] : REST_COLOR);
export const rgbCss = (c: [number, number, number]) => `rgb(${c.join(",")})`;
