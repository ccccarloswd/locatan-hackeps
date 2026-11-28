/**
 * Saca la licencia de cada fuente de Locatan (para el estudio en PDF). Usa /v1/fetch/batch (GRATIS)
 * con 3 puntos de Cataluña y guarda data/locatan-licences.json: fuente -> { licence, attribution, commercialUse }.
 * Uso: npx tsx --env-file=.env.local scripts/licences.mts
 */
import { writeFileSync } from "node:fs";
import { PRECOMPUTED_FIELDS } from "../src/lib/locatan/fields.ts";

const points = [{ lat: 41.39, lng: 2.17 }, { lat: 41.62, lng: 0.62 }, { lat: 42.1, lng: 1.85 }];
const out: Record<string, { licence: string | null; attribution: string | null; commercialUse: string | null }> = {};
const fields: string[] = [...PRECOMPUTED_FIELDS];
for (let i = 0; i < fields.length; i += 50) {
  const res = await fetch("https://www.locatan.com/v1/fetch/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.LOCATAN_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: fields.slice(i, i + 50), locations: points }),
  });
  if (!res.ok) throw new Error(`Locatan HTTP ${res.status}: ${await res.text()}`);
  const data = await res.json();
  for (const r of data.results ?? []) for (const v of Object.values(r.result?.fields ?? {}) as Record<string, string>[])
    if (v?.source && (v.licence || !out[v.source])) out[v.source] = { licence: v.licence ?? null, attribution: v.attribution ?? null, commercialUse: v.commercial_use ?? null };
}
writeFileSync("data/locatan-licences.json", JSON.stringify(out, null, 1));
console.log(`${Object.keys(out).length} fuentes, ${Object.values(out).filter((x) => x.licence).length} con licencia`);
