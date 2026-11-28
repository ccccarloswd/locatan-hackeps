/**
 * ESTUDIO PRELIMINAR DE EMPLAZAMIENTO de una zona (página imprimible -> "Guardar como PDF").
 * Para el comité de inversión, el banco o el ayuntamiento: resumen, ahorro, criterios y, en anexo,
 * TODOS los datos con su fuente, año, licencia y confianza.
 */
import { notFound } from "next/navigation";
import catalog from "../../../../../../docs/locatan-fields.json";
import licences from "../../../../../../data/locatan-licences.json";
import { formatValue } from "@/agent/explainer-context";
import { groupLabel } from "@/domain/criteria/groups";
import type { FieldValue } from "@/domain/criteria/types";
import { interpretAbsent } from "@/domain/scoring/absent";
import { getAnalysis, getSiteDetail } from "@/server/run-analysis";
import { laborShed, type LaborShed } from "@/lib/locatan/paid";
import { PrintButton } from "./print-button";

export const instant = false;

type Licence = { licence: string | null; attribution: string | null; commercialUse: string | null };
const LICENCES = licences as Record<string, Licence>;
const LAYER = new Map((catalog as { fields: { key: string; layer?: string }[] }).fields.map((f) => [f.key, f.layer ?? "otros"]));
const CONF_ES: Record<string, string> = { high: "Alta", medium: "Media", low: "Baja" };
const IMP_ES: Record<string, string> = { critical: "Crítica", high: "Alta", medium: "Media", low: "Baja" };
const STATUS_ES: Record<string, string> = { absent: "Sin dato en la zona", failed: "No disponible", out_of_coverage: "Fuera de cobertura" };
const pct = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 1 })} %`;
const num = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 2 });

function valueText(fv: FieldValue | undefined): string {
  if (!fv) return "—";
  if (fv.status !== "ok") return STATUS_ES[fv.status] ?? fv.status;
  return formatValue(fv) + (fv.note ? ` (${fv.note})` : "");
}

const H2 = ({ n, children, page }: { n: string; children: React.ReactNode; page?: boolean }) => (
  <h2 className={`mb-3 mt-8 break-after-avoid border-b border-slate-300 pb-1 text-lg font-semibold text-slate-900 ${page ? "break-before-page" : ""}`}>
    {n} {children}
  </h2>
);

export default async function ReportPage({ params }: PageProps<"/analysis/[id]/report/[h3]">) {
  const { id, h3 } = await params;
  const a = getAnalysis(id);
  const site = a ? getSiteDetail(id, h3) : null;
  if (!a || !site) notFound();

  const it = a.interpretation;
  const byId = new Map(it.criteria.map((c) => [c.id, c]));
  const sv = a.savings?.sites.find((x) => x.siteId === site.id);
  const shareOf = new Map(a.savings?.metrics.map((m) => [m.field, m]) ?? []);
  const hard = it.criteria.filter((c) => c.kind === "hard");
  const scored = site.breakdown.flatMap((b) => (byId.get(b.criterionId) ? [{ b, c: byId.get(b.criterionId)! }] : [])).sort((x, y) => y.b.weighted - x.b.weighted);
  const sec = sv ? ["1.", "2.", "3.", "4.", "5."] : ["1.", "", "2.", "3.", "4."];

  // Estudio ampliado: población en el entorno (Locatan, gratis, en caché)
  const sheds = (await Promise.all([10, 25, 50].map((km) => laborShed(site.id, site.lat, site.lng, km)))).filter((x): x is LaborShed => x !== null);

  // Anexo: todos los datos, con la fuente numerada
  const values = Object.entries(site.values)
    .map(([k, v]) => [k, interpretAbsent(k, v)!] as const)
    .sort((x, y) => (LAYER.get(x[0]) ?? "").localeCompare(LAYER.get(y[0]) ?? "") || x[0].localeCompare(y[0]));
  const sources = [...new Set(values.map(([, v]) => v.source).filter((s): s is string => !!s))];
  const srcNum = new Map(sources.map((s, i) => [s, i + 1]));
  const labelOf = (field: string) => it.criteria.find((c) => c.field === field)?.label;
  const date = new Date(a.createdAt).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

  return (
    <main className="min-h-screen bg-white text-slate-800">
      <style>{`@page { size: A4; margin: 16mm 14mm; } @media print { html, body { background: white !important; } }`}</style>
      <div className="mx-auto max-w-[820px] px-8 py-10 print:max-w-none print:p-0">
        <div className="mb-8 flex justify-end print:hidden">
          <PrintButton />
        </div>

        {/* Portada */}
        <header className="border-b-4 border-[#0d366b] pb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#3987e5]">Estudio preliminar de emplazamiento</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            {site.municipality ?? "Zona sin municipio"}
            {site.comarca ? `, ${site.comarca}` : ""}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Zona H3 {site.id} · {site.lat.toFixed(5)}, {site.lng.toFixed(5)} · {date} · Análisis {a.id}
          </p>
          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm italic text-slate-600">«{a.brief}»</p>
        </header>

        <H2 n={sec[0]}>Resumen ejecutivo</H2>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Puesto</div>
            <div className="text-2xl font-bold">{site.rank ? `${site.rank}.º` : "—"}</div>
            <div className="text-xs text-slate-500">de {a.stats.candidates - a.stats.excluded} zonas válidas</div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-xs text-slate-500">Puntuación</div>
            <div className="text-2xl font-bold">
              {site.score.toFixed(1)}
              <span className="text-sm font-normal text-slate-400">/100</span>
            </div>
            <div className="text-xs text-slate-500">Confianza de los datos {Math.round(site.confidence * 100)} %</div>
          </div>
          <div className="rounded-lg border border-[#D4AF37] bg-[#D4AF37]/10 p-3">
            <div className="text-xs text-slate-600">Ahorro anual estimado</div>
            <div className="text-2xl font-bold text-slate-900">{sv ? pct(sv.totalPct) : "—"}</div>
            <div className="text-xs text-slate-500">{sv ? "del coste operativo vs. decisión media" : "Solo se calcula para el top 3"}</div>
          </div>
        </div>
        {site.excludedBy.length > 0 && (
          <p className="mt-3 rounded bg-red-50 p-2 text-sm text-red-700">Zona descartada: no cumple {site.excludedBy.map((c) => byId.get(c)?.label ?? c).join(", ")}.</p>
        )}
        {site.explanation && (
          <div className="mt-4 text-sm leading-relaxed">
            <p className="font-semibold text-slate-900">{site.explanation.headline}</p>
            <p className="mt-1">{site.explanation.text}</p>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <div>
                <p className="font-semibold text-emerald-700">Puntos fuertes</p>
                <ul className="ml-4 list-disc">{site.explanation.strengths.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
              <div>
                <p className="font-semibold text-amber-700">Riesgos</p>
                <ul className="ml-4 list-disc">{site.explanation.risks.map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            </div>
          </div>
        )}

        {sv && a.savings && (
          <>
            <H2 n={sec[1]}>Ahorro estimado frente a la decisión media</H2>
            <p className="mb-2 text-sm">
              Estándar: media de los puestos {a.savings.baselineFrom}-{a.savings.baselineTo} del ranking ({a.savings.baselineCount} zonas), lo que elegiría un
              empresario sin estos datos. La IA estima qué parte del coste operativo de este negocio depende de cada métrica; el cálculo es determinista
              (mejora relativa acotada a ±50 %).
            </p>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-slate-500">
                  <th className="py-1">Métrica</th><th>Peso en coste</th><th>Esta zona</th><th>Estándar</th><th>Mejora</th><th className="text-right">Ahorro</th>
                </tr>
              </thead>
              <tbody>
                {sv.byMetric.map((b) => {
                  const m = shareOf.get(b.field);
                  return (
                    <tr key={b.field} className="break-inside-avoid border-b border-slate-100 align-top">
                      <td className="py-1.5 pr-2">{b.label}<div className="text-xs text-slate-500">{m?.rationale}</div></td>
                      <td>{pct(m?.costSharePct ?? 0)}</td>
                      <td>{num(b.value)} {m?.unit ?? ""}</td>
                      <td>{m ? num(m.baseline) : "—"} {m?.unit ?? ""}</td>
                      <td>{pct(b.improvementPct)}</td>
                      <td className="text-right font-semibold">{pct(b.savingPct)}</td>
                    </tr>
                  );
                })}
                <tr className="font-bold">
                  <td className="py-1.5" colSpan={5}>Total</td>
                  <td className="text-right">{pct(sv.totalPct)}</td>
                </tr>
              </tbody>
            </table>
          </>
        )}

        <H2 n={sec[2]}>Mano de obra en el entorno</H2>
        {sheds.length ? (
          <>
            <div className="grid grid-cols-3 gap-3">
              {sheds.map((l) => (
                <div key={l.km} className="rounded-lg border border-slate-200 p-3">
                  <div className="text-xs text-slate-500">A menos de {l.km} km</div>
                  <div className="text-2xl font-bold text-slate-900">{l.population === null ? "—" : l.population.toLocaleString("es-ES")}</div>
                  <div className="text-xs text-slate-500">personas residentes</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Población residente en un radio alrededor de la zona (línea recta). Fuente: {sheds[0].source ?? "Locatan"}
              {sheds[0].licence ? ` · ${sheds[0].licence}` : ""}{sheds[0].confidence ? ` · confianza ${CONF_ES[sheds[0].confidence] ?? sheds[0].confidence}` : ""}. Población municipal repartida según la superficie de cada municipio dentro del radio: orden de magnitud, poco preciso por debajo de 10 km.
            </p>
          </>
        ) : (
          <p className="text-sm text-slate-500">No disponible en este momento.</p>
        )}

        <H2 n={sec[3]}>Criterios evaluados</H2>
        {site.groupScores && (
          <div className="mb-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
            {Object.entries(site.groupScores).map(([g, v]) => (
              <div key={g} className="flex items-center gap-2">
                <span className="w-32 shrink-0">{groupLabel(g)}</span>
                <span className="h-2 flex-1 rounded bg-slate-100"><span className="block h-2 rounded bg-[#3987e5]" style={{ width: `${v}%` }} /></span>
                <span className="w-10 text-right">{Math.round(v)}</span>
              </div>
            ))}
          </div>
        )}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-slate-500"><th className="py-1">Métrica</th><th>Criterio</th><th>Importancia</th><th>Valor</th><th className="text-right">Mejor que</th></tr>
          </thead>
          <tbody>
            {scored.map(({ b, c }) => (
              <tr key={c.id} className="break-inside-avoid border-b border-slate-100">
                <td className="py-1 pr-2">{c.label}</td>
                <td>{groupLabel(c.group ?? "")}</td>
                <td>{IMP_ES[c.importance ?? ""] ?? "—"}</td>
                <td>{valueText(interpretAbsent(c.field, site.values[c.field]))}</td>
                <td className="text-right">{b.normalized === null ? "sin dato" : `${Math.round(b.normalized * 100)} % de zonas`}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <H2 n={sec[4]}>Requisitos y avisos</H2>
        <ul className="ml-4 list-disc text-sm">
          {hard.map((c) => (
            <li key={c.id}>
              {c.label} — {c.severity === "warn" ? "aviso" : "requisito"}
              {site.excludedBy.includes(c.id) ? " · NO CUMPLE" : site.warnings?.some((w) => w.criterionId === c.id) ? " · con aviso" : " · cumple"}
            </li>
          ))}
          {site.warnings?.map((w, i) => <li key={`w${i}`} className="text-amber-700">{w.message}</li>)}
          {!hard.length && !site.warnings?.length && <li>Sin requisitos ni avisos.</li>}
        </ul>

        <H2 n="Anexo A." page>Todos los datos de la zona ({values.length})</H2>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b text-left text-slate-500"><th className="py-1">Dato</th><th>Valor</th><th>Fuente</th><th>Año</th><th>Confianza</th></tr>
          </thead>
          <tbody>
            {values.map(([k, v]) => (
              <tr key={k} className="break-inside-avoid border-b border-slate-100 align-top">
                <td className="py-1 pr-2">{labelOf(k) ?? k}<div className="text-[10px] text-slate-400">{k} · {LAYER.get(k)}</div></td>
                <td className="pr-2">{valueText(v)}</td>
                <td>{v.source ? `[${srcNum.get(v.source)}]` : "—"}</td>
                <td>{v.vintage ?? "—"}</td>
                <td>{v.confidence ? CONF_ES[v.confidence] : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <H2 n="Anexo B.">Fuentes y licencias</H2>
        <ol className="space-y-2 text-xs">
          {sources.map((s, i) => {
            const l = LICENCES[s];
            return (
              <li key={s} className="break-inside-avoid">
                <span className="font-semibold">[{i + 1}] {s}</span>
                <div className="text-slate-600">
                  Licencia: {l?.licence ?? "no indicada"}
                  {l?.commercialUse ? ` · Uso comercial: ${l.commercialUse === "yes" ? "sí" : l.commercialUse}` : ""}
                  {l?.attribution ? ` · Atribución: ${l.attribution}` : ""}
                </div>
              </li>
            );
          })}
        </ol>

        <footer className="mt-10 border-t pt-3 text-[10px] text-slate-500">
          Estudio preliminar generado automáticamente con datos públicos agregados por Locatan e interpretados con IA. No sustituye a un estudio técnico,
          urbanístico o de viabilidad. Un dato «sin dato» es desconocido, no cero. El ahorro es una estimación orientativa.
        </footer>
      </div>
    </main>
  );
}
