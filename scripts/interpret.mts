/**
 * Prueba real del agente intérprete con los datos descargados.
 * Uso: npm run interpret -- "Queremos abrir una bodega..."
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { listComarques } from "../src/agent/catalog-context.ts";
import { interpretProposal, InterpreterError } from "../src/agent/interpreter.ts";
import { groupLabel } from "../src/domain/criteria/groups.ts";
import { getSharedCache } from "../src/lib/locatan/cache.ts";

const brief = process.argv.slice(2).join(" ").trim();
if (!brief) throw new Error('Uso: npm run interpret -- "propuesta del cliente"');

const zones = getSharedCache().entries().map(([, v]) => v);
const comarques = listComarques(zones);
console.log(`Zonas con datos: ${zones.length} · comarcas: ${comarques.length}\nPropuesta: ${brief}\n`);

try {
  const r = await interpretProposal(brief, { zones, comarques });
  const i = r.interpretation;
  console.log(`✅ ${r.ms} ms · intentos: ${r.attempts}`);
  if (r.firstAttemptErrors.length) console.log(`Corrigió:\n${r.firstAttemptErrors.map((e) => "  - " + e).join("\n")}`);
  console.log(`\nResumen: ${i.summary}\nTipo: ${i.businessType} · plantilla de partida: ${i.templateId ?? "ninguna"} · región: ${i.region}`);
  console.log(`Supuestos:\n${i.assumptions.map((a) => "  - " + a).join("\n")}`);
  console.log(`Preguntas:\n${i.clarifyingQuestions.map((a) => "  - " + a).join("\n")}`);
  console.log(`\nCRITERIOS`);
  for (const g of i.groups ?? []) {
    console.log(`\n■ ${g.label} — ${g.importance}: ${g.rationale}`);
    for (const c of i.criteria.filter((c) => c.kind === "soft" && c.group === g.id))
      console.log(`   · ${c.label} [${c.importance}, ${c.direction === "lower_better" ? "menos es mejor" : "más es mejor"}] — ${c.rationale}`);
  }
  console.log(`\nRESTRICCIONES`);
  for (const c of i.criteria.filter((c) => c.kind === "hard"))
    console.log(`   ${c.severity === "exclude" ? "⛔ REQUISITO" : "⚠ AVISO"} ${c.label}: ${c.field} ${c.op} ${JSON.stringify(c.threshold)} — ${c.rationale}`);
  console.log(`\nNotas:\n${r.notes.map((n) => "  - " + n).join("\n")}`);
  mkdirSync(".cache/interpretations", { recursive: true });
  writeFileSync(`.cache/interpretations/${i.businessType}.json`, JSON.stringify(r, null, 2));
} catch (e) {
  if (e instanceof InterpreterError) console.log(`❌ ${e.message}\n${e.details.map((d) => "  - " + d).join("\n")}`);
  else throw e;
}
process.exit(0);
