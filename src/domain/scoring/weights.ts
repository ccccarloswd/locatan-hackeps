import type { Criterion, CriterionGroup, Importance } from "../criteria/types";

export const IMPORTANCE_POINTS: Record<Importance, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/** Grupo implícito para métricas sin grupo (o grupo desconocido). */
export const DEFAULT_GROUP_ID = "_other";

/** Grupo al que pertenece una métrica (el implícito si no tiene o no existe). */
export function resolveGroupId(c: Criterion, groups: CriterionGroup[]): string {
  return c.group && groups.some((g) => g.id === c.group) ? c.group : DEFAULT_GROUP_ID;
}

/**
 * Calcula el peso efectivo de cada métrica (criterio `soft`) en dos niveles:
 *
 *   peso(métrica) = peso(grupo) × peso(métrica dentro del grupo)
 *
 * - peso(grupo)            = puntos(importancia del grupo) / suma de puntos de los grupos con métricas
 * - peso(métrica en grupo) = puntos(importancia de la métrica) / suma de puntos de su grupo
 *
 * Así una métrica no pesa más por estar en un grupo con pocas métricas, ni un grupo pesa más
 * por tener muchas: lo deciden solo las importancias.
 *
 * Compatibilidad con los mocks actuales: si ninguna métrica tiene `importance` ni `group`,
 * se usan los `weight` existentes, reescalados para que sumen 1.
 *
 * Devuelve un Map criterionId -> peso (los pesos de las métricas soft suman 1).
 */
export function computeWeights(criteria: Criterion[], groups: CriterionGroup[] = []): Map<string, number> {
  const soft = criteria.filter((c) => c.kind === "soft");
  const result = new Map<string, number>();
  if (soft.length === 0) return result;

  const usesHierarchy = soft.some((c) => c.importance !== undefined || c.group !== undefined);

  // --- Modo legado: pesos decimales escritos a mano ---
  if (!usesHierarchy) {
    const total = soft.reduce((s, c) => s + (c.weight ?? 0), 0);
    for (const c of soft) result.set(c.id, total > 0 ? (c.weight ?? 0) / total : 1 / soft.length);
    return result;
  }

  // --- Modo jerárquico: grupos y métricas por importancia ---
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const metricPoints = (c: Criterion) => IMPORTANCE_POINTS[c.importance ?? "medium"];

  // Agrupar las métricas (las que no tienen grupo, o lo tienen desconocido, van al implícito)
  const members = new Map<string, Criterion[]>();
  for (const c of soft) {
    const gid = resolveGroupId(c, groups);
    members.set(gid, [...(members.get(gid) ?? []), c]);
  }

  // Puntos de cada grupo con al menos una métrica (el implícito cuenta como "medium")
  const groupPoints = new Map<string, number>();
  for (const gid of members.keys()) {
    const g = groupById.get(gid);
    groupPoints.set(gid, IMPORTANCE_POINTS[g?.importance ?? "medium"]);
  }
  const totalGroupPoints = [...groupPoints.values()].reduce((s, p) => s + p, 0);

  for (const [gid, list] of members) {
    const groupWeight = groupPoints.get(gid)! / totalGroupPoints;
    const totalMetricPoints = list.reduce((s, c) => s + metricPoints(c), 0);
    for (const c of list) result.set(c.id, groupWeight * (metricPoints(c) / totalMetricPoints));
  }
  return result;
}
