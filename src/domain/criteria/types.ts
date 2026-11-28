/**
 * CONTRATO DE DATOS del proyecto. Todas las pantallas leen un `Analysis`.
 *
 * Filosofía: la IA es la protagonista. El usuario describe su negocio en lenguaje natural,
 * el agente lo INTERPRETA (tipo de negocio, supuestos, criterios con su porqué), lanza la
 * búsqueda, y EXPLICA cada sitio con datos citados. Las plantillas solo son conocimiento
 * previo que el agente puede usar como punto de partida; nunca son lo principal.
 */
import { z } from "zod";

/* ---------- Dato citado de Locatan ---------- */

export const FieldStatus = z.enum(["ok", "absent", "out_of_coverage", "failed", "licence_restricted"]);
export type FieldStatus = z.infer<typeof FieldStatus>;

export const FieldValue = z.object({
  status: FieldStatus,
  value: z.union([z.number(), z.string(), z.boolean(), z.null()]),
  unit: z.string().nullable(),
  source: z.string().nullable(),
  sourceUrl: z.string().nullable().optional(),
  vintage: z.string().nullable(), // dataset_vintage
  confidence: z.enum(["high", "medium", "low"]).nullable(),
  // Si el valor no viene tal cual de Locatan sino interpretado por nosotros (p. ej. "absent" en
  // flood_zone = "sin zona inundable cartografiada"), aquí va la explicación para la interfaz.
  note: z.string().optional(),
});
export type FieldValue = z.infer<typeof FieldValue>;

/* ---------- Criterios ---------- */

export const CriterionOrigin = z.enum(["ai", "template", "user"]);

/** Importancia cualitativa: la IA la elige (los LLM son malos con decimales); el peso se calcula. */
export const Importance = z.enum(["critical", "high", "medium", "low"]);
export type Importance = z.infer<typeof Importance>;

/**
 * Grupo de métricas (en la interfaz se llama "criterio"): Logística, Energía, Personas, Riesgos...
 * Cada métrica pesa dentro de su grupo y cada grupo pesa en el total.
 */
export const CriterionGroup = z.object({
  id: z.string(), // "logistics"
  label: z.string(), // "Logística"
  importance: Importance,
  rationale: z.string(),
});
export type CriterionGroup = z.infer<typeof CriterionGroup>;

export const Criterion = z.object({
  id: z.string(),
  field: z.string(), // clave del catálogo de Locatan (docs/locatan-fields.json)
  label: z.string(), // "Distancia a vía rápida"
  kind: z.enum(["hard", "soft"]), // hard = descarta, soft = puntúa
  // hard
  op: z.enum(["lt", "lte", "gt", "gte", "eq", "neq", "in", "not_in"]).optional(),
  threshold: z.union([z.number(), z.string(), z.array(z.string())]).optional(),
  // "exclude" = descarta el sitio (solo lo evidente); "warn" = no descarta, solo avisa. Por defecto "exclude".
  severity: z.enum(["exclude", "warn"]).optional(),
  // soft
  direction: z.enum(["higher_better", "lower_better"]).optional(),
  weight: z.number().min(0).max(1).optional(), // legado: solo se usa si no hay importance
  importance: Importance.optional(), // importancia de la métrica DENTRO de su grupo
  group: z.string().optional(), // id de CriterionGroup
  // IA
  rationale: z.string(), // por qué importa este criterio para ESTE negocio
  origin: CriterionOrigin, // quién lo propuso
});
export type Criterion = z.infer<typeof Criterion>;

/* ---------- Interpretación del encargo (salida estructurada del agente) ---------- */

export const Interpretation = z.object({
  summary: z.string(), // "Planta de procesado de fruta de ~40 trabajadores con alto consumo eléctrico"
  businessType: z.string(), // "agrifood_processing"
  templateId: z.string().nullable(), // plantilla usada como punto de partida, si alguna
  region: z.string().nullable(), // "Lleida", "Catalunya"...
  comarques: z.array(z.string()).optional(), // comarcas donde buscar ([] o ausente = toda Cataluña)
  assumptions: z.array(z.string()), // supuestos que la IA ha hecho
  clarifyingQuestions: z.array(z.string()), // lo que convendría preguntar al usuario
  groups: z.array(CriterionGroup).optional(), // grupos de métricas con su importancia
  criteria: z.array(Criterion),
});
export type Interpretation = z.infer<typeof Interpretation>;

/* ---------- Sitios candidatos ---------- */

export const ScoreItem = z.object({
  criterionId: z.string(),
  normalized: z.number().nullable(), // 0..1, null si el dato no está disponible
  weighted: z.number(), // aporte a la puntuación (0..100)
});

export const Citation = z.object({
  field: z.string(),
  source: z.string(),
  vintage: z.string().nullable(),
});

export const SiteExplanation = z.object({
  headline: z.string(), // "Junto a la A-2 y con 24 MW libres en la subestación de Juneda"
  strengths: z.array(z.string()),
  risks: z.array(z.string()),
  text: z.string(), // párrafo redactado por la IA
  citations: z.array(Citation),
});
export type SiteExplanation = z.infer<typeof SiteExplanation>;

export const SiteWarning = z.object({
  kind: z.enum([
    "constraint", // incumple una restricción "warn" (p. ej. pendiente de 8° con recomendado ≤ 5°)
    "unknown_constraint", // no hay dato para comprobar una restricción
    "missing_key_data", // falta una métrica que pesa mucho (≥ 15 %)
  ]),
  criterionId: z.string(),
  message: z.string(),
});
export type SiteWarning = z.infer<typeof SiteWarning>;

export const Site = z.object({
  id: z.string(), // índice H3
  lat: z.number(),
  lng: z.number(),
  zone: z.string().optional(),
  municipality: z.string().nullable(),
  comarca: z.string().nullable(),
  values: z.record(z.string(), FieldValue),
  excludedBy: z.array(z.string()), // ids de criterios hard que no cumple ([] = válido)
  score: z.number().min(0).max(100), // 0 si está excluido
  confidence: z.number().min(0).max(1), // proporción del peso con datos disponibles
  rank: z.number().nullable(), // 1 = mejor; null si excluido
  breakdown: z.array(ScoreItem),
  explanation: SiteExplanation.nullable(), // solo para el top N
  warnings: z.array(SiteWarning).optional(),
  groupScores: z.record(z.string(), z.number()).optional(), // nota 0-100 por criterio (grupo)
  percentile: z.number().min(0).max(1).optional(), // posición en el ranking (1 = mejor). Para el color del mapa
});
export type Site = z.infer<typeof Site>;

/* ---------- Traza del agente (para mostrar a la IA "pensando" en la demo) ---------- */

export const AgentStep = z.object({
  at: z.string(), // ISO
  type: z.enum(["thought", "tool_call", "tool_result", "message"]),
  title: z.string(), // "Consultando capacidad de red en 300 celdas"
  tool: z.string().optional(), // "locatan_fetch"
  detail: z.string().optional(),
});
export type AgentStep = z.infer<typeof AgentStep>;

export const ChatMessage = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  at: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessage>;

/* ---------- Análisis completo ---------- */

export const AnalysisStatus = z.enum(["interpreting", "screening", "scoring", "explaining", "done", "error"]);

/** Versión ligera de una zona para pintar el mapa de calor (se envían todas). */
export const MapCell = z.object({
  id: z.string(), // índice H3
  lat: z.number(),
  lng: z.number(),
  municipality: z.string().nullable().optional(),
  score: z.number(), // 0 si está descartada
  percentile: z.number().nullable(), // 0..1 para el color; null si está descartada
  rank: z.number().nullable(),
  excluded: z.boolean(),
});
export type MapCell = z.infer<typeof MapCell>;

/* ---------- Ahorro estimado del top 3 frente al "estándar" (puestos 5-30) ---------- */

export const SavingsMetric = z.object({
  field: z.string(),
  label: z.string(),
  direction: z.enum(["higher_better", "lower_better"]),
  costSharePct: z.number(), // % del coste operativo anual que depende de esta métrica (lo decide la IA)
  rationale: z.string(),
  baseline: z.number(), // media de la métrica en el estándar
  unit: z.string().nullable(),
});
export type SavingsMetric = z.infer<typeof SavingsMetric>;

export const SiteSavings = z.object({
  siteId: z.string(),
  rank: z.number(),
  totalPct: z.number(), // ahorro anual estimado sobre el coste operativo (%)
  byMetric: z.array(z.object({ field: z.string(), label: z.string(), value: z.number(), improvementPct: z.number(), savingPct: z.number() })),
});
export type SiteSavings = z.infer<typeof SiteSavings>;

export const Savings = z.object({
  baselineFrom: z.number(),
  baselineTo: z.number(),
  baselineCount: z.number(),
  metrics: z.array(SavingsMetric),
  sites: z.array(SiteSavings), // solo los del top 3 con ahorro >= minPct
  minPct: z.number(),
});
export type Savings = z.infer<typeof Savings>;

/* ---------- Modo inverso: "estoy en X, ¿qué negocio monto?" ---------- */

export const AnalysisMode = z.enum(["site_search", "business_search"]);
export type AnalysisMode = z.infer<typeof AnalysisMode>;

export const ZoneTrait = z.object({
  field: z.string(),
  label: z.string(),
  value: z.string(), // ya formateado
  percentile: z.number(), // % de zonas de Cataluña con un valor MENOR (0-100)
  good: z.boolean().nullable(), // true = es una ventaja, false = desventaja, null = depende del negocio
});
export type ZoneTrait = z.infer<typeof ZoneTrait>;

export const Opportunity = z.object({
  name: z.string(),
  summary: z.string(),
  reasons: z.array(z.string()),
  risks: z.array(z.string()),
  fitPct: z.number(), // la mejor zona del lugar es mejor que el X % de Cataluña para este negocio
  rank: z.number(), // puesto de esa zona en Cataluña para este negocio
  of: z.number(),
  metrics: z.array(z.object({ field: z.string(), label: z.string(), importance: Importance, betterThanPct: z.number().nullable() })),
  brief: z.string(), // propuesta lista para buscar las mejores zonas de Cataluña para este negocio
});
export type Opportunity = z.infer<typeof Opportunity>;

export const Opportunities = z.object({
  place: z.object({ name: z.string(), comarca: z.string().nullable(), kind: z.enum(["municipality", "comarca", "address"]), zones: z.number(), note: z.string().optional(),
    lat: z.number(), lng: z.number(),
    shape: z.array(z.array(z.array(z.array(z.number())))).optional(), // contorno de la comarca (MultiPolygon GeoJSON) para el mapa
  }),
  profileSummary: z.string(),
  traits: z.array(ZoneTrait),
  businesses: z.array(Opportunity),
});
export type Opportunities = z.infer<typeof Opportunities>;

export const Analysis = z.object({
  id: z.string(),
  createdAt: z.string(),
  status: AnalysisStatus,
  brief: z.string(), // lo que escribió el usuario
  interpretation: Interpretation,
  h3Res: z.number(),
  sites: z.array(Site), // en la API: solo los mejores (top 20) con todo su detalle
  mapCells: z.array(MapCell).optional(), // en la API: TODAS las zonas, versión ligera, para el mapa de calor
  error: z.string().optional(), // mensaje si status = "error"
  notes: z.array(z.string()).optional(), // arreglos e información del validador
  mode: AnalysisMode.optional(), // por defecto "site_search"
  opportunities: Opportunities.optional(), // solo en modo "business_search"
  savings: Savings.optional(), // ahorro estimado del top 3 (no aparece si la IA falla)
  agentTrace: z.array(AgentStep),
  chat: z.array(ChatMessage),
  stats: z.object({
    candidates: z.number(),
    excluded: z.number(),
    exclusionsByCriterion: z.record(z.string(), z.number()).optional(), // nº de zonas descartadas por cada restricción
    locatanCalls: z.number(),
    costEurCents: z.number(),
  }),
});
export type Analysis = z.infer<typeof Analysis>;

/* ---------- Plantillas (conocimiento previo por sector) ---------- */

export const Template = z.object({
  id: z.string(),
  name: z.string(),
  icon: z.string(), // nombre de icono / modelo 3D
  description: z.string(),
  exampleBrief: z.string(), // ejemplo de encargo en lenguaje natural
  groups: z.array(CriterionGroup).optional(),
  criteria: z.array(Criterion.omit({ origin: true })),
});
export type Template = z.infer<typeof Template>;
