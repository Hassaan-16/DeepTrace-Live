/** Shared types for the analyst UI and the future FastAPI client. */

export type JobStatus = "queued" | "running" | "completed" | "failed" | "cancelled";
export type JobType = "video" | "sar" | "drift";
export type Material =
  | "plastic"
  | "metal"
  | "fabric"
  | "rope_and_fishing_gear"
  | "generic";
export type DriftDirection = "forward" | "backward";
export type DetectionType = "debris" | "oil";

export interface JobError {
  stage: string;
  message: string;
}

export interface JobLogLine {
  at: string;
  stage: string;
  level: "info" | "error";
  message: string;
}

export interface Job {
  id: string;
  type: JobType;
  status: JobStatus;
  progress: number;
  title: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  stage: string | null;
  error: JobError | null;
  /** Upload removed after the 24 hour clean-up. Drift inputs are kept. */
  filesDeleted: boolean;
  /** Video id, scene id, or drift run id. */
  refId: string;
}

export interface VideoRecord {
  id: string;
  jobId: string;
  fileName: string;
  sizeBytes: number;
  durationSec: number;
  /** Sample review, or a completed job that found nothing. */
  sample: "tracks" | "empty";
  /** True when the tracks came from the local YOLOv8 checkpoint, not the sample store. */
  modelBacked?: boolean;
  /** Bundled file under public/, used by the recorded case. */
  mediaPath?: string | null;
  posterPath?: string | null;
}

export interface Track {
  id: string;
  videoId: string;
  trackNumber: number;
  className: string;
  /** Null until class maps to a material, or the analyst overrides a biological/ROV mislabel. */
  material: Material | null;
  mapped: boolean;
  materialOverridden: boolean;
  /** Sample figure for the demo. Not a score from a trained model. */
  meanConfidence: number;
  frameCount: number;
  startSec: number;
  endSec: number;
  /** Mask box on the sample frame, 0–1. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Bounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface SceneRecord {
  id: string;
  jobId: string;
  fileName: string;
  sizeBytes: number;
  sample: "slicks" | "empty" | "model";
  locationEnteredManually: boolean;
  timeEnteredManually: boolean;
  bounds: Bounds | null;
  acquisitionTime: string | null;
  modelBacked?: boolean;
  /** Bundled picture for the recorded Gulf scene. */
  imagePath?: string | null;
}

export interface Slick {
  id: string;
  sceneId: string;
  areaKm2: number;
  lengthKm: number;
  /** Mean model probability on predicted oil pixels (or a demo placeholder). */
  meanConfidence: number;
  centroid: { lat: number; lon: number };
  /** Closed ring of [lat, lon]. */
  outline: [number, number][];
  acquisitionTime: string;
  timeEnteredManually: boolean;
  locationEnteredManually: boolean;
}

export interface AdvancedParams {
  particles: number;
  releaseRadiusM: number;
  timeStepMin: number;
  horizontalDiffusivity: number;
  /** Fraction of wind speed, 0–0.05. */
  windDriftFactor: number;
  verticalMixing: number;
  outputIntervalMin: number;
}

export interface DriftRequest {
  kind: "debris" | "oil";
  trackId?: string;
  slickId?: string;
  direction: DriftDirection;
  durationDays: number;
  lat?: number;
  lon?: number;
  timeUtc?: string;
  depthM?: number;
  oilType?: string;
  advanced: AdvancedParams;
}

export interface DriftCell {
  south: number;
  west: number;
  north: number;
  east: number;
  probability: number;
}

export interface DriftFrame {
  index: number;
  hours: number;
  cells: DriftCell[];
  center: { lat: number; lon: number };
}

export interface DriftEndState {
  waterColumn: number;
  settled: number;
  stranded: number;
}

export interface OilBudget {
  surface: number;
  evaporated: number;
  dispersed: number;
  stranded: number;
}

export interface DriftRun {
  id: string;
  jobId: string;
  kind: "debris" | "oil";
  direction: DriftDirection;
  durationDays: number;
  label: string;
  material: Material | null;
  className: string | null;
  oilType: string | null;
  start: { lat: number; lon: number };
  outline: [number, number][] | null;
  timeUtc: string;
  depthM: number | null;
  timeEnteredManually: boolean;
  locationEnteredManually: boolean;
  advanced: AdvancedParams;
  sources: { currents: string; wind: string | null };
  periodLabel: string;
  centerShiftKm: number;
  bearingLabel: string;
  endState: DriftEndState | null;
  oilBudget: OilBudget | null;
  incomplete: boolean;
  frames: DriftFrame[];
  origin50: [number, number][] | null;
  origin90: [number, number][] | null;
  /** Copied so a later material override does not rewrite this run. */
  request: DriftRequest;
}

export interface DetectionRecord {
  id: string;
  type: DetectionType;
  classOrMaterial: string;
  material: Material | null;
  lat: number;
  lon: number;
  depthM: number | null;
  outline: [number, number][] | null;
  time: string;
  /** Sample figure when it came from the demo pipelines. */
  confidence: number;
  note: string;
  installation: string;
  imported: boolean;
}

export type SourceRole =
  | "primary_currents"
  | "backup_currents"
  | "primary_wind"
  | "backup_wind";

export interface DataSource {
  id: string;
  role: SourceRole;
  name: string;
  status: "untested" | "ok" | "failed";
  statusDetail: string;
  /** A password was stored. The value is never sent back to the UI. */
  passwordSaved: boolean;
}

export interface Settings {
  installationName: string;
  sources: DataSource[];
}

export interface DetectionFilters {
  type: DetectionType | "all";
  material: Material | "all";
  from: string;
  to: string;
  installation: string;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface SceneChecks {
  fileName: string;
  sizeBytes: number;
  vv: boolean;
  vh: boolean;
  georeferenced: boolean;
  acquisitionTimePresent: boolean;
  /** Demo cannot read the bytes of an uploaded TIFF. */
  bandsRead: boolean;
}

export interface PendingScene {
  id: string;
  checks: SceneChecks;
  footprint: Bounds | null;
}

export type UploadVideoResult =
  | { ok: true; jobId: string; videoId: string }
  | { ok: false; reason: string };

export type UploadSceneResult =
  | { ok: false; reason: string }
  | { ok: true; pendingId: string; checks: SceneChecks; footprint: Bounds | null };

export interface SceneSupply {
  vvPresent: boolean;
  georeferenced: boolean;
  /** True when the file itself records the acquisition time. */
  timeInFile: boolean;
  acquisitionTime: string | null;
  bounds: Bounds | null;
}

export type SupplySceneResult =
  | { ok: true; jobId: string; sceneId: string }
  | { ok: false; reason: string; field?: string };

export type StartDriftResult =
  | { ok: true; jobId: string; runId: string }
  | { ok: false; errors: FieldError[] };

export type RetryResult =
  | { ok: true; jobId: string; refId: string }
  | { ok: false; reason: string };

export type ImportResult =
  | { ok: true; added: number; skipped: number }
  | { ok: false; reason: string };

export interface DriftExportPayload {
  filenameStem: string;
  geojson: string;
  csv: string;
  title: string;
  footer: string;
  frames: DriftFrame[];
  color: string;
  start: { lat: number; lon: number };
  durationDays: number;
  periodLabel: string;
  shiftLabel: string;
}

export const DEMO_NOTE =
  "Demo sample. Trained weights are not attached, and the numbers on screen are not model scores.";
