import { describe, expect, it } from "vitest";
import type { Criterion, FieldValue } from "../criteria/types";
import { interpretAbsent } from "./absent";
import { scoreSites } from "./score";

const absent: FieldValue = { status: "absent", value: null, unit: "m", source: "Locatan", vintage: "2026", confidence: "medium" };
const ok = (value: number | string): FieldValue => ({ ...absent, status: "ok", value });

describe("interpretAbsent", () => {
  it("flood_zone absent -> 'none' con nota", () => {
    expect(interpretAbsent("flood_zone", absent)).toMatchObject({ status: "ok", value: "none", source: "Locatan" });
    expect(interpretAbsent("flood_zone", absent)!.note).toMatch(/Sin zona inundable/);
  });

  it("flood_depth_*_m absent -> 0 m", () => {
    expect(interpretAbsent("flood_depth_100y_jrc_m", absent)).toMatchObject({ status: "ok", value: 0 });
    expect(interpretAbsent("flood_depth_500y_m", absent)).toMatchObject({ status: "ok", value: 0 });
  });

  it("Seveso absent -> 10 km", () => {
    expect(interpretAbsent("distance_to_nearest_seveso_m", absent)).toMatchObject({ status: "ok", value: 10_000 });
  });

  it("costa absent -> 100 km (interior profundo: el requisito 'cerca de la costa' lo descarta)", () => {
    expect(interpretAbsent("coast_distance_m", absent)).toMatchObject({ status: "ok", value: 100_000 });
  });

  it("no toca otros campos ni otros estados", () => {
    expect(interpretAbsent("wildfire_risk_class", absent)).toBe(absent);
    const failed = { ...absent, status: "failed" as const };
    expect(interpretAbsent("flood_zone", failed)).toBe(failed); // failed sigue siendo desconocido
    const real = ok("high");
    expect(interpretAbsent("flood_zone", real)).toBe(real);
  });
});

describe("scoreSites con absent interpretado", () => {
  const criteria: Criterion[] = [
    { id: "flood", field: "flood_zone", label: "Zona inundable", kind: "hard", op: "not_in", threshold: ["high"], rationale: "", origin: "ai" },
    { id: "seveso", field: "distance_to_nearest_seveso_m", label: "Seveso", kind: "soft", direction: "higher_better", weight: 1, rationale: "", origin: "ai" },
  ];
  const site = (id: string, values: Record<string, FieldValue>) => ({ id, lat: 0, lng: 0, municipality: id, comarca: null, values });

  it("sin zona inundable cartografiada: pasa la restricción sin aviso", () => {
    const { sites } = scoreSites([site("A", { flood_zone: absent, distance_to_nearest_seveso_m: ok(3000) })], criteria);
    expect(sites[0].excludedBy).toEqual([]);
    expect(sites[0].warnings).toEqual([]);
  });

  it("sin Seveso en 10 km puntúa como el mejor, no como neutro", () => {
    const { sites } = scoreSites(
      [site("lejos", { flood_zone: absent, distance_to_nearest_seveso_m: absent }), site("cerca", { flood_zone: absent, distance_to_nearest_seveso_m: ok(2000) })],
      criteria,
    );
    expect(sites[0].id).toBe("lejos");
    expect(sites[0].breakdown[0].normalized).toBe(1);
    expect(sites[0].values.distance_to_nearest_seveso_m.note).toMatch(/10 km/);
  });
});
