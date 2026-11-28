import type { Criterion, FieldValue, SiteWarning } from "../criteria/types";

export type ConstraintOutcome = "pass" | "fail" | "unknown";

/** Comprueba UNA restricción contra un dato. Si el dato no está disponible: "unknown". */
export function checkConstraint(c: Criterion, fv: FieldValue | undefined): ConstraintOutcome {
  if (!fv || fv.status !== "ok" || fv.value === null) return "unknown";
  const v = fv.value;
  const t = c.threshold;
  if (t === undefined || c.op === undefined) return "pass";

  switch (c.op) {
    case "lt": return typeof v === "number" && typeof t === "number" ? (v < t ? "pass" : "fail") : "unknown";
    case "lte": return typeof v === "number" && typeof t === "number" ? (v <= t ? "pass" : "fail") : "unknown";
    case "gt": return typeof v === "number" && typeof t === "number" ? (v > t ? "pass" : "fail") : "unknown";
    case "gte": return typeof v === "number" && typeof t === "number" ? (v >= t ? "pass" : "fail") : "unknown";
    case "eq": return v === t ? "pass" : "fail";
    case "neq": return v !== t ? "pass" : "fail";
    case "in": return Array.isArray(t) ? (t.includes(String(v)) ? "pass" : "fail") : "unknown";
    case "not_in": return Array.isArray(t) ? (!t.includes(String(v)) ? "pass" : "fail") : "unknown";
  }
}

const OP_TEXT: Record<NonNullable<Criterion["op"]>, string> = {
  lt: "<", lte: "≤", gt: ">", gte: "≥", eq: "=", neq: "≠", in: "uno de", not_in: "ninguno de",
};

function formatValue(fv: FieldValue): string {
  const v = fv.value;
  if (typeof v === "number") return `${Number.isInteger(v) ? v : v.toFixed(1)}${fv.unit ? " " + fv.unit : ""}`;
  return String(v);
}

function formatThreshold(c: Criterion): string {
  const t = Array.isArray(c.threshold) ? c.threshold.join(", ") : String(c.threshold);
  return `${OP_TEXT[c.op!]} ${t}`;
}

export type ConstraintResult = {
  excludedBy: string[]; // ids de restricciones "exclude" incumplidas
  warnings: SiteWarning[];
};

/**
 * Evalúa todas las restricciones (criterios `hard`) de un sitio.
 * - severity "exclude" (por defecto) incumplida -> el sitio se descarta.
 * - severity "warn" incumplida -> NO se descarta, se añade un aviso.
 * - Sin dato -> nunca se descarta; aviso "unknown_constraint".
 */
export function evaluateConstraints(criteria: Criterion[], values: Record<string, FieldValue>): ConstraintResult {
  const result: ConstraintResult = { excludedBy: [], warnings: [] };
  for (const c of criteria) {
    if (c.kind !== "hard") continue;
    const fv = values[c.field];
    const outcome = checkConstraint(c, fv);
    const severity = c.severity ?? "exclude";

    if (outcome === "unknown") {
      result.warnings.push({
        kind: "unknown_constraint",
        criterionId: c.id,
        message: `Sin dato para comprobar: ${c.label.toLowerCase()} (${formatThreshold(c)})`,
      });
    } else if (outcome === "fail") {
      if (severity === "exclude") result.excludedBy.push(c.id);
      else
        result.warnings.push({
          kind: "constraint",
          criterionId: c.id,
          message: `${c.label}: ${formatValue(fv!)} (recomendado ${formatThreshold(c)})`,
        });
    }
  }
  return result;
}
