/**
 * MODO INVERSO: "estoy en X, ¿qué negocio monto?".
 *
 *   1. Lugar -> sus zonas (municipio o comarca)                     (determinista)
 *   2. Perfil: en qué destaca frente al resto de Cataluña            (determinista)
 *   3. IA: propone negocios que aprovechan ese perfil, cada uno con las métricas que le importan
 *   4. Encaje: con esas métricas se compara el lugar con TODAS las zonas de Cataluña (determinista)
 *
 * La IA solo elige negocios y métricas; los números (percentiles, puesto) los calculamos nosotros.
 */
import { Agent } from "@mastra/core/agent";
import { z } from "zod";
import type { Opportunities, Opportunity, ZoneTrait } from "../domain/criteria/types";
import { Importance } from "../domain/criteria/types";
import { cellsToMultiPolygon, latLngToCell } from "h3-js";
import { findPlace, type PlaceMatch } from "../domain/place";
import { distanceKm } from "../domain/scoring/diversify";
import { geocode } from "../lib/locatan/geocode";
import { businessFit, zoneProfile, type FitMetric } from "../domain/scoring/fit";
import type { Zone } from "../lib/locatan/dataset";
import { aiCacheKey, normalizeBrief, readAiCache, writeAiCache } from "./ai-cache";
import { getFieldInfos } from "./catalog-context";
import { formatValue } from "./explainer-context";
import { CONTEXT_ONLY, FIXED_DIRECTION } from "./field-policy";
import { AGENT_MODEL } from "./model";

const PROFILE_LINES = 24; // rasgos más distintivos que ve la IA
const SHOWN_TRAITS = 10; // rasgos que se enseñan en la interfaz

const INSTRUCTIONS = `
Eres consultor de desarrollo de negocio en Cataluña. El cliente tiene un LUGAR y pregunta qué negocios le
convienen allí. Te damos los datos en los que ese lugar más se diferencia del resto de Cataluña.

REGLAS
1. Propón 6 negocios VARIADOS (industria, logística, comercio, servicios, turismo, agroalimentario...) que
   aprovechen de verdad los puntos fuertes del lugar y no choquen con sus puntos débiles. Concretos
   ("Centro logístico de última milla", no "Logística"). Evita plantas solares y centros de datos salvo que el
   lugar destaque claramente para ellos.
2. "reasons": 2-3 razones, cada una con un dato del lugar tal cual te lo damos. "risks": 1-2 riesgos.
3. "metrics": 3-6 métricas que más importan para ESE negocio, con su clave EXACTA [field], dirección e importancia.
   Usa solo claves de la lista de métricas disponibles.
4. "brief": 1-2 frases escritas como si el cliente pidiera dónde implantar ese negocio en Cataluña.
5. "traitLabels": nombre corto en español de cada clave que se pide.
6. "profileSummary": 2 frases sobre qué caracteriza el lugar. Todo en ESPAÑOL. No inventes datos.
`.trim();

const aiSchema = (traitFields: string[]) => z.object({
  profileSummary: z.string(),
  // Un nombre por clave (objeto con claves fijas: así la IA no se deja ninguna)
  traitLabels: z.object(Object.fromEntries(traitFields.map((f) => [f, z.string().describe("Nombre corto en español")]))),
  businesses: z.array(
    z.object({
      name: z.string(),
      summary: z.string().describe("Una frase: qué es y por qué aquí"),
      reasons: z.array(z.string()),
      risks: z.array(z.string()),
      metrics: z.array(z.object({ field: z.string(), label: z.string().describe("Nombre corto en español"), direction: z.enum(["higher_better", "lower_better"]), importance: Importance })),
      brief: z.string(),
    }),
  ),
});
type AiOpportunities = z.infer<ReturnType<typeof aiSchema>>;

export class PlaceNotFoundError extends Error {}

/** Contorno de la comarca: unión de sus celdas H3 (GeoJSON MultiPolygon, [lng, lat]). */
function comarcaShape(comarca: string | null, zones: Zone[]): number[][][][] | undefined {
  if (!comarca) return undefined;
  const cells = zones.filter((z) => z.comarca === comarca).map((z) => z.id);
  return cells.length ? cellsToMultiPolygon(cells, true) : undefined;
}

type Place = Omit<PlaceMatch<Zone>, "kind"> & { kind: PlaceMatch<Zone>["kind"] | "address"; lat?: number; lng?: number; note?: string };

/** Dirección concreta -> la zona precalculada (H3) donde cae. */
async function placeFromAddress(address: string, fallbackPlace: string | null, zones: Zone[], h3Res: number): Promise<Place> {
  const g = await geocode(address);
  if (g && "coarse" in g) {
    // Locatan no encuentra la calle pero sí el municipio: usamos el municipio y lo avisamos
    const town = (fallbackPlace && findPlace(fallbackPlace, zones)) || (g.coarse && findPlace(g.coarse, zones));
    if (!town) throw new PlaceNotFoundError(`No encuentro la dirección «${address}»`);
    return { ...town, note: `No hemos localizado la calle exacta; se muestran los datos de ${town.name}.` };
  }
  if (!g) throw new PlaceNotFoundError(`No encuentro la dirección «${address}»`);
  const cell = latLngToCell(g.lat, g.lng, h3Res);
  let zone = zones.find((z) => z.id === cell);
  if (!zone) {
    // Si la celda no tiene datos (borde, mar), la zona con datos más cercana a menos de 5 km
    const near = zones.map((z) => ({ z, d: distanceKm(z, g) })).sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > 5) throw new PlaceNotFoundError(`La dirección «${g.address}» está fuera de Cataluña o de las zonas analizadas`);
    zone = near.z;
  }
  return { name: g.address, comarca: g.comarca ?? zone.comarca, kind: "address", zones: [zone], lat: g.lat, lng: g.lng };
}

export async function findOpportunities(
  brief: string,
  where: { place: string | null; address?: string | null; h3Res: number },
  zones: Zone[],
  opts: { model?: string } = {},
): Promise<{ opportunities: Opportunities; ms: number; cached: boolean }> {
  const t0 = Date.now();
  const placeQuery = where.place;
  const place: Place | null = where.address ? await placeFromAddress(where.address, placeQuery, zones, where.h3Res) : placeQuery ? findPlace(placeQuery, zones) : null;
  if (!place) throw new PlaceNotFoundError(placeQuery ? `No encuentro «${placeQuery}» entre los municipios y comarcas de Cataluña` : "No se indica ningún municipio, comarca ni dirección de Cataluña");

  const infos = getFieldInfos().filter((f) => f.type === "number");
  const numericFields = new Set(infos.map((f) => f.key));
  const profile = zoneProfile(place.zones, zones, [...numericFields]);
  const fmt = (field: string, mean: number, unit: string | null) => formatValue({ status: "ok", value: mean, unit, source: null, vintage: null, confidence: null });
  const lines = profile.slice(0, PROFILE_LINES).map((p) => `- [${p.field}] ${fmt(p.field, p.mean, p.unit)} · más alto que el ${p.percentile} % de las zonas de Cataluña`);
  const usable = infos.filter((f) => !CONTEXT_ONLY.has(f.key)).map((f) => `[${f.key}] ${f.description.slice(0, 90)}`);

  const context = [
    `PETICIÓN DEL CLIENTE:\n${brief}`,
    place.kind === "address"
      ? `LUGAR: terreno en ${place.name} (datos de su zona de ~5 km²)`
      : `LUGAR: ${place.name}${place.kind === "municipality" && place.comarca ? ` (${place.comarca})` : ""} · ${place.zones.length} zonas de ~5 km²`,
    `PERFIL (lo más distintivo frente al resto de Cataluña):\n${lines.join("\n")}`,
    `MÉTRICAS DISPONIBLES para "metrics":\n${usable.join("\n")}`,
  ].join("\n\n");

  const model = opts.model ?? AGENT_MODEL;
  const key = aiCacheKey("opportunities", [normalizeBrief(brief), model, INSTRUCTIONS, context]);
  let ai = readAiCache<AiOpportunities>(key);
  const cached = !!ai;
  if (!ai) {
    const agent = new Agent({ id: "opportunities", name: "Buscador de negocios", instructions: INSTRUCTIONS, model });
    const schema = aiSchema(profile.slice(0, SHOWN_TRAITS).map((p) => p.field));
    const res = await agent.generate(context, { structuredOutput: { schema }, modelSettings: { temperature: 0 } });
    const parsed = schema.safeParse(res.object);
    if (!parsed.success) throw new Error(`La IA devolvió los negocios con formato incorrecto: ${parsed.error.message}`);
    ai = parsed.data;
  }

  // Encaje de cada negocio: métricas válidas -> comparación con toda Cataluña
  const placeIds = new Set(place.zones.map((z) => z.id));
  const businesses: Opportunity[] = ai.businesses.flatMap((b) => {
    const seen = new Set<string>();
    const metrics = b.metrics.filter((m) => numericFields.has(m.field) && !CONTEXT_ONLY.has(m.field) && !seen.has(m.field) && seen.add(m.field));
    if (metrics.length < 2) return [];
    const fm: FitMetric[] = metrics.map((m) => ({ field: m.field, direction: FIXED_DIRECTION[m.field] ?? m.direction, importance: m.importance }));
    const fit = businessFit(placeIds, zones, fm);
    return [{
      name: b.name, summary: b.summary, reasons: b.reasons, risks: b.risks, brief: b.brief,
      fitPct: fit.fitPct, rank: fit.rank, of: fit.of,
      metrics: metrics.map((m) => ({ field: m.field, label: m.label, importance: m.importance, betterThanPct: fit.perMetric.get(m.field) ?? null })),
    }];
  });
  if (!businesses.length) throw new Error("La IA no propuso ningún negocio con métricas válidas");
  if (!cached) writeAiCache(key, ai);

  const labels = new Map(Object.entries(ai.traitLabels as Record<string, string>));
  for (const b of ai.businesses) for (const m of b.metrics) if (!labels.has(m.field)) labels.set(m.field, m.label);
  const traits: ZoneTrait[] = profile.slice(0, SHOWN_TRAITS).map((p) => {
    const dir = FIXED_DIRECTION[p.field];
    return { field: p.field, label: labels.get(p.field) ?? p.field, value: fmt(p.field, p.mean, p.unit), percentile: p.percentile, // ventaja si no hay más de la mitad de zonas mejores
      good: dir ? (dir === "higher_better" ? p.higherPct <= 50 : p.percentile <= 50) : null };
  });
  const c = place.zones.reduce((a, z) => ({ lat: a.lat + z.lat / place.zones.length, lng: a.lng + z.lng / place.zones.length }), { lat: 0, lng: 0 });

  return {
    opportunities: {
      place: { name: place.name, comarca: place.comarca, kind: place.kind, zones: place.zones.length, note: place.note, shape: comarcaShape(place.comarca, zones), lat: place.lat ?? c.lat, lng: place.lng ?? c.lng },
      profileSummary: ai.profileSummary,
      traits,
      businesses: businesses.sort((a, b) => b.fitPct - a.fitPct),
    },
    ms: Date.now() - t0,
    cached,
  };
}
