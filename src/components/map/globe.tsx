"use client";

/**
 * GLOBO TERRÁQUEO de fondo (MapLibre en proyección globo, mismo mapa base oscuro que el mapa de calor).
 *  - Gira despacio mientras no haya destino.
 *  - Con `target`: deja de girar y vuela hasta allí; al llegar llama a `onArrived`.
 * La longitud se guarda en sessionStorage para que el giro continúe entre la portada y la carga.
 */
import { useEffect, useRef } from "react";
import Map, { type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const DEG_PER_SEC = 4;
const KEY = "globe-lng";
// Luces nocturnas (NASA GIBS, VIIRS Black Marble): gratis y sin clave
const NIGHT_TILES = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png";

export type GlobeTarget = { lng: number; lat: number; zoom: number; offset?: [number, number] };

/** Vuela al destino una sola vez; solo cuenta el "moveend" de ESTE vuelo (el giro también lanza moveend). */
function fly(map: import("maplibre-gl").Map, t: GlobeTarget, onArrived: (() => void) | undefined, flying: { current: boolean }) {
  if (flying.current) return;
  flying.current = true;
  const onEnd = (e: object) => {
    if (!(e as { globeFly?: boolean }).globeFly) return;
    map.off("moveend", onEnd);
    onArrived?.();
  };
  map.on("moveend", onEnd);
  map.flyTo({ center: [t.lng, t.lat], zoom: t.zoom, offset: t.offset, duration: 3200, curve: 1.6, essential: true }, { globeFly: true });
}

export default function Globe({ target, onArrived, zoom = 1.7, lat = 25, nightLights = false }: { target?: GlobeTarget | null; onArrived?: () => void; zoom?: number; lat?: number; nightLights?: boolean }) {
  const ref = useRef<MapRef>(null);
  const flying = useRef(false);

  // Giro continuo
  useEffect(() => {
    if (target) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const map = ref.current?.getMap();
      if (map && !flying.current) {
        const c = map.getCenter();
        const lng = ((c.lng + ((now - last) / 1000) * DEG_PER_SEC + 540) % 360) - 180;
        map.jumpTo({ center: [lng, c.lat] });
        sessionStorage.setItem(KEY, String(lng));
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  // Vuelo al destino (sin esperar a "load")
  useEffect(() => {
    if (!target) return;
    const poll = setInterval(() => {
      const map = ref.current?.getMap();
      if (!map) return;
      clearInterval(poll);
      fly(map, target, onArrived, flying);
    }, 50);
    return () => clearInterval(poll);
  }, [target, onArrived]);

  // Preparar el estilo en cuanto se carga ("style.load"): el evento "load" de MapLibre se retrasa
  // mucho porque el giro continuo mantiene teselas cargando
  useEffect(() => {
    let done = false;
    const poll = setInterval(() => {
      const map = ref.current?.getMap();
      // Espera a que el JSON del estilo esté cargado (no a las teselas)
      let ready = false;
      try { ready = !!map && (map.getStyle()?.layers?.length ?? 0) > 0; } catch { ready = false; }
      if (!map || !ready) return;
      clearInterval(poll);
      const setup = () => {
        if (done) return;
        done = true;
        // Solo continentes y fronteras: sin etiquetas ni carreteras (fondo limpio)
        const layers = map.getStyle().layers ?? [];
        for (const l of layers) if (l.type === "symbol" || /road|rail|building/i.test(l.id)) map.setLayoutProperty(l.id, "visibility", "none");
        if (nightLights && !map.getSource("night")) {
          // Noche: mar y tierra casi negros por debajo de las luces
          for (const l of layers) {
            if (l.type === "fill" && /water/i.test(l.id)) map.setPaintProperty(l.id, "fill-color", "#111317");
            if (l.type === "background") map.setPaintProperty(l.id, "background-color", "#1d2026");
          }
          // Contaminación lumínica de los núcleos urbanos, por debajo de las fronteras
          map.addSource("night", { type: "raster", tiles: [NIGHT_TILES], tileSize: 256, maxzoom: 8, attribution: "NASA Black Marble" });
          const before = layers.find((l) => /boundary/i.test(l.id))?.id;
          map.addLayer({ id: "night", type: "raster", source: "night", paint: { "raster-opacity": 0.9, "raster-contrast": 0.35, "raster-brightness-min": 0.08, "raster-saturation": -0.75 } }, before);
        }
      };
      setup();
    }, 100);
    return () => clearInterval(poll);
  }, [nightLights]);

  const startLng = typeof window !== "undefined" ? Number(sessionStorage.getItem(KEY) ?? -20) : -20;

  return (
    <Map
      ref={ref}
      initialViewState={{ longitude: startLng, latitude: lat, zoom }}
      mapStyle={STYLE}
      projection="globe"
      interactive={false}
      attributionControl={false}
      style={{ width: "100%", height: "100%" }}
    />
  );
}
