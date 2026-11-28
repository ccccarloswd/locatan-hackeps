"use client";

import React, { useMemo, useState, useRef, useEffect, useCallback } from "react";
import Map, {
  Marker,
  NavigationControl,
  ScaleControl,
  useControl,
  type MapRef,
} from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapboxOverlay, type MapboxOverlayProps } from "@deck.gl/mapbox";
import { H3HexagonLayer } from "@deck.gl/geo-layers";
import { ColumnLayer, ScatterplotLayer } from "@deck.gl/layers";
import { SimpleMeshLayer } from "@deck.gl/mesh-layers";
import type { PickingInfo } from "@deck.gl/core";
import { cellToLatLng } from "h3-js";
import { Box, Compass, Filter, Moon, RotateCcw, Sun } from "lucide-react";
import type { Analysis, Site } from "@/types";
import { create3DBeaconMesh } from "./pin-mesh";

type FilterMode = "all" | "viable" | "top10";
type MapTheme = "diorama" | "dark";

export interface HexAnalysisMapProps {
  analysis: Analysis;
  selectedSiteId: string | null;
  onSelectSite: (siteId: string | null) => void;
}

interface EnrichedSite extends Site {
  h3Index: string;
  lat: number;
  lng: number;
  elevation: number;
}

const BASEMAPS: Record<MapTheme, string> = {
  diorama: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
};

const ISOMETRIC_CAMERA = {
  pitch: 58,
  bearing: -32,
};

function DeckGLOverlay(props: MapboxOverlayProps) {
  const overlay = useControl<MapboxOverlay>(() => new MapboxOverlay(props));
  overlay.setProps(props);
  return null;
}

function getPillarColor(
  site: EnrichedSite,
  isSelected: boolean,
  isHovered: boolean
): [number, number, number, number] {
  if (isSelected) return [14, 165, 233, 255]; // Sky-500 vivo
  if (isHovered) return [56, 189, 248, 245];

  const score = Math.max(0, Math.min(100, site.score ?? 0));
  if (score >= 75) return [16, 185, 129, 240]; // Emerald-500
  if (score >= 60) return [20, 184, 166, 230]; // Teal-500
  if (score >= 45) return [245, 158, 11, 220]; // Amber-500
  return [148, 163, 184, 200]; // Slate-400
}

export function HexAnalysisMap({
  analysis,
  selectedSiteId,
  onSelectSite,
}: HexAnalysisMapProps) {
  const mapRef = useRef<MapRef | null>(null);
  const [hoveredSite, setHoveredSite] = useState<EnrichedSite | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number } | null>(null);
  const [is3D, setIs3D] = useState(true);
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [theme, setTheme] = useState<MapTheme>("diorama");
  const [spinAngle, setSpinAngle] = useState(0);

  const beaconMesh = useMemo(() => create3DBeaconMesh(6), []);

  // Rotación suave de las balizas 3D superiores para resaltar sus facetas
  useEffect(() => {
    if (!is3D) return;
    let frameId: number;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setSpinAngle((prev) => (prev + dt * 28) % 360);
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [is3D]);

  // Normaliza sitios y precalcula centroide + altura 3D
  const allSites = useMemo<EnrichedSite[]>(() => {
    const raw = analysis.sites;
    if (!raw) return [];

    const list = Array.isArray(raw)
      ? raw.map((s) => ({
          ...s,
          h3Index:
            (s as Site & { h3?: string; id?: string }).h3 ??
            (s as Site & { id?: string }).id ??
            "",
        }))
      : Object.entries(raw).map(([key, s]) => ({
          ...s,
          h3Index: (s as Site & { h3?: string }).h3 ?? key,
        }));

    const enriched: EnrichedSite[] = [];
    for (const s of list) {
      if (!s.h3Index) continue;
      try {
        const [lat, lng] = cellToLatLng(s.h3Index);
        const score = Math.max(0, s.score ?? 0);
        // Los sitios viables se elevan entre 400m y 2800m; los descartados quedan a ras de suelo
        const elevation = s.excludedBy ? 0 : 350 + score * 25;
        enriched.push({ ...s, lat, lng, elevation });
      } catch {
        // Ignora H3 inválido
      }
    }
    return enriched;
  }, [analysis.sites]);

  const visibleSites = useMemo(() => {
    if (filterMode === "viable") return allSites.filter((s) => !s.excludedBy);
    if (filterMode === "top10") {
      return allSites
        .filter((s) => !s.excludedBy)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .slice(0, 10);
    }
    return allSites;
  }, [allSites, filterMode]);

  const viableSites = useMemo(
    () => visibleSites.filter((s) => !s.excludedBy),
    [visibleSites]
  );

  // Sitios destacados que llevan baliza 3D flotante (Top 5 + sitio seleccionado)
  const highlightedBeacons = useMemo(() => {
    const sorted = [...viableSites].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const topSet = new Map<string, EnrichedSite>();
    sorted.slice(0, 5).forEach((s) => topSet.set(s.h3Index, s));

    if (selectedSiteId) {
      const sel = allSites.find((s) => s.h3Index === selectedSiteId);
      if (sel) topSet.set(sel.h3Index, sel);
    }
    return Array.from(topSet.values());
  }, [viableSites, allSites, selectedSiteId]);

  // Etiquetas flotantes tipo HUD para el Top 3 y el sitio seleccionado
  const floatingLabels = useMemo(() => {
    const sorted = [...viableSites].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const map = new Map<string, EnrichedSite>();
    sorted.slice(0, 3).forEach((s) => map.set(s.h3Index, s));
    if (selectedSiteId) {
      const sel = allSites.find((s) => s.h3Index === selectedSiteId);
      if (sel && !sel.excludedBy) map.set(sel.h3Index, sel);
    }
    return Array.from(map.values());
  }, [viableSites, allSites, selectedSiteId]);

  const initialViewState = useMemo(() => {
    const pool = viableSites.length > 0 ? viableSites : allSites;
    if (pool.length === 0) {
      return {
        longitude: 0.62,
        latitude: 41.6176,
        zoom: 9.3,
        pitch: ISOMETRIC_CAMERA.pitch,
        bearing: ISOMETRIC_CAMERA.bearing,
      };
    }
    const lat = pool.reduce((acc, s) => acc + s.lat, 0) / pool.length;
    const lng = pool.reduce((acc, s) => acc + s.lng, 0) / pool.length;
    return {
      longitude: lng,
      latitude: lat,
      zoom: 9.4,
      pitch: ISOMETRIC_CAMERA.pitch,
      bearing: ISOMETRIC_CAMERA.bearing,
    };
  }, [viableSites, allSites]);

  const criteriaLabels = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of analysis.interpretation?.criteria ?? []) {
      m.set(c.id, c.label ?? c.id);
    }
    return m;
  }, [analysis.interpretation]);

  useEffect(() => {
    if (!selectedSiteId || !mapRef.current) return;
    const target = allSites.find((s) => s.h3Index === selectedSiteId);
    if (!target) return;
    mapRef.current.flyTo({
      center: [target.lng, target.lat],
      zoom: Math.max(mapRef.current.getZoom(), 10.6),
      pitch: is3D ? ISOMETRIC_CAMERA.pitch : 0,
      duration: 850,
    });
  }, [selectedSiteId, allSites, is3D]);

  const toggle3D = useCallback(() => {
    setIs3D((prev) => {
      const next = !prev;
      mapRef.current?.easeTo({
        pitch: next ? ISOMETRIC_CAMERA.pitch : 0,
        bearing: next ? ISOMETRIC_CAMERA.bearing : 0,
        duration: 650,
      });
      return next;
    });
  }, []);

  const resetCamera = useCallback(() => {
    mapRef.current?.flyTo({
      center: [initialViewState.longitude, initialViewState.latitude],
      zoom: initialViewState.zoom,
      pitch: is3D ? ISOMETRIC_CAMERA.pitch : 0,
      bearing: is3D ? ISOMETRIC_CAMERA.bearing : 0,
      duration: 800,
    });
  }, [initialViewState, is3D]);

  const handleHover = useCallback((info: PickingInfo<EnrichedSite>) => {
    if (info.object) {
      setHoveredSite(info.object);
      setHoverCoords({ x: info.x, y: info.y });
    } else {
      setHoveredSite(null);
      setHoverCoords(null);
    }
  }, []);

  const handleClick = useCallback(
    (info: PickingInfo<EnrichedSite>) => {
      if (info.object) {
        onSelectSite(
          info.object.h3Index === selectedSiteId ? null : info.object.h3Index
        );
      }
    },
    [onSelectSite, selectedSiteId]
  );

  const layers = useMemo(() => {
    const isLight = theme === "diorama";

    return [
      // 1. Huella H3 a ras de suelo (contexto espacial limpio)
      new H3HexagonLayer<EnrichedSite>({
        id: "h3-ground-footprint",
        data: visibleSites,
        pickable: true,
        filled: true,
        stroked: true,
        extruded: false,
        coverage: 0.92,
        getHexagon: (d) => d.h3Index,
        getFillColor: (d) => {
          if (d.h3Index === selectedSiteId) return [14, 165, 233, 95];
          if (d.excludedBy) {
            return isLight ? [239, 68, 68, 34] : [239, 68, 68, 45];
          }
          return isLight ? [16, 185, 129, 45] : [16, 185, 129, 38];
        },
        lineWidthMinPixels: 1,
        getLineColor: (d) => {
          if (d.h3Index === selectedSiteId) return [2, 132, 199, 255];
          if (d.excludedBy) return [239, 68, 68, 70];
          return isLight ? [15, 23, 42, 45] : [255, 255, 255, 40];
        },
        onHover: handleHover,
        onClick: handleClick,
      }),

      // 2. Sombra de contacto en el suelo bajo cada pilar 3D (efecto diorama)
      new ScatterplotLayer<EnrichedSite>({
        id: "pillar-ground-shadow",
        data: viableSites,
        pickable: false,
        filled: true,
        stroked: true,
        radiusUnits: "meters",
        getPosition: (d) => [d.lng, d.lat, 2],
        getRadius: (d) => (d.h3Index === selectedSiteId ? 760 : 600),
        getFillColor: isLight ? [15, 23, 42, 42] : [0, 0, 0, 110],
        lineWidthMinPixels: 1.5,
        getLineColor: (d) =>
          d.h3Index === selectedSiteId
            ? [14, 165, 233, 220]
            : [16, 185, 129, 120],
      }),

      // 3. Pilares 3D hexagonales que emergen del mapa
      new ColumnLayer<EnrichedSite>({
        id: "site-3d-pillars",
        data: viableSites,
        diskResolution: 6,
        radius: 390,
        extruded: is3D,
        pickable: true,
        elevationScale: is3D ? 1 : 0,
        getPosition: (d) => [d.lng, d.lat],
        getElevation: (d) =>
          d.h3Index === selectedSiteId ? d.elevation + 350 : d.elevation,
        getFillColor: (d) =>
          getPillarColor(
            d,
            d.h3Index === selectedSiteId,
            d.h3Index === hoveredSite?.h3Index
          ),
        material: {
          ambient: 0.65,
          diffuse: 0.7,
          shininess: 48,
          specularColor: [255, 255, 255],
        },
        transitions: {
          getElevation: 450,
          getFillColor: 250,
        },
        updateTriggers: {
          getFillColor: [selectedSiteId, hoveredSite?.h3Index],
          getElevation: [selectedSiteId, is3D],
        },
        onHover: handleHover,
        onClick: handleClick,
      }),

      // 4. Balizas 3D flotantes sobre el Top 5 y el sitio seleccionado
      new SimpleMeshLayer<EnrichedSite>({
        id: "top-sites-3d-beacons",
        data: is3D ? highlightedBeacons : [],
        mesh: beaconMesh,
        pickable: true,
        sizeScale: 310,
        getPosition: (d) => {
          const baseH =
            d.h3Index === selectedSiteId ? d.elevation + 350 : d.elevation;
          return [d.lng, d.lat, baseH + 220];
        },
        getColor: (d) =>
          d.h3Index === selectedSiteId
            ? [2, 132, 199, 255]
            : [245, 158, 11, 255], // Ámbar dorado sobresaliente
        getOrientation: (d) => [
          0,
          (spinAngle + (d.rank ?? 1) * 45) % 360,
          0,
        ],
        getScale: (d) =>
          d.h3Index === selectedSiteId ? [1.28, 1.28, 1.28] : [1, 1, 1],
        material: {
          ambient: 0.55,
          diffuse: 0.85,
          shininess: 64,
          specularColor: [255, 255, 255],
        },
        updateTriggers: {
          getOrientation: [spinAngle],
          getColor: [selectedSiteId],
          getScale: [selectedSiteId],
        },
        onHover: handleHover,
        onClick: handleClick,
      }),
    ];
  }, [
    theme,
    visibleSites,
    viableSites,
    highlightedBeacons,
    beaconMesh,
    is3D,
    selectedSiteId,
    hoveredSite?.h3Index,
    spinAngle,
    handleHover,
    handleClick,
  ]);

  const isLight = theme === "diorama";

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-2xl border shadow-xl transition-colors ${
        isLight
          ? "border-slate-200 bg-slate-100"
          : "border-slate-800 bg-slate-950"
      }`}
    >
        <DeckGLOverlay layers={layers} />

        {/* Tarjetas HUD flotantes sobre los mejores emplazamientos 3D */}
        {is3D &&
          floatingLabels.map((site) => {
            const isSelected = site.h3Index === selectedSiteId;
            return (
              <Marker
                key={site.h3Index}
                longitude={site.lng}
                latitude={site.lat}
                anchor="bottom"
                offset={[0, -54]}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSite(isSelected ? null : site.h3Index);
                  }}
                  className="group flex flex-col items-center focus:outline-none"
                >
                  <div
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur-md transition-transform group-hover:scale-105 ${
                      isSelected
                        ? "bg-sky-600 text-white ring-2 ring-white"
                        : isLight
                          ? "bg-white/95 text-slate-900 ring-1 ring-slate-900/10"
                          : "bg-slate-900/90 text-slate-100 ring-1 ring-white/15"
                    }`}
                  >
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      #{site.rank ?? "•"}
                    </span>
                    <span>{(site.score ?? 0).toFixed(1)} pts</span>
                  </div>
                  {/* Mástil conector hacia la baliza 3D */}
                  <div
                    className={`h-4 w-0.5 ${
                      isSelected
                        ? "bg-sky-500"
                        : isLight
                          ? "bg-slate-400/80"
                          : "bg-slate-500/80"
                    }`}
                  />
                </button>
              </Marker>
            );
          })}

        <NavigationControl position="bottom-right" visualizePitch />
        <ScaleControl position="bottom-left" />
      </Map>

      {/* Viñeta periférica suave para efecto maqueta / tilt-shift */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          boxShadow: isLight
            ? "inset 0 0 60px rgba(15, 23, 42, 0.08)"
            : "inset 0 0 70px rgba(2, 6, 23, 0.55)",
        }}
      />

      {/* Controles flotantes superiores */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 flex flex-wrap items-center justify-between gap-2">
        {/* Filtro de celdas */}
        <div
          className={`pointer-events-auto flex items-center gap-1 rounded-xl p-1 shadow-lg backdrop-blur-md ${
            isLight
              ? "border border-slate-200/80 bg-white/90 text-slate-700"
              : "border border-white/10 bg-slate-900/85 text-slate-200"
          }`}
        >
          <span className="px-2 text-slate-400">
            <Filter className="h-3.5 w-3.5" />
          </span>
          {(
            [
              { id: "all", label: `Todos (${allSites.length})` },
              {
                id: "viable",
                label: `Viables (${allSites.filter((s) => !s.excludedBy).length})`,
              },
              { id: "top10", label: "Top 10" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                filterMode === tab.id
                  ? "bg-emerald-500 text-white shadow-xs"
                  : isLight
                    ? "hover:bg-slate-100"
                    : "hover:bg-white/10"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Controles de cámara 3/4 y estilo de tablero */}
        <div
          className={`pointer-events-auto flex items-center gap-1 rounded-xl p-1 shadow-lg backdrop-blur-md ${
            isLight
              ? "border border-slate-200/80 bg-white/90 text-slate-700"
              : "border border-white/10 bg-slate-900/85 text-slate-200"
          }`}
        >
          <button
            type="button"
            onClick={toggle3D}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              is3D
                ? "bg-sky-500 text-white shadow-xs"
                : isLight
                  ? "hover:bg-slate-100"
                  : "hover:bg-white/10"
            }`}
          >
            {is3D ? (
              <>
                <Box className="h-3.5 w-3.5" /> Vista 3/4
              </>
            ) : (
              <>
                <Compass className="h-3.5 w-3.5" /> Cenital 2D
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === "diorama" ? "dark" : "diorama"))}
            className={`rounded-lg p-1.5 transition-colors ${
              isLight ? "hover:bg-slate-100" : "hover:bg-white/10"
            }`}
            title={isLight ? "Cambiar a tablero oscuro" : "Cambiar a maqueta clara"}
          >
            {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={resetCamera}
            className={`rounded-lg p-1.5 transition-colors ${
              isLight ? "hover:bg-slate-100" : "hover:bg-white/10"
            }`}
            title="Restaurar ángulo 3/4"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Leyenda compacta estilo maqueta */}
      <div
        className={`pointer-events-none absolute bottom-10 left-3.5 rounded-xl px-3 py-2 text-[11px] shadow-lg backdrop-blur-md ${
          isLight
            ? "border border-slate-200/80 bg-white/90 text-slate-700"
            : "border border-white/10 bg-slate-900/85 text-slate-300"
        }`}
      >
        <div className="mb-1 font-semibold">Elevación 3D · Aptitud</div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Baliza Top 5
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" /> ≥75
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-teal-500" /> 60–74
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-xs bg-red-500/40 ring-1 ring-red-500/50" /> Descartado
          </span>
        </div>
      </div>

      {/* Tooltip interactivo al pasar el cursor */}
      {hoveredSite && hoverCoords && (
        <div
          className={`pointer-events-none absolute z-30 w-60 rounded-xl p-3 text-xs shadow-2xl backdrop-blur-md ${
            isLight
              ? "border border-slate-200 bg-white/95 text-slate-800"
              : "border border-white/15 bg-slate-900/95 text-slate-100"
          }`}
          style={{
            left: Math.min(hoverCoords.x + 14, 520),
            top: Math.max(hoverCoords.y - 14, 56),
          }}
        >
          <div className="flex items-center justify-between border-b border-current/10 pb-1.5">
            <span className="font-mono text-[11px] opacity-60">
              {hoveredSite.h3Index}
            </span>
            {hoveredSite.rank != null && !hoveredSite.excludedBy && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-600 dark:text-emerald-400">
                #{hoveredSite.rank}
              </span>
            )}
          </div>

          {hoveredSite.excludedBy ? (
            <div className="mt-2 space-y-1">
              <span className="inline-block rounded bg-red-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-red-600 dark:text-red-400">
                Excluido
              </span>
              <p className="opacity-80">
                {criteriaLabels.get(hoveredSite.excludedBy) ?? hoveredSite.excludedBy}
              </p>
            </div>
          ) : (
            <div className="mt-2 flex items-baseline justify-between">
              <span className="opacity-70">Puntuación</span>
              <span className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                {(hoveredSite.score ?? 0).toFixed(1)}
                <span className="text-xs font-normal opacity-60"> / 100</span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}