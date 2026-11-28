import { describe, expect, it } from "vitest";
import type { SiteBrief } from "./explainer-context";
import type { AiSiteExplanation } from "./explainer-schema";
import { extractNumbers, fillKeys, stripKeys, validateExplanations } from "./validate-explanations";

const brief: SiteBrief = {
  id: "h3-A", rank: 1, municipality: "Juneda", comarca: "Garrigues", score: 74.05, confidencePct: 100,
  groupScores: [{ id: "logistics", label: "Logística", score: 92.5 }],
  strengths: [
    { field: "nearest_major_road_distance_m", label: "Distancia a vía rápida", value: "643 m", raw: 643, unit: "m", source: "OSM", vintage: "2026", betterThanPct: 95, weightPct: 20 },
    { field: "grid_capacity_available_mw", label: "Capacidad de red", value: "24,8 MW", raw: 24.76, unit: "MW", source: "CNMC", vintage: "2026-10", betterThanPct: 99, weightPct: 15 },
  ],
  weaknesses: [
    { field: "nearest_rail_line_distance_m", label: "Tren", value: "12,3 km", raw: 12345, unit: "m", source: "OSM", vintage: "2026", betterThanPct: 10, weightPct: 5 },
  ],
  warnings: ["Pendiente del terreno: 8 deg (recomendado ≤ 5)"],
  missing: [],
};
const USER = "Planta de fruta con 40 trabajadores";

const good = (): AiSiteExplanation => ({
  id: "h3-A",
  headline: "A 643 m de la autovía y con 24,8 MW libres en la red",
  strengths: ["Vía rápida a 643 m, mejor que el 95% de las zonas", "24,8 MW de capacidad de red"],
  risks: ["El tren queda a 12,3 km", "Pendiente de 8° (recomendado ≤ 5)"],
  text: "Juneda obtiene 74 puntos: para una planta de 40 trabajadores es clave la autovía, y con 24,8 MW las cámaras frigoríficas tienen potencia de sobra.",
  citedFields: ["nearest_major_road_distance_m", "grid_capacity_available_mw", "nearest_rail_line_distance_m"],
});

describe("extractNumbers", () => {
  it("entiende el formato español y el inglés", () => {
    expect(extractNumbers("70.556 EUR, 2,3 km, 24.8 MW y 1.234,5 m")).toEqual([70556, 2.3, 24.8, 1234.5]);
  });
});

describe("stripKeys", () => {
  it("quita las claves técnicas entre corchetes del texto", () => {
    expect(stripKeys("Vía rápida a 643 m [nearest_major_road_distance_m] y 24,8 MW [grid_capacity_available_mw].")).toBe(
      "Vía rápida a 643 m y 24,8 MW.",
    );
  });
});

describe("fillKeys", () => {
  const facts = new Map([["nearest_pharmacy_distance_m", { value: "493 m" }], ["crime_rate_permille", { value: "50,9‰" }]]);
  it("clave sola en lugar del valor -> se pone el valor real (caso real de Lite)", () => {
    expect(fillKeys("Farmacia a [nearest_pharmacy_distance_m] y criminalidad de [crime_rate_permille].", facts)).toBe(
      "Farmacia a 493 m y criminalidad de 50,9‰.",
    );
  });
  it("clave justo después de su valor -> se quita", () => {
    expect(fillKeys("Farmacia a 493 m [nearest_pharmacy_distance_m].", facts)).toBe("Farmacia a 493 m.");
  });
});

describe("validateExplanations", () => {
  it("una explicación correcta se acepta y se convierte al contrato con sus citas", () => {
    const r = validateExplanations({ sites: [good()] }, [brief], USER);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const e = r.explanations.get("h3-A")!;
    expect(e.headline).toMatch(/643 m/);
    expect(e.citations).toEqual([
      { field: "nearest_major_road_distance_m", source: "OSM", vintage: "2026" },
      { field: "grid_capacity_available_mw", source: "CNMC", vintage: "2026-10" },
      { field: "nearest_rail_line_distance_m", source: "OSM", vintage: "2026" },
    ]);
  });

  it("un número inventado se rechaza", () => {
    const e = good();
    e.text = "Está a solo 300 m de la autovía y tiene 50 MW libres.";
    const r = validateExplanations({ sites: [e] }, [brief], USER);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors[0]).toMatch(/300, 50/);
  });

  it("citar un dato que no le hemos dado se rechaza", () => {
    const e = good();
    e.citedFields.push("crime_rate_permille");
    const r = validateExplanations({ sites: [e] }, [brief], USER);
    expect(r.ok ? "" : r.errors.join()).toMatch(/crime_rate_permille/);
  });

  it("falta un sitio o un id inventado", () => {
    const r = validateExplanations({ sites: [{ ...good(), id: "h3-Z" }] }, [brief], USER);
    expect(r.ok ? "" : r.errors.join(" | ")).toMatch(/h3-Z[^]*no corresponde[^]*Falta la explicación del sitio h3-A/);
  });

  it("acepta km a partir de metros, porcentajes complementarios, años y números pequeños", () => {
    const e = good();
    e.text = "Autovía a 0,6 km; el tren está peor que en el 90% de zonas; datos de 2026; 3 criterios destacan.";
    expect(validateExplanations({ sites: [e] }, [brief], USER).ok).toBe(true);
  });
});
