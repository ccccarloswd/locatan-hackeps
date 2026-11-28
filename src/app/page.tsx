"use client";

/** PORTADA: el cliente escribe su proyecto -> se lanza el análisis -> /analysis/[id] (mapa de calor). */
import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { ArrowRight, Loader2, MapPinned, Search } from "lucide-react";
import { TEMPLATES } from "@/domain/criteria/templates";
import { Globe } from "@/components/map";

const NAV = ["Cómo funciona", "Datos", "Para consultoras", "Ayuntamientos"];

export default function Home() {
  const router = useRouter();
  const [brief, setBrief] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = brief.trim().length >= 10 && !sending;

  async function start() {
    if (!ready) return;
    setSending(true);
    setError(null);
    const res = await fetch("/api/analysis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief }) });
    const body = await res.json();
    if (!res.ok) {
      setSending(false);
      return setError(body.error ?? `Error ${res.status}`);
    }
    sessionStorage.setItem(`intro-${body.id}`, "1"); // la carga empieza con el globo aunque el análisis ya esté hecho
    router.push(`/analysis/${body.id}`);
  }

  return (
    <main className="relative min-h-[170vh] overflow-hidden bg-[#0b0b0f] text-slate-100">
      {/* Globo girando de fondo (mismo mapa base que el mapa de calor) */}
      <div className="pointer-events-none absolute inset-x-0 top-[48vh] h-[120vh]">
        <Globe zoom={2.2} lat={22} nightLights />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,#0b0b0f_22%,rgba(11,11,15,0.45)_36%,rgba(11,11,15,0.05)_52%,rgba(11,11,15,0.05)_88%,#0b0b0f_100%)]" />

      {/* Halos de color (paleta: azul del mapa + oro del 1.º) */}
      <div className="pointer-events-none drift-a absolute -top-40 left-1/4 h-[520px] w-[620px] rounded-full bg-[#3987e5]/35 blur-[140px]" />
      <div className="pointer-events-none drift-b absolute -top-32 left-1/2 h-[420px] w-[420px] rounded-full bg-[#D4AF37]/20 blur-[140px]" />
      <div className="pointer-events-none drift-a absolute -bottom-40 -right-20 h-[460px] w-[620px] rounded-full bg-[#6da7ec]/25 blur-[150px]" />

      {/* Barra superior */}
      <header style={{ "--d": "0ms" } as CSSProperties} className="reveal relative z-10 flex items-center justify-between px-8 py-6 lg:px-14">
        <div className="flex items-center gap-2.5 text-sm font-semibold tracking-[0.25em]">
          <MapPinned className="h-5 w-5 text-[#6da7ec]" /> EMPLAZA
        </div>
        <nav className="hidden gap-10 text-sm text-slate-300 md:flex">
          {NAV.map((n, i) => (
            <span key={n} className={i === 0 ? "font-medium text-white" : "transition hover:text-white"}>
              {n}
            </span>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => document.getElementById("prompt")?.focus()}
          className="rounded-full bg-white px-5 py-2.5 text-sm font-medium text-slate-950 transition hover:bg-slate-200"
        >
          Empezar
        </button>
      </header>

      {/* Hero */}
      <section className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-6 pb-24 pt-20 text-center lg:pt-28">
        <h1 style={{ "--d": "150ms" } as CSSProperties} className="reveal text-5xl font-medium leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
          Dónde implantar tu negocio,
          <br />
          <span className="text-flow bg-gradient-to-r from-[#86b6ef] via-[#D4AF37] to-[#86b6ef] bg-clip-text text-transparent">decidido con datos</span>
        </h1>
        <p style={{ "--d": "300ms" } as CSSProperties} className="reveal mt-6 max-w-2xl text-lg text-slate-400">
          Describe tu negocio y te decimos dónde implantarlo, o dinos dónde estás y te decimos qué negocio montar. Una IA interpreta tu petición y compara más de 6.000 zonas de Cataluña con 86 datos oficiales cada una. Cada cifra, con su fuente.
        </p>

        {/* Prompt */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
          style={{ "--d": "450ms" } as CSSProperties}
          className="reveal mt-12 flex w-full max-w-4xl items-center gap-3 rounded-full border border-white/10 bg-white/[0.04] py-2.5 pl-7 pr-2.5 backdrop-blur-md transition duration-500 hover:border-white/20 focus-within:border-[#6da7ec]/60 focus-within:shadow-[0_0_60px_-10px_rgba(57,135,229,0.55)]"
        >
          <Search className="h-5 w-5 shrink-0 text-slate-400" />
          <input
            id="prompt"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Describe tu negocio para encontrar dónde ubicarlo… o di dónde estás para saber qué montar"
            className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={!ready}
            aria-label="Buscar emplazamientos"
            className="group flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-slate-950 transition duration-300 hover:scale-105 hover:shadow-[0_0_30px_rgba(255,255,255,0.35)] active:scale-95 disabled:opacity-40"
          >
            {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowRight className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-0.5" />}
          </button>
        </form>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

        {/* Ejemplos */}
        <div style={{ "--d": "600ms" } as CSSProperties} className="reveal mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => setBrief("Tengo un terreno en Tàrrega, ¿qué negocios me convendría montar allí?")}
            className="rounded-full border border-[#D4AF37]/40 px-3.5 py-1.5 text-xs text-[#f0d77a] transition duration-300 hover:-translate-y-0.5 hover:border-[#D4AF37] hover:text-white"
          >
            Tengo un terreno en Tàrrega, ¿qué monto?
          </button>
          {TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setBrief(t.exampleBrief)}
              className="rounded-full border border-white/10 px-3.5 py-1.5 text-xs text-slate-400 transition duration-300 hover:-translate-y-0.5 hover:border-[#6da7ec]/60 hover:text-white"
            >
              {t.name}
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
