/** Busca un lugar escrito por el usuario ("Tàrrega", "el Pla d'Urgell") entre las zonas de Cataluña. */
import type { BaseSite } from "./scoring/score";

export const normalizePlace = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\b(el|la|les|els|l|de|del|d)\b/g, " ").replace(/\s+/g, " ").trim();

export type PlaceMatch<T extends BaseSite> = { name: string; comarca: string | null; kind: "municipality" | "comarca"; zones: T[] };

export function findPlace<T extends BaseSite>(query: string, zones: T[]): PlaceMatch<T> | null {
  const q = normalizePlace(query);
  if (!q) return null;
  const by = (key: "municipality" | "comarca", exact: boolean) => {
    const hits = zones.filter((z) => {
      const v = z[key];
      if (!v) return false;
      const n = normalizePlace(v);
      return exact ? n === q : n.length > 3 && (q.includes(n) || n.includes(q));
    });
    if (!hits.length) return null;
    // Con coincidencia parcial puede haber varios: el nombre más largo es el más específico
    const name = hits.map((z) => z[key]!).sort((a, b) => b.length - a.length)[0];
    const sel = hits.filter((z) => z[key] === name);
    return { name, comarca: key === "comarca" ? name : sel[0].comarca, kind: key, zones: sel } as PlaceMatch<T>;
  };
  return by("municipality", true) ?? by("comarca", true) ?? by("municipality", false) ?? by("comarca", false);
}
