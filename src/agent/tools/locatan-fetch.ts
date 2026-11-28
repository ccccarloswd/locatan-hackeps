import { createTool } from "@mastra/core/tools";
import { z } from "zod";

/**
 * Herramienta propia sobre la API REST de Locatan (POST /v1/fetch, GRATUITA).
 * Respaldo para cuando el MCP de Locatan no está disponible.
 */
export const locatanFetchTool = createTool({
  id: "locatan_fetch",
  description:
    "Lee campos citados de Locatan en un punto (lat/lng). Gratuito. Devuelve por campo: status, value, unit, source, dataset_vintage, confidence. " +
    "Ejemplos de campos: elevation_m, slope_deg, land_cover_class, municipality, comarca, flood_depth_100y_jrc_m, " +
    "grid_capacity_available_mw, nearest_substation_distance_m, solar_mj_m2_year, sale_price_mean_eur_m2, unemployment_rate_pct.",
  inputSchema: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    fields: z.array(z.string()).min(1).max(40),
  }),
  execute: async ({ lat, lng, fields }) => {
    const res = await fetch(`${process.env.LOCATAN_API ?? "https://www.locatan.com"}/v1/fetch`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.LOCATAN_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ lat, lng, fields }),
    });
    const data = await res.json();
    if (!res.ok) return { error: data?.error ?? data };
    // Solo lo necesario para el modelo
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries<Record<string, unknown>>(data.fields ?? {})) {
      out[k] = {
        status: v.status,
        value: v.value,
        unit: v.unit,
        source: v.source,
        dataset_vintage: v.dataset_vintage,
        confidence: v.confidence,
      };
    }
    return { fields: out, partial_failures: data.partial_failures };
  },
});
