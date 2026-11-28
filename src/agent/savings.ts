/**
 * AGENTE DE AHORRO: decide qué parte del coste operativo anual de ESTE negocio depende de cada
 * métrica del ranking (p. ej. accesibilidad: mucho en una fábrica, nada en servicios digitales).
 * Las cuentas las hace src/domain/scoring/savings.ts. Si la IA falla, se lanza el error y el
 * análisis sigue sin ahorro.
 */
import { Agent } from "@mastra/core/agent";
import { z } from "zod";
import { groupLabel } from "../domain/criteria/groups";
import type { Interpretation, Savings, SavingsMetric, Site } from "../domain/criteria/types";
import { baselineMean, baselineSites, computeSavings, numericValue, SAVINGS_TOP } from "../domain/scoring/savings";
import { aiCacheKey, normalizeBrief, readAiCache, writeAiCache } from "./ai-cache";
import { formatNumber } from "./explainer-context";
import { AGENT_MODEL } from "./model";

export const SAVINGS_MODEL = process.env.SAVINGS_MODEL ?? AGENT_MODEL;
const MAX_SHARE = 30; // % máximo por métrica
const MAX_TOTAL_SHARE = 70; // % máximo del coste repartido entre todas

const INSTRUCTIONS = `
Eres el controller financiero de una consultora de implantación. Para el negocio del cliente estimas
qué PORCENTAJE DE SU COSTE OPERATIVO ANUAL depende de cada métrica de ubicación.

REGLAS
1. "costSharePct" (0-${MAX_SHARE}): % del coste operativo anual que varía según esa métrica para ESTE negocio.
   Ejemplos: accesibilidad por carretera en una fábrica que recibe materia prima y distribuye -> alto;
   en una empresa de servicios digitales -> 0. Riesgos (inundación, incendio) -> coste de seguros y paradas.
2. Pon 0 a lo que no tenga impacto económico directo (imagen, preferencia, contexto). Sé realista y conservador.
3. La suma de todos los costSharePct no puede pasar de ${MAX_TOTAL_SHARE}.
4. "rationale": una frase en ESPAÑOL con la vía de coste (transporte, energía, salarios, seguros, alquiler...).
5. Usa SOLO las claves [field] que te damos, exactas.
`.trim();

const AiSavings = z.object({
  metrics: z.array(z.object({
    field: z.string().describe("Clave EXACTA de la métrica"),
    costSharePct: z.number().describe(`0-${MAX_SHARE}: % del coste operativo anual que depende de la métrica`),
    rationale: z.string().describe("Vía de coste, una frase"),
  })),
});

export type SavingsResult = { savings: Savings; ms: number; cached?: boolean };

export async function estimateSavings(brief: string, interpretation: Interpretation, ranked: Site[], opts: { model?: string } = {}): Promise<SavingsResult> {
  const t0 = Date.now();
  const model = opts.model ?? SAVINGS_MODEL;
  const baseline = baselineSites(ranked);
  const top = ranked.filter((s) => s.rank !== null && s.rank <= SAVINGS_TOP).sort((a, b) => a.rank! - b.rank!);
  if (baseline.length < 5 || !top.length) throw new Error("No hay suficientes zonas para calcular el estándar");

  // Candidatas: métricas numéricas que ordenan el ranking y tienen media en el estándar
  const candidates = interpretation.criteria.flatMap((c) => {
    if (c.kind !== "soft" || !c.direction) return [];
    const mean = baselineMean(baseline, c.field);
    if (mean === null) return [];
    const unit = baseline.map((s) => s.values[c.field]?.unit).find(Boolean) ?? null;
    return [{ c, mean, unit }];
  });
  if (!candidates.length) throw new Error("Ninguna métrica numérica para estimar el ahorro");

  const fmt = (n: number | null, u: string | null) => (n === null ? "sin dato" : `${formatNumber(Math.round(n * 100) / 100)}${u ? ` ${u}` : ""}`);
  const lines = candidates.map(({ c, mean, unit }) =>
    `- [${c.field}] ${c.label} (${groupLabel(c.group ?? "")}, ${c.direction === "lower_better" ? "menos es mejor" : "más es mejor"}) · estándar ${fmt(mean, unit)} · ${top.map((s) => `top ${s.rank}: ${fmt(numericValue(s, c.field), unit)}`).join(" · ")}`,
  );
  const context = [
    `PROPUESTA DEL CLIENTE:\n${brief}`,
    `NEGOCIO (interpretado): ${interpretation.summary}`,
    `MÉTRICAS (estándar = media de los puestos ${baseline[0]?.rank}-${baseline.at(-1)?.rank}, lo que elegiría un empresario sin nuestros datos):\n${lines.join("\n")}`,
  ].join("\n\n");

  const cacheKey = aiCacheKey("savings", [normalizeBrief(brief), model, INSTRUCTIONS, context]);
  let ai = readAiCache<z.infer<typeof AiSavings>>(cacheKey);
  const cached = !!ai;
  if (!ai) {
    const agent = new Agent({ id: "savings", name: "Estimador de ahorro", instructions: INSTRUCTIONS, model });
    const res = await agent.generate(context, { structuredOutput: { schema: AiSavings }, modelSettings: { temperature: 0 } });
    const parsed = AiSavings.safeParse(res.object);
    if (!parsed.success) throw new Error(`La IA devolvió el ahorro con formato incorrecto: ${parsed.error.message}`);
    ai = parsed.data;
  }

  // Validación: claves conocidas, límites por métrica y en total
  const byField = new Map(candidates.map((x) => [x.c.field, x]));
  let metrics: SavingsMetric[] = ai.metrics.flatMap((m) => {
    const x = byField.get(m.field);
    const share = Math.max(0, Math.min(MAX_SHARE, m.costSharePct));
    if (!x || share <= 0) return [];
    byField.delete(m.field); // sin duplicados
    return [{ field: m.field, label: x.c.label, direction: x.c.direction!, costSharePct: share, rationale: m.rationale, baseline: x.mean, unit: x.unit }];
  });
  if (!metrics.length) throw new Error("La IA no asignó impacto económico a ninguna métrica");
  const total = metrics.reduce((a, m) => a + m.costSharePct, 0);
  if (total > MAX_TOTAL_SHARE) metrics = metrics.map((m) => ({ ...m, costSharePct: Math.round((m.costSharePct * MAX_TOTAL_SHARE * 10) / total) / 10 }));
  if (!cached) writeAiCache(cacheKey, ai);

  return { savings: computeSavings(ranked, metrics), ms: Date.now() - t0, cached };
}
