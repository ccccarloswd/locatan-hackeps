/** Geocodificación de Locatan (POST /v1/geocode, GRATIS). Solo servidor. */
export type GeocodeResult = { lat: number; lng: number; address: string; precision: string | null; municipality: string | null; comarca: string | null };

/** null = no existe; { coarse } = solo ha reconocido el municipio, no la calle. */
export async function geocode(address: string): Promise<GeocodeResult | { coarse: string | null } | null> {
  const key = process.env.LOCATAN_API_KEY;
  if (!key) throw new Error("Falta LOCATAN_API_KEY en .env.local");
  const res = await fetch(`${process.env.LOCATAN_API ?? "https://www.locatan.com"}/v1/geocode`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ address }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 422) {
    const e = (await res.json().catch(() => ({})))?.error;
    if (e?.code === "address_too_coarse") return { coarse: /\(([^)]+)\)/.exec(e.message ?? "")?.[1]?.split(",").pop()?.trim() ?? null };
    return null;
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Locatan no ha podido localizar la dirección (HTTP ${res.status})`);
  const d = await res.json();
  if (typeof d.lat !== "number" || typeof d.lng !== "number") return null;
  const j = (level: string) => (d.jurisdictions ?? []).find((x: { level: string }) => x.level === level)?.name ?? null;
  return { lat: d.lat, lng: d.lng, address: d.normalized_address ?? address, precision: d.precision_note ?? d.accuracy_type ?? null, municipality: j("municipi"), comarca: j("comarca") };
}
