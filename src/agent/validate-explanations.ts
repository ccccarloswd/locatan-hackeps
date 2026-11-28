/**
 * VALIDACIÓN de las explicaciones de la IA (determinista, sin IA):
 *  - una explicación por cada sitio pedido, con su id exacto;
 *  - solo cita datos que le hemos pasado para ESE sitio;
 *  - todos los números que escribe salen de los datos (valor, km, %, notas, puntos) o de la propuesta.
 * Errores -> se devuelven a la IA para que corrija.
 */
import type { SiteExplanation } from "../domain/criteria/types";
import type { AiExplanations } from "./explainer-schema";
import type { SiteBrief } from "./explainer-context";

/** `explanations` lleva siempre las que están bien (aunque otras tengan errores). */
export type ExplanationsResult = { ok: boolean; errors: string[]; explanations: Map<string, SiteExplanation> };

/** Números que aparecen en un texto, en formato español ("70.556", "2,3", "24,8") o inglés ("24.8"). */
export function extractNumbers(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const s = m[0];
    let n: number;
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) n = Number(s.replace(/\./g, "")); // 70.556 -> miles
    else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) n = Number(s.replace(/\./g, "").replace(",", "."));
    else n = Number(s.replace(",", "."));
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/** Números permitidos para un sitio: todo lo que le hemos dado + los de la propuesta del cliente. */
export function allowedNumbers(b: SiteBrief, brief: string): number[] {
  const nums: number[] = [b.score, b.rank, b.confidencePct, ...b.groupScores.map((g) => g.score)];
  for (const f of [...b.strengths, ...b.weaknesses]) {
    if (typeof f.raw === "number") nums.push(f.raw, f.raw / 1000);
    if (f.betterThanPct !== null) nums.push(f.betterThanPct, 100 - f.betterThanPct);
    nums.push(f.weightPct, ...extractNumbers(f.value), ...extractNumbers(f.note ?? ""), ...extractNumbers(f.label));
  }
  for (const w of b.warnings) nums.push(...extractNumbers(w));
  nums.push(...extractNumbers(brief));
  return nums;
}

const matches = (x: number, allowed: number[]) =>
  (x >= 1900 && x <= 2100) || // años
  x <= 10 || // números pequeños ("3 criterios", "top 10")
  allowed.some((a) => Math.abs(x - a) <= Math.max(0.05 * Math.abs(a), 0.6));

export function validateExplanations(ai: AiExplanations, briefs: SiteBrief[], userBrief: string): ExplanationsResult {
  const errors: string[] = [];
  const byId = new Map(ai.sites.map((s) => [s.id, s]));
  const explanations = new Map<string, SiteExplanation>();

  for (const extra of ai.sites.filter((s) => !briefs.some((b) => b.id === s.id)))
    errors.push(`El id "${extra.id}" no corresponde a ningún sitio. Usa los ids exactos.`);

  for (const b of briefs) {
    const e = byId.get(b.id);
    if (!e) {
      errors.push(`Falta la explicación del sitio ${b.id} (${b.municipality}).`);
      continue;
    }
    const facts = new Map([...b.strengths, ...b.weaknesses].map((f) => [f.field, f]));
    const badCites = e.citedFields.filter((f) => !facts.has(f));
    if (badCites.length) errors.push(`Sitio ${b.id}: citas datos que no le hemos dado: ${badCites.join(", ")}.`);

    const allowed = allowedNumbers(b, userBrief);
    const allText = [e.headline, ...e.strengths, ...e.risks, e.text].join(" ");
    const invented = [...new Set(extractNumbers(allText).filter((x) => !matches(x, allowed)))];
    if (invented.length) errors.push(`Sitio ${b.id}: estos números no salen de los datos: ${invented.join(", ")}. Usa solo los valores dados.`);

    if (!badCites.length && !invented.length)
      explanations.set(b.id, {
        headline: fillKeys(e.headline, facts),
        strengths: e.strengths.map((x) => fillKeys(x, facts)),
        risks: e.risks.map((x) => fillKeys(x, facts)),
        text: fillKeys(e.text, facts),
        citations: e.citedFields.map((f) => ({ field: f, source: facts.get(f)!.source ?? "Locatan", vintage: facts.get(f)!.vintage })),
      });
  }
  return { ok: errors.length === 0, errors, explanations };
}

/** Quita las claves técnicas "[campo_clave]" que la IA deja en el texto. */
export const stripKeys = (s: string) => s.replace(/\s*\[[a-z0-9_]+\]/g, "").replace(/\s+([.,;:])/g, "$1").trim();

/**
 * Las claves "[campo]" que deja la IA:
 *  - si van justo después de su valor ("a 643 m [road]") -> se quitan;
 *  - si van SOLAS, en lugar del valor ("farmacia a [pharmacy]") -> se sustituyen por el valor real.
 */
export function fillKeys(s: string, facts: Map<string, { value: string }>): string {
  const filled = s.replace(/\[([a-z0-9_]+)\]/g, (match, key: string, offset: number) => {
    const f = facts.get(key);
    if (!f) return match;
    const before = s.slice(Math.max(0, offset - f.value.length - 12), offset);
    return before.includes(f.value) ? match : f.value;
  });
  return stripKeys(filled);
}
