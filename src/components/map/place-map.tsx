"use client";

/**
 * TROZO DE MAPA DEL LUGAR (modo inverso): la comarca nítida y con contorno, el resto velado.
 * Velo = rectángulo del mundo con la comarca como agujero. No interactivo.
 */
import { useMemo } from "react";
import Map, { Layer, Marker, Source } from "react-map-gl/maplibre";
import { setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

const STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
type Shape = number[][][][];

/** Suavizado de Chaikin de un anillo cerrado. */
function chaikin(ring: number[][]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const [a, b] = [ring[i], ring[i + 1]];
    out.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
  }
  out.push(out[0]);
  return out;
}

export default function PlaceMap({ shape, lat, lng }: { shape: Shape; lat: number; lng: number }) {
  const { mask, outline, bounds } = useMemo(() => {
    // Solo anillos exteriores (sin agujeros), sin trozos sueltos pequeños y suavizados (sin dientes de hexágono)
    const rings = shape.map((poly) => poly[0]).sort((x, y) => y.length - x.length);
    const outer = rings.filter((r, i) => i === 0 || r.length > rings[0].length * 0.15).map((r) => chaikin(chaikin(chaikin(r))));
    const pts = outer.flat();
    const lngs = pts.map((p) => p[0]), lats = pts.map((p) => p[1]);
    const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
    return {
      mask: { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [world, ...outer] } },
      outline: { type: "Feature" as const, properties: {}, geometry: { type: "MultiPolygon" as const, coordinates: outer.map((r) => [r]) } },
      bounds: [[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]] as [[number, number], [number, number]],
    };
  }, [shape]);

  return (
    <Map
      initialViewState={{ bounds, fitBoundsOptions: { padding: 36 } }}
      mapStyle={STYLE}
      interactive={false}
      attributionControl={false}
      style={{ width: "100%", height: "100%" }}
      onLoad={(e) => {
        for (const l of e.target.getStyle().layers ?? []) if (/road|rail|building/i.test(l.id) || (l.type === "symbol" && !/place_(town|city|village)/i.test(l.id))) e.target.setLayoutProperty(l.id, "visibility", "none");
      }}
    >
      <Source id="mask" type="geojson" data={mask}>
        <Layer id="mask-fill" type="fill" paint={{ "fill-color": "#0b0b0f", "fill-opacity": 0.55 }} />
      </Source>
      <Source id="comarca" type="geojson" data={outline}>
        <Layer id="comarca-fill" type="fill" paint={{ "fill-color": "#3987e5", "fill-opacity": 0.12 }} />
        <Layer id="comarca-glow" type="line" paint={{ "line-color": "#6da7ec", "line-width": 6, "line-opacity": 0.25, "line-blur": 4 }} />
        <Layer id="comarca-line" type="line" paint={{ "line-color": "#86b6ef", "line-width": 1.5 }} />
      </Source>
      <Marker longitude={lng} latitude={lat} anchor="center">
        <span className="relative flex h-3.5 w-3.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#D4AF37] opacity-60" />
          <span className="relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-white bg-[#D4AF37]" />
        </span>
      </Marker>
    </Map>
  );
}
