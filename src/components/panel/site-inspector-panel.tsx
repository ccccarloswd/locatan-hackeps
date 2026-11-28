"use client";

/**
 * PANEL LATERAL (idea de Miquel, adaptada al contrato `Analysis`):
 *  - Sin selección: lo que ha entendido la IA (criterios con su importancia) + ranking con el titular de cada sitio.
 *  - Con selección: nota, explicación de la IA, puntos fuertes/riesgos, nota por criterio, avisos y todos los datos con su fuente.
 */
import React, { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, Award, CheckCircle2, Database, PiggyBank, Search, Sparkles, XCircle } from "lucide-react";
import type { Analysis, Criterion, FieldValue, Savings, Site } from "@/domain/criteria/types";
import { groupLabel } from "@/domain/criteria/groups";
import { formatValue } from "@/agent/explainer-context";
import { pillarRgb, rgbCss } from "@/components/map/colors";

export interface SiteInspectorPanelProps {
  analysis: Analysis;
  selectedSiteId: string | null;
  onSelectSite: (siteId: string | null) => void;
  /** Detalle de una zona que no está en el top (se pide a la API al seleccionarla). */
  extraSite?: Site | null;
}

const IMPORTANCE_ES: Record<string, string> = { critical: "Crítica", high: "Alta", medium: "Media", low: "Baja" };
const IMPORTANCE_DOT: Record<string, string> = { critical: "bg-emerald-500", high: "bg-emerald-400", medium: "bg-amber-400", low: "bg-slate-400" };

// Nota por criterio = magnitud -> un solo tono (azul de la rampa); el texto va en tinta neutra
const SCORE_BAR = "bg-[#3987e5]";

const pct = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 1 })} %`;

/** Ahorro estimado de un sitio del top 3 frente al estándar (puestos 5-30), con su desglose. */
function SavingsDetail({ savings, siteId }: { savings: Savings; siteId: string }) {
  const sv = savings.sites.find((x) => x.siteId === siteId);
  if (!sv) return null;
  const why = new Map(savings.metrics.map((m) => [m.field, m]));
  return (
    <section className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-[#f0d77a]">
        <PiggyBank className="h-4 w-4" /> Ahorro anual estimado: {pct(sv.totalPct)} del coste operativo
      </p>
      <p className="mt-1 text-[11px] text-slate-400">Frente a la decisión media (puestos {savings.baselineFrom}-{savings.baselineTo} del ranking). Estimación orientativa.</p>
      <ul className="mt-2 space-y-1.5">
        {sv.byMetric.map((b) => (
          <li key={b.field} className="text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-slate-200">{b.label}</span>
              <span className={b.savingPct >= 0 ? "font-semibold text-slate-100" : "text-slate-400"}>{b.savingPct > 0 ? "+" : ""}{pct(b.savingPct)}</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {why.get(b.field)?.costSharePct}% del coste · {b.improvementPct >= 0 ? "mejor" : "peor"} que el estándar en un {pct(Math.abs(b.improvementPct))} · {why.get(b.field)?.rationale}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Tarjeta principal: ahorro del top 3 frente a la decisión media. */
function SavingsHero({ savings, sites, onSelect }: { savings: Savings; sites: Site[]; onSelect: (id: string) => void }) {
  const best = Math.max(...savings.sites.map((x) => x.totalPct));
  return (
    <section className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#D4AF37]/20 via-[#D4AF37]/5 to-transparent p-4">
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#D4AF37]/25 blur-3xl" />
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#f0d77a]">
        <PiggyBank className="h-4 w-4" /> Ahorro anual estimado
      </p>
      <p className="mt-1 text-4xl font-bold leading-none text-white">
        hasta <span className="text-[#f0d77a]">{pct(best)}</span>
      </p>
      <p className="mt-1.5 text-xs text-slate-300">
        menos coste operativo que la decisión media de un empresario (puestos {savings.baselineFrom}-{savings.baselineTo} del ranking)
      </p>
      <div className="mt-3 space-y-1.5">
        {savings.sites.map((x) => {
          const s = sites.find((y) => y.id === x.siteId);
          return (
            <button key={x.siteId} type="button" onClick={() => onSelect(x.siteId)} className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left transition hover:bg-white/5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold text-slate-950" style={{ background: rgbCss(pillarRgb(x.rank)) }}>{x.rank}</span>
              <span className="w-28 truncate text-xs text-slate-200">{s?.municipality}</span>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <span className="block h-full rounded-full bg-[#D4AF37]" style={{ width: `${(x.totalPct / best) * 100}%` }} />
              </span>
              <span className="w-12 text-right text-sm font-bold text-white">{pct(x.totalPct)}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[10px] text-slate-500">Estimación orientativa: la IA pondera el impacto de cada métrica en el coste de este negocio.</p>
    </section>
  );
}

function valueText(fv: FieldValue | undefined): string {
  if (!fv) return "—";
  if (fv.status !== "ok") return fv.status === "absent" ? "Sin dato" : fv.status === "out_of_coverage" ? "Fuera de cobertura" : "No disponible";
  if (typeof fv.value === "boolean") return fv.value ? "Sí" : "No";
  return formatValue(fv);
}

export function SiteInspectorPanel({ analysis, selectedSiteId, onSelectSite, extraSite }: SiteInspectorPanelProps) {
  const [query, setQuery] = useState("");
  const it = analysis.interpretation;
  const ranked = useMemo(() => analysis.sites.filter((s) => s.rank !== null).sort((a, b) => a.rank! - b.rank!), [analysis.sites]);
  const site = useMemo(
    () => analysis.sites.find((s) => s.id === selectedSiteId) ?? (extraSite?.id === selectedSiteId ? extraSite : null),
    [analysis.sites, selectedSiteId, extraSite],
  );
  const criteriaById = useMemo(() => new Map<string, Criterion>(it.criteria.map((c) => [c.id, c])), [it.criteria]);
  const metrics = it.criteria.filter((c) => c.kind === "soft");
  const constraints = it.criteria.filter((c) => c.kind === "hard");
  const scoredFields = new Set(it.criteria.map((c) => c.field));

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 text-slate-100 shadow-xl">
      {/* Cabecera */}
      <div className="border-b border-white/10 px-4 py-3.5">
        {site ? (
          <div className="space-y-2">
            <button type="button" onClick={() => onSelectSite(null)} className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
              <ArrowLeft className="h-3.5 w-3.5" /> Volver al ranking
            </button>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold leading-tight">{site.municipality}</h2>
                  {site.rank !== null && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-400">#{site.rank}</span>}
                </div>
                <p className="text-xs text-slate-400">{site.comarca}</p>
                {(() => {
                  const sv = analysis.savings?.sites.find((x) => x.siteId === site.id);
                  return sv ? (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#D4AF37] px-3 py-1 text-sm font-bold text-slate-950">
                      <PiggyBank className="h-4 w-4" /> −{pct(sv.totalPct)} de coste anual
                    </p>
                  ) : null;
                })()}
              </div>
              {site.excludedBy.length === 0 ? (
                <div className="text-right">
                  <div className="text-2xl font-bold leading-none text-emerald-400">
                    {site.score.toFixed(1)}
                    <span className="text-xs font-normal text-slate-500">/100</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Confianza {Math.round(site.confidence * 100)}%{site.percentile != null && ` · top ${Math.max(1, Math.round((1 - site.percentile) * 100))}%`}
                  </div>
                </div>
              ) : (
                <span className="rounded-lg bg-red-500/15 px-2 py-1 text-xs font-semibold text-red-400">Descartada</span>
              )}
            </div>
          </div>
        ) : (
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Award className="h-3.5 w-3.5" /> Resultados
            </span>
            <p className="mt-1 text-sm font-medium">{it.summary}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {it.region} · {analysis.stats.candidates - analysis.stats.excluded} zonas válidas · {analysis.stats.excluded} descartadas
            </p>
          </div>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {!site ? (
          <>
            {analysis.savings && analysis.savings.sites.length > 0 && (
              <SavingsHero savings={analysis.savings} sites={ranked} onSelect={onSelectSite} />
            )}
            {/* Lo que ha entendido la IA */}
            <section>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-sky-400" /> Lo que ha entendido la IA
              </h3>
              <div className="space-y-1.5">
                {(it.groups ?? []).map((g) => (
                  <details key={g.id} className="group rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${IMPORTANCE_DOT[g.importance]}`} />
                        {g.label}
                      </span>
                      <span className="text-[11px] text-slate-400">{IMPORTANCE_ES[g.importance]}</span>
                    </summary>
                    <p className="mt-1.5 text-xs text-slate-400">{g.rationale}</p>
                    <ul className="mt-1.5 space-y-0.5 text-xs text-slate-300">
                      {metrics.filter((m) => m.group === g.id).map((m) => (
                        <li key={m.id}>· {m.label} <span className="text-slate-500">({m.direction === "lower_better" ? "menos es mejor" : "más es mejor"})</span></li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
              {constraints.length > 0 && (
                <ul className="mt-2 space-y-1 text-xs">
                  {constraints.map((c) => (
                    <li key={c.id} className="flex gap-1.5" title={c.rationale}>
                      {c.severity === "warn" ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" /> : <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />}
                      <span>
                        <span className="font-medium">{c.severity === "warn" ? "Aviso" : "Requisito"}:</span> {c.label}
                        {analysis.stats.exclusionsByCriterion?.[c.id] ? <span className="text-slate-500"> · descarta {analysis.stats.exclusionsByCriterion[c.id]} zonas</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Ranking */}
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Mejores emplazamientos</h3>
              {ranked.length === 0 && <p className="text-sm text-slate-400">Ninguna zona cumple los requisitos.</p>}
              <div className="space-y-2">
                {ranked.slice(0, 10).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSite(s.id)}
                    className="w-full rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition hover:border-sky-400/60 hover:bg-sky-500/5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs font-bold ${s.rank! <= 3 ? "text-slate-950" : "bg-white/10 text-slate-300"}`}
                          style={s.rank! <= 3 ? { background: rgbCss(pillarRgb(s.rank)) } : undefined}
                        >
                          {s.rank}
                        </span>
                        <div>
                          <div className="text-sm font-semibold">{s.municipality}</div>
                          <div className="text-[11px] text-slate-400">{s.comarca}</div>
                        </div>
                      </div>
                      <div className="text-right text-sm font-bold text-emerald-400">{s.score.toFixed(1)}</div>
                    </div>
                    {(() => {
                      const sv = analysis.savings?.sites.find((x) => x.siteId === s.id);
                      return sv ? <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-[#f0d77a]"><PiggyBank className="h-3.5 w-3.5" /> {pct(sv.totalPct)} de ahorro anual estimado</p> : null;
                    })()}
                    {s.explanation && <p className="mt-1.5 line-clamp-2 text-xs text-slate-300">{s.explanation.headline}</p>}
                    {(s.warnings?.length ?? 0) > 0 && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-amber-400"><AlertTriangle className="h-3 w-3" /> {s.warnings!.length} aviso{s.warnings!.length > 1 ? "s" : ""}</p>
                    )}
                  </button>
                ))}
              </div>
            </section>
          </>
        ) : (
          <>
            {analysis.savings && <SavingsDetail savings={analysis.savings} siteId={site.id} />}

            {/* Explicación de la IA */}
            {site.explanation && (
              <section className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3">
                <p className="flex items-start gap-1.5 text-sm font-semibold text-sky-200">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0" /> {site.explanation.headline}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{site.explanation.text}</p>
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <ul className="space-y-1">
                    {site.explanation.strengths.map((x, i) => (
                      <li key={i} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> {x}</li>
                    ))}
                  </ul>
                  <ul className="space-y-1">
                    {site.explanation.risks.map((x, i) => (
                      <li key={i} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" /> {x}</li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

            {/* Descartada / avisos */}
            {site.excludedBy.length > 0 && (
              <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-300">
                Descartada por: {site.excludedBy.map((id) => criteriaById.get(id)?.label ?? id).join(", ")}
              </section>
            )}
            {(site.warnings?.length ?? 0) > 0 && (
              <section className="space-y-1 text-xs">
                {site.warnings!.map((w, i) => (
                  <p key={i} className="flex gap-1.5 text-amber-300"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w.message}</p>
                ))}
              </section>
            )}

            {/* Nota por criterio */}
            {site.groupScores && (
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Nota por criterio</h3>
                <div className="space-y-2">
                  {Object.entries(site.groupScores).sort((a, b) => b[1] - a[1]).map(([id, v]) => (
                    <div key={id}>
                      <div className="mb-0.5 flex justify-between text-xs"><span>{groupLabel(id)}</span><span className="text-slate-400">{Math.round(v)}</span></div>
                      <div className="h-1.5 rounded-full bg-white/10"><div className={`h-1.5 rounded-full ${SCORE_BAR}`} style={{ width: `${Math.max(2, v)}%` }} /></div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Datos usados */}
            <section>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <Database className="h-3.5 w-3.5" /> Datos con su fuente
              </h3>
              <div className="relative mb-2">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar dato o fuente…"
                  className="w-full rounded-lg border border-white/10 bg-white/5 py-1.5 pl-8 pr-2 text-xs outline-none focus:border-sky-500"
                />
              </div>
              <ul className="divide-y divide-white/5 text-xs">
                {Object.entries(site.values)
                  .filter(([k, fv]) => !query || `${k} ${fv.source ?? ""} ${criteriaById.get(k)?.label ?? ""}`.toLowerCase().includes(query.toLowerCase()))
                  .sort(([a], [b]) => Number(scoredFields.has(b)) - Number(scoredFields.has(a)))
                  .map(([k, fv]) => (
                    <li key={k} className="py-1.5">
                      <div className="flex justify-between gap-2">
                        <span className={scoredFields.has(k) ? "font-medium" : "text-slate-400"}>{metrics.find((m) => m.field === k)?.label ?? k}</span>
                        <span className={fv.status === "ok" ? "" : "text-slate-500"}>{valueText(fv)}</span>
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {fv.source}{fv.vintage ? ` · ${fv.vintage}` : ""}{fv.note ? ` · ${fv.note}` : ""}
                      </div>
                    </li>
                  ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
