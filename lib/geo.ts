/** Cached demo coverage for ocean and wind fields. Not a live catalogue. */
export const COVERAGE_START = "2024-01-01T00:00:00Z";
export const COVERAGE_END = "2026-10-01T00:00:00Z";

export function haversineKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearingLabel(dLat: number, dLon: number): string {
  const angle = (Math.atan2(dLon, dLat) * 180) / Math.PI;
  const dirs = [
    "north",
    "northeast",
    "east",
    "southeast",
    "south",
    "southwest",
    "west",
    "northwest",
  ];
  const idx = Math.round((((angle % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

export function addHours(iso: string, hours: number): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  return new Date(t + hours * 3600 * 1000).toISOString();
}

export function coverageWindow(
  timeUtc: string,
  direction: "forward" | "backward",
  durationDays: number,
): { start: string; end: string; inside: boolean } {
  const hours = durationDays * 24;
  const start = direction === "forward" ? timeUtc : addHours(timeUtc, -hours);
  const end = direction === "forward" ? addHours(timeUtc, hours) : timeUtc;
  const inside =
    Date.parse(start) >= Date.parse(COVERAGE_START) &&
    Date.parse(end) <= Date.parse(COVERAGE_END);
  return { start, end, inside };
}
