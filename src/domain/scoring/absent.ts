import type { FieldValue } from "../criteria/types";

/**
 * Campos de Locatan donde `status: "absent"` SÍ tiene significado (según su `null_meaning`
 * en docs/locatan-fields.json). Para el resto, "absent" sigue siendo "dato desconocido".
 */
const ABSENT_MEANING: { match: (field: string) => boolean; value: number | string; note: string }[] = [
  {
    // "absent = no flooded cell in any of the three river scenarios here"
    match: (f) => f === "flood_zone",
    value: "none",
    note: "Sin zona inundable cartografiada (no prueba que sea imposible inundarse)",
  },
  {
    // "absent = the point's own cell is dry"
    match: (f) => /^flood_depth_.*_m$/.test(f),
    value: 0,
    note: "Celda seca en el mapa de inundación (no prueba que sea imposible inundarse)",
  },
  {
    // "absent: the nearest coastline is more than 100 km away"
    match: (f) => f === "coast_distance_m",
    value: 100_000,
    note: "Costa a más de 100 km (se cuenta como 100 km)",
  },
  {
    // "absent = no register establishment within 10 km"
    match: (f) => f === "distance_to_nearest_seveso_m",
    value: 10_000,
    note: "Ninguna industria Seveso en 10 km (se cuenta como 10 km)",
  },
];

/** Si el campo tiene un "absent" con significado, lo convierte en un valor "ok" con nota. */
export function interpretAbsent(field: string, fv: FieldValue | undefined): FieldValue | undefined {
  if (!fv || fv.status !== "absent") return fv;
  const rule = ABSENT_MEANING.find((r) => r.match(field));
  if (!rule) return fv;
  return { ...fv, status: "ok", value: rule.value, note: rule.note };
}

/** Aplica interpretAbsent a todos los valores de un sitio (sin modificar el original). */
export function interpretAbsentValues(values: Record<string, FieldValue>): Record<string, FieldValue> {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, interpretAbsent(k, v)!]));
}
