/**
 * Schematic coastlines for the demo map. These are not a navigation chart.
 * The land check uses inland boxes so a rough drawing cannot reject a point at sea.
 */

export type Ring = [number, number][];

export const LAND: { id: string; ring: Ring }[] = [
  {
    id: "honshu",
    ring: [
      [41.5, 140.9],
      [40.6, 141.6],
      [39.2, 142.0],
      [38.3, 141.5],
      [37.1, 141.0],
      [36.1, 140.7],
      [35.3, 140.5],
      [35.0, 139.6],
      [34.7, 138.8],
      [34.6, 137.2],
      [34.9, 136.5],
      [35.6, 135.8],
      [36.5, 136.2],
      [37.4, 137.0],
      [38.3, 139.4],
      [39.2, 139.9],
      [40.5, 139.9],
      [41.5, 140.2],
    ],
  },
  {
    id: "hokkaido",
    ring: [
      [45.5, 141.4],
      [45.4, 145.2],
      [43.2, 145.6],
      [41.6, 141.1],
      [42.4, 139.9],
      [43.4, 141.2],
      [45.5, 141.4],
    ],
  },
  {
    id: "kyushu",
    ring: [
      [33.9, 130.0],
      [33.6, 131.7],
      [32.7, 131.9],
      [31.3, 130.7],
      [31.7, 130.0],
      [33.0, 129.6],
      [33.9, 130.0],
    ],
  },
  {
    id: "korea",
    ring: [
      [38.6, 128.3],
      [37.6, 129.4],
      [36.0, 129.5],
      [35.0, 129.1],
      [34.7, 127.8],
      [35.1, 126.3],
      [36.6, 126.3],
      [37.7, 126.4],
      [38.2, 126.6],
      [38.6, 128.3],
    ],
  },
  {
    id: "primorye",
    ring: [
      [43.4, 131.6],
      [43.2, 135.2],
      [42.4, 133.2],
      [42.7, 131.0],
      [43.4, 131.6],
    ],
  },
  {
    id: "gulf-coast",
    ring: [
      [30.4, -87.6],
      [30.2, -89.2],
      [29.6, -89.6],
      [29.7, -93.8],
      [29.2, -95.0],
      [28.2, -96.6],
      [27.6, -97.2],
      [26.1, -97.2],
      [26.2, -99.0],
      [31.6, -99.0],
      [32.2, -91.0],
      [31.2, -87.4],
      [30.4, -87.6],
    ],
  },
  {
    id: "florida",
    ring: [
      [30.6, -87.2],
      [29.8, -83.4],
      [27.6, -80.4],
      [25.4, -80.3],
      [25.2, -81.4],
      [26.6, -82.3],
      [28.2, -82.8],
      [30.0, -84.2],
      [30.6, -87.2],
    ],
  },
  {
    id: "yucatan",
    ring: [
      [21.6, -90.4],
      [21.6, -87.1],
      [20.2, -87.2],
      [18.5, -88.2],
      [18.3, -91.2],
      [20.0, -90.8],
      [21.6, -90.4],
    ],
  },
];

/** South, north, west, east. Clearly inland, used only to reject land starts. */
const INLAND: [number, number, number, number][] = [
  [35.05, 36.45, 137.7, 140.2],
  [34.55, 35.15, 135.6, 136.9],
  [43.05, 44.4, 141.7, 144.3],
  [32.4, 33.4, 130.4, 131.4],
  [35.6, 37.6, 127.0, 128.7],
  [30.7, 33.2, -97.5, -87.6],
  [26.6, 29.4, -82.2, -80.9],
  [20.0, 21.2, -89.6, -88.0],
];

export function isOnLand(lat: number, lon: number): boolean {
  return INLAND.some(
    ([south, north, west, east]) =>
      lat >= south && lat <= north && lon >= west && lon <= east,
  );
}

function pointInRing(lat: number, lon: number, ring: Ring): boolean {
  // Ray cast in lon/lat (demo only — fine for schematic land).
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i];
    const [yj, xj] = ring[j];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** True when a point sits over the drawn schematic coastline (not a charted shoreline). */
export function isOverSchematicLand(lat: number, lon: number): boolean {
  if (isOnLand(lat, lon)) return true;
  return LAND.some((land) => pointInRing(lat, lon, land.ring));
}

/** Rough demo bathymetry in metres, for the depth check only. */
export function demoSeafloorM(lat: number, lon: number): number {
  if (isOnLand(lat, lon)) return 0;
  if (lat > 33 && lat < 42 && lon > 128 && lon < 136.4) {
    return Math.round(120 + (136.2 - lon) * 380);
  }
  if (lat > 24 && lat < 30.2 && lon < -82 && lon > -97) {
    return Math.round(180 + Math.max(0, 29.4 - lat) * 700);
  }
  return 1200;
}
