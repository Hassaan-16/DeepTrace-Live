export interface MapPoint {
  id: string;
  lat: number;
  lon: number;
  color: string;
  hollow?: boolean;
  label?: string;
  selected?: boolean;
}

export interface MapPolygon {
  id: string;
  positions: [number, number][];
  color: string;
  fillOpacity?: number;
  weight?: number;
  dash?: boolean;
  label?: string;
  selected?: boolean;
  /** Soft lobe (no hard outline) — used for drift probability pools. */
  soft?: boolean;
}

export interface MapLine {
  id: string;
  positions: [number, number][];
  color: string;
  dash?: boolean;
}

export interface MapCell {
  id: string;
  south: number;
  west: number;
  north: number;
  east: number;
  color: string;
  opacity: number;
  /** 0–1 relative intensity for stroke emphasis */
  weight?: number;
}

export interface AnalystMapProps {
  center: [number, number];
  zoom: number;
  points?: MapPoint[];
  polygons?: MapPolygon[];
  lines?: MapLine[];
  cells?: MapCell[];
  fitKey?: string;
  focus?: { lat: number; lon: number; zoom?: number } | null;
  onPick?: (lat: number, lon: number) => void;
  onSelect?: (id: string) => void;
}
