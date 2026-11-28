import { describe, expect, it } from "vitest";
import type { Site } from "../criteria/types";
import { computeSavings, improvement } from "./savings";

const site = (rank: number, km: number): Site => ({
  id: `s${rank}`, lat: 41, lng: 1, municipality: null, comarca: null, excludedBy: [], score: 50, confidence: 1, rank, breakdown: [], explanation: null,
  values: { road_m: { status: "ok", value: km, unit: "m", source: null, vintage: null, confidence: null } },
});

describe("ahorro", () => {
  it("mejora relativa acotada y con signo", () => {
    expect(improvement(500, 1000, "lower_better")).toBe(0.5);
    expect(improvement(750, 1000, "lower_better")).toBe(0.25);
    expect(improvement(2000, 1000, "lower_better")).toBe(-0.5);
    expect(improvement(0, 0, "higher_better")).toBe(0);
  });
  it("top 3 frente a la media de los puestos 5-30; oculta los que no llegan al mínimo", () => {
    const ranked = [site(1, 750), site(2, 990), site(3, 3000), ...Array.from({ length: 26 }, (_, i) => site(i + 5, 1000))];
    const s = computeSavings(ranked, [{ field: "road_m", label: "Autovía", direction: "lower_better", costSharePct: 20, rationale: "", baseline: 1000, unit: "m" }]);
    expect(s.baselineCount).toBe(26);
    expect(s.sites.map((x) => [x.rank, x.totalPct])).toEqual([[1, 5]]);
  });
});
