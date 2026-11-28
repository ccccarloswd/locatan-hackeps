import { describe, expect, it } from "vitest";
import type { Site } from "../criteria/types";
import { distanceKm, pickSpreadTop } from "./diversify";

const site = (id: string, rank: number, lat: number, lng: number) => ({ id, rank, lat, lng } as unknown as Site);

describe("pickSpreadTop", () => {
  it("descarta los que están a menos de minKm de uno mejor y renumera", () => {
    const r = pickSpreadTop([site("a", 1, 41.6, 0.6), site("b", 2, 41.61, 0.6), site("c", 3, 41.8, 0.9)], 10, 10);
    expect(r.map((s) => [s.id, s.rank])).toEqual([["a", 1], ["c", 2]]);
  });
  it("respeta el máximo n", () => {
    const many = Array.from({ length: 30 }, (_, i) => site(`s${i}`, i + 1, 40.5 + i * 0.2, 1));
    expect(pickSpreadTop(many, 20)).toHaveLength(20);
  });
  it("distancia aproximada correcta", () => {
    expect(distanceKm({ lat: 41.6, lng: 0.6 }, { lat: 41.7, lng: 0.6 })).toBeCloseTo(11.1, 0);
  });
});
