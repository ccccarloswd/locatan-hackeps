/**
 * Modelo del agente (formato del router de Mastra: "proveedor/modelo").
 * EN USO: gemini-flash-lite-latest (decisión del 28/11: 3.8-flash solo tiene 20 peticiones/día gratis).
 * gemini-3.8-flash: razona mucho mejor que Lite (requisito vs aviso, cubre todo el negocio) pero tarda ~50 s
 * y el 28/11 estuvo caído a ratos (503). PENDIENTE: revisar velocidad (nivel de razonamiento) o volver a Lite.
 * gemini-flash-lite-latest: ~10 s, estable, peor criterio.
 * gemini-3.1-pro no tiene cuota gratuita.
 * Se puede cambiar con la variable de entorno AGENT_MODEL.
 */
export const AGENT_MODEL = process.env.AGENT_MODEL ?? "google/gemini-flash-lite-latest";
