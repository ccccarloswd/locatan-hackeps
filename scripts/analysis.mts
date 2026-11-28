/**
 * Prueba real del análisis completo (sin web).
 * Uso: npm run analysis -- "Queremos abrir una bodega..."
 */
import { getAnalysis, startAnalysis } from "../src/server/run-analysis.ts";

const brief = process.argv.slice(2).join(" ").trim();
if (!brief) throw new Error('Uso: npm run analysis -- "propuesta"');
const id = startAnalysis(brief);
console.log(`Análisis ${id} lanzado`);
let shown = 0;
const t0 = Date.now();
while (true) {
  const a = getAnalysis(id)!;
  for (const s of a.agentTrace.slice(shown))
    console.log(`  [${((Date.now() - t0) / 1000).toFixed(0)}s] ${s.type.padEnd(11)} ${s.title}${s.detail ? " — " + s.detail : ""}`);
  shown = a.agentTrace.length;
  if (a.status === "done" || a.status === "error") {
    console.log(`\nEstado: ${a.status}${a.error ? " · " + a.error : ""}`);
    if (a.status === "done" && a.opportunities) for (const b of a.opportunities.businesses) console.log(`  ${b.fitPct}% · puesto ${b.rank} · ${b.name}`);
    else if (a.status === "done") {
      console.log(`Celdas para el mapa: ${a.mapCells!.length} · top: ${a.sites.length} · tamaño respuesta: ${(JSON.stringify(a).length / 1024).toFixed(0)} KB`);
      for (const s of a.sites.slice(0, 5))
        console.log(`  #${s.rank} ${s.municipality} (${s.comarca}) ${s.score} · conf ${s.confidence} · ${Object.entries(s.groupScores ?? {}).map(([g, v]) => `${g} ${v}`).join(", ")} · avisos: ${s.warnings?.length ?? 0}`);
    }
    break;
  }
  await new Promise((r) => setTimeout(r, 1000));
}
process.exit(0);
