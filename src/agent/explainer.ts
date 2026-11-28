/**
 * AGENTE EXPLICADOR: los mejores sitios -> "¿por qué este sitio?" con datos citados.
 *
 * Una sola llamada para todos los sitios. Se valida (ids, citas, números) y se le devuelven los
 * errores para que corrija (hasta 2 veces). Si al final algún sitio sigue mal, se quedan solo las
 * explicaciones correctas: el ranking y los datos no dependen de esto.
 */
import { Agent } from "@mastra/core/agent";
import type { Interpretation, Site, SiteExplanation } from "../domain/criteria/types";
import { buildSiteBrief, formatSiteBrief, type SiteBrief } from "./explainer-context";
import { AiExplanations } from "./explainer-schema";
import { aiCacheKey, normalizeBrief, readAiCache, writeAiCache } from "./ai-cache";
import { AGENT_MODEL } from "./model";
import { validateExplanations } from "./validate-explanations";

export const EXPLAIN_TOP = 10;
const MAX_ATTEMPTS = 3;

const INSTRUCTIONS = `
Eres el analista de implantación de una consultora. Ya se han comparado todas las zonas de Cataluña con los
criterios del cliente. Ahora explicas al cliente POR QUÉ cada uno de los mejores sitios es bueno (o no tanto)
para SU negocio.

REGLAS
1. Usa SOLO los datos que te damos de cada sitio. No añadas datos, conocimientos de la zona ni suposiciones.
2. Los números, tal cual aparecen en los datos (mismo valor y unidad). No redondees de otra forma ni inventes.
3. "citedFields": las claves [entre corchetes] de los datos que mencionas.
4. "headline": una línea con lo más destacado y datos concretos (p. ej. "A 643 m de la autovía y con 24,8 MW libres").
5. "strengths": 2-4 puntos fuertes; "risks": 1-3 riesgos (lo que más resta, avisos, datos que faltan).
6. "text": 2-4 frases que conecten los datos con lo que necesita ESTE negocio. Claro, concreto, sin relleno.
7. Una explicación por sitio, con el id EXACTO. Todo en ESPAÑOL.
`.trim();

export type ExplainResult = { explanations: Map<string, SiteExplanation>; attempts: number; failed: string[]; ms: number; cached?: boolean };

export async function explainSites(
  brief: string,
  interpretation: Interpretation,
  sites: Site[],
  opts: { model?: string } = {},
): Promise<ExplainResult> {
  const t0 = Date.now();
  const top = sites.filter((s) => s.rank !== null).sort((a, b) => a.rank! - b.rank!).slice(0, EXPLAIN_TOP);
  const briefs: SiteBrief[] = top.map((s) => buildSiteBrief(s, interpretation.criteria, interpretation.groups ?? []));
  if (!briefs.length) return { explanations: new Map(), attempts: 0, failed: [], ms: 0 };

  const agent = new Agent({ id: "explainer", name: "Explicador de sitios", instructions: INSTRUCTIONS, model: opts.model ?? AGENT_MODEL });
  const context = [
    `PROPUESTA DEL CLIENTE:\n${brief}`,
    `NEGOCIO (interpretado): ${interpretation.summary}`,
    `SITIOS A EXPLICAR (${briefs.length}):\n\n${briefs.map(formatSiteBrief).join("\n\n")}`,
  ].join("\n\n");

  // Mismos sitios con los mismos datos + misma propuesta -> mismas explicaciones (caché)
  const model = opts.model ?? AGENT_MODEL;
  const cacheKey = aiCacheKey("explanations", [normalizeBrief(brief), model, INSTRUCTIONS, context]);
  const cached = readAiCache<[string, SiteExplanation][]>(cacheKey);
  if (cached) return { explanations: new Map(cached), attempts: 0, failed: [], ms: Date.now() - t0, cached: true };

  const done = new Map<string, SiteExplanation>();
  let pending = briefs;
  let message = context;
  let attempt = 0;
  while (pending.length && attempt < MAX_ATTEMPTS) {
    attempt++;
    const res = await agent.generate(message, { structuredOutput: { schema: AiExplanations }, modelSettings: { temperature: 0 } });
    const parsed = AiExplanations.safeParse(res.object);
    if (!parsed.success) throw new Error(`La IA devolvió explicaciones con formato incorrecto: ${parsed.error.message}`);
    const v = validateExplanations(parsed.data, pending, brief);
    for (const [id, e] of v.explanations) done.set(id, e);
    pending = pending.filter((b) => !done.has(b.id));
    message = [
      context,
      `Ya están bien los sitios: ${[...done.keys()].join(", ") || "ninguno"}.`,
      `Vuelve a escribir SOLO estos sitios: ${pending.map((b) => b.id).join(", ")}, corrigiendo estos ERRORES:\n${v.errors.map((e) => `- ${e}`).join("\n")}`,
    ].join("\n\n");
  }
  if (!pending.length) writeAiCache(cacheKey, [...done]); // solo se guarda si están todos bien
  return { explanations: done, attempts: attempt, failed: pending.map((b) => b.id), ms: Date.now() - t0 };
}
