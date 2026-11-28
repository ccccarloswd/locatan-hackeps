/**
 * Modelo del agente (formato del router de Mastra: "proveedor/modelo").
 * gemini-flash-lite: el 28/11 era el único Gemini disponible en el plan gratuito
 * (3.8-flash saturado con 503; 3.1-pro sin cuota gratuita).
 * Se puede cambiar con la variable de entorno AGENT_MODEL.
 */
export const AGENT_MODEL = process.env.AGENT_MODEL ?? "google/gemini-flash-lite-latest";
