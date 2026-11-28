/**
 * AHORRO ESTIMADO (determinista). La IA solo decide qué % del coste operativo anual depende de cada
 * métrica; aquí se calcula cuánto mejor es cada sitio del top frente al "estándar" (media de los
 * puestos 5-30 del ranking con separación mínima) y se traduce a ahorro:
 *
 *   mejora   = (estándar - valor) / max(|estándar|, |valor|)   (al revés si "más es mejor"), tope ±50 %
 *   ahorro_m = costSharePct × mejora
 *   total    = Σ ahorro_m        (se puede restar si el sitio es peor en alguna métrica)
 */
import type { Savings, SavingsMetric, Site, SiteSavings } from "../criteria/types";
import { interpretAbsent } from "./absent";

export const BASELINE_FROM = 5;
export const BASELINE_TO = 30;
export const SAVINGS_TOP = 3;
/** Por debajo de este ahorro total (%) no se enseña. */
export const MIN_SAVINGS_PCT = 2;
const MAX_IMPROVEMENT = 0.5;

export function numericValue(site: Site, field: string): number | null {
  const fv = interpretAbsent(field, site.values[field]);
  return fv?.status === "ok" && typeof fv.value === "number" && Number.isFinite(fv.value) ? fv.value : null;
}

/** Sitios del estándar (puestos 5-30) y media de una métrica en ellos (null si < 5 con dato). */
export function baselineSites(ranked: Site[]): Site[] {
  return ranked.filter((s) => s.rank !== null && s.rank >= BASELINE_FROM && s.rank <= BASELINE_TO);
}
export function baselineMean(baseline: Site[], field: string): number | null {
  const v = baseline.map((s) => numericValue(s, field)).filter((x): x is number => x !== null);
  return v.length >= 5 ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export function improvement(value: number, baseline: number, direction: SavingsMetric["direction"]): number {
  const den = Math.max(Math.abs(baseline), Math.abs(value));
  if (den === 0) return 0;
  const raw = (direction === "lower_better" ? baseline - value : value - baseline) / den;
  return Math.max(-MAX_IMPROVEMENT, Math.min(MAX_IMPROVEMENT, raw));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeSavings(ranked: Site[], metrics: SavingsMetric[], minPct = MIN_SAVINGS_PCT): Savings {
  const top = ranked.filter((s) => s.rank !== null && s.rank <= SAVINGS_TOP).sort((a, b) => a.rank! - b.rank!);
  const sites: SiteSavings[] = top.map((s) => {
    const byMetric = metrics.flatMap((m) => {
      const value = numericValue(s, m.field);
      if (value === null) return [];
      const imp = improvement(value, m.baseline, m.direction);
      return [{ field: m.field, label: m.label, value, improvementPct: round1(imp * 100), savingPct: round1(m.costSharePct * imp) }];
    });
    const totalPct = round1(byMetric.reduce((a, b) => a + b.savingPct, 0));
    return { siteId: s.id, rank: s.rank!, totalPct, byMetric: byMetric.sort((a, b) => b.savingPct - a.savingPct) };
  });
  return {
    baselineFrom: BASELINE_FROM, baselineTo: BASELINE_TO, baselineCount: baselineSites(ranked).length,
    metrics, minPct, sites: sites.filter((x) => x.totalPct >= minPct),
  };
}
