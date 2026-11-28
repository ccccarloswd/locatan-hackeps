/**
 * Colores del top 3 (validados entre sí y frente al gradiente azul: contraste, daltonismo y visión normal):
 * 1.º amarillo dorado, 2.º magenta, 3.º verde. El resto del top, gris neutro.
 */
export const TOP3_COLORS: [number, number, number][] = [
  [201, 133, 0], // #c98500
  [213, 81, 129], // #d55181
  [12, 163, 12], // #0ca30c
];
export const REST_COLOR: [number, number, number] = [148, 163, 184];
export const pillarRgb = (rank: number | null) => (rank && rank <= 3 ? TOP3_COLORS[rank - 1] : REST_COLOR);
export const rgbCss = (c: [number, number, number]) => `rgb(${c.join(",")})`;
