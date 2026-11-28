import { Template } from "../types";
import agrifood from "./agrifood-processing.json";
import logistics from "./logistics-warehouse.json";
import livestock from "./livestock-farm.json";
import residence from "./elderly-residence.json";
import industry from "./light-industry.json";
import tourism from "./rural-tourism.json";

/** Conocimiento previo por sector. El agente las usa como punto de partida, no como regla. */
export const TEMPLATES: Template[] = [agrifood, logistics, livestock, residence, industry, tourism].map((t) =>
  Template.parse(t),
);

export const getTemplate = (id: string) => TEMPLATES.find((t) => t.id === id);
