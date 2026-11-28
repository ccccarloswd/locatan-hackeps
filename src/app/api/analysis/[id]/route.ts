import { getAnalysis } from "@/server/run-analysis";

/** GET /api/analysis/:id  ->  Analysis (estado, traza y, al terminar, resultados). Se consulta cada 1-2 s. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const analysis = getAnalysis(id);
  if (!analysis) return Response.json({ error: "Análisis no encontrado" }, { status: 404 });
  return Response.json(analysis, { headers: { "Cache-Control": "no-store" } });
}
