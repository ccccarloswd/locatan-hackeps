"use client";

/**
 * RESULTADOS DE UN ANÁLISIS: consulta GET /api/analysis/:id cada 1,5 s.
 *  - Mientras trabaja: la traza de la IA en directo.
 *  - Al terminar: mapa 3D + panel. Si se elige una zona fuera del top, se pide su detalle a la API.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Columns3, Loader2, Sparkles, XCircle } from "lucide-react";
import { HexAnalysisMap } from "@/components/map";
import { CompareDialog } from "@/components/compare/compare-dialog";
import { OpportunitiesView } from "@/components/opportunities/opportunities-view";
import { SiteInspectorPanel } from "@/components/panel/site-inspector-panel";
import type { Analysis, Site } from "@/domain/criteria/types";

const STATUS_ES: Record<string, string> = {
  interpreting: "La IA está interpretando tu petición…",
  // modo inverso: "scoring" = comparando negocios
  screening: "Seleccionando las zonas de la región…",
  scoring: "Comparando todas las zonas…",
  explaining: "La IA está redactando por qué destacan los mejores sitios…",
};

export function AnalysisView({ id }: { id: string }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [extraSite, setExtraSite] = useState<Site | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [comparing, setComparing] = useState(false);

  // Pregunta el estado hasta que termina
  useEffect(() => {
    let stop = false;
    const t0 = Date.now();
    const tick = async () => {
      const res = await fetch(`/api/analysis/${id}`, { cache: "no-store" });
      if (stop) return;
      if (res.status === 404) return setNotFound(true);
      const a = (await res.json()) as Analysis;
      setAnalysis(a);
      setSeconds(Math.round((Date.now() - t0) / 1000));
      if (a.status !== "done" && a.status !== "error") setTimeout(tick, 1500);
    };
    tick();
    return () => {
      stop = true;
    };
  }, [id]);

  // Detalle de una zona que no está en el top
  useEffect(() => {
    if (!selectedId || !analysis || analysis.sites.some((s) => s.id === selectedId)) return;
    fetch(`/api/analysis/${id}/site/${selectedId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((s: Site | null) => setExtraSite(s));
  }, [selectedId, analysis, id]);

  if (notFound)
    return (
      <Centered>
        <p>Este análisis no existe.</p>
        <BackLink />
      </Centered>
    );
  if (!analysis) return <Centered><Loader2 className="h-6 w-6 animate-spin text-emerald-400" /></Centered>;

  const running = analysis.status !== "done" && analysis.status !== "error";
  if (running || analysis.status === "error") {
    return (
      <Centered>
        <div className="w-full max-w-2xl">
          <BackLink />
          <p className="mt-6 text-sm text-slate-400">“{analysis.brief}”</p>
          <h1 className="mt-4 flex items-center gap-2 text-xl font-semibold">
            {analysis.status === "error" ? <XCircle className="h-5 w-5 text-red-400" /> : <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />}
            {analysis.status === "error" ? "No se ha podido completar el análisis" : STATUS_ES[analysis.status]}
            {running && <span className="text-sm font-normal text-slate-500">{seconds}s</span>}
          </h1>
          {analysis.error && <p className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{analysis.error}</p>}
          <ol className="mt-6 space-y-2.5">
            {analysis.agentTrace.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-sm animate-in fade-in slide-in-from-bottom-1">
                {s.type === "thought" ? <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />}
                <span>
                  {s.title}
                  {s.detail && <span className="block text-xs text-slate-500">{s.detail}</span>}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </Centered>
    );
  }

  if (analysis.mode === "business_search" && analysis.opportunities) return <OpportunitiesView analysis={analysis} />;

  return (
    <main className="flex h-screen w-screen flex-col gap-3 overflow-hidden bg-slate-950 p-3 lg:flex-row">
      <div className="relative h-[55vh] flex-1 lg:h-full">
        <HexAnalysisMap analysis={analysis} selectedSiteId={selectedId} onSelectSite={setSelectedId} />
        {analysis.sites.length >= 2 && (
          <button
            type="button"
            onClick={() => setComparing(true)}
            className="absolute left-1/2 top-16 z-10 inline-flex xl:top-3 -translate-x-1/2 items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-950 shadow-lg transition hover:bg-slate-200"
          >
            <Columns3 className="h-4 w-4" /> Comparar zonas
          </button>
        )}
      </div>
      {comparing && <CompareDialog analysis={analysis} onClose={() => setComparing(false)} />}
      <div className="h-[45vh] w-full shrink-0 lg:h-full lg:w-[440px]">
        <SiteInspectorPanel analysis={analysis} selectedSiteId={selectedId} onSelectSite={setSelectedId} extraSite={extraSite} />
      </div>
    </main>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-slate-100">{children}</main>;
}

function BackLink() {
  return (
    <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
      <ArrowLeft className="h-3.5 w-3.5" /> Nueva búsqueda
    </Link>
  );
}
