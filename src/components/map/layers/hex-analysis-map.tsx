"use client";

/**
 * MAPA DEL ANÁLISIS (idea visual de Miquel, adaptada al contrato `Analysis`):
 *  - Mapa de calor: gradiente continuo interpolado (media ponderada de las zonas vecinas) de rojo a verde
 *    según el percentil de TODAS las zonas válidas (analysis.mapCells). Las descartadas no se pintan.
 *  - Relieve: columnas 3D en el top 10 (altura = puntuación) y balizas giratorias en el top 5 + seleccionado.
 *  - Etiquetas flotantes del top 3, vista 3/4 ↔ 2D, tema oscuro/claro, filtros y tooltip.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Map, { Layer, Marker, NavigationControl, ScaleControl, Source, useControl, type MapRef } from "react-map-gl/maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import { setWorkerUrl, type Map as MaplibreMap } from "maplibre-gl";
import { MapboxOverlay, type MapboxOverlayProps } from "@deck.gl/mapbox";
import { ColumnLayer, ScatterplotLayer } from "@deck.gl/layers";
import { SimpleMeshLayer } from "@deck.gl/mesh-layers";
import type { PickingInfo } from "@deck.gl/core";
import { Box, Compass, Filter, Moon, RotateCcw, Sun } from "lucide-react";
import type { Analysis, MapCell, Site } from "@/domain/criteria/types";
import { create3DBeaconMesh } from "../pin-mesh";
import { buildHeatRaster, rampCss } from "../heat-raster";
import { pillarRgb, REST_COLOR, TOP3_COLORS } from "../colors";


// Turbopack no sirve el worker de MapLibre: lo servimos desde /public (lo copia `npm install`, ver postinstall)
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

type FilterMode = "all" | "top10";
type MapTheme = "dark" | "light";
type RGBA = [number, number, number, number];


export interface HexAnalysisMapProps {
  analysis: Analysis;
  selectedSiteId: string | null;
  onSelectSite: (siteId: string | null) => void;
  /** Se llama una vez cuando el mapa ya está pintado, con su vista (para que el globo acabe en la misma). */
  onReady?: (view: { lng: number; lat: number; zoom: number; offset: [number, number] }) => void;
  /** Al pasar a true, transición suave a la vista 3/4 (tras la intro del globo). */
  tiltTo3D?: boolean;
}

const BASEMAPS: Record<MapTheme, string> = {
  dark: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
};
/**
 * El gradiente va justo debajo de la primera capa de LÍNEAS del mapa base de CARTO (ríos): así quedan por
 * encima ríos, agua, carreteras, fronteras y nombres, y las zonas se entienden.
 */
const FIRST_LINE_LAYER = "waterway";
const CAMERA_3D = { pitch: 55, bearing: -25 };
const CAT_BOUNDS: [[number, number], [number, number]] = [[0.16, 40.52], [3.33, 42.86]];
const TOP_COLUMNS = 10;
const TOP_BEACONS = 5;
const TOP_LABELS = 3;

/** Rojo → ámbar → verde según el percentil (0 = peor, 1 = mejor). Luminosidad distinta para daltónicos. */
export function percentileColor(p: number, alpha = 200): RGBA {
  const red = [220, 38, 38], amber = [245, 158, 11], green = [16, 185, 129];
  const [a, b, t] = p < 0.5 ? [red, amber, p / 0.5] : [amber, green, (p - 0.5) / 0.5];
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)).concat(alpha) as RGBA;
}

/** Los mocks antiguos no traen mapCells: se construyen a partir de los sitios. */
function cellsOf(analysis: Analysis): MapCell[] {
  if (analysis.mapCells?.length) return analysis.mapCells;
  const ranked = analysis.sites.filter((s) => s.rank !== null).length;
  return analysis.sites.map((s) => ({
    id: s.id, lat: s.lat, lng: s.lng, municipality: s.municipality, score: s.score,
    percentile: s.rank !== null ? (ranked > 1 ? 1 - (s.rank - 1) / (ranked - 1) : 1) : null,
    rank: s.rank, excluded: s.excludedBy.length > 0,
  }));
}

function DeckGLOverlay(props: MapboxOverlayProps) {
  const overlay = useControl<MapboxOverlay>(() => new MapboxOverlay(props));
  overlay.setProps(props);
  return null;
}

export function HexAnalysisMap({ analysis, selectedSiteId, onSelectSite, onReady, tiltTo3D }: HexAnalysisMapProps) {
  const mapRef = useRef<MapRef | null>(null);
  const [hovered, setHovered] = useState<{ cell: MapCell; x: number; y: number } | null>(null);
  const [is3D, setIs3D] = useState(false); // 2D por defecto: continúa la vista cenital del globo
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [theme, setTheme] = useState<MapTheme>("dark");
  const [spin, setSpin] = useState(0);
  const [zoom, setZoom] = useState(8.4);
  // Pilares y balizas crecen al alejarse para verse siempre (tamaño fijo en pantalla a partir de zoom 10)
  const markerScale = Math.max(1, 2 ** (10 - zoom));
  const [comarques, setComarques] = useState<GeoJSON.FeatureCollection | null>(null);
  const beaconMesh = useMemo(() => create3DBeaconMesh(6), []);
  const isLight = theme === "light";

  const cells = useMemo(() => cellsOf(analysis), [analysis]);
  const topSites = useMemo(
    () => analysis.sites.filter((s) => s.rank !== null).sort((a, b) => a.rank! - b.rank!),
    [analysis.sites],
  );
  const siteById = useMemo(() => new globalThis.Map(analysis.sites.map((s) => [s.id, s])), [analysis.sites]);

  const visibleCells = useMemo(() => {
    if (filterMode === "top10") return cells.filter((c) => c.rank !== null && c.rank <= TOP_COLUMNS);
    return cells;
  }, [cells, filterMode]);

  const columns = topSites.slice(0, TOP_COLUMNS);
  const selected = selectedSiteId ? (siteById.get(selectedSiteId) ?? null) : null;
  const beacons = useMemo(() => {
    const list = topSites.slice(0, TOP_BEACONS);
    if (selected && !list.includes(selected)) list.push(selected);
    return list;
  }, [topSites, selected]);
  const labels = useMemo(() => {
    const list = topSites.slice(0, TOP_LABELS);
    if (selected && !list.includes(selected)) list.push(selected);
    return list;
  }, [topSites, selected]);

  // Gradiente continuo (se recalcula solo si cambian las zonas visibles)
  const heat = useMemo(() => buildHeatRaster(visibleCells, { light: isLight }), [visibleCells, isLight]);
  const heatUrl = useMemo(() => heat?.canvas.toDataURL("image/png"), [heat]);
  // Esquinas de la imagen: arriba-izq, arriba-der, abajo-der, abajo-izq
  const heatCoords = useMemo(() => {
    if (!heat) return undefined;
    const [w, sLat, e, n] = heat.bounds;
    return [[w, n], [e, n], [e, sLat], [w, sLat]] as [[number, number], [number, number], [number, number], [number, number]];
  }, [heat]);

  // Tamaño por puesto: 1.º un poco más grande que el 2.º, este que el 3.º; el resto, iguales
  const rankSize = (rank: number | null) => (rank === 1 ? 1.3 : rank === 2 ? 1.2 : rank === 3 ? 1.1 : 1);
  const height = (s: Site) => (400 + s.score * 30 + (s.id === selectedSiteId ? 350 : 0)) * markerScale * rankSize(s.rank);

  // Contornos y nombres de comarca (se piden una vez)
  useEffect(() => {
    fetch("/api/comarques")
      .then((r) => (r.ok ? r.json() : null))
      .then(setComarques)
      .catch(() => setComarques(null));
  }, []);

  // Giro suave de las balizas
  useEffect(() => {
    if (!is3D) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setSpin((a) => (a + ((now - last) / 1000) * 28) % 360);
      last = now;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [is3D]);

  // Encuadre inicial: las zonas válidas
  // Vista inicial: Cataluña entera, en 2D (la misma en la que acaba el zoom del globo)
  const initialView = useMemo(() => ({ bounds: CAT_BOUNDS, fitBoundsOptions: { padding: 24 }, pitch: 0, bearing: 0 }), []);

  // Vuelo al sitio seleccionado
  useEffect(() => {
    const target = selectedSiteId ? cells.find((c) => c.id === selectedSiteId) : null;
    if (!target || !mapRef.current) return;
    mapRef.current.flyTo({ center: [target.lng, target.lat], zoom: Math.max(mapRef.current.getZoom(), 10.5), pitch: is3D ? CAMERA_3D.pitch : 0, duration: 900 });
  }, [selectedSiteId, cells, is3D]);

  // Etiquetas del mapa base: por encima del gradiente y más legibles (municipios = lo que interesa)
  const styleLabels = useCallback(
    (map: MaplibreMap, light: boolean) => {
      const layers = map.getStyle().layers ?? [];
      // Ríos y fronteras visibles también con poco zoom (por defecto solo aparecen al acercarse)
      for (const id of ["waterway", "boundary_county", "boundary_state", "boundary_country_inner"])
        if (map.getLayer(id)) {
          map.setLayerZoomRange(id, 0, 24);
          map.setPaintProperty(id, "line-opacity", 0.9);
        }
      // Solo ríos, agua y comarcas: se ocultan carreteras, tren, pistas, edificios y fronteras de provincia
      for (const l of layers)
        if (/^(road|bridge|tunnel|rail|aeroway|building|roadname|housenumber)/.test(l.id))
          map.setLayoutProperty(l.id, "visibility", "none");
      for (const l of layers) {
        if (l.type !== "symbol" || !/place|label/i.test(l.id)) continue;
        map.setPaintProperty(l.id, "text-color", light ? "#0f172a" : "#f1f5f9");
        map.setPaintProperty(l.id, "text-halo-color", light ? "rgba(255,255,255,0.95)" : "rgba(2,6,23,0.9)");
        map.setPaintProperty(l.id, "text-halo-width", 1.6);
      }
    },
    [],
  );

  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const apply = () => styleLabels(map, isLight);
    map.once("style.load", apply);
    return () => {
      map.off("style.load", apply);
    };
  }, [isLight, styleLabels]);

  const toggle3D = useCallback(() => {
    setIs3D((prev) => {
      mapRef.current?.easeTo({ pitch: prev ? 0 : CAMERA_3D.pitch, bearing: prev ? 0 : CAMERA_3D.bearing, duration: 650 });
      return !prev;
    });
  }, []);

  // Tras la intro del globo: paso suave de 2D a la vista 3/4
  const tilted = useRef(false);
  useEffect(() => {
    if (!tiltTo3D || tilted.current || !mapRef.current) return;
    tilted.current = true;
    setIs3D(true);
    // Encuadra Cataluña entera ya inclinada
    mapRef.current.fitBounds(CAT_BOUNDS, { padding: 30, pitch: CAMERA_3D.pitch, bearing: CAMERA_3D.bearing, duration: 2000 });
  }, [tiltTo3D]);

  const resetCamera = useCallback(() => {
    mapRef.current?.fitBounds(CAT_BOUNDS, { padding: 24, pitch: is3D ? CAMERA_3D.pitch : 0, bearing: is3D ? CAMERA_3D.bearing : 0, duration: 800 });
  }, [is3D]);

  const onHover = useCallback((info: PickingInfo<MapCell | Site>) => {
    const o = info.object;
    if (!o) return setHovered(null);
    const cell = "excluded" in o ? o : cells.find((c) => c.id === o.id);
    if (cell) setHovered({ cell, x: info.x, y: info.y });
  }, [cells]);

  const onClick = useCallback(
    (info: PickingInfo<MapCell | Site>) => {
      if (info.object) onSelectSite(info.object.id === selectedSiteId ? null : info.object.id);
    },
    [onSelectSite, selectedSiteId],
  );

  const layers = useMemo(
    () => [
      // 1. El mapa de calor es una capa nativa de MapLibre (<Source type="image">), debajo de los nombres.

      // 1b. Capa invisible para el tooltip y el clic en cualquier zona
      new ScatterplotLayer<MapCell>({
        id: "pick-zones",
        data: visibleCells,
        getPosition: (c) => [c.lng, c.lat],
        radiusUnits: "meters",
        getRadius: 1300,
        getFillColor: [0, 0, 0, 0],
        pickable: true,
        onHover,
        onClick,
      }),

      // 1c. Anillo sobre la zona seleccionada
      new ScatterplotLayer<MapCell>({
        id: "selected-ring",
        data: cells.filter((c) => c.id === selectedSiteId),
        getPosition: (c) => [c.lng, c.lat],
        radiusUnits: "meters",
        getRadius: 1500,
        filled: false,
        stroked: true,
        getLineColor: [255, 255, 255, 230],
        lineWidthMinPixels: 2,
      }),

      // 2. Columnas 3D del top 10 (altura = puntuación)
      ...[1, 2, 3, null].map((r) => new ColumnLayer<Site>({
        id: `top-columns-${r ?? "rest"}`,
        visible: is3D,
        data: columns.filter((c) => (r === null ? (c.rank ?? 99) > 3 : c.rank === r)),
        diskResolution: 6,
        radius: 420 * markerScale * rankSize(r),
        extruded: is3D,
        pickable: true,
        elevationScale: is3D ? 1 : 0,
        getPosition: (s) => [s.lng, s.lat],
        getElevation: height,
        getFillColor: (s) => [...pillarRgb(s.rank), s.id === hovered?.cell.id || s.id === selectedSiteId ? 255 : 235] as RGBA, // el seleccionado mantiene su color (oro, plata, bronce...)
        material: { ambient: 0.6, diffuse: 0.7, shininess: 48, specularColor: [255, 255, 255] },
        transitions: { getFillColor: 250 }, // sin transición de altura: así sigue al zoom al instante
        updateTriggers: { getFillColor: [selectedSiteId, hovered?.cell.id, isLight], getElevation: [selectedSiteId, markerScale] },
        onHover,
        onClick,
      })),

      // 2b. Vista 2D (cenital): círculos con borde blanco, tamaño por puesto, legibles desde arriba
      new ScatterplotLayer<Site>({
        id: "top-dots-2d",
        visible: !is3D,
        data: columns,
        getPosition: (s) => [s.lng, s.lat],
        radiusUnits: "pixels",
        getRadius: (s) => 9 * rankSize(s.rank) * (s.id === selectedSiteId ? 1.3 : 1),
        getFillColor: (s) => [...pillarRgb(s.rank), 255] as RGBA,
        stroked: true,
        getLineColor: (s) => (s.id === selectedSiteId ? [14, 165, 233, 255] : [255, 255, 255, 255]),
        lineWidthUnits: "pixels",
        getLineWidth: 2.5,
        pickable: true,
        onHover,
        onClick,
        updateTriggers: { getRadius: [selectedSiteId], getLineColor: [selectedSiteId] },
      }),

      // 3. Balizas giratorias sobre el top 5 y el seleccionado
      new SimpleMeshLayer<Site>({
        id: "beacons",
        data: is3D ? beacons : [],
        mesh: beaconMesh,
        pickable: true,
        sizeScale: 320 * markerScale,
        getPosition: (s) => [s.lng, s.lat, height(s) + 220 * markerScale],
        getColor: (s) => [...pillarRgb(s.rank), 255] as RGBA,
        getOrientation: (s) => [0, (spin + (s.rank ?? 1) * 45) % 360, 0],
        getScale: (s) => { const k = rankSize(s.rank) * (s.id === selectedSiteId ? 1.2 : 1); return [k, k, k]; },
        material: { ambient: 0.55, diffuse: 0.85, shininess: 64, specularColor: [255, 255, 255] },
        updateTriggers: { getOrientation: [spin], getColor: [selectedSiteId, isLight], getScale: [selectedSiteId], getPosition: [selectedSiteId, markerScale] },
        onHover,
        onClick,
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleCells, cells, columns, beacons, beaconMesh, is3D, isLight, selectedSiteId, hovered?.cell.id, spin, onHover, onClick, heat, markerScale],
  );

  const panelCls = isLight ? "border border-slate-200/80 bg-white/90 text-slate-700" : "border border-white/10 bg-slate-900/85 text-slate-200";
  const hoverBtn = isLight ? "hover:bg-slate-100" : "hover:bg-white/10";

  return (
    <div className={`relative h-full w-full overflow-hidden rounded-2xl border shadow-xl ${isLight ? "border-slate-200 bg-slate-100" : "border-slate-800 bg-slate-950"}`}>
      <Map
        ref={mapRef}
        initialViewState={initialView}
        mapStyle={BASEMAPS[theme]}
        style={{ width: "100%", height: "100%" }}
        maxPitch={75}
        // Reescalado DURANTE la animación (pasos de 0,05 para no repintar en cada fotograma sin cambios)
        onZoom={(e) => setZoom(Math.round(e.viewState.zoom * 20) / 20)}
        onLoad={(e) => {
          const map = e.target;
          styleLabels(map, theme === "light");
          // Listo = todo pintado ("idle"), o como mucho 2,5 s después de cargar (red lenta)
          let sent = false;
          const ready = () => {
            if (sent) return;
            sent = true;
            const c = map.getCenter();
            const r = map.getContainer().getBoundingClientRect();
            onReady?.({ lng: c.lng, lat: c.lat, zoom: map.getZoom(), offset: [r.left + r.width / 2 - window.innerWidth / 2, r.top + r.height / 2 - window.innerHeight / 2] });
          };
          map.once("idle", ready);
          setTimeout(ready, 2500);
        }}
      >
        {heat && (
          <Source id="heat" type="image" url={heatUrl!} coordinates={heatCoords!}>
            <Layer
              id="heat-gradient"
              type="raster"
              beforeId={FIRST_LINE_LAYER}
              paint={{ "raster-opacity": isLight ? 0.6 : 0.72, "raster-resampling": "linear", "raster-fade-duration": 0 }}
            />
          </Source>
        )}
        {comarques && (
          <Source id="comarques" type="geojson" data={comarques}>
            <Layer
              id="comarca-label"
              type="symbol"
              filter={["==", ["get", "kind"], "label"]}
              maxzoom={10.5}
              layout={{
                "text-field": ["upcase", ["get", "name"]],
                "text-font": ["Montserrat SemiBold", "Open Sans Bold", "Noto Sans Regular"],
                "text-size": ["interpolate", ["linear"], ["zoom"], 7, 10, 10, 14],
                "text-letter-spacing": 0.12,
              }}
              paint={{
                "text-color": isLight ? "#0f172a" : "#e2e8f0",
                "text-opacity": 0.8,
                "text-halo-color": isLight ? "rgba(255,255,255,0.9)" : "rgba(2,6,23,0.85)",
                "text-halo-width": 1.4,
              }}
            />
          </Source>
        )}
        <DeckGLOverlay layers={layers} />

        {labels.map((s) => {
            const isSel = s.id === selectedSiteId;
            return (
              <Marker key={s.id} longitude={s.lng} latitude={s.lat} anchor="bottom" offset={[0, is3D ? -58 : -14]}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSite(isSel ? null : s.id);
                  }}
                  className="group flex flex-col items-center focus:outline-none"
                >
                  <div
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur-md transition-transform group-hover:scale-105 ${
                      isSel ? "bg-sky-600 text-white ring-2 ring-white" : isLight ? "bg-white/95 text-slate-900 ring-1 ring-slate-900/10" : "bg-slate-900/90 text-slate-100 ring-1 ring-white/15"
                    }`}
                  >
                    <span className="rounded-full px-1.5 text-[10px] font-bold text-slate-950" style={{ background: `rgb(${pillarRgb(s.rank).join(",")})` }}>#{s.rank}</span>
                    <span>{s.municipality}</span>
                    <span className="opacity-60">{s.score.toFixed(1)}</span>
                    {(() => {
                      const sv = analysis.savings?.sites.find((x) => x.siteId === s.id);
                      return sv ? <span className="rounded-full bg-[#D4AF37] px-1.5 text-[10px] font-bold text-slate-950">−{sv.totalPct.toLocaleString("es-ES")} % costes</span> : null;
                    })()}
                  </div>
                  <div className={`h-4 w-0.5 ${isSel ? "bg-sky-500" : "bg-slate-500/80"}`} />
                </button>
              </Marker>
            );
          })}

        <NavigationControl position="bottom-right" visualizePitch />
        <ScaleControl position="bottom-left" />
      </Map>

      <div
        className="pointer-events-none absolute inset-0"
        style={{ boxShadow: isLight ? "inset 0 0 60px rgba(15,23,42,0.08)" : "inset 0 0 80px rgba(2,6,23,0.6)" }}
      />

      {/* Controles */}
      <div className="pointer-events-none absolute left-3.5 right-3.5 top-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className={`pointer-events-auto flex items-center gap-1 rounded-xl p-1 shadow-lg backdrop-blur-md ${panelCls}`}>
          <span className="px-2 text-slate-400">
            <Filter className="h-3.5 w-3.5" />
          </span>
          {(
            [
              { id: "all", label: `Todas (${cells.length})` },
              { id: "top10", label: "Top 10" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${filterMode === tab.id ? "bg-emerald-500 text-white" : hoverBtn}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className={`pointer-events-auto flex items-center gap-1 rounded-xl p-1 shadow-lg backdrop-blur-md ${panelCls}`}>
          <button type="button" onClick={toggle3D} className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${is3D ? "bg-sky-500 text-white" : hoverBtn}`}>
            {is3D ? <><Box className="h-3.5 w-3.5" /> Vista 3/4</> : <><Compass className="h-3.5 w-3.5" /> Vista 2D</>}
          </button>
          <button type="button" onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))} className={`rounded-lg p-1.5 ${hoverBtn}`} title="Cambiar tema del mapa">
            {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
          </button>
          <button type="button" onClick={resetCamera} className={`rounded-lg p-1.5 ${hoverBtn}`} title="Volver a la vista inicial">
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Leyenda */}
      <div className={`pointer-events-none absolute bottom-10 left-3.5 rounded-xl px-3 py-2 text-[11px] shadow-lg backdrop-blur-md ${panelCls}`}>
        <div className="mb-1.5 font-semibold">Aptitud de cada zona</div>
        <div className="h-2 w-44 rounded-full" style={{ background: rampCss(isLight) }} />
        <div className="mt-1 flex w-44 justify-between opacity-70">
          <span>Menos apta</span>
          <span>Más apta</span>
        </div>
        <div className="mt-1.5 flex items-center gap-3 opacity-80">
          {TOP3_COLORS.map((c, i) => (
            <span key={i} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: `rgb(${c.join(",")})` }} /> {i + 1}.º</span>
          ))}
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: `rgb(${REST_COLOR.join(",")})` }} /> Top 10</span>
          <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-slate-500/60" /> Descartada</span>
        </div>
      </div>

      {/* Tooltip */}
      {hovered && (
        <div
          className={`pointer-events-none absolute z-30 w-56 rounded-xl p-3 text-xs shadow-2xl backdrop-blur-md ${isLight ? "border border-slate-200 bg-white/95 text-slate-800" : "border border-white/15 bg-slate-900/95 text-slate-100"}`}
          style={{ left: hovered.x + 14, top: Math.max(hovered.y - 14, 56) }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{hovered.cell.municipality ?? "Zona"}</span>
            {hovered.cell.rank !== null && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-500">#{hovered.cell.rank}</span>}
          </div>
          {hovered.cell.excluded ? (
            <p className="mt-1.5 text-red-400">Descartada por un requisito</p>
          ) : (
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="opacity-70">Mejor que el {Math.round((hovered.cell.percentile ?? 0) * 100)}%</span>
              <span className="text-base font-bold text-emerald-500">{hovered.cell.score.toFixed(1)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
