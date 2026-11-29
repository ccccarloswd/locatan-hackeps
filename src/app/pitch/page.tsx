"use client";

/**
 * DIAPOSITIVAS DEL PITCH (/pitch). Flechas / espacio / clic para avanzar; "D" abre la demo.
 * Mismo estilo que la portada. El contenido se edita en SLIDES.
 */
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, MapPinned, Play } from "lucide-react";

const GOLD = "text-[#f0d77a]";
const Grad = ({ children }: { children: ReactNode }) => (
  <span className="text-flow bg-gradient-to-r from-[#86b6ef] via-[#D4AF37] to-[#86b6ef] bg-clip-text text-transparent">{children}</span>
);
const Stat = ({ value, label }: { value: string; label: string }) => (
  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-left backdrop-blur">
    <div className="text-4xl font-semibold text-white lg:text-5xl">{value}</div>
    <div className="mt-2 text-sm text-slate-400">{label}</div>
  </div>
);

const Point = ({ n, title, text }: { n: string; title: string; text: string }) => (
  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur">
    <div className="text-xs font-semibold tracking-[0.2em] text-[#6da7ec]">{n}</div>
    <div className="mt-3 text-xl font-semibold text-white">{title}</div>
    <p className="mt-2 text-sm leading-relaxed text-slate-400">{text}</p>
  </div>
);

const SLIDES: { kicker: string; body: ReactNode }[] = [
  {
    kicker: "El problema",
    body: (
      <>
        <h1 className="text-4xl font-medium leading-tight tracking-tight lg:text-6xl">
          La ubicación decide el futuro de un negocio.
          <br />
          Elegirla bien sigue siendo <span className={GOLD}>un privilegio</span>
        </h1>
        <div className="mt-14 grid gap-4 text-left sm:grid-cols-3">
          <Point n="01" title="Una decisión que dura décadas" text="La ubicación fija para siempre los costes de transporte, energía, personal y riesgo. Corregirla significa trasladarse." />
          <Point n="02" title="Los datos existen, pero dispersos" text="Catastro, red eléctrica, población, inundaciones, empleo… repartidos entre decenas de organismos que solo un técnico sabe cruzar." />
          <Point n="03" title="Un análisis serio es caro" text="Los estudios de emplazamiento quedan para las grandes empresas. Las pymes acaban decidiendo por cercanía o intuición." />
        </div>
      </>
    ),
  },
  {
    kicker: "La solución",
    body: (
      <>
        <h1 className="text-5xl font-medium leading-tight tracking-tight lg:text-7xl">
          Describe tu negocio.
          <br />
          <Grad>En 30 segundos, dónde implantarlo.</Grad>
        </h1>
        <div className="mt-14 grid gap-4 sm:grid-cols-4">
          <Stat value="6.345" label="zonas de Cataluña comparadas" />
          <Stat value="86" label="datos oficiales por zona (Locatan)" />
          <Stat value="100 %" label="de las cifras con fuente, año, licencia y confianza" />
          <Stat value="≈ 0 €" label="coste de datos por análisis" />
        </div>
      </>
    ),
  },
  {
    kicker: "¿Acierta?",
    body: (
      <>
        <h1 className="text-4xl font-medium leading-tight tracking-tight lg:text-6xl">
          Le pedimos una <span className={GOLD}>fábrica de prefabricados de hormigón</span>
          <br />
          sin mencionar ninguna empresa
        </h1>
        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-7 text-left">
            <div className="text-sm uppercase tracking-widest text-[#f0d77a]">Nuestro top 3</div>
            <div className="mt-2 text-5xl font-semibold">Mollerussa</div>
            <p className="mt-3 text-slate-300">Sede de <b>Prefabricats Pujol</b>, líder del sector: ~250 M€ de facturación (+19 % en 2025).</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-7 text-left">
            <div className="text-sm uppercase tracking-widest text-slate-400">Nuestro 2 % mejor</div>
            <div className="mt-2 text-5xl font-semibold">les Borges Blanques</div>
            <p className="mt-3 text-slate-300">Donde Pujol invierte <b>40 M€</b> en dos fábricas nuevas.</p>
          </div>
        </div>
      </>
    ),
  },
  {
    kicker: "Por qué ahora",
    body: (
      <>
        <h1 className="text-5xl font-medium leading-tight tracking-tight lg:text-7xl">
          Personalización <Grad>a escala</Grad>
        </h1>
        <p className="mx-auto mt-8 max-w-3xl text-xl text-slate-300">
          Antes, un estudio a medida exigía un consultor por cliente. Ahora cada negocio recibe sus propios criterios, su propio ahorro y su propio informe, y servir a mil clientes cuesta lo mismo que servir a uno.
        </p>
        <div className="mt-12 grid gap-4 text-left sm:grid-cols-3">
          <Stat value="La IA entiende" label="interpreta el negocio, pondera los costes y explica cada sitio" />
          <Stat value="El código calcula" label="todas las cifras, deterministas y verificables: nada inventado" />
          <Stat value="Dos mercados" label="empresas que buscan sitio y territorios que buscan empresas" />
        </div>
      </>
    ),
  },
  {
    kicker: "Negocio",
    body: (
      <>
        <h1 className="text-5xl font-medium leading-tight tracking-tight lg:text-7xl">
          Una consultora atiende <span className={GOLD}>10× más clientes</span>
          <br />
          sin ampliar el equipo
        </h1>
        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          <Stat value="200–500 €" label="al mes por usuario: suscripción para consultoras e ingenierías" />
          <Stat value="50–150 €" label="por estudio para pymes que se implantan o amplían" />
          <Stat value="Licencia" label="para ayuntamientos y diputaciones que atraen inversión" />
        </div>
      </>
    ),
  },
  {
    kicker: "",
    body: (
      <>
        <MapPinned className="mx-auto h-12 w-12 text-[#6da7ec]" />
        <h1 className="mt-8 text-5xl font-medium leading-tight tracking-tight lg:text-7xl">
          Lo que hoy cuesta semanas,
          <br />
          <Grad>en 30 segundos y defendible ante un banco</Grad>
        </h1>
        <p className="mt-10 text-sm tracking-[0.3em] text-slate-500">EMPLAZA · HACKEPS 2026 · RETO LOCATAN</p>
      </>
    ),
  },
];

export default function Pitch() {
  const [i, setI] = useState(0);
  const go = useCallback((d: number) => setI((x) => Math.min(SLIDES.length - 1, Math.max(0, x + d))), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) go(1);
      else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) go(-1);
      else if (e.key.toLowerCase() === "d") window.open("/", "demo");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const s = SLIDES[i];
  return (
    <main className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#0b0b0f] text-slate-100">
      <div className="drift-a pointer-events-none absolute -top-40 left-1/4 h-[520px] w-[620px] rounded-full bg-[#3987e5]/25 blur-[140px]" />
      <div className="drift-b pointer-events-none absolute -bottom-40 right-0 h-[460px] w-[560px] rounded-full bg-[#D4AF37]/15 blur-[150px]" />

      <div className="relative z-10 flex flex-1 items-center justify-center px-10" onClick={() => go(1)}>
        <div key={i} className="reveal w-full max-w-6xl text-center">
          {s.kicker && <p className="mb-6 text-sm font-semibold uppercase tracking-[0.3em] text-[#6da7ec]">{s.kicker}</p>}
          {s.body}
        </div>
      </div>

      {/* Controles (discretos) */}
      <div className="relative z-10 flex items-center justify-between px-8 pb-6 text-xs text-slate-500">
        <div className="flex gap-1.5">
          {SLIDES.map((_, k) => (
            <button key={k} type="button" onClick={() => setI(k)} className={`h-1.5 rounded-full transition-all ${k === i ? "w-8 bg-white" : "w-3 bg-white/20 hover:bg-white/40"}`} aria-label={`Diapositiva ${k + 1}`} />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => go(-1)} className="rounded-full p-2 hover:bg-white/10" aria-label="Anterior"><ArrowLeft className="h-4 w-4" /></button>
          <span>{i + 1} / {SLIDES.length}</span>
          <button type="button" onClick={() => go(1)} className="rounded-full p-2 hover:bg-white/10" aria-label="Siguiente"><ArrowRight className="h-4 w-4" /></button>
          <Link href="/" target="demo" className="ml-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-medium text-slate-950 hover:bg-slate-200">
            <Play className="h-3.5 w-3.5" /> Demo
          </Link>
        </div>
      </div>
    </main>
  );
}
