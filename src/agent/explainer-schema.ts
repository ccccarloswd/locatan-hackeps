/** Lo que DEVUELVE la IA al explicar los mejores sitios (salida estructurada). */
import { z } from "zod";

export const AiSiteExplanation = z.object({
  id: z.string().describe("Id EXACTO del sitio (el que aparece tras 'Sitio')"),
  headline: z.string().describe("Titular de una línea con lo más destacado, con datos concretos"),
  strengths: z.array(z.string()).describe("2-4 puntos fuertes, cada uno con su dato"),
  risks: z.array(z.string()).describe("1-3 riesgos o puntos débiles (incluye avisos y datos que faltan)"),
  text: z.string().describe("Párrafo de 2-4 frases: por qué este sitio para ESTE negocio"),
  citedFields: z.array(z.string()).describe("Claves [entre corchetes] de los datos usados en el texto"),
});
export type AiSiteExplanation = z.infer<typeof AiSiteExplanation>;

export const AiExplanations = z.object({ sites: z.array(AiSiteExplanation) });
export type AiExplanations = z.infer<typeof AiExplanations>;
