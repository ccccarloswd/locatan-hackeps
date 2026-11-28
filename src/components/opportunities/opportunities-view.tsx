"use client";

/**
 * MODO INVERSO: "estoy en X, ¿qué negocio monto?". Visual y ligero:
 *  - Rasgos del lugar en mosaico (dato grande + barra de percentil).
 *  - Negocios en tarjetas con un anillo de encaje y barras por métrica; el texto, plegado en "Por qué".
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, MapPin } from "lucide-react";
import type { Analysis, Opportunity } from "@/domain/criteria/types";
import { pillarRgb, rgbCss } from "@/components/map/colors";

const topPct = (fitPct: number) => Math.max(1, 100 - fitPct);
const BLUE = "#3987e5";

/** Anillo de encaje: cuánto mejor que el resto de Cataluña (0-100). */
function Ring({ value, color, size = 84 }: { value: number; color: string; size?: number }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={6} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} />
    </svg>
  );
}

export function OpportunitiesView({ analysis }: { analysis: Analysis }) {
  const o = analysis.opportunities!;
  const isAddress = o.place.kind === "address";
  const title = isAddress ? o.place.name.split(",")[0] : o.place.name;
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0b0b0f] text-slate-100">
      <div className="pointer-events-none absolute -top-48 left-1/3 h-[460px] w-[640px] rounded-full bg-[#3987e5]/20 blur-[150px]" />

      <div className="relative mx-auto max-w-6xl px-6 py-7 lg:px-10">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-slate-500 transition hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Nueva búsqueda
        </Link>

        {/* Cabecera */}
        <header className="reveal mt-6">
          <p className="flex items-center gap-1.5 text-xs text-slate-400">
            <MapPin className="h-3.5 w-3.5 text-[#6da7ec]" />
            {isAddress ? o.place.name : [o.place.kind === "municipality" ? o.place.comarca : "Comarca", `${o.place.zones} zonas`].filter(Boolean).join(" · ")}
          </p>
          <h1 className="mt-2 text-4xl font-medium tracking-tight lg:text-5xl">
            Qué montar en <span className="text-[#86b6ef]">{title}</span>
          </h1>
          <p className="mt-3 line-clamp-2 max-w-2xl text-sm text-slate-400">{o.profileSummary}</p>
          {o.place.note && <p className="mt-3 inline-block rounded-full bg-amber-500/10 px-3 py-1 text-xs text-amber-300">{o.place.note}</p>}
        </header>

        {/* Rasgos del lugar */}
        <section className="reveal mt-8" style={{ ["--d" as string]: "120ms" }}>
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">{isAddress ? "Tu terreno frente a Cataluña" : "Frente al resto de Cataluña"}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {o.traits.slice(0, 6).map((t) => (
              <div key={t.field} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <div className="truncate text-[11px] text-slate-500" title={t.label}>{t.label}</div>
                <div className="mt-1 text-lg font-semibold text-white">{t.value}</div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(3, t.percentile)}%`, background: t.good === false ? "#f59e0b" : t.good ? "#34d399" : BLUE }} />
                </div>
                <div className="mt-1 text-[10px] text-slate-500">más que el {t.percentile} %</div>
              </div>
            ))}
          </div>
        </section>

        {/* Negocios */}
        <section className="reveal mt-10" style={{ ["--d" as string]: "240ms" }}>
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Negocios que mejor encajan</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {o.businesses.map((b, i) => (
              <BusinessCard key={b.name} b={b} rank={i + 1} />
            ))}
          </div>
          <p className="mt-4 text-[11px] text-slate-600">El encaje compara este lugar con las {o.businesses[0]?.of.toLocaleString("es-ES")} zonas de Cataluña usando los datos que más importan a cada negocio.</p>
        </section>
      </div>
    </main>
  );
}

function BusinessCard({ b, rank }: { b: Opportunity; rank: number }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [open, setOpen] = useState(false);
  const medal = rank <= 3;
  const color = medal ? rgbCss(pillarRgb(rank)) : BLUE;

  async function searchZones() {
    setSending(true);
    const res = await fetch("/api/analysis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief: b.brief }) });
    const body = await res.json();
    if (!res.ok) return setSending(false);
    sessionStorage.setItem(`intro-${body.id}`, "1");
    router.push(`/analysis/${body.id}`);
  }

  return (
    <article className={`group flex flex-col rounded-2xl border p-4 transition duration-300 hover:-translate-y-0.5 hover:border-white/20 ${medal ? "border-[#D4AF37]/25 bg-white/[0.03]" : "border-white/[0.06] bg-white/[0.02]"}`}>
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          <Ring value={b.fitPct} color={color} />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-[10px] text-slate-500">Top</span>
            <span className="text-lg font-bold leading-none text-white">{topPct(b.fitPct)}%</span>
          </div>
        </div>
        <div className="min-w-0 flex-1 pt-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: medal ? color : "#64748b" }}>#{rank}</span>
          <h3 className="text-base font-semibold leading-snug text-white">{b.name}</h3>
          <p className="mt-0.5 text-[11px] text-slate-500">Puesto {b.rank.toLocaleString("es-ES")} de Cataluña</p>
        </div>
      </div>

      {/* Lo que más pesa, en barras */}
      <div className="mt-4 space-y-1.5">
        {b.metrics.slice(0, 4).map((m) => (
          <div key={m.field} className="flex items-center gap-2 text-[11px]">
            <span className="w-28 shrink-0 truncate text-slate-400" title={m.label}>{m.label}</span>
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
              <span className="block h-full rounded-full" style={{ width: `${Math.max(3, m.betterThanPct ?? 0)}%`, background: color, opacity: m.betterThanPct === null ? 0.2 : 0.85 }} />
            </span>
            <span className="w-8 text-right text-slate-500">{m.betterThanPct === null ? "—" : `${m.betterThanPct}%`}</span>
          </div>
        ))}
      </div>

      {open && (
        <div className="mt-3 space-y-1 border-t border-white/[0.06] pt-3 text-xs animate-in fade-in">
          <p className="text-slate-300">{b.summary}</p>
          {b.reasons.map((r, i) => (
            <p key={i} className="flex gap-1.5 text-slate-400"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />{r}</p>
          ))}
          {b.risks.map((r, i) => (
            <p key={i} className="flex gap-1.5 text-slate-500"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />{r}</p>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between pt-4">
        <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 text-xs text-slate-500 transition hover:text-white">
          Por qué <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
        </button>
        <button
          type="button"
          onClick={searchZones}
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-200 transition hover:border-white/40 hover:bg-white/5 disabled:opacity-50"
        >
          Dónde encaja mejor {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />}
        </button>
      </div>
    </article>
  );
}
