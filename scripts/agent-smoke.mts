/**
 * Prueba de conexión: agente Mastra + Gemini + Locatan (solo herramientas gratuitas).
 * Usa el MCP de Locatan si responde; si no, la herramienta REST propia.
 * Uso: npm run smoke:agent
 */
import { Agent } from "@mastra/core/agent";
import { createLocatanMcp, getFreeLocatanTools } from "../src/agent/locatan-mcp.ts";
import { locatanFetchTool } from "../src/agent/tools/locatan-fetch.ts";
import { AGENT_MODEL } from "../src/agent/model.ts";

const MODEL = AGENT_MODEL;

const mcp = createLocatanMcp();
let tools: Record<string, any> = {};
try {
  tools = await getFreeLocatanTools(mcp);
} catch {}
const source = Object.keys(tools).length ? "MCP" : "REST (MCP no disponible)";
if (!Object.keys(tools).length) tools = { locatan_fetch: locatanFetchTool };
console.log(`Herramientas vía ${source}: ${Object.keys(tools).join(", ")}`);

const agent = new Agent({
  id: "smoke-agent",
  name: "Smoke agent",
  instructions:
    "Eres un analista de emplazamientos. Usa las herramientas de Locatan para obtener datos reales. " +
    "Cita siempre fuente, unidad y año de cada dato. Si un dato no está disponible, dilo; nunca lo inventes. Responde en español.",
  model: MODEL,
  tools,
});

const t0 = Date.now();
const res = await agent.generate(
  "¿Qué elevación, pendiente, cobertura del suelo y capacidad de red eléctrica disponible hay en el punto 41.66, 0.75 (cerca de Bell-lloc d'Urgell, Lleida)?",
);
console.log(`\n--- Respuesta (${MODEL}, ${Date.now() - t0} ms) ---\n${res.text}`);
console.log("\nHerramientas llamadas:", (res.toolCalls ?? []).map((t: any) => t.payload?.toolName ?? t.toolName));
await mcp.disconnect().catch(() => {});
process.exit(0);
