"use client";

/**
 * COMPARADOR: hasta 3 zonas del top 10 (arrastrar o clic) en una tabla.
 *  - Resumen: puntuación, ahorro, confianza y nota por criterio.
 *  - Métricas del ranking ordenadas por su peso real en la nota, con la mejor marcada.
 *  - Resto de datos (desplegable): solo se muestran, sin "mejor" (no cuentan para este negocio).
 */
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, GripVertical, Plus, X } from "lucide-react";
import type { Analysis, FieldValue, Site } from "@/domain/criteria/types";
import { groupLabel } from "@/domain/criteria/groups";
import { interpretAbsent } from "@/domain/scoring/absent";
import { computeWeights } from "@/domain/scoring/weights";
import { formatValue } from "@/agent/explainer-context";
import { pillarRgb, rgbCss } from "@/components/map/colors";

const SLOTS = 3;
type Dir = "higher_better" | "lower_better";

function show(fv: FieldValue | undefined): string {
  if (!fv || fv.status !== "ok") return "Sin dato";
  if (typeof fv.value === "boolean") return fv.value ? "Sí" : "No";
  return formatValue(fv);
}
const num = (fv: FieldValue | undefined) =>
  fv?.status === "ok" && typeof fv.value === "number" ? fv.value : null;

/** Índices de las columnas con el mejor valor (todas si empatan); [] si hay menos de 2 con dato. */
function bestOf(values: (number | null)[], dir: Dir): Set<number> {
  const have = values
    .map((v, i) => [v, i] as const)
    .filter(([v]) => v !== null) as [number, number][];
  if (have.length < 2) return new Set();
  const best =
    dir === "higher_better"
      ? Math.max(...have.map(([v]) => v))
      : Math.min(...have.map(([v]) => v));
  if (have.every(([v]) => v === best)) return new Set(); // todas iguales: nadie destaca
  return new Set(have.filter(([v]) => v === best).map(([, i]) => i));
}

type Row = {
  key: string;
  label: string;
  hint?: string;
  cells: string[];
  best: Set<number>;
};

const Section = ({ title }: { title: string }) => (
  <tr>
    <td
      colSpan={SLOTS + 1}
      className="bg-white/[0.04] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400"
    >
      {title}
    </td>
  </tr>
);
const Rows = ({ list }: { list: Row[] }) => (
  <>
    {list.map((r) => (
      <tr key={r.key} className="border-b border-white/5 align-top">
        <td className="px-3 py-2">
          <div className="text-slate-200">{r.label}</div>
          {r.hint && <div className="text-[10px] text-slate-500">{r.hint}</div>}
        </td>
        {r.cells.map((c, i) => (
          <td
            key={i}
            className={`px-3 py-2 ${r.best.has(i) ? "font-semibold text-emerald-300" : c === "Sin dato" || c === "—" ? "text-slate-500" : "text-slate-200"}`}
          >
            <span className="inline-flex items-start gap-1">
              {r.best.has(i) && (
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              )}
              {c}
            </span>
          </td>
        ))}
      </tr>
    ))}
  </>
);

export function CompareDialog({
  analysis,
  onClose,
}: {
  analysis: Analysis;
  onClose: () => void;
}) {
  const top = useMemo(
    () =>
      analysis.sites
        .filter((s) => s.rank !== null && s.rank <= 10)
        .sort((a, b) => a.rank! - b.rank!),
    [analysis.sites],
  );
  const [slots, setSlots] = useState<(string | null)[]>(() =>
    Array.from({ length: SLOTS }, (_, i) => top[i]?.id ?? null),
  );
  const [showRest, setShowRest] = useState(false);
  const [over, setOver] = useState<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const put = (id: string, at?: number) =>
    setSlots((cur) => {
      const next = cur.map((x) => (x === id ? null : x)); // sin duplicados
      const i =
        at ?? (next.indexOf(null) >= 0 ? next.indexOf(null) : SLOTS - 1);
      next[i] = id;
      return next;
    });

  const sites = useMemo(
    () => slots.map((id) => top.find((s) => s.id === id) ?? null),
    [slots, top],
  );
  const chosen = sites.filter((s): s is Site => !!s);

  const rows = useMemo(() => {
    const it = analysis.interpretation;
    const weights = computeWeights(it.criteria, it.groups ?? []);
    const savings = (s: Site | null) =>
      !s
        ? null
        : (analysis.savings?.sites.find((x) => x.siteId === s.id)?.totalPct ??
          null);
    const numRow = (
      key: string,
      label: string,
      vals: (number | null)[],
      fmt: (n: number) => string,
      dir: Dir = "higher_better",
      hint?: string,
    ): Row => ({
      key,
      label,
      hint,
      cells: vals.map((v) => (v === null ? "—" : fmt(v))),
      best: bestOf(vals, dir),
    });

    const summary: Row[] = [
      numRow(
        "score",
        "Puntuación",
        sites.map((s) => s?.score ?? null),
        (n) => n.toFixed(1),
      ),
      ...(analysis.savings
        ? [
            numRow(
              "savings",
              "Ahorro anual estimado",
              sites.map(savings),
              (n) => `${n.toLocaleString("es-ES")} %`,
              "higher_better",
              "solo top 3",
            ),
          ]
        : []),
      numRow(
        "conf",
        "Confianza de los datos",
        sites.map((s) => (s ? Math.round(s.confidence * 100) : null)),
        (n) => `${n} %`,
      ),
      ...[
        ...new Set(sites.flatMap((s) => Object.keys(s?.groupScores ?? {}))),
      ].map((g) =>
        numRow(
          `g-${g}`,
          groupLabel(g),
          sites.map((s) => s?.groupScores?.[g] ?? null),
          (n) => String(Math.round(n)),
          "higher_better",
          "nota del criterio",
        ),
      ),
    ];
    const warnings: Row = {
      key: "warn",
      label: "Avisos",
      cells: sites.map((s) =>
        !s
          ? ""
          : s.warnings?.length
            ? s.warnings.map((w) => w.message).join(" · ")
            : "Ninguno",
      ),
      best: new Set(),
    };

    const soft = it.criteria
      .filter((c) => c.kind === "soft")
      .sort((a, b) => (weights.get(b.id) ?? 0) - (weights.get(a.id) ?? 0));
    const metrics: Row[] = soft.map((c) => {
      const fvs = sites.map((s) =>
        s ? interpretAbsent(c.field, s.values[c.field]) : undefined,
      );
      return {
        key: c.id,
        label: c.label,
        hint: `pesa ${((weights.get(c.id) ?? 0) * 100).toFixed(1).replace(".", ",")} % · ${groupLabel(c.group ?? "")}`,
        cells: fvs.map((fv, i) => (sites[i] ? show(fv) : "")),
        best: c.direction ? bestOf(fvs.map(num), c.direction) : new Set(),
      };
    });

    const used = new Set(it.criteria.map((c) => c.field));
    const rest: Row[] = [
      ...new Set(sites.flatMap((s) => Object.keys(s?.values ?? {}))),
    ]
      .filter((k) => !used.has(k))
      .sort()
      .map((k) => ({
        key: k,
        label: k,
        cells: sites.map((s) =>
          s ? show(interpretAbsent(k, s.values[k])) : "",
        ),
        best: new Set(),
      }));
    return { summary, warnings, metrics, rest };
  }, [analysis, sites]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full h-[88vh] max-w-7xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h2 className="text-base font-semibold">Comparar emplazamientos</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Top 10: arrastrar a un hueco o clic para añadir */}
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-72 shrink-0 flex-col border-r border-white/10 bg-gradient-to-b from-white/[0.04] to-transparent">
            <div className="px-4 pb-2 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6da7ec]">
                Top 10
              </p>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">
                Arrastra una zona a una columna o haz clic para añadirla
              </p>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-4">
              {top.map((s) => {
                const inUse = slots.includes(s.id);
                const sv = analysis.savings?.sites.find(
                  (x) => x.siteId === s.id,
                );
                const bestGroup = Object.entries(s.groupScores ?? {}).sort(
                  (a, b) => b[1] - a[1],
                )[0];
                return (
                  <button
                    key={s.id}
                    type="button"
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", s.id)
                    }
                    onClick={() => put(s.id)}
                    className={`group relative flex w-full cursor-grab flex-col gap-1.5 rounded-xl border p-3 text-left transition active:cursor-grabbing ${
                      inUse
                        ? "border-sky-400/70 bg-sky-500/10 ring-1 ring-sky-400/40"
                        : "border-white/10 bg-white/[0.03] hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold text-slate-950"
                        style={{ background: rgbCss(pillarRgb(s.rank)) }}
                      >
                        {s.rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">
                          {s.municipality}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          {s.comarca}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-white">
                          {s.score.toFixed(1)}
                        </div>
                        <GripVertical className="ml-auto mt-0.5 h-3.5 w-3.5 text-slate-600 group-hover:text-slate-400" />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {sv && (
                        <span className="rounded-full bg-[#D4AF37] px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                          −{sv.totalPct.toLocaleString("es-ES")} % costes
                        </span>
                      )}
                      {bestGroup && (
                        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                          Fuerte en {groupLabel(bestGroup[0]).toLowerCase()} ·{" "}
                          {Math.round(bestGroup[1])}
                        </span>
                      )}
                      {(s.warnings?.length ?? 0) > 0 && (
                        <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                          {s.warnings!.length} aviso
                          {s.warnings!.length > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                    {s.explanation && (
                      <p className="line-clamp-2 text-[11px] leading-snug text-slate-400">
                        {s.explanation.headline}
                      </p>
                    )}
                    {inUse && (
                      <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-sky-500 text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </aside>

          <div className="min-w-0 flex-1 overflow-auto">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col className="w-[30%]" />
                {slots.map((_, i) => (
                  <col key={i} />
                ))}
              </colgroup>
              <thead className="sticky top-0 z-10 bg-slate-900">
                <tr>
                  <th className="px-3 py-3 text-left text-xs font-normal text-slate-500">
                    Métricas por relevancia
                  </th>
                  {slots.map((id, i) => {
                    const s = sites[i];
                    return (
                      <th
                        key={i}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setOver(i);
                        }}
                        onDragLeave={() => setOver(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setOver(null);
                          const d = e.dataTransfer.getData("text/plain");
                          if (d) put(d, i);
                        }}
                        className="px-2 py-2 text-left font-normal"
                      >
                        <div
                          className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${over === i ? "border-sky-400 bg-sky-500/10" : s ? "border-white/15 bg-white/[0.04]" : "border-dashed border-white/20"}`}
                        >
                          {s ? (
                            <>
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold text-slate-950"
                                  style={{
                                    background: rgbCss(pillarRgb(s.rank)),
                                  }}
                                >
                                  {s.rank}
                                </span>
                                <div className="min-w-0">
                                  <div className="truncate text-sm font-semibold text-white">
                                    {s.municipality}
                                  </div>
                                  <div className="truncate text-[11px] text-slate-400">
                                    {s.comarca}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setSlots((c) =>
                                    c.map((x, j) => (j === i ? null : x)),
                                  )
                                }
                                className="rounded p-0.5 text-slate-500 hover:text-white"
                                aria-label="Quitar"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </>
                          ) : (
                            <span className="flex items-center gap-1.5 text-xs text-slate-500">
                              <Plus className="h-3.5 w-3.5" /> Suelta aquí una
                              zona
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              {chosen.length < 2 ? (
                <tbody>
                  <tr>
                    <td
                      colSpan={SLOTS + 1}
                      className="px-3 py-10 text-center text-sm text-slate-400"
                    >
                      Elige al menos 2 zonas para compararlas.
                    </td>
                  </tr>
                </tbody>
              ) : (
                <tbody>
                  <Section title="Resumen" />
                  <Rows list={rows.summary} />
                  <Rows list={[rows.warnings]} />
                  <Section title="Métricas del ranking (de más a menos relevante)" />
                  <Rows list={rows.metrics} />
                  <tr>
                    <td colSpan={SLOTS + 1} className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => setShowRest((v) => !v)}
                        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                      >
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition ${showRest ? "rotate-180" : ""}`}
                        />{" "}
                        {showRest ? "Ocultar" : "Ver"} el resto de datos (
                        {rows.rest.length})
                      </button>
                    </td>
                  </tr>
                  {showRest && <Rows list={rows.rest} />}
                </tbody>
              )}
            </table>
          </div>
        </div>
        <p className="border-t border-white/10 px-5 py-2 text-[11px] text-slate-500">
          <Check className="inline h-3 w-3 text-emerald-400" /> = mejor valor
          entre las zonas elegidas. Los datos que no cuentan para la nota no se
          marcan.
        </p>
      </div>
    </div>
  );
}
