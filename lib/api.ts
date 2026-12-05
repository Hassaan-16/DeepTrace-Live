/**
 * Recorded-case client. Screens import only this module.
 * Every call reads the stored case in the browser. There is no model server.
 */

import { buildDriftExport } from "./drift-export";
import * as demo from "./demo-store";
import type {
  DetectionFilters,
  DetectionRecord,
  DriftExportPayload,
  DriftFrame,
  DriftRequest,
  DriftRun,
  ImportResult,
  Job,
  JobLogLine,
  Material,
  PendingScene,
  RetryResult,
  SceneRecord,
  SceneSupply,
  Settings,
  Slick,
  StartDriftResult,
  SupplySceneResult,
  Track,
  UploadSceneResult,
  UploadVideoResult,
  VideoRecord,
} from "./types";

/** POST /api/videos — the recorded site does not accept a new file. */
export async function uploadVideo(
  input:
    | { source: "demo" }
    | { source: "empty" }
    | { source: "file"; name: string; size: number; durationSec: number | null; file?: File },
): Promise<UploadVideoResult> {
  if (input.source === "file") {
    return { ok: false, reason: "This site plays the recorded bottle clip. New uploads are not accepted." };
  }
  return demo.uploadVideo(input);
}

/** GET /api/jobs */
export async function listJobs(): Promise<Job[]> {
  return demo.listJobs();
}

/** GET /api/jobs/{id} (the design lists the collection; the UI also opens one job). */
export async function getJob(id: string): Promise<Job | null> {
  return demo.getJob(id);
}

/** GET /api/jobs/{id}/log */
export async function getJobLog(id: string): Promise<JobLogLine[]> {
  return demo.getJobLog(id);
}

/** POST /api/jobs/{id}/cancel */
export async function cancelJob(id: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  // DEMO — replace with POST /api/jobs/${id}/cancel
  return demo.cancelJob(id);
}

/** DELETE /api/jobs/{id} — remove a finished job from the analyst list. */
export async function removeJob(id: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  // DEMO — replace with DELETE /api/jobs/${id}
  return demo.removeJob(id);
}

/** POST /api/jobs/{id}/retry — creates a new job. The failed one stays failed. */
export async function retryJob(id: string): Promise<RetryResult> {
  // DEMO — replace with POST /api/jobs/${id}/retry
  return demo.retryJob(id);
}

/** GET /api/videos/{id}/tracks — annotated media would be GET /api/videos/{id}/media/{file}. */
export async function getDebrisTracks(
  videoId: string,
): Promise<{ video: VideoRecord; tracks: Track[] } | null> {
  return demo.getDebrisTracks(videoId);
}

/** Preview still. The recorded clip uses posterPath on the video row. */
export function debrisPreviewUrl(_videoId: string): string | null {
  return null;
}

/** Original upload. The recorded clip uses mediaPath on the video row. */
export function debrisMediaUrl(_videoId: string): string | null {
  return null;
}

/** PATCH /api/tracks/{id} */
export async function overrideMaterial(
  trackId: string,
  material: Material,
): Promise<{ ok: true; track: Track } | { ok: false; reason: string }> {
  return demo.overrideMaterial(trackId, material);
}

export async function uploadScene(
  input: { source: "demo-gulf" } | { source: "file"; name: string; size: number; file?: File },
): Promise<UploadSceneResult> {
  if (input.source === "file") {
    return { ok: false, reason: "This site shows the recorded Gulf scene. New scenes are not accepted." };
  }
  return demo.uploadScene(input);
}

export async function getPendingScene(id: string): Promise<PendingScene | null> {
  return demo.getPending(id);
}

export async function listPendingScenes(): Promise<PendingScene[]> {
  return demo.listPending();
}

export async function supplyScene(pendingId: string, input: SceneSupply): Promise<SupplySceneResult> {
  return demo.supplyScene(pendingId, input);
}

export async function getSlicks(
  sceneId: string,
): Promise<{ scene: SceneRecord; slicks: Slick[] } | null> {
  return demo.getSlicks(sceneId);
}

/** POST /api/drift-runs */
export async function startDrift(request: DriftRequest): Promise<StartDriftResult> {
  // DEMO — replace with POST /api/drift-runs
  return demo.startDrift(request);
}

/** GET /api/drift-runs/{id} */
export async function getDriftRun(runId: string): Promise<DriftRun | null> {
  // DEMO — replace with GET /api/drift-runs/${runId}
  return demo.getDriftRun(runId);
}

/** GET /api/drift-runs/{id}/layers/{time} */
export async function getDriftLayer(runId: string, timeIndex: number): Promise<DriftFrame | null> {
  // DEMO — replace with GET /api/drift-runs/${runId}/layers/${timeIndex}
  return demo.getDriftLayer(runId, timeIndex);
}

/** GET /api/drift-runs/{id}/export — PNG is drawn in the browser in this demo. */
export async function exportDriftRun(runId: string): Promise<DriftExportPayload | null> {
  // DEMO — replace with a file download from GET /api/drift-runs/${runId}/export
  const run = demo.getDriftRun(runId);
  if (!run) return null;
  return buildDriftExport(run);
}

export async function latestDebrisRun(trackId: string): Promise<DriftRun | null> {
  // DEMO helper so Save to map can offer the sighting from the last run.
  return demo.latestRunForTrack(trackId);
}

/** GET /api/detections */
export async function listDetections(filters: DetectionFilters): Promise<DetectionRecord[]> {
  // DEMO — replace with GET /api/detections?type&material&from&to&installation
  return demo.listDetections(filters);
}

/** POST /api/detections */
export async function saveDetection(input: {
  type: "debris" | "oil";
  trackId?: string;
  slickId?: string;
  lat?: number;
  lon?: number;
  time?: string;
  depthM?: number;
  note?: string;
}): Promise<{ ok: true; id: string } | { ok: false; reason: string; field?: string }> {
  // DEMO — replace with POST /api/detections
  return demo.saveDetection(input);
}

/** DELETE /api/detections/{id} */
export async function deleteDetection(id: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  // DEMO — replace with DELETE /api/detections/${id}
  return demo.deleteDetection(id);
}

/** GET /api/detections/export */
export async function exportDetectionMap(
  filters: DetectionFilters | null,
): Promise<{ filename: string; body: string }> {
  // DEMO — replace with GET /api/detections/export
  return demo.exportDetections(filters);
}

/** POST /api/detections/import */
export async function importDetectionMap(text: string): Promise<ImportResult> {
  // DEMO — replace with multipart POST /api/detections/import
  return demo.importDetections(text);
}

/** GET /api/settings */
export async function getSettings(): Promise<Settings> {
  // DEMO — replace with GET /api/settings together with GET /api/sources/{id}
  return demo.getSettings();
}

/** PUT /api/settings */
export async function updateInstallation(
  name: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  // DEMO — replace with PUT /api/settings
  return demo.updateInstallation(name);
}

/** PUT /api/sources/{id} — password is write-only and is not returned. */
export async function updateSource(
  id: string,
  patch: { name: string; password?: string },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  // DEMO — replace with PUT /api/sources/${id}
  const result = demo.updateSource(id, patch);
  if (!result.ok) return result;
  return { ok: true };
}

/** POST /api/sources/{id}/test */
export async function testSource(id: string, name: string): Promise<{ ok: boolean; message: string }> {
  // DEMO — replace with POST /api/sources/${id}/test
  return demo.testSource(id, name);
}

/** Demo-only. Not a FastAPI route. Restores the sample installation. */
export async function resetDemoData(): Promise<void> {
  demo.resetDemo();
}
