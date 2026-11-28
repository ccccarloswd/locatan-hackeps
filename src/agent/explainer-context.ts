/**
 * DATOS DE CADA SITIO PARA EL AGENTE EXPLICADOR.
 *
 * La IA no ve los datos crudos: le pasamos, ya calculado, lo que más SUMA y lo que más RESTA
 * a cada sitio (con valor real, unidad, fuente y año), sus notas por criterio, avisos y datos
 * que faltan. Solo puede explicar y citar esto.
 */
import { groupLabel } from "../domain/criteria/groups";
import type { Criterion, CriterionGroup, FieldValue, Site } from "../domain/criteria/types";
import { computeWeights } from "../domain/scoring/weights";

export type FactItem = {
  field: string;
  label: string;
  value: string; // ya formateado para leer ("2,3 km", "24,8 MW", "cropland")
  raw: number | string | boolean | null;
  unit: string | null;
  source: string | null;
  vintage: string | null;
  note?: string; // si el valor es interpretado (p. ej. "Ninguna industria Seveso en 10 km")
  betterThanPct: number | null; // "mejor que el X % de las zonas analizadas"
  weightPct: number; // peso de la métrica en la nota total (%)
};

export type SiteBrief = {
  id: string;
  rank: number;
  municipality: string | null;
  comarca: string | null;
  score: number;
  confidencePct: number;
  groupScores: { id: string; label: string; score: number }[];
  strengths: FactItem[]; // lo que más suma
  weaknesses: FactItem[]; // lo que más resta
  warnings: string[];
  missing: string[]; // métricas sin dato
};

/** Número con coma decimal y sin decimales inútiles. */
export function formatNumber(n: number): string {
  // Valores pequeños pero no nulos (p. ej. 0,004 m de inundación): no redondear a 0
  if (n !== 0 && Math.abs(n) < 0.1) return n.toLocaleString("es-ES", { maximumSignificantDigits: 1 });
  const r = Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  return r.toLocaleString("es-ES", { maximumFractionDigits: 1 });
}

/** Unidades de Locatan (en inglés) -> como se leen en español. */
const UNITS_ES: Record<string, string> = {
  "EUR/m2/month": "€/m²/mes",
  "EUR/m2": "€/m²",
  "EUR/month": "€/mes",
  EUR: "€",
  "people/km2": "hab/km²",
  people: "personas",
  permille: "‰",
  years: "años",
  deg: "°",
  "MJ/m2/year": "MJ/m²/año",
  "mm/year": "mm/año",
  "L/person/day": "L/persona/día",
};
export const unitEs = (unit: string | null) => (unit ? (UNITS_ES[unit] ?? unit) : "");

export function formatValue(fv: FieldValue): string {
  if (typeof fv.value !== "number") return String(fv.value);
  if (fv.unit === "m" && fv.value >= 1000) return `${formatNumber(fv.value / 1000)} km`;
  const u = unitEs(fv.unit);
  return `${formatNumber(fv.value)}${u ? (u === "°" || u === "‰" ? "" : " ") + u : ""}`;
}

const MAX_STRENGTHS = 4;
const MAX_WEAKNESSES = 3;

export function buildSiteBrief(site: Site, criteria: Criterion[], groups: CriterionGroup[] = []): SiteBrief {
  const weights = computeWeights(criteria, groups);
  const byId = new Map(criteria.map((c) => [c.id, c]));

  const items = site.breakdown
    .filter((b) => b.normalized !== null)
    .map((b) => {
      const c = byId.get(b.criterionId)!;
      const w = weights.get(c.id) ?? 0;
      const fv = site.values[c.field];
      const fact: FactItem = {
        field: c.field,
        label: c.label,
        value: fv ? formatValue(fv) : "?",
        raw: fv?.value ?? null,
        unit: fv?.unit ?? null,
        source: fv?.source ?? null,
        vintage: fv?.vintage ?? null,
        ...(fv?.note ? { note: fv.note } : {}),
        betterThanPct: Math.round(b.normalized! * 100),
        weightPct: Math.round(w * 1000) / 10,
      };
      return { fact, impact: w * (b.normalized! - 0.5) }; // >0 suma, <0 resta (respecto a una zona media)
    });

  const strengths = items.filter((x) => x.impact > 0).sort((a, b) => b.impact - a.impact).slice(0, MAX_STRENGTHS).map((x) => x.fact);
  const weaknesses = items.filter((x) => x.impact < 0).sort((a, b) => a.impact - b.impact).slice(0, MAX_WEAKNESSES).map((x) => x.fact);

  return {
    id: site.id,
    rank: site.rank ?? 0,
    municipality: site.municipality,
    comarca: site.comarca,
    score: site.score,
    confidencePct: Math.round(site.confidence * 100),
    groupScores: Object.entries(site.groupScores ?? {}).map(([id, score]) => ({ id, label: groupLabel(id), score })),
    strengths,
    weaknesses,
    warnings: (site.warnings ?? []).map((w) => w.message),
    missing: site.breakdown.filter((b) => b.normalized === null).map((b) => byId.get(b.criterionId)?.label ?? b.criterionId),
  };
}

/** Texto compacto de un sitio para el prompt. */
export function formatSiteBrief(b: SiteBrief): string {
  const fact = (f: FactItem) =>
    `  - [${f.field}] ${f.label}: ${f.value}${f.note ? ` (${f.note})` : ""} · mejor que el ${f.betterThanPct}% de las zonas · pesa ${f.weightPct}% · fuente: ${f.source ?? "?"}${f.vintage ? ` (${f.vintage})` : ""}`;
  return [
    `### Sitio ${b.id} — #${b.rank} ${b.municipality} (${b.comarca}) · ${b.score} puntos · confianza ${b.confidencePct}%`,
    `Notas por criterio: ${b.groupScores.map((g) => `${g.label} ${g.score}`).join(", ")}`,
    `Lo que más SUMA:\n${b.strengths.map(fact).join("\n") || "  (nada destacable)"}`,
    `Lo que más RESTA:\n${b.weaknesses.map(fact).join("\n") || "  (nada destacable)"}`,
    `Avisos: ${b.warnings.join(" | ") || "ninguno"}`,
    `Sin dato: ${b.missing.join(", ") || "ninguno"}`,
  ].join("\n");
}
