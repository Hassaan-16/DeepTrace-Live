import { SWATCH } from "./materials";
import type { DriftExportPayload, DriftRun } from "./types";

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function close(ring: [number, number][]): number[][] {
  const coords = ring.map(([lat, lon]) => [lon, lat]);
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (!last || first[0] !== last[0] || first[1] !== last[1]) coords.push([first[0], first[1]]);
  return coords;
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function buildDriftExport(run: DriftRun): DriftExportPayload {
  const color = run.kind === "oil" ? SWATCH.oil : run.material ? SWATCH[run.material] : SWATCH.generic;
  const random = rng(hash(run.id));
  const windLabel = run.sources.wind ?? "none";
  const material = run.material ?? (run.kind === "oil" ? "oil" : "generic");

  const lines = [
    "hours,particle,lat,lon,center_lat,center_lon,material,label,currents,wind,direction,duration_days,start_time,run_id",
  ];
  run.frames.forEach((frame) => {
    for (let p = 1; p <= 12; p++) {
      const jLat = (random() - 0.5) * (0.15 + frame.hours / 400);
      const jLon = (random() - 0.5) * (0.2 + frame.hours / 300);
      lines.push(
        [
          frame.hours,
          p,
          (frame.center.lat + jLat).toFixed(5),
          (frame.center.lon + jLon).toFixed(5),
          frame.center.lat.toFixed(5),
          frame.center.lon.toFixed(5),
          csvEscape(material),
          csvEscape(run.label),
          csvEscape(run.sources.currents),
          csvEscape(windLabel),
          run.direction,
          run.durationDays,
          run.timeUtc,
          run.id,
        ].join(","),
      );
    }
  });

  const features: unknown[] = [
    {
      type: "Feature",
      properties: {
        role: "start",
        label: run.label,
        material,
        timeUtc: run.timeUtc,
      },
      geometry: { type: "Point", coordinates: [run.start.lon, run.start.lat] },
    },
  ];
  if (run.outline) {
    features.push({
      type: "Feature",
      properties: { role: "release" },
      geometry: { type: "Polygon", coordinates: [close(run.outline)] },
    });
  }

  // Centre-line of the probability field (one vertex per output hour).
  features.push({
    type: "Feature",
    properties: {
      role: "centre-path",
      direction: run.direction,
      hours: run.frames.map((frame) => frame.hours),
    },
    geometry: {
      type: "LineString",
      coordinates: run.frames.map((frame) => [frame.center.lon, frame.center.lat]),
    },
  });

  const last = run.frames[run.frames.length - 1];
  if (last) {
    features.push({
      type: "Feature",
      properties: {
        role: "end-centre",
        hours: last.hours,
        label: `Day ${run.durationDays} centre`,
      },
      geometry: { type: "Point", coordinates: [last.center.lon, last.center.lat] },
    });
  }

  for (const frame of run.frames) {
    for (const cell of frame.cells) {
      features.push({
        type: "Feature",
        properties: {
          role: "density",
          hours: frame.hours,
          probability: Number(cell.probability.toFixed(4)),
          material,
        },
        geometry: {
          type: "Polygon",
          coordinates: [[
            [cell.west, cell.south],
            [cell.east, cell.south],
            [cell.east, cell.north],
            [cell.west, cell.north],
            [cell.west, cell.south],
          ]],
        },
      });
    }
  }
  if (run.origin50) {
    features.push({
      type: "Feature",
      properties: { role: "origin-50" },
      geometry: { type: "Polygon", coordinates: [close(run.origin50)] },
    });
  }
  if (run.origin90) {
    features.push({
      type: "Feature",
      properties: { role: "origin-90" },
      geometry: { type: "Polygon", coordinates: [close(run.origin90)] },
    });
  }

  const end = run.endState;
  const endSum = end ? end.waterColumn + end.settled + end.stranded : null;

  const geojson = JSON.stringify(
    {
      type: "FeatureCollection",
      deeptrace: "drift-result",
      demo: true,
      summary: {
        runId: run.id,
        label: run.label,
        material,
        direction: run.direction,
        durationDays: run.durationDays,
        sources: {
          currents: run.sources.currents,
          wind: run.sources.wind,
        },
        period: run.periodLabel,
        advanced: run.advanced,
        centerShiftKm: run.centerShiftKm,
        bearing: run.bearingLabel,
        endState: run.endState,
        endStateSumsToOne: endSum == null ? null : Math.abs(endSum - 1) < 1e-6,
        oilBudget: run.oilBudget,
        incomplete: run.incomplete,
        start: run.start,
        endCentre: last ? last.center : null,
        frameHours: run.frames.map((frame) => frame.hours),
        densityCellCount: run.frames.reduce((n, frame) => n + frame.cells.length, 0),
        note: "Sample probability field. Not an OpenDrift output. Weights are not attached.",
      },
      features,
    },
    null,
    2,
  );

  const wind = run.sources.wind ? `Wind: ${run.sources.wind}.` : "Wind not applied.";
  const shift =
    run.direction === "backward"
      ? `Origin estimate ${run.centerShiftKm} km ${run.bearingLabel} of sighting`
      : `Centre moved ${run.centerShiftKm} km ${run.bearingLabel}`;

  return {
    filenameStem: `deeptrace-${run.id}`,
    geojson,
    csv: lines.join("\n"),
    title: `${run.label} · ${run.direction} · ${run.durationDays} d`,
    footer: `Estimate, not a single path. Currents: ${run.sources.currents}. ${wind}`,
    frames: run.frames,
    color,
    start: run.start,
    durationDays: run.durationDays,
    periodLabel: run.periodLabel,
    shiftLabel: shift,
  };
}
