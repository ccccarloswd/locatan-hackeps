/**
 * PIPELINE DEL ANÁLISIS (solo servidor):
 *
 *   const id = startAnalysis("Queremos abrir una bodega...")   // responde al momento
 *   getAnalysis(id)                                              // estado, traza y resultados
 *
 *   1. IA intérprete -> criterios, requisitos, avisos       (lo lento, ~50 s)
 *   2. Zonas de Cataluña en memoria, filtradas por comarcas
 *   3. Puntuación de todas las zonas                        (< 0,2 s)
 *   4. Analysis: top 20 con todo el detalle + todas las zonas en versión ligera para el mapa
 *
 * Los análisis se guardan en memoria y en .cache/analyses/<id>.json.
 * Si la IA falla: status "error" con el mensaje (sin plan B).
 */
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { listComarques } from "../agent/catalog-context";
import { EXPLAIN_TOP, explainSites } from "../agent/explainer";
import { interpretProposal, InterpreterError } from "../agent/interpreter";
import { estimateSavings } from "../agent/savings";
import { findOpportunities } from "../agent/opportunities";
import { routeBrief } from "../agent/router";
import { AGENT_MODEL } from "../agent/model";
import type { AgentStep, Analysis, Interpretation, MapCell, Site } from "../domain/criteria/types";
import { pickSpreadTop } from "../domain/scoring/diversify";
import { scoreSites } from "../domain/scoring/score";
import { getCatalonia } from "../lib/locatan/dataset";

export const TOP_N = 30; // 30 para poder calcular el estándar del ahorro (puestos 5-30)
/** Distancia mínima entre los sitios del top (km). */
export const MIN_SPREAD_KM = 10;
const DIR = path.join(process.cwd(), ".cache", "analyses");

type Entry = { analysis: Analysis; allSites: Site[] };
const g = globalThis as unknown as { __analyses?: Map<string, Entry> };
const store: Map<string, Entry> = (g.__analyses ??= new Map<string, Entry>());

const EMPTY_INTERPRETATION: Interpretation = {
  summary: "", businessType: "", templateId: null, region: null, assumptions: [], clarifyingQuestions: [], criteria: [],
};

function persist(id: string) {
  const e = store.get(id);
  if (!e) return;
  mkdirSync(DIR, { recursive: true });
  writeFileSync(path.join(DIR, `${id}.json`), JSON.stringify(e.analysis));
}

/** Estado actual de un análisis (de memoria o, si el servidor se reinició, del disco). */
export function getAnalysis(id: string): Analysis | null {
  const e = store.get(id);
  if (e) return e.analysis;
  const file = path.join(DIR, `${path.basename(id)}.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf-8")) as Analysis) : null;
}

/** Detalle completo de cualquier zona de un análisis terminado (también las que no están en el top). */
export function getSiteDetail(id: string, h3: string): Site | null {
  return store.get(id)?.allSites.find((s) => s.id === h3) ?? getAnalysis(id)?.sites.find((s) => s.id === h3) ?? null;
}

/** Empieza un análisis en segundo plano y devuelve su id al momento. */
export function startAnalysis(brief: string): string {
  const id = randomUUID().slice(0, 8);
  const analysis: Analysis = {
    id, createdAt: new Date().toISOString(), status: "interpreting", brief, interpretation: EMPTY_INTERPRETATION,
    h3Res: 7, sites: [], agentTrace: [], chat: [], stats: { candidates: 0, excluded: 0, locatanCalls: 0, costEurCents: 0 },
  };
  store.set(id, { analysis, allSites: [] });
  void runAnalysis(id); // no se espera: el navegador irá preguntando el estado
  return id;
}

/** Ejecuta el análisis completo (exportado para poder probarlo sin HTTP). */
export async function runAnalysis(id: string): Promise<Analysis> {
  const entry = store.get(id)!;
  const a = entry.analysis;
  const trace = (type: AgentStep["type"], title: string, extra: Partial<AgentStep> = {}) =>
    a.agentTrace.push({ at: new Date().toISOString(), type, title, ...extra });

  try {
    // 0. Datos de Cataluña (en memoria tras la primera vez)
    const catalonia = getCatalonia();
    a.h3Res = catalonia.h3Res;
    const zoneValues = catalonia.zones.map((z) => z.values);
    trace("tool_result", `Datos cargados: ${catalonia.zones.length} zonas de Cataluña`, { tool: "locatan", detail: `${catalonia.stats.ms} ms` });

    // 0b. ¿Busca sitio para un negocio o negocio para un sitio?
    const route = await routeBrief(a.brief);
    a.mode = route.mode;
    if (route.mode === "business_search") {
      trace("thought", `Modo inverso: qué negocios encajan en ${route.address ?? route.place ?? "el lugar indicado"}`, { detail: `Modelo ${AGENT_MODEL}` });
      a.status = "scoring";
      const o = await findOpportunities(a.brief, { place: route.place, address: route.address, h3Res: catalonia.h3Res }, catalonia.zones);
      a.opportunities = o.opportunities;
      a.interpretation = { ...EMPTY_INTERPRETATION, summary: `Negocios para ${o.opportunities.place.name}`, region: o.opportunities.place.name };
      trace("message", `${o.opportunities.businesses.length} negocios comparados con ${catalonia.zones.length} zonas de Cataluña`, { detail: o.cached ? "reutilizado" : `${(o.ms / 1000).toFixed(1)} s` });
      a.status = "done";
      persist(id);
      return a;
    }

    // 1. IA intérprete
    trace("thought", "Interpretando la propuesta", { detail: `Modelo ${AGENT_MODEL}` });
    const r = await interpretProposal(a.brief, { zones: zoneValues, comarques: listComarques(zoneValues) });
    a.interpretation = r.interpretation;
    a.notes = r.notes;
    if (r.attempts > 1) trace("thought", "La IA ha corregido su primera respuesta", { detail: r.firstAttemptErrors.join(" · ") });
    const soft = r.interpretation.criteria.filter((c) => c.kind === "soft");
    const hard = r.interpretation.criteria.filter((c) => c.kind === "hard");
    trace("message", `${r.interpretation.summary}`, { detail: `${soft.length} métricas en ${r.interpretation.groups?.length ?? 0} criterios · ${hard.filter((c) => c.severity === "exclude").length} requisitos · ${hard.filter((c) => c.severity === "warn").length} avisos · ${r.cached ? "misma propuesta que un análisis anterior: interpretación reutilizada" : `${(r.ms / 1000).toFixed(1)} s`}` });

    // 2. Región
    a.status = "screening";
    const comarques = r.interpretation.comarques ?? [];
    // Se puntúa SIEMPRE toda Cataluña (mapa de calor completo); la región del cliente solo acota el top
    const zones = catalonia.zones;
    const inRegion = (s: { comarca?: string | null }) => !comarques.length || (!!s.comarca && comarques.includes(s.comarca));
    trace("tool_call", `Comparando ${zones.length} zonas de Cataluña`, { detail: comarques.length ? `Top dentro de: ${comarques.join(", ")}` : "Top en toda Cataluña" });

    // 3. Puntuación
    a.status = "scoring";
    const t0 = performance.now();
    const { sites, exclusionsByCriterion } = scoreSites(zones, r.interpretation.criteria, r.interpretation.groups ?? []);
    const excluded = sites.filter((s) => s.excludedBy.length).length;
    trace("tool_result", `${sites.length - excluded} zonas válidas · ${excluded} descartadas por requisitos`, { detail: `${Math.round(performance.now() - t0)} ms` });

    // 4. Resultado
    entry.allSites = sites;
    // Top con zonas SEPARADAS (≥ MIN_SPREAD_KM entre sí): muchos pilares juntos pierden efecto
    a.sites = pickSpreadTop(sites.filter(inRegion), TOP_N, MIN_SPREAD_KM);
    const topRank = new Map(a.sites.map((s) => [s.id, s.rank]));
    a.mapCells = sites.map(
      (s): MapCell => ({ id: s.id, lat: s.lat, lng: s.lng, municipality: s.municipality, score: s.score, percentile: s.percentile ?? null, rank: topRank.get(s.id) ?? null, excluded: s.excludedBy.length > 0 }),
    );
    a.stats = { candidates: sites.length, excluded, exclusionsByCriterion, locatanCalls: 0, costEurCents: 0 };

    // 5. Explicaciones de los mejores sitios (si fallan, el ranking sigue siendo válido)
    if (a.sites.length) {
      a.status = "explaining";
      trace("thought", `Redactando por qué destacan los ${Math.min(EXPLAIN_TOP, a.sites.length)} mejores emplazamientos`);
      try {
        const ex = await explainSites(a.brief, r.interpretation, a.sites);
        for (const s of a.sites) s.explanation = ex.explanations.get(s.id) ?? null;
        trace("message", `${ex.explanations.size} explicaciones con datos citados`, {
          detail: `${ex.cached ? "reutilizadas" : `${(ex.ms / 1000).toFixed(1)} s`}${ex.attempts > 1 ? ` · ${ex.attempts} intentos` : ""}${ex.failed.length ? ` · sin explicar: ${ex.failed.length}` : ""}`,
        });
      } catch (e) {
        a.notes = [...(a.notes ?? []), "No se pudieron generar las explicaciones; el ranking y los datos son correctos."];
        trace("message", "No se pudieron redactar las explicaciones", { detail: e instanceof Error ? e.message : String(e) });
      }
    }
    // 6. Ahorro estimado del top 3 frente al estándar (si la IA falla, simplemente no aparece)
    if (a.sites.length >= 10) {
      trace("thought", "Estimando el ahorro del top 3 frente a la decisión media (puestos 5-30)");
      try {
        const sv = await estimateSavings(a.brief, r.interpretation, a.sites);
        a.savings = sv.savings;
        trace("message", sv.savings.sites.length ? `Ahorro estimado: ${sv.savings.sites.map((x) => `${x.rank}.º ${x.totalPct} %`).join(" · ")}` : "Sin ahorro relevante frente al estándar", {
          detail: `${sv.savings.metrics.length} métricas con impacto económico · ${sv.cached ? "reutilizado" : `${(sv.ms / 1000).toFixed(1)} s`}`,
        });
      } catch (e) {
        trace("message", "No se pudo estimar el ahorro", { detail: e instanceof Error ? e.message : String(e) });
      }
    }
    a.status = "done";
    trace("message", a.sites[0] ? `Mejor zona: ${a.sites[0].municipality} (${a.sites[0].comarca}) con ${a.sites[0].score} puntos` : "Ninguna zona cumple los requisitos");
  } catch (e) {
    a.status = "error";
    a.error = e instanceof InterpreterError ? [e.message, ...e.details].join(" · ") : e instanceof Error ? e.message : String(e);
    trace("message", `Error: ${a.error}`);
  }
  persist(id);
  return a;
}
