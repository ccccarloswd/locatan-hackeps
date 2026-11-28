/**
 * Comprueba la ESTABILIDAD de la IA: la misma propuesta N veces sin caché -> ¿mismo resultado?
 * Uso: AI_CACHE=off npm run stability -- 3 "propuesta"
 */
import { listComarques } from "../src/agent/catalog-context.ts";
import { interpretProposal } from "../src/agent/interpreter.ts";
import { scoreSites } from "../src/domain/scoring/score.ts";
import { getCatalonia } from "../src/lib/locatan/dataset.ts";

const n = Number(process.argv[2]);
const brief = process.argv.slice(3).join(" ");
const { zones } = getCatalonia();
const values = zones.map((z) => z.values);
const ctx = { zones: values, comarques: listComarques(values) };
const runs: { req: string[]; metrics: string[]; top5: string[]; region: string | null }[] = [];
for (let i = 0; i < n; i++) {
  const r = await interpretProposal(brief, ctx);
  const it = r.interpretation;
  const region = it.comarques?.length ? zones.filter((z) => it.comarques!.includes(z.comarca ?? "")) : zones;
  const { sites } = scoreSites(region, it.criteria, it.groups ?? []);
  const top5 = sites.filter((s) => s.rank && s.rank <= 5).map((s) => `${s.municipality}`);
  const req = it.criteria.filter((c) => c.kind === "hard").map((c) => `${c.severity === "exclude" ? "REQ" : "AVISO"} ${c.field} ${c.op} ${JSON.stringify(c.threshold)}`).sort();
  const metrics = it.criteria.filter((c) => c.kind === "soft").map((c) => c.field).sort();
  runs.push({ req, metrics, top5, region: it.region });
  console.log(`\nEjecución ${i + 1} (${(r.ms / 1000).toFixed(1)} s${r.cached ? ", caché" : ""}): región ${it.region}\n  restricciones: ${req.join(" | ")}\n  métricas (${metrics.length}): ${metrics.join(", ")}\n  top 5: ${top5.join(", ")}`);
}
const same = (k: "req" | "metrics" | "top5" | "region") => runs.every((r) => JSON.stringify(r[k]) === JSON.stringify(runs[0][k]));
const jacc = (a: string[], b: string[]) => { const A = new Set(a), B = new Set(b); return [...A].filter((x) => B.has(x)).length / new Set([...A, ...B]).size; };
console.log(`\nIGUALES → región: ${same("region")} · restricciones: ${same("req")} · métricas: ${same("metrics")} · top 5: ${same("top5")}`);
console.log(`Parecido de métricas (1 = idénticas): ${runs.slice(1).map((r) => jacc(runs[0].metrics, r.metrics).toFixed(2)).join(", ")}`);
process.exit(0);
