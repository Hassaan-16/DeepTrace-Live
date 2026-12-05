import { isOverSchematicLand } from "./coast";
import { mixHex } from "./color";
import type { DriftFrame } from "./types";
import type { MapPolygon } from "./map-types";

/** Relative share of peak below which a cell is ignored (no corner “noise”). */
const KEEP_REL = 0.28;

function ellipseRing(
  lat: number,
  lon: number,
  rx: number,
  ry: number,
  scale: number,
  seed: number,
  points = 64,
): [number, number][] {
  const ring: [number, number][] = [];
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2;
    // Gentle irregularity so lobes read as a pool, not a hard target.
    const wobble = 1 + 0.06 * Math.sin(a * 3 + seed) + 0.04 * Math.cos(a * 5 - seed * 0.7);
    let s = scale * wobble;
    // Pull the outline off schematic land so the pool stays at sea.
    for (let attempt = 0; attempt < 8; attempt++) {
      const plat = lat + Math.sin(a) * ry * s;
      const plon = lon + Math.cos(a) * rx * s;
      if (!isOverSchematicLand(plat, plon)) {
        ring.push([plat, plon]);
        break;
      }
      s *= 0.82;
      if (attempt === 7) ring.push([lat + Math.sin(a) * ry * s, lon + Math.cos(a) * rx * s]);
    }
  }
  return ring;
}

/**
 * Soft “pool” polygons for the map — concentric rounded lobes from the
 * significant probability mass (low corner cells are dropped).
 */
export function poolsFromFrame(
  frame: DriftFrame,
  color: string,
): MapPolygon[] {
  const peak = Math.max(...frame.cells.map((c) => c.probability), 1e-6);
  const kept = frame.cells.filter((c) => c.probability / peak >= KEEP_REL);
  if (!kept.length) return [];

  let wLat = 0;
  let wLon = 0;
  let wSum = 0;
  let maxLat = 0;
  let maxLon = 0;
  for (const cell of kept) {
    const lat = (cell.south + cell.north) / 2;
    const lon = (cell.west + cell.east) / 2;
    const w = cell.probability;
    wLat += lat * w;
    wLon += lon * w;
    wSum += w;
    maxLat = Math.max(maxLat, (cell.north - cell.south) / 2 + Math.abs(lat - frame.center.lat));
    maxLon = Math.max(maxLon, (cell.east - cell.west) / 2 + Math.abs(lon - frame.center.lon));
  }
  const clat = wSum ? wLat / wSum : frame.center.lat;
  const clon = wSum ? wLon / wSum : frame.center.lon;
  // Slightly pad so the outer lobe reads as a soft pool, not a tight skin.
  const rx = Math.max(0.04, maxLon * 1.05);
  const ry = Math.max(0.03, maxLat * 1.05);

  const layers: { scale: number; opacity: number; t: number }[] = [
    { scale: 1.0, opacity: 0.1, t: 0.28 },
    { scale: 0.86, opacity: 0.12, t: 0.4 },
    { scale: 0.72, opacity: 0.15, t: 0.52 },
    { scale: 0.58, opacity: 0.2, t: 0.64 },
    { scale: 0.44, opacity: 0.26, t: 0.78 },
    { scale: 0.3, opacity: 0.34, t: 0.9 },
    { scale: 0.16, opacity: 0.45, t: 1 },
  ];

  return layers.map((layer, i) => ({
    id: `pool-${frame.index}-${i}`,
    positions: ellipseRing(clat, clon, rx, ry, layer.scale, frame.index + i),
    color: mixHex("#97d7ff", color, layer.t),
    fillOpacity: layer.opacity,
    weight: 0,
    soft: true,
  }));
}
