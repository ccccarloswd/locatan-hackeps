"use client";

/**
 * /lab — página de PRUEBA conectada a la API real (no es la interfaz final).
 * Escribe una propuesta -> POST /api/analysis -> pregunta GET /api/analysis/:id cada 1,5 s.
 */
import { useEffect, useRef, useState } from "react";
import type { Analysis } from "@/domain/criteria/types";

const EXAMPLE =
  "Queremos abrir una residencia de mayores de 90 plazas en la zona de Girona, tranquila, con farmacia y supermercado cerca.";

export default function LabPage() {
  const [brief, setBrief] = useState(EXAMPLE);
  const [id, setId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(0);

  // Pregunta "¿cómo va?" cada 1,5 s hasta que termina
  useEffect(() => {
    if (!id) return;
    let stop = false;
    const tick = async () => {
      const res = await fetch(`/api/analysis/${id}`, { cache: "no-store" });
      const a = (await res.json()) as Analysis;
      if (stop) return;
      setAnalysis(a);
      setElapsed(Math.round((Date.now() - started.current) / 1000));
      if (a.status !== "done" && a.status !== "error") setTimeout(tick, 1500);
    };
    tick();
    return () => {
      stop = true;
    };
  }, [id]);

  async function start() {
    setError(null);
    setAnalysis(null);
    started.current = Date.now();
    const res = await fetch("/api/analysis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief }),
    });
    const body = await res.json();
    if (!res.ok) return setError(body.error ?? `HTTP ${res.status}`);
    setId(body.id);
  }

  const running = analysis && analysis.status !== "done" && analysis.status !== "error";
  const soft = analysis?.interpretation.criteria.filter((c) => c.kind === "soft") ?? [];
  const hard = analysis?.interpretation.criteria.filter((c) => c.kind === "hard") ?? [];

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8 font-sans text-sm">
      <header>
        <h1 className="text-2xl font-semibold">Laboratorio de la API</h1>
        <p className="text-neutral-500">Página de prueba conectada a /api/analysis. No es la interfaz final.</p>
      </header>

      <section className="space-y-2">
        <textarea
          className="h-28 w-full rounded border border-neutral-300 p-3"
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
        />
        <button
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-40"
          onClick={start}
          disabled={!!running}
        >
          {running ? `Analizando… ${elapsed}s` : "Analizar"}
        </button>
        {error && <p className="text-red-600">{error}</p>}
      </section>

      {analysis && (
        <>
          <section>
            <h2 className="font-semibold">
              Estado: <span className="font-mono">{analysis.status}</span> · análisis {analysis.id} · {elapsed}s
            </h2>
            {analysis.error && <p className="mt-2 rounded bg-red-50 p-3 text-red-700">{analysis.error}</p>}
            <ol className="mt-2 space-y-1">
              {analysis.agentTrace.map((s, i) => (
                <li key={i}>
                  <span className="font-mono text-neutral-400">{s.type}</span> {s.title}
                  {s.detail && <span className="text-neutral-500"> — {s.detail}</span>}
                </li>
              ))}
            </ol>
          </section>

          {soft.length > 0 && (
            <section>
              <h2 className="font-semibold">
                Interpretación: {analysis.interpretation.summary} · región {analysis.interpretation.region}
              </h2>
              <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1">
                {hard.map((c) => (
                  <li key={c.id}>
                    {c.severity === "exclude" ? "⛔" : "⚠"} {c.label}: {c.op} {JSON.stringify(c.threshold)}
                  </li>
                ))}
                {soft.map((c) => (
                  <li key={c.id}>
                    · {c.label} <span className="text-neutral-500">[{c.group}/{c.importance}]</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {analysis.status === "done" && (
            <section>
              <h2 className="font-semibold">
                Resultados: {analysis.mapCells?.length} zonas para el mapa · {analysis.stats.excluded} descartadas
              </h2>
              <table className="mt-2 w-full text-left">
                <thead className="text-neutral-500">
                  <tr>
                    <th>#</th>
                    <th>Municipio</th>
                    <th>Comarca</th>
                    <th>Puntos</th>
                    <th>Confianza</th>
                    <th>Avisos</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.sites.map((s) => (
                    <tr key={s.id} className="border-t border-neutral-200 align-top">
                      <td>{s.rank}</td>
                      <td>
                        <div className="font-medium">{s.municipality}</div>
                        {s.explanation && (
                          <div className="mt-1 max-w-xl space-y-1 text-neutral-600">
                            <div className="font-medium text-neutral-900">★ {s.explanation.headline}</div>
                            <div>{s.explanation.text}</div>
                            <div className="text-xs text-neutral-400">
                              Fuentes: {[...new Set(s.explanation.citations.map((c) => c.source.split(" (")[0]))].join(" · ")}
                            </div>
                          </div>
                        )}
                      </td>
                      <td>{s.comarca}</td>
                      <td>{s.score}</td>
                      <td>{Math.round(s.confidence * 100)}%</td>
                      <td className="text-neutral-500">{s.warnings?.map((w) => w.message).join(" · ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </main>
  );
}
