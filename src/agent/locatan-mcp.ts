import { MCPClient } from "@mastra/mcp";

/**
 * Herramientas GRATUITAS del MCP de Locatan.
 * Las de pago (search, search_parcels, enrich, agent*, proximity en coche...)
 * quedan fuera hasta que el equipo decida gastar créditos.
 */
export const FREE_LOCATAN_TOOLS = new Set([
  "locatan_list_fields",
  "locatan_country_coverage",
  "locatan_lookup_areas",
  "locatan_coverage",
  "locatan_geocode",
  "locatan_fetch",
  "locatan_rent_reference",
]);

export function createLocatanMcp() {
  const apiKey = process.env.LOCATAN_API_KEY;
  if (!apiKey) throw new Error("Falta LOCATAN_API_KEY en .env.local");

  return new MCPClient({
    id: "locatan-mcp",
    servers: {
      locatan: {
        url: new URL("https://www.locatan.com/mcp"),
        requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
        // Locatan responde 500 a la sonda de versión nueva (server/discover): usar handshake clásico.
        protocolVersion: "legacy",
        timeout: 60_000,
      },
    },
  });
}

/** Devuelve solo las herramientas gratuitas, con el nombre que expone Mastra. */
export async function getFreeLocatanTools(mcp: MCPClient) {
  const all = await mcp.listTools();
  return Object.fromEntries(
    Object.entries(all).filter(([name]) =>
      [...FREE_LOCATAN_TOOLS].some((free) => name === free || name.endsWith(`_${free}`)),
    ),
  );
}
