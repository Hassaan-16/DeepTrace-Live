/** Same sample field as lib/drift-field.ts. Kept here so the catalog check does not import the app. */

export const DRIFT_START = "2026-03-18T06:40:00Z";
export const DRIFT_DIRECTION = "forward";
export const DRIFT_DAYS = 7;
export const BOTTLE_MEDIA = "public/samples/plastic-bottle.mp4";
export const BAG_MEDIA = "public/samples/plastic-bag.mp4";
export const POSTER_MEDIA = "public/samples/plastic-bottle-poster.jpg";
export const GULF_MEDIA = "public/samples/gulf-oil.png";

function haversineKm(a, b) {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

function bearingLabel(dLat, dLon) {
  const angle = (Math.atan2(dLon, dLat) * 180) / Math.PI;
  const dirs = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
  const idx = Math.round((((angle % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function ellipse(lat, lon, rx, ry) {
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    pts.push([lat + Math.sin(a) * ry, lon + Math.cos(a) * rx]);
  }
  return pts;
}

export function buildDriftField(opts) {
  const sign = opts.direction === "forward" ? 1 : -1;
  const dailyLat = opts.kind === "oil" ? 0.045 : 0.075;
  const dailyLon = opts.kind === "oil" ? -0.055 : 0.17;
  const steps = Math.min(8, Math.max(2, Math.round(opts.durationDays) + 1));
  const frames = [];
  for (let i = 0; i < steps; i++) {
    const t = opts.durationDays * (i / (steps - 1));
    const center = {
      lat: opts.start.lat + sign * dailyLat * t,
      lon: opts.start.lon + sign * dailyLon * t,
    };
    const latStep = 0.1 + t * 0.018;
    const lonStep = 0.14 + t * 0.022;
    const cells = [];
    for (let gy = -3; gy <= 3; gy++) {
      for (let gx = -3; gx <= 3; gx++) {
        const lat = center.lat + gy * latStep * 0.72;
        const lon = center.lon + gx * lonStep * 0.72;
        const r2 = (gx * gx + gy * gy) / 5.2;
        const weight = Math.exp(-r2) * (0.55 + 0.45 * (1 - i / steps));
        if (weight < 0.14) continue;
        cells.push({
          south: lat - latStep / 2,
          north: lat + latStep / 2,
          west: lon - lonStep / 2,
          east: lon + lonStep / 2,
          probability: weight,
        });
      }
    }
    const total = cells.reduce((sum, cell) => sum + cell.probability, 0) || 1;
    for (const cell of cells) {
      cell.probability = Math.round((cell.probability / total) * 10000) / 10000;
    }
    frames.push({ index: i, hours: Math.round(t * 24), cells, center });
  }
  const last = frames[frames.length - 1].center;
  const dLat = last.lat - opts.start.lat;
  const dLon = last.lon - opts.start.lon;
  const backward = opts.direction === "backward";
  return {
    frames,
    origin50: backward ? ellipse(last.lat, last.lon, 0.28, 0.18) : null,
    origin90: backward ? ellipse(last.lat, last.lon, 0.55, 0.36) : null,
    centerShiftKm: Math.round(haversineKm(opts.start, last)),
    bearingLabel: bearingLabel(dLat, dLon),
  };
}

export function periodEnd(startIso, days) {
  return new Date(Date.parse(startIso) + days * 24 * 3600 * 1000).toISOString();
}
