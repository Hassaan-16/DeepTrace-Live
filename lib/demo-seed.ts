import caseCatalog from "@/catalog/case.json";
import type { DemoState } from "./demo-state";
import type { Bounds, Slick, Track } from "./types";

export const GULF_BOUNDS: Bounds = {
  north: 29.4,
  south: 27.2,
  east: -87.6,
  west: -90.6,
};

const GULF_A: [number, number][] = [
  [28.62, -89.55],
  [28.7, -89.05],
  [28.48, -88.72],
  [28.22, -88.95],
  [28.18, -89.4],
  [28.4, -89.62],
  [28.62, -89.55],
];

const GULF_B: [number, number][] = [
  [28.28, -88.85],
  [28.32, -88.45],
  [28.12, -88.32],
  [27.98, -88.55],
  [28.05, -88.9],
  [28.28, -88.85],
];

export function sampleTracks(videoId: string, ids?: string[]): Track[] {
  const rows: Omit<Track, "id" | "videoId">[] = [
    { trackNumber: 12, className: "bag", material: "plastic", mapped: true, materialOverridden: false, meanConfidence: 0.81, frameCount: 42, startSec: 12, endSec: 80, x: 0.16, y: 0.4, w: 0.16, h: 0.18 },
    { trackNumber: 7, className: "bottle", material: "plastic", mapped: true, materialOverridden: false, meanConfidence: 0.74, frameCount: 38, startSec: 40, endSec: 120, x: 0.4, y: 0.28, w: 0.08, h: 0.22 },
    { trackNumber: 3, className: "can", material: "metal", mapped: true, materialOverridden: false, meanConfidence: 0.69, frameCount: 29, startSec: 90, endSec: 160, x: 0.62, y: 0.52, w: 0.1, h: 0.12 },
    { trackNumber: 15, className: "clothing", material: "fabric", mapped: true, materialOverridden: false, meanConfidence: 0.62, frameCount: 22, startSec: 20, endSec: 70, x: 0.28, y: 0.62, w: 0.18, h: 0.14 },
    { trackNumber: 9, className: "net", material: "rope_and_fishing_gear", mapped: true, materialOverridden: false, meanConfidence: 0.77, frameCount: 51, startSec: 100, endSec: 200, x: 0.52, y: 0.2, w: 0.22, h: 0.16 },
    { trackNumber: 21, className: "branch", material: "generic", mapped: true, materialOverridden: false, meanConfidence: 0.55, frameCount: 18, startSec: 150, endSec: 230, x: 0.72, y: 0.46, w: 0.16, h: 0.08 },
    { trackNumber: 4, className: "fish", material: null, mapped: false, materialOverridden: false, meanConfidence: 0.88, frameCount: 40, startSec: 30, endSec: 110, x: 0.2, y: 0.18, w: 0.2, h: 0.1 },
    { trackNumber: 2, className: "rov", material: null, mapped: false, materialOverridden: false, meanConfidence: 0.91, frameCount: 210, startSec: 0, endSec: 252, x: 0.06, y: 0.74, w: 0.3, h: 0.16 },
  ];
  return rows.map((row, i) => ({
    ...row,
    id: ids?.[i] ?? `trk_${videoId}_${row.trackNumber}`,
    videoId,
  }));
}

export function sampleSlicks(scene: {
  id: string;
  acquisitionTime: string;
  timeEnteredManually: boolean;
  locationEnteredManually: boolean;
  bounds: Bounds | null;
}): Slick[] {
  const common = {
    sceneId: scene.id,
    acquisitionTime: scene.acquisitionTime,
    timeEnteredManually: scene.timeEnteredManually,
    locationEnteredManually: scene.locationEnteredManually,
  };
  if (scene.locationEnteredManually && scene.bounds) {
    const b = scene.bounds;
    const lat = (b.north + b.south) / 2;
    const lon = (b.east + b.west) / 2;
    const dLat = Math.max(0.08, Math.min(0.35, (b.north - b.south) * 0.12));
    const dLon = Math.max(0.08, Math.min(0.45, (b.east - b.west) * 0.12));
    const outline = (dy: number, dx: number, scale: number): [number, number][] => [
      [lat + dy + dLat * scale, lon + dx],
      [lat + dy + dLat * 0.2 * scale, lon + dx + dLon * scale],
      [lat + dy - dLat * 0.5 * scale, lon + dx + dLon * 0.4 * scale],
      [lat + dy - dLat * 0.2 * scale, lon + dx - dLon * scale],
      [lat + dy + dLat * scale, lon + dx],
    ];
    return [
      { ...common, id: `slk_${scene.id}_a`, areaKm2: 8.4, lengthKm: 18.2, meanConfidence: 0.7, centroid: { lat: lat + dLat * 0.15, lon }, outline: outline(dLat * 0.2, -dLon * 0.15, 1) },
      { ...common, id: `slk_${scene.id}_b`, areaKm2: 3.2, lengthKm: 9.4, meanConfidence: 0.58, centroid: { lat: lat - dLat * 0.35, lon: lon + dLon * 0.4 }, outline: outline(-dLat * 0.35, dLon * 0.35, 0.6) },
    ];
  }
  return [
    { ...common, id: "slk_a", areaKm2: 12.4, lengthKm: 27.6, meanConfidence: 0.73, centroid: { lat: 28.43, lon: -89.18 }, outline: GULF_A },
    { ...common, id: "slk_b", areaKm2: 4.1, lengthKm: 11.2, meanConfidence: 0.61, centroid: { lat: 28.15, lon: -88.61 }, outline: GULF_B },
  ];
}

export function seedState(): DemoState {
  const file = caseCatalog as unknown as DemoState & {
    videos: DemoState['videos'];
    scenes: DemoState['scenes'];
  };
  return {
    jobs: file.jobs,
    videos: file.videos,
    tracks: file.tracks,
    scenes: file.scenes,
    slicks: file.slicks,
    runs: file.runs,
    detections: file.detections,
    pending: file.pending,
    settings: file.settings,
  };
}
