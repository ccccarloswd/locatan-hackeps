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

export default function Globe({ target, onArrived, zoom = 1.7, lat = 25 }: { target?: GlobeTarget | null; onArrived?: () => void; zoom?: number; lat?: number }) {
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

  // Vuelo al destino
  useEffect(() => {
    const map = ref.current?.getMap();
    if (!target || !map) return;
    fly(map, target, onArrived, flying);
  }, [target, onArrived]);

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
      onLoad={(e) => {
        const map = e.target;
        // Solo continentes y fronteras: sin etiquetas ni carreteras (fondo limpio)
        for (const l of map.getStyle().layers ?? []) if (l.type === "symbol" || /road|rail|building/i.test(l.id)) map.setLayoutProperty(l.id, "visibility", "none");
        if (target) fly(map, target, onArrived, flying);
      }}
    />
  );
}
