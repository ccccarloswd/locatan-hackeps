"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Database,
  HelpCircle,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Analysis, Site } from "@/types";

export interface SiteInspectorPanelProps {
  analysis: Analysis;
  selectedSiteId: string | null;
  onSelectSite: (siteId: string | null) => void;
}

interface NormalizedSite extends Site {
  h3Index: string;
}

interface VariableEntry {
  key: string;
  value: unknown;
  status: "ok" | "absent" | "failed" | "out_of_coverage" | string;
  unit?: string;
  source?: string;
  vintage?: string | number;
}

function formatVariableValue(val: unknown, unit?: string): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "Sí" : "No";
  if (typeof val === "number") {
    const formatted = Number.isInteger(val)
      ? val.toLocaleString("es-ES")
      : val.toLocaleString("es-ES", { maximumFractionDigits: 2 });
    return unit ? `${formatted} ${unit}` : formatted;
  }
  return unit ? `${String(val)} ${unit}` : String(val);
}

export function SiteInspectorPanel({
  analysis,
  selectedSiteId,
  onSelectSite,
}: SiteInspectorPanelProps) {
  const [varQuery, setVarQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Normaliza la lista de sitios
  const allSites = useMemo<NormalizedSite[]>(() => {
    const raw = analysis.sites;
    if (!raw) return [];
    return Array.isArray(raw)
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
  }, [analysis.sites]);

  const rankedSites = useMemo(() => {
    return allSites
      .filter((s) => !s.excludedBy)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }, [allSites]);

  const excludedCount = allSites.length - rankedSites.length;

  const selectedSite = useMemo(
    () => allSites.find((s) => s.h3Index === selectedSiteId) ?? null,
    [allSites, selectedSiteId]
  );

  const criteriaMap = useMemo(() => {
    const map = new Map<
      string,
      { label: string; type: string; weight?: number; rationale?: string }
    >();
    for (const c of analysis.interpretation?.criteria ?? []) {
      map.set(c.id, {
        label: c.label ?? c.id,
        type: c.type,
        weight: c.weight,
        rationale: c.rationale,
      });
    }
    return map;
  }, [analysis.interpretation]);

  // Datos para el gráfico de breakdown del sitio seleccionado
  const breakdownData = useMemo(() => {
    if (!selectedSite?.breakdown) return [];
    const raw = selectedSite.breakdown;

    const entries: Array<{ id: string; score: number }> = Array.isArray(raw)
      ? raw.map((item: { criterionId?: string; id?: string; score?: number; value?: number }) => ({
          id: item.criterionId ?? item.id ?? "",
          score: Number(item.score ?? item.value ?? 0),
        }))
      : Object.entries(raw).map(([id, val]) => ({
          id,
          score:
            typeof val === "number"
              ? val
              : Number((val as { score?: number; weighted?: number })?.score ??
                  (val as { weighted?: number })?.weighted ??
                  0),
        }));

    return entries
      .filter((e) => e.id)
      .map((e) => {
        const meta = criteriaMap.get(e.id);
        return {
          id: e.id,
          name: meta?.label ?? e.id,
          score: Number(e.score.toFixed(1)),
          weight: meta?.weight,
        };
      })
      .sort((a, b) => b.score - a.score);
  }, [selectedSite, criteriaMap]);

  // Variables auditadas del sitio seleccionado
  const siteVariables = useMemo<VariableEntry[]>(() => {
    if (!selectedSite?.values) return [];
    return Object.entries(selectedSite.values)
      .map(([key, raw]) => {
        const cell = (raw ?? {}) as Record<string, unknown>;
        return {
          key,
          value: cell.value,
          status: String(cell.status ?? "ok"),
          unit: cell.unit ? String(cell.unit) : undefined,
          source: cell.source ? String(cell.source) : undefined,
          vintage:
            cell.vintage !== undefined
              ? (cell.vintage as string | number)
              : undefined,
        };
      })
      .filter((v) => {
        if (statusFilter !== "all" && v.status !== statusFilter) return false;
        if (!varQuery.trim()) return true;
        const q = varQuery.toLowerCase();
        return (
          v.key.toLowerCase().includes(q) ||
          (v.source && v.source.toLowerCase().includes(q))
        );
      });
  }, [selectedSite, statusFilter, varQuery]);

  // Texto de explicación (soporta string o estructura con summary)
  const explanationText = useMemo(() => {
    if (!selectedSite?.explanation) return null;
    if (typeof selectedSite.explanation === "string") {
      return selectedSite.explanation;
    }
    const obj = selectedSite.explanation as { summary?: string; text?: string };
    return obj.summary ?? obj.text ?? null;
  }, [selectedSite]);

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
      {/* Cabecera fija */}
      <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3.5">
        {selectedSite ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onSelectSite(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver al ranking ({rankedSites.length} viables)
            </button>

            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-700">
                    {selectedSite.h3Index}
                  </span>
                  {selectedSite.rank != null && !selectedSite.excludedBy && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-700">
                      #{selectedSite.rank}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Celda H3 · Resolución {analysis.h3Res ?? 7}
                </p>
              </div>

              {!selectedSite.excludedBy && (
                <div className="text-right">
                  <div className="text-xl font-bold leading-none text-emerald-600">
                    {(selectedSite.score ?? 0).toFixed(1)}
                    <span className="text-xs font-normal text-slate-400">/100</span>
                  </div>
                  {selectedSite.confidence != null && (
                    <span className="mt-1 inline-block text-[11px] text-slate-500">
                      Confianza {Math.round(selectedSite.confidence * 100)}%
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700">
                <Award className="h-3.5 w-3.5" />
                Resultados del Análisis
              </span>
              <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {rankedSites.length} viables · {excludedCount} excluidas
              </span>
            </div>
            <p className="mt-1 line-clamp-2 text-xs text-slate-600">
              {(analysis as Analysis & { query?: string; prompt?: string }).query ??
                (analysis as Analysis & { prompt?: string }).prompt ??
                "Evaluación multicriterio geoespacial"}
            </p>
          </div>
        )}
      </div>

      {/* Cuerpo con scroll */}
      <div className="flex-1 overflow-y-auto p-4">
        {!selectedSite ? (
          /* ================= VISTA 1: RANKING + CRITERIOS ================= */
          <div className="space-y-5">
            {/* Top Candidatos */}
            <section>
              <h3 className="mb-2.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span>Emplazamientos Recomendados</span>
                <span className="text-[11px] font-normal normal-case text-slate-400">
                  Clic para enfocar en 3D
                </span>
              </h3>
              <div className="space-y-2">
                {rankedSites.slice(0, 10).map((site, idx) => {
                  const score = site.score ?? 0;
                  return (
                    <button
                      key={site.h3Index}
                      type="button"
                      onClick={() => onSelectSite(site.h3Index)}
                      className="group w-full rounded-xl border border-slate-200/90 bg-white p-3 text-left transition-all hover:border-sky-400 hover:bg-sky-50/30 hover:shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs font-bold ${
                              idx === 0
                                ? "bg-amber-500 text-white"
                                : idx < 3
                                  ? "bg-emerald-500/15 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            #{site.rank ?? idx + 1}
                          </span>
                          <div>
                            <div className="font-mono text-xs font-semibold text-slate-800 group-hover:text-sky-700">
                              {site.h3Index}
                            </div>
                            {site.confidence != null && (
                              <div className="text-[11px] text-slate-400">
                                Cobertura de datos: {Math.round(site.confidence * 100)}%
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-sm font-bold text-emerald-600">
                            {score.toFixed(1)}
                          </span>
                          <span className="text-[11px] text-slate-400"> pts</span>
                        </div>
                      </div>

                      {/* Barra de puntuación */}
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Criterios extraídos por el agente */}
            {(analysis.interpretation?.criteria?.length ?? 0) > 0 && (
              <section className="border-t border-slate-100 pt-4">
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Criterios del Modelo ({analysis.interpretation.criteria.length})
                </h3>
                <div className="space-y-1.5">
                  {analysis.interpretation.criteria.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-2 text-xs"
                    >
                      <div className="pr-2">
                        <span className="font-medium text-slate-700">
                          {c.label ?? c.id}
                        </span>
                        {c.rationale && (
                          <p className="line-clamp-1 text-[11px] text-slate-400">
                            {c.rationale}
                          </p>
                        )}
                      </div>
                      {c.type === "hard" ? (
                        <span className="shrink-0 rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-red-600">
                          Excluyente
                        </span>
                      ) : (
                        <span className="shrink-0 rounded bg-sky-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-700">
                          {c.weight != null ? `Peso ${Math.round(c.weight * 100)}%` : "Soft"}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          /* ================= VISTA 2: DETALLE DE CELDA H3 ================= */
          <div className="space-y-5">
            {/* Alerta si el sitio fue descartado */}
            {selectedSite.excludedBy && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
                <div className="flex items-center gap-2 font-semibold text-red-700">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Parcela descartada por restricción obligatoria
                </div>
                <p className="mt-1.5 leading-relaxed text-red-800">
                  <strong>Criterio:</strong>{" "}
                  {criteriaMap.get(selectedSite.excludedBy)?.label ??
                    selectedSite.excludedBy}
                </p>
              </div>
            )}

            {/* Explicación razonada del agente */}
            {explanationText && (
              <section className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  Síntesis de Idoneidad
                </div>
                <p className="text-xs leading-relaxed text-slate-700">
                  {explanationText}
                </p>
              </section>
            )}

            {/* Gráfico de desglose por criterio */}
            {!selectedSite.excludedBy && breakdownData.length > 0 && (
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Desglose por Criterio
                </h3>
                <div className="h-52 w-full rounded-xl border border-slate-100 bg-slate-50/50 p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={breakdownData}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                    >
                      <XAxis type="number" domain={[0, 100]} hide />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={125}
                        tick={{ fontSize: 11, fill: "#475569" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        formatter={(val) => [`${val} pts`, "Puntuación"]}
                        contentStyle={{
                          fontSize: "12px",
                          borderRadius: "8px",
                          borderColor: "#e2e8f0",
                        }}
                      />
                      <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={14}>
                        {breakdownData.map((entry) => (
                          <Cell
                            key={entry.id}
                            fill={
                              entry.score >= 70
                                ? "#10b981"
                                : entry.score >= 45
                                  ? "#0ea5e9"
                                  : "#f59e0b"
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            {/* Auditoría de las variables de la celda con fuente y año */}
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Database className="h-3.5 w-3.5" />
                  Variables Territoriales ({siteVariables.length})
                </h3>
              </div>

              {/* Filtro y buscador de variables */}
              <div className="mb-2.5 flex gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={varQuery}
                    onChange={(e) => setVarQuery(e.target.value)}
                    placeholder="Buscar variable o fuente..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-2 pl-8 text-xs text-slate-700 placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs text-slate-700 focus:border-sky-400 focus:outline-none"
                >
                  <option value="all">Todas</option>
                  <option value="ok">OK</option>
                  <option value="absent">Ausentes</option>
                  <option value="failed">Error</option>
                </select>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                {siteVariables.length === 0 ? (
                  <p className="p-4 text-center text-xs text-slate-400">
                    No hay variables que coincidan con el filtro.
                  </p>
                ) : (
                  siteVariables.map((v) => (
                    <div
                      key={v.key}
                      className="flex items-start justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {v.status === "ok" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          ) : v.status === "absent" ? (
                            <HelpCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                          ) : v.status === "failed" ? (
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate font-mono text-[11px] font-medium text-slate-700">
                            {v.key}
                          </span>
                        </div>
                        {(v.source || v.vintage) && (
                          <div className="mt-0.5 pl-5 text-[10px] text-slate-400">
                            {v.source}
                            {v.source && v.vintage ? " · " : ""}
                            {v.vintage}
                          </div>
                        )}
                      </div>

                      <div className="shrink-0 text-right font-semibold text-slate-800">
                        {v.status === "ok" ? (
                          formatVariableValue(v.value, v.unit)
                        ) : (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-normal text-slate-500">
                            {v.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </aside>
  );
}