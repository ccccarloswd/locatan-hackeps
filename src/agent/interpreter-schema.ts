/**
 * Lo que DEVUELVE la IA al interpretar una propuesta (salida estructurada).
 * Es más sencillo que `Interpretation`: la IA solo decide; ids, pesos y origen los pone
 * nuestro código al validar (validate-interpretation.ts).
 */
import { z } from "zod";
import { GROUP_IDS } from "../domain/criteria/groups";
import { Importance } from "../domain/criteria/types";

export const AiMetric = z.object({
  field: z.string().describe("Clave EXACTA de un campo del catálogo"),
  label: z.string().describe("Nombre corto en español para la interfaz"),
  group: z.enum(GROUP_IDS).describe("Criterio al que pertenece"),
  importance: Importance.describe("Importancia DENTRO de su criterio"),
  direction: z.enum(["higher_better", "lower_better"]),
  rationale: z.string().describe("Por qué importa para ESTE negocio (1 frase)"),
});
export type AiMetric = z.infer<typeof AiMetric>;

export const AiConstraint = z.object({
  field: z.string(),
  label: z.string(),
  op: z.enum(["lt", "lte", "gt", "gte", "eq", "neq", "in", "not_in"]),
  threshold: z.union([z.number(), z.string(), z.array(z.string())]),
  severity: z.enum(["exclude", "warn"]).describe("exclude SOLO para lo evidente; warn para lo dudoso"),
  rationale: z.string(),
});
export type AiConstraint = z.infer<typeof AiConstraint>;

export const AiGroup = z.object({
  id: z.enum(GROUP_IDS),
  importance: Importance,
  rationale: z.string(),
});

export const AiInterpretation = z.object({
  summary: z.string().describe("Resumen del negocio en una frase"),
  businessType: z.string().describe("Tipo de negocio en snake_case, p. ej. winery_enotourism"),
  templateId: z.string().nullable().describe("Plantilla usada como punto de partida, o null"),
  assumptions: z.array(z.string()),
  clarifyingQuestions: z.array(z.string()),
  comarques: z.array(z.string()).describe("Comarcas donde buscar; [] = toda Cataluña"),
  groups: z.array(AiGroup),
  metrics: z.array(AiMetric),
  constraints: z.array(AiConstraint),
});
export type AiInterpretation = z.infer<typeof AiInterpretation>;
