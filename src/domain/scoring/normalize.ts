export type Direction = "higher_better" | "lower_better";

/**
 * Normaliza los valores de UN criterio por percentil, entre los sitios candidatos.
 *
 * - Devuelve un número entre 0 y 1 por sitio, donde 1 = el mejor y 0 = el peor,
 *   ya con la dirección aplicada (para "lower_better" el valor más bajo saca 1).
 * - Es independiente de la magnitud y la unidad: solo importa la posición relativa.
 * - Valor = fracción de las OTRAS zonas (con valor distinto) que son peores:
 *     valor = nº de zonas peores / (nº de zonas − nº de zonas con el mismo valor)
 *   Así el peor valor saca 0 y el mejor 1 aunque haya muchos empatados
 *   (p. ej. muchas celdas con 0 MW de capacidad de red -> todas 0).
 *   Frase para la interfaz: "mejor que el X % de las zonas analizadas".
 * - Datos que faltan (null): devuelven null. El tratamiento (valor neutro, confianza)
 *   se decide en el paso de puntuación, no aquí.
 * - Si hay un solo valor, o todos son iguales, no hay nada que comparar: 0,5.
 *
 * Ejemplo: [10, 20, 30] con "higher_better" -> [0, 0.5, 1]
 */
export function normalizeByPercentile(values: (number | null)[], direction: Direction): (number | null)[] {
  const present = values.filter((v): v is number => v !== null && Number.isFinite(v));
  const n = present.length;
  if (n === 0) return values.map(() => null);

  // Para "lower_better" invertimos el signo: así "peor" siempre significa "menor".
  const sign = direction === "higher_better" ? 1 : -1;
  const sorted = present.map((v) => v * sign).sort((a, b) => a - b);

  // Para cada valor distinto: cuántas zonas son peores (menores) y cuántas empatan
  const stats = new Map<number, { worse: number; equal: number }>();
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && sorted[j + 1] === sorted[i]) j++;
    stats.set(sorted[i], { worse: i, equal: j - i + 1 });
    i = j + 1;
  }

  return values.map((v) => {
    if (v === null || !Number.isFinite(v)) return null;
    const { worse, equal } = stats.get(v * sign)!;
    const others = n - equal;
    return others === 0 ? 0.5 : worse / others;
  });
}
