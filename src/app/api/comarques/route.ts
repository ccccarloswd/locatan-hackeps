import { getComarques } from "@/server/comarques";

/** GET /api/comarques -> contornos y nombres de las comarcas (GeoJSON) para el mapa. */
export async function GET() {
  return Response.json(getComarques(), { headers: { "Cache-Control": "no-store" } });
}
