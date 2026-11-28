/**
 * AGENTE INTÉRPRETE: propuesta del cliente -> Interpretation (criterios, pesos, porqués).
 *
 *   const r = await interpretProposal("Queremos abrir una bodega...", { zones, comarques })
 *
 * 1. Llama a la IA con las instrucciones (reglas, criterios, plantillas, catálogo, comarcas).
 * 2. Valida la respuesta. Si hay errores, se los devuelve a la IA para que corrija (hasta 2 veces).
 * 3. Si la IA no responde o sigue fallando: error (sin plan B).
 */
import { Agent } from "@mastra/core/agent";
import { TEMPLATES } from "../domain/criteria/templates";
import type { FieldValue, Interpretation } from "../domain/criteria/types";
import { aiCacheKey, normalizeBrief, readAiCache, writeAiCache } from "./ai-cache";
import { buildCatalogContext } from "./catalog-context";
import { AiInterpretation } from "./interpreter-schema";
import { buildInterpreterInstructions } from "./interpreter-prompt";
import { AGENT_MODEL } from "./model";
import { validateInterpretation } from "./validate-interpretation";

export class InterpreterError extends Error {
  constructor(message: string, readonly details: string[] = []) {
    super(message);
  }
}

export type InterpretResult = {
  interpretation: Interpretation;
  notes: string[]; // arreglos automáticos e información (para la traza)
  attempts: number; // 1 = a la primera, 2 = tuvo que corregir
  firstAttemptErrors: string[]; // lo que tuvo que corregir (para la traza)
  ms: number;
  cached?: boolean; // true = respuesta reutilizada de la caché (misma propuesta)
};

export async function interpretProposal(
  brief: string,
  ctx: { zones: Record<string, FieldValue>[]; comarques: string[] },
  opts: { model?: string } = {},
): Promise<InterpretResult> {
  const t0 = Date.now();
  const model = opts.model ?? AGENT_MODEL;
  const instructions = buildInterpreterInstructions({ catalog: buildCatalogContext(ctx.zones), comarques: ctx.comarques, templates: TEMPLATES });

  // Misma propuesta + mismo modelo + mismas instrucciones/datos -> misma interpretación (caché)
  const cacheKey = aiCacheKey("interpretation", [normalizeBrief(brief), model, instructions]);
  const cached = readAiCache<InterpretResult>(cacheKey);
  if (cached) return { ...cached, cached: true, ms: Date.now() - t0 };

  const agent = new Agent({ id: "interpreter", name: "Intérprete de propuestas", instructions, model });

  const ask = async (message: string) => {
    try {
      const res = await agent.generate(message, { structuredOutput: { schema: AiInterpretation }, modelSettings: { temperature: 0 } });
      const parsed = AiInterpretation.safeParse(res.object);
      if (!parsed.success) throw new InterpreterError("La IA devolvió una respuesta con formato incorrecto", [parsed.error.message]);
      return parsed.data;
    } catch (e) {
      if (e instanceof InterpreterError) throw e;
      throw new InterpreterError(`La IA no responde (${AGENT_MODEL}): ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  let message = `PROPUESTA DEL CLIENTE:\n${brief}`;
  let firstErrors: string[] = [];
  let lastErrors: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const answer = await ask(message);
    const v = validateInterpretation(answer, ctx);
    if (v.ok) {
      const result: InterpretResult = { interpretation: v.interpretation, notes: v.notes, attempts: attempt, firstAttemptErrors: firstErrors, ms: Date.now() - t0 };
      writeAiCache(cacheKey, result);
      return result;
    }
    if (attempt === 1) firstErrors = v.errors;
    lastErrors = v.errors;
    message = [
      `PROPUESTA DEL CLIENTE:\n${brief}`,
      `Tu respuesta anterior fue:\n${JSON.stringify(answer)}`,
      `Tiene estos ERRORES. Corrígelos y devuelve la respuesta completa:\n${v.errors.map((e) => `- ${e}`).join("\n")}`,
    ].join("\n\n");
  }
  throw new InterpreterError(`La IA no ha conseguido una interpretación válida en ${MAX_ATTEMPTS} intentos`, lastErrors);
}

/** 1 respuesta + hasta 2 correcciones (Lite tarda ~5 s por intento). */
export const MAX_ATTEMPTS = 3;
