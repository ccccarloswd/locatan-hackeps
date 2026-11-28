"use client";

import dynamic from "next/dynamic";

export const HexAnalysisMap = dynamic(
  () => import("./layers/hex-analysis-map").then((mod) => mod.HexAnalysisMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-xl border border-border bg-slate-950 text-xs text-slate-400">
        Inicializando motor geoespacial 3D...
      </div>
    ),
  }
);
/** Globo de fondo (portada y pantalla de carga). */
export const Globe = dynamic(() => import("./globe"), { ssr: false, loading: () => null });

/** Trozo de mapa con la comarca resaltada (modo inverso). */
export const PlaceMap = dynamic(() => import("./place-map"), { ssr: false, loading: () => null });
