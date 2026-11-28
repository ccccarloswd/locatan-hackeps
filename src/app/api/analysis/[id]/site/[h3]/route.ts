import { getSiteDetail } from "@/server/run-analysis";

/** GET /api/analysis/:id/site/:h3  ->  detalle completo de una zona (datos, fuentes, desglose, avisos) */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; h3: string }> }) {
  const { id, h3 } = await params;
  const site = getSiteDetail(id, h3);
  if (!site) return Response.json({ error: "Zona no encontrada en este análisis" }, { status: 404 });
  return Response.json(site);
}
