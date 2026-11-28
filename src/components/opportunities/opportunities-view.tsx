"use client";

/**
 * MODO INVERSO: "estoy en X, ¿qué negocio monto?". Perfil del lugar + negocios ordenados por encaje,
 * cada uno comparado con todas las zonas de Cataluña y con un botón para buscar dónde encaja mejor.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Loader2, MapPin, Store } from "lucide-react";
import type { Analysis, Opportunity } from "@/domain/criteria/types";
import { pillarRgb, rgbCss } from "@/components/map/colors";
import { PlaceMap } from "@/components/map";

const topPct = (fitPct: number) => Math.max(1, 100 - fitPct);

export function OpportunitiesView({ analysis }: { analysis: Analysis }) {
  const o = analysis.opportunities!;
  const isAddress = o.place.kind === "address";
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0b0b0f] text-slate-100">
      <div className="pointer-events-none absolute -top-40 left-1/4 h-[480px] w-[620px] rounded-full bg-[#3987e5]/25 blur-[140px]" />
      <div className="pointer-events-none absolute -top-32 right-10 h-[380px] w-[380px] rounded-full bg-[#D4AF37]/15 blur-[140px]" />

      <div className="relative mx-auto max-w-6xl px-6 py-8 lg:px-10">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Nueva búsqueda
        </Link>

        <header className="mt-6 flex flex-col gap-8 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#6da7ec]">
            <Store className="h-4 w-4" /> Oportunidades de negocio
          </p>
          <h1 className="mt-2 text-4xl font-medium tracking-tight lg:text-5xl">
            {isAddress ? "Qué montar en tu terreno de" : "Qué montar en"} <span className="bg-gradient-to-r from-[#86b6ef] via-[#cde2fb] to-[#D4AF37] bg-clip-text text-transparent">{isAddress ? o.place.name.split(",")[0] : o.place.name}</span>
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-400">
            <MapPin className="h-4 w-4" />{" "}
            {isAddress ? `${o.place.name} · datos de su zona (~5 km²)` : `${o.place.kind === "municipality" ? o.place.comarca ?? "" : "Comarca"} · ${o.place.zones} zonas analizadas`} · comparado con {o.businesses[0]?.of.toLocaleString("es-ES")} zonas de Cataluña
          </p>
          {o.place.note && <p className="mt-3 inline-block rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">{o.place.note}</p>}
          <p className="mt-4 max-w-3xl text-slate-300">{o.profileSummary}</p>
          <p className="mt-2 text-xs text-slate-500">«{analysis.brief}»</p>
          </div>
          {/* El terreno: la comarca resaltada y el resto difuminado */}
          {o.place.shape && (
            <div className="relative h-60 w-full shrink-0 overflow-hidden rounded-2xl border border-white/10 shadow-2xl lg:w-[420px]">
              <PlaceMap shape={o.place.shape} lat={o.place.lat} lng={o.place.lng} />
              <span className="pointer-events-none absolute bottom-2.5 left-3 rounded-full bg-black/50 px-2.5 py-1 text-[11px] text-slate-200 backdrop-blur">{o.place.comarca ?? o.place.name}</span>
            </div>
          )}
        </header>

        <div className="mt-10 grid gap-8 lg:grid-cols-[300px_1fr]">
          {/* Perfil del lugar */}
          <aside>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{isAddress ? "Ventajas y desventajas de tu terreno" : "En qué destaca frente a Cataluña"}</h2>
            <ul className="space-y-3">
              {o.traits.map((t) => (
                <li key={t.field} className="text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-200">{t.label}</span>
                    <span className="font-semibold text-white">{t.value}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-[#3987e5]" style={{ width: `${Math.max(3, t.percentile)}%` }} />
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Más alto que el {t.percentile} % de las zonas
                    {t.good !== null && <span className={t.good ? " text-emerald-400" : " text-amber-400"}> · {t.good ? "ventaja" : "desventaja"}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </aside>

          {/* Negocios */}
          <section>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Negocios que mejor encajan aquí</h2>
            <div className="space-y-4">
              {o.businesses.map((b, i) => (
                <BusinessCard key={b.name} b={b} rank={i + 1} />
              ))}
            </div>
            <p className="mt-4 text-[11px] text-slate-500">
              La IA propone los negocios y qué datos importan a cada uno; el encaje se calcula comparando este lugar con todas las zonas de Cataluña con esos datos.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

function BusinessCard({ b, rank }: { b: Opportunity; rank: number }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const medal = rank <= 3;

  async function searchZones() {
    setSending(true);
    const res = await fetch("/api/analysis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief: b.brief }) });
    const body = await res.json();
    if (res.ok) {
      sessionStorage.setItem(`intro-${body.id}`, "1");
      router.push(`/analysis/${body.id}`);
    }
    else setSending(false);
  }

  return (
    <article className={`rounded-2xl border p-5 backdrop-blur-md ${medal ? "border-[#D4AF37]/35 bg-gradient-to-br from-[#D4AF37]/10 to-white/[0.02]" : "border-white/10 bg-white/[0.03]"}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-bold ${medal ? "text-slate-950" : "bg-white/10 text-slate-300"}`}
            style={medal ? { background: rgbCss(pillarRgb(rank)) } : undefined}
          >
            {rank}
          </span>
          <div>
            <h3 className="text-lg font-semibold leading-tight">{b.name}</h3>
            <p className="mt-1 text-sm text-slate-300">{b.summary}</p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className={`text-3xl font-bold leading-none ${medal ? "text-[#f0d77a]" : "text-white"}`}>Top {topPct(b.fitPct)} %</div>
          <div className="mt-1 text-[11px] text-slate-400">de Cataluña · puesto {b.rank.toLocaleString("es-ES")}</div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <ul className="space-y-1.5 text-sm">
          {b.reasons.map((r, i) => (
            <li key={i} className="flex gap-1.5 text-slate-200"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> {r}</li>
          ))}
        </ul>
        <ul className="space-y-1.5 text-sm">
          {b.risks.map((r, i) => (
            <li key={i} className="flex gap-1.5 text-slate-400"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" /> {r}</li>
          ))}
        </ul>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {b.metrics.map((m) => (
            <span key={m.field} className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-slate-300">
              {m.label}
              {m.betterThanPct !== null && <span className="text-slate-500"> · mejor que el {m.betterThanPct} %</span>}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={searchZones}
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 disabled:opacity-50"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />} Dónde encaja mejor en Cataluña
        </button>
      </div>
    </article>
  );
}
