/**
 * CONTEXTO DEL CATÁLOGO para el agente intérprete.
 *
 * Le damos a la IA SOLO los campos precalculados, cada uno con su descripción (del catálogo
 * oficial de Locatan) y su distribución REAL en las zonas que tenemos, para que:
 *  - no se invente campos,
 *  - elija bien la dirección (más es mejor / menos es mejor),
 *  - ponga umbrales con sentido (no "pendiente < 0,1°" ni "> 100 MW" si el máximo es 25).
 */
import catalogJson from "../../docs/locatan-fields.json";
import type { FieldValue } from "../domain/criteria/types";
import { PRECOMPUTED_FIELDS } from "../lib/locatan/fields";

export type FieldInfo = {
  key: string;
  layer: string;
  type: string; // number | text | enum | bool
  unit: string | null;
  description: string;
};

export type NumericDistribution = {
  kind: "number";
  coverage: number; // 0..1, proporción de zonas con dato
  min: number;
  p10: number;
  median: number;
  p90: number;
  max: number;
};

export type CategoricalDistribution = {
  kind: "category";
  coverage: number;
  top: { value: string; share: number }[]; // categorías más frecuentes (share 0..1)
};

export type Distribution = NumericDistribution | CategoricalDistribution;

const MAX_DESCRIPTION = 220;

/** Ficha de cada campo precalculado, a partir del catálogo oficial de Locatan. */
export function getFieldInfos(): FieldInfo[] {
  const byKey = new Map((catalogJson as { fields: { key: string; layer?: string; type?: string; unit?: string | null; description?: string }[] }).fields.map((f) => [f.key, f]));
  return PRECOMPUTED_FIELDS.map((key) => {
    const f = byKey.get(key);
    const desc: string = f?.description ?? "";
    return {
      key,
      layer: f?.layer ?? "unknown",
      type: f?.type ?? "unknown",
      unit: f?.unit ?? null,
      description: desc.length > MAX_DESCRIPTION ? desc.slice(0, MAX_DESCRIPTION - 1).trimEnd() + "…" : desc,
    };
  });
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

/** Distribución de un campo sobre un conjunto de zonas. Solo cuenta los valores con status "ok". */
export function computeDistribution(values: (FieldValue | undefined)[]): Distribution | null {
  const ok = values.filter((v): v is FieldValue => !!v && v.status === "ok" && v.value !== null);
  if (values.length === 0 || ok.length === 0) return null;
  const coverage = ok.length / values.length;

  const nums = ok.map((v) => v.value).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (nums.length === ok.length) {
    const s = [...nums].sort((a, b) => a - b);
    return { kind: "number", coverage, min: s[0], p10: quantile(s, 0.1), median: quantile(s, 0.5), p90: quantile(s, 0.9), max: s[s.length - 1] };
  }

  const counts = new Map<string, number>();
  for (const v of ok) counts.set(String(v.value), (counts.get(String(v.value)) ?? 0) + 1);
  const top = [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([value, n]) => ({ value, share: n / ok.length }));
  return { kind: "category", coverage, top };
}

/** Distribución de todos los campos precalculados sobre las zonas dadas. */
export function computeDistributions(zones: Record<string, FieldValue>[]): Map<string, Distribution | null> {
  return new Map(PRECOMPUTED_FIELDS.map((key) => [key, computeDistribution(zones.map((z) => z[key]))]));
}

const fmt = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toString() : Number(n.toFixed(2)).toString());
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Una línea por campo, compacta, para el prompt. */
export function formatFieldLine(info: FieldInfo, dist: Distribution | null): string {
  const unit = info.unit ? `, ${info.unit}` : "";
  let data = "sin datos en la zona";
  if (dist?.kind === "number")
    data = `min ${fmt(dist.min)} · p10 ${fmt(dist.p10)} · mediana ${fmt(dist.median)} · p90 ${fmt(dist.p90)} · max ${fmt(dist.max)} · con dato ${pct(dist.coverage)}`;
  else if (dist?.kind === "category")
    data = `valores: ${dist.top.map((t) => `${t.value} ${pct(t.share)}`).join(", ")} · con dato ${pct(dist.coverage)}`;
  return `- ${info.key} [${info.layer}${unit}] ${info.description} | DATOS: ${data}`;
}

/** Bloque de texto con todos los campos, agrupados por capa, listo para el prompt. */
export function buildCatalogContext(zones: Record<string, FieldValue>[]): string {
  const dists = computeDistributions(zones);
  const infos = getFieldInfos();
  const layers = [...new Set(infos.map((i) => i.layer))];
  return layers
    .map((layer) => [`## ${layer}`, ...infos.filter((i) => i.layer === layer).map((i) => formatFieldLine(i, dists.get(i.key) ?? null))].join("\n"))
    .join("\n\n");
}

/** Comarcas que aparecen en los datos (para que la IA elija la región sin inventarse nombres). */
export function listComarques(zones: Record<string, FieldValue>[]): string[] {
  const set = new Set<string>();
  for (const z of zones) if (z.comarca?.status === "ok" && typeof z.comarca.value === "string") set.add(z.comarca.value);
  return [...set].sort((a, b) => a.localeCompare(b, "ca"));
}
