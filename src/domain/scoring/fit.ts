/**
 * MODO INVERSO (determinista):
 *  - zoneProfile: en qué destaca un lugar frente al resto de Cataluña (percentil de cada dato).
 *  - businessFit: lo bueno que es el lugar para un negocio (sus métricas e importancias) comparado con
 *    TODAS las zonas de Cataluña: mismo percentil que el ranking normal.
 */
import type { FieldValue, Importance } from "../criteria/types";
import { interpretAbsent } from "./absent";
import { normalizeByPercentile, type Direction } from "./normalize";
import type { BaseSite } from "./score";

const IMPORTANCE_W: Record<Importance, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function numeric(fv: FieldValue | undefined, field: string): number | null {
  const v = interpretAbsent(field, fv);
  return v?.status === "ok" && typeof v.value === "number" && Number.isFinite(v.value) ? v.value : null;
}

export type ProfileItem = { field: string; mean: number; percentile: number; higherPct: number; mid: number; unit: string | null };

/** Media del lugar en cada campo numérico y % de zonas de Cataluña con un valor menor. Ordenado por lo distintivo. */
export function zoneProfile(place: BaseSite[], all: BaseSite[], fields: string[]): ProfileItem[] {
  return fields
    .flatMap((f) => {
      const mine = place.map((z) => numeric(z.values[f], f)).filter((x): x is number => x !== null);
      const every = all.map((z) => numeric(z.values[f], f)).filter((x): x is number => x !== null);
      if (!mine.length || every.length < all.length * 0.5) return [];
      const mean = mine.reduce((a, b) => a + b, 0) / mine.length;
      const lower = every.filter((x) => x < mean).length, equal = every.filter((x) => x === mean).length;
      const unit = place.map((z) => z.values[f]?.unit).find(Boolean) ?? null;
      const n = every.length;
      // percentile = % de zonas con un valor ESTRICTAMENTE menor; higherPct = estrictamente mayor (los empates no cuentan)
      return [{ field: f, mean, percentile: Math.round((lower / n) * 100), higherPct: Math.round(((n - lower - equal) / n) * 100), mid: ((lower + equal / 2) / n) * 100, unit }];
    })
    .sort((a, b) => Math.abs(b.mid - 50) - Math.abs(a.mid - 50));
}

export type FitMetric = { field: string; direction: Direction; importance: Importance };
export type FitResult = { fitPct: number; rank: number; of: number; bestZoneId: string; perMetric: Map<string, number | null> };

export function businessFit(placeIds: Set<string>, all: BaseSite[], metrics: FitMetric[]): FitResult {
  const norm = metrics.map((m) => normalizeByPercentile(all.map((z) => numeric(z.values[m.field], m.field)), m.direction));
  const wsum = metrics.reduce((a, m) => a + IMPORTANCE_W[m.importance], 0);
  const scores = all.map((_, i) => metrics.reduce((a, m, k) => a + IMPORTANCE_W[m.importance] * (norm[k][i] ?? 0.5), 0) / wsum);
  let best = -1;
  all.forEach((z, i) => { if (placeIds.has(z.id) && (best < 0 || scores[i] > scores[best])) best = i; });
  const s = scores[best];
  const lower = scores.filter((x) => x < s).length;
  return {
    fitPct: Math.round((lower / all.length) * 100),
    rank: scores.filter((x) => x > s).length + 1,
    of: all.length,
    bestZoneId: all[best].id,
    perMetric: new Map(metrics.map((m, k) => [m.field, norm[k][best] === null ? null : Math.round(norm[k][best]! * 100)])),
  };
}
