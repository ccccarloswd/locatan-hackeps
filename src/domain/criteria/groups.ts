/**
 * Los 7 CRITERIOS FIJOS (grupos de métricas). La IA decide su importancia y reparte las métricas
 * entre ellos, pero no puede inventarse otros: así la interfaz y los gráficos siempre tienen la
 * misma forma, sea cual sea el negocio.
 */
export const GROUPS = [
  { id: "logistics", label: "Logística", hint: "carreteras, tren, puertos, aeropuertos" },
  { id: "energy", label: "Energía", hint: "capacidad de red, subestaciones, alta tensión, gas" },
  { id: "people", label: "Personas y talento", hint: "población, paro, estudios, edad" },
  { id: "risks", label: "Riesgos", hint: "inundación, sismo, deslizamientos, incendio, industria Seveso" },
  { id: "market", label: "Coste y mercado", hint: "alquiler, renta, precios, actividad económica" },
  { id: "services", label: "Servicios", hint: "colegios, farmacias, comercios, bomberos" },
  { id: "environment", label: "Entorno y terreno", hint: "pendiente, suelo, vegetación, clima, agua, espacios protegidos" },
] as const;

export type GroupId = (typeof GROUPS)[number]["id"];
export const GROUP_IDS = GROUPS.map((g) => g.id) as [GroupId, ...GroupId[]];
export const groupLabel = (id: string) => GROUPS.find((g) => g.id === id)?.label ?? id;
