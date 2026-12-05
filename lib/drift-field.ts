import { bearingLabel, haversineKm } from "./geo";
import type { DriftDirection, DriftFrame } from "./types";

export interface FieldBuild {
  frames: DriftFrame[];
  origin50: [number, number][] | null;
  origin90: [number, number][] | null;
  centerShiftKm: number;
  bearingLabel: string;
}

function ellipse(
  lat: number,
  lon: number,
  rx: number,
  ry: number,
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    pts.push([lat + Math.sin(a) * ry, lon + Math.cos(a) * rx]);
  }
  return pts;
}

/**
 * DEMO probability field. A blob of cells moves with the run.
 * This is not an OpenDrift output.
 */
export function buildDriftField(opts: {
  start: { lat: number; lon: number };
  direction: DriftDirection;
  durationDays: number;
  kind: "debris" | "oil";
}): FieldBuild {
  const sign = opts.direction === "forward" ? 1 : -1;
  const dailyLat = opts.kind === "oil" ? 0.045 : 0.075;
  const dailyLon = opts.kind === "oil" ? -0.055 : 0.17;
  const steps = Math.min(8, Math.max(2, Math.round(opts.durationDays) + 1));
  const frames: DriftFrame[] = [];

  for (let i = 0; i < steps; i++) {
    const t = opts.durationDays * (i / (steps - 1));
    const center = {
      lat: opts.start.lat + sign * dailyLat * t,
      lon: opts.start.lon + sign * dailyLon * t,
    };
    const latStep = 0.1 + t * 0.018;
    const lonStep = 0.14 + t * 0.022;
    const cells: DriftFrame["cells"] = [];
    // Tighter kernel so faint corner cells never appear — the map shows a soft pool.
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
    // Per-frame weights sum to 1 so export “probability” is a real share of the field.
    const total = cells.reduce((sum, cell) => sum + cell.probability, 0) || 1;
    for (const cell of cells) {
      cell.probability = Math.round((cell.probability / total) * 10000) / 10000;
    }
    frames.push({
      index: i,
      hours: Math.round(t * 24),
      cells,
      center,
    });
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
