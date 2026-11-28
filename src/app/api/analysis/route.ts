import { startAnalysis } from "@/server/run-analysis";

/** POST /api/analysis  { brief }  ->  { id }   (el análisis sigue en segundo plano) */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const brief = typeof body?.brief === "string" ? body.brief.trim() : "";
  if (brief.length < 10) return Response.json({ error: "Describe el negocio con al menos 10 caracteres" }, { status: 400 });
  if (brief.length > 4000) return Response.json({ error: "La propuesta es demasiado larga (máx. 4.000 caracteres)" }, { status: 400 });
  const id = startAnalysis(brief);
  return Response.json({ id }, { status: 202 });
}
