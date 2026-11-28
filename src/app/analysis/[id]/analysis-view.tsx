"use client";

/**
 * RESULTADOS DE UN ANÁLISIS: consulta GET /api/analysis/:id cada 1,5 s.
 *  - Mientras trabaja: la traza de la IA en directo.
 *  - Al terminar: mapa 3D + panel. Si se elige una zona fuera del top, se pide su detalle a la API.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Columns3, Loader2, XCircle } from "lucide-react";
import { Globe, HexAnalysisMap } from "@/components/map";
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

type Intro = "none" | "globe" | "flying" | "fading";

export function AnalysisView({ id }: { id: string }) {
  // Solo hay animación del globo si el análisis estaba en marcha al abrir la página
  const [intro, setIntro] = useState<Intro>("none");
  const onArrived = useCallback(() => setIntro("fading"), []);
  const [mapReady, setMapReady] = useState(false);
  const [minTimeDone, setMinTimeDone] = useState(false);
  const onMapReady = useCallback(() => setMapReady(true), []);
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
    let first = true;
    const tick = async () => {
      const res = await fetch(`/api/analysis/${id}`, { cache: "no-store" });
      if (stop) return;
      if (res.status === 404) return setNotFound(true);
      const a = (await res.json()) as Analysis;
      setAnalysis(a);
      const working = a.status !== "done" && a.status !== "error";
      const startGlobe = first && (working || sessionStorage.getItem(`intro-${id}`) === "1");
      sessionStorage.removeItem(`intro-${id}`);
      if (startGlobe) setIntro("globe");
      // El mundo gira al menos 2 s antes del zoom, aunque el análisis termine antes (caché)
      if (a.status === "done") setTimeout(() => setMinTimeDone(true), Math.max(0, 2000 - (Date.now() - t0)));
      first = false;
      setSeconds(Math.round((Date.now() - t0) / 1000));
      if (a.status !== "done" && a.status !== "error") setTimeout(tick, 1500);
    };
    tick();
    return () => {
      stop = true;
    };
  }, [id]);

  // Destino del vuelo = vista inicial del mapa de calor (centro de las zonas válidas), para que el cambio no se note
  const globeTarget = useMemo(() => {
    const cells = (analysis?.mapCells ?? []).filter((c) => !c.excluded);
    if (!cells.length) return { lng: 1.75, lat: 41.75, zoom: 7 };
    return { lng: cells.reduce((a, c) => a + c.lng, 0) / cells.length, lat: cells.reduce((a, c) => a + c.lat, 0) / cells.length, zoom: cells.length > 2000 ? 8.4 : 9 };
  }, [analysis?.mapCells]);

  // Fase real de la intro: el zoom empieza cuando el análisis ha terminado, el globo ha girado un mínimo
  // y el mapa de calor ya está pintado debajo (en modo inverso, fundido directo)
  const ready = intro === "globe" && minTimeDone && analysis?.status === "done" && (analysis.mode === "business_search" || mapReady);
  const phase: Intro = ready ? (analysis!.mode === "business_search" ? "fading" : "flying") : intro;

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
  const last = analysis.agentTrace.at(-1);
  const failed = analysis.status === "error";
  // Discreto: el protagonista es el globo. Una sola línea con el paso actual (el error sí se muestra entero).
  const loadingCard = (
    <div
      className={`flex max-w-xl flex-col items-center text-center transition-all duration-700 ${phase === "flying" || phase === "fading" ? "translate-y-3 opacity-0" : "opacity-100"}`}
    >
      <div className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-slate-950/50 px-4 py-2 text-sm text-slate-200 backdrop-blur-md">
        {failed ? <XCircle className="h-4 w-4 text-red-400" /> : <Loader2 className="h-4 w-4 animate-spin text-[#6da7ec]" />}
        <span key={analysis.agentTrace.length} className="animate-in fade-in">{failed ? "No se ha podido completar el análisis" : last?.title ?? STATUS_ES[analysis.status]}</span>
        {running && <span className="text-xs text-slate-500">{seconds}s</span>}
      </div>
      <p className="mt-2 line-clamp-1 max-w-md text-xs text-slate-500">“{analysis.brief}”</p>
      {failed && (
        <>
          <p className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{analysis.error}</p>
          <div className="mt-3"><BackLink /></div>
        </>
      )}
    </div>
  );

  // Pantalla de carga: el mundo girando con la traza encima; al terminar, zoom a Cataluña y fundido al mapa
  const globeLayer = phase !== "none" && (
    <div
      className={`fixed inset-0 z-40 bg-[#0b0b0f] transition-opacity duration-1000 ${phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      onTransitionEnd={(e) => e.target === e.currentTarget && phase === "fading" && setIntro("none")}
    >
      <div className="absolute inset-0">
        <Globe target={(phase === "flying" || phase === "fading") && analysis.mode !== "business_search" ? globeTarget : null} onArrived={onArrived} />
      </div>
      <div className={`pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(57,135,229,0.22),transparent_42%)] mix-blend-screen transition-opacity duration-1000 ${phase === "globe" ? "opacity-100" : "opacity-0"}`} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,#0b0b0f_90%)]" />
      <div className="absolute inset-x-0 bottom-10 flex justify-center px-6">{loadingCard}</div>
    </div>
  );

  if (running || analysis.status === "error") return globeLayer || <Centered>{loadingCard}</Centered>;

  if (analysis.mode === "business_search" && analysis.opportunities) return <>{<OpportunitiesView analysis={analysis} />}{globeLayer}</>;

  return (
    <main className="flex h-screen w-screen flex-col gap-3 overflow-hidden bg-slate-950 p-3 lg:flex-row">
      <div className="relative h-[55vh] flex-1 lg:h-full">
        <HexAnalysisMap analysis={analysis} selectedSiteId={selectedId} onSelectSite={setSelectedId} onReady={onMapReady} />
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
      {globeLayer}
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
