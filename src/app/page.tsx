"use client";

/** PORTADA: el cliente describe su negocio -> se lanza el análisis -> /analysis/[id]. */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Loader2, MapPinned } from "lucide-react";
import { TEMPLATES } from "@/domain/criteria/templates";

export default function Home() {
  const router = useRouter();
  const [brief, setBrief] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setSending(true);
    setError(null);
    const res = await fetch("/api/analysis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief }) });
    const body = await res.json();
    if (!res.ok) {
      setSending(false);
      return setError(body.error ?? `Error ${res.status}`);
    }
    router.push(`/analysis/${body.id}`);
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-6 py-16 text-slate-100">
      <div className="w-full max-w-3xl">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-emerald-400">
          <MapPinned className="h-4 w-4" /> Implantación de empresas en Cataluña
        </p>
        <h1 className="mt-3 text-4xl font-semibold leading-tight sm:text-5xl">
          Describe tu proyecto.
          <br />
          <span className="text-slate-400">Te decimos dónde implantarlo.</span>
        </h1>
        <p className="mt-4 max-w-2xl text-slate-400">
          Una IA interpreta lo que necesita tu negocio y compara más de 7.000 zonas de Cataluña con 86 datos oficiales cada una. Cada cifra, con su fuente.
        </p>

        <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-3 focus-within:border-emerald-500/60">
          <textarea
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Ej.: Queremos abrir una planta de procesado de fruta con 40 trabajadores, con mucha potencia eléctrica y cerca de la autovía…"
            className="h-32 w-full resize-none bg-transparent p-2 text-base outline-none placeholder:text-slate-600"
          />
          <div className="flex items-center justify-between gap-3 px-2">
            <span className="text-xs text-slate-500">{brief.trim().length < 10 ? "Describe el negocio con un poco de detalle" : `${brief.length} caracteres`}</span>
            <button
              type="button"
              onClick={start}
              disabled={sending || brief.trim().length < 10}
              className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              Buscar emplazamientos
            </button>
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

        <div className="mt-6">
          <p className="mb-2 text-xs text-slate-500">O prueba con un ejemplo:</p>
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setBrief(t.exampleBrief)}
                className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300 transition hover:border-emerald-500/60 hover:text-white"
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
