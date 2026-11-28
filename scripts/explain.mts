/**
 * Prueba real del agente explicador sobre el último análisis terminado guardado en .cache/analyses.
 * Uso: npm run explain
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { explainSites } from "../src/agent/explainer.ts";

const dir = ".cache/analyses/";
const files = readdirSync(dir).map((f) => dir + f).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
const a = files.map((f) => JSON.parse(readFileSync(f, "utf-8"))).find((x) => x.status === "done" && x.sites.length);
console.log(`Análisis ${a.id}: ${a.brief}\n`);
const r = await explainSites(a.brief, a.interpretation, a.sites);
console.log(`${r.ms} ms · intentos ${r.attempts} · explicados ${r.explanations.size} · fallidos ${r.failed.length}\n`);
for (const s of a.sites.slice(0, 10)) {
  const e = r.explanations.get(s.id);
  console.log(`#${s.rank} ${s.municipality} (${s.score})`);
  if (!e) { console.log("   (sin explicación)\n"); continue; }
  console.log(`   ★ ${e.headline}\n   + ${e.strengths.join("\n   + ")}\n   - ${e.risks.join("\n   - ")}\n   ${e.text}\n   fuentes: ${e.citations.map((c) => c.source.split(" (")[0]).join(" · ")}\n`);
}
process.exit(0);
