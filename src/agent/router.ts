/**
 * AGENTE ENRUTADOR: decide qué pide el usuario.
 *  - "site_search": describe un negocio y busca DÓNDE implantarlo (el análisis normal con mapa).
 *  - "business_search": tiene un LUGAR y pregunta QUÉ negocio montar allí (modo inverso).
 */
import { Agent } from "@mastra/core/agent";
import { z } from "zod";
import type { AnalysisMode } from "../domain/criteria/types";
import { aiCacheKey, normalizeBrief, readAiCache, writeAiCache } from "./ai-cache";
import { AGENT_MODEL } from "./model";

const INSTRUCTIONS = `
Clasifica la petición de un usuario de una consultora de implantación de negocios en Cataluña.
- "site_search": describe un negocio o proyecto y quiere saber DÓNDE ubicarlo.
- "business_search": ya tiene un lugar (municipio, comarca, terreno, local) y pregunta QUÉ negocio le conviene montar allí.
"place": el nombre del municipio o comarca que menciona, tal cual (sin "en", "de"); null si no menciona ninguno.
"address": si da una dirección concreta (calle, número, polígono, carretera...), la dirección completa con el municipio; si no, null.
`.trim();

const AiRoute = z.object({
  mode: z.enum(["site_search", "business_search"]),
  place: z.string().nullable().describe("Municipio o comarca mencionado, o null"),
  address: z.string().nullable().describe("Dirección concreta con municipio, o null"),
});

export type Route = { mode: AnalysisMode; place: string | null; address?: string | null; cached?: boolean };

export async function routeBrief(brief: string, opts: { model?: string } = {}): Promise<Route> {
  const model = opts.model ?? AGENT_MODEL;
  const key = aiCacheKey("route2", [normalizeBrief(brief), model, INSTRUCTIONS]);
  const hit = readAiCache<Route>(key);
  if (hit) return { ...hit, cached: true };
  const agent = new Agent({ id: "router", name: "Enrutador", instructions: INSTRUCTIONS, model });
  const res = await agent.generate(brief, { structuredOutput: { schema: AiRoute }, modelSettings: { temperature: 0 } });
  const parsed = AiRoute.safeParse(res.object);
  if (!parsed.success) throw new Error(`La IA no ha sabido clasificar la petición: ${parsed.error.message}`);
  writeAiCache(key, parsed.data);
  return parsed.data;
}
