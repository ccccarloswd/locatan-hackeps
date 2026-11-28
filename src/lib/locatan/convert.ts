import type { FieldValue } from "../../domain/criteria/types";

/** Un campo tal como lo devuelve Locatan en `result.fields[key]`. */
export type RawField = {
  status?: string;
  value?: unknown;
  unit?: string | null;
  source?: string | null;
  source_url?: string | null;
  dataset_vintage?: string | null;
  confidence?: string | null;
};

const STATUSES = new Set(["ok", "absent", "out_of_coverage", "failed", "licence_restricted"]);
const CONFIDENCES = new Set(["high", "medium", "low"]);

/** Convierte un campo crudo de Locatan a nuestro `FieldValue`. Nunca lanza: lo raro pasa a "failed". */
export function toFieldValue(raw: RawField | undefined): FieldValue {
  const status = raw?.status && STATUSES.has(raw.status) ? (raw.status as FieldValue["status"]) : "failed";
  const v = raw?.value;
  const value = typeof v === "number" || typeof v === "string" || typeof v === "boolean" ? v : null;
  return {
    status: status === "ok" && value === null ? "failed" : status,
    value,
    unit: raw?.unit ?? null,
    source: raw?.source ?? null,
    sourceUrl: raw?.source_url ?? null,
    vintage: raw?.dataset_vintage ?? null,
    confidence: raw?.confidence && CONFIDENCES.has(raw.confidence) ? (raw.confidence as FieldValue["confidence"]) : null,
  };
}

/** Valor para un campo que pedimos pero Locatan no devolvió. */
export const missingField = (reason = "failed"): FieldValue => ({
  status: reason as FieldValue["status"],
  value: null,
  unit: null,
  source: null,
  vintage: null,
  confidence: null,
});
