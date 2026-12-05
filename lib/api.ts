/**
 * DeepTrace API client — the attachment point for FastAPI.
 *
 * Screens import only this module. Every function below is the call the UI
 * will make once a backend exists. The bodies are DEMO: they return sample
 * data from lib/demo-store.ts and do not run a model.
 *
 * After training, when FastAPI is listening on this computer:
 *   1. Set NEXT_PUBLIC_API_URL, for example http://127.0.0.1:8000
 *   2. Replace each DEMO body with `return apiFetch(...)` using the path in
 *      the comment. Keep the TypeScript signatures; the pages depend on them.
 *
 * The trained debris weights are not loaded here. POST /api/videos is the
 * call that will hand a file to the worker, which runs YOLOv8-seg. Class to
 * material mapping stays in lib/materials.ts and should match the worker.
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

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

/** Used once a DEMO body is replaced. Unused while the demo store is in place. */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_URL) {
    throw new Error("NEXT_PUBLIC_API_URL is empty. The demo client is still serving sample data.");
  }
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${API_URL}${path}`, { ...init, headers, signal: controller.signal });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `${init?.method ?? "GET"} ${path} failed (${res.status})`);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** POST /api/videos — upload and check a video; create a video job. */
export async function uploadVideo(
  input:
    | { source: "demo" }
    | { source: "empty" }
    | { source: "file"; name: string; size: number; durationSec: number | null; file?: File },
): Promise<UploadVideoResult> {
  if (input.source === "file" && input.file && API_URL) {
    const body = new FormData();
    body.set("file", input.file);
    if (input.durationSec != null) body.set("durationSec", String(input.durationSec));
    const res = await fetch(`${API_URL}/api/videos`, { method: "POST", body });
    const payload = (await res.json().catch(() => null)) as UploadVideoResult | null;
    if (!res.ok || !payload) {
      return { ok: false, reason: payload && "reason" in payload ? payload.reason : `Upload failed (${res.status})` };
    }
    return payload;
  }
  return demo.uploadVideo(input);
}

/** GET /api/jobs */
export async function listJobs(): Promise<Job[]> {
  const local = demo.listJobs();
  if (!API_URL) return local;
  try {
    const remote = await apiFetch<Job[]>("/api/jobs");
    const seen = new Set(remote.map((job) => job.id));
    return [...remote, ...local.filter((job) => !seen.has(job.id))];
  } catch {
    return local;
  }
}

/** GET /api/jobs/{id} (the design lists the collection; the UI also opens one job). */
export async function getJob(id: string): Promise<Job | null> {
  // Live debris jobs are API-only (`job_*`). Prefer the API so review never
  // sticks on a stale demo row with the same id shape.
  if (API_URL && id.startsWith("job_")) {
    try {
      return await apiFetch<Job>(`/api/jobs/${id}`);
    } catch {
      /* fall through to demo sample jobs */
    }
  }
  const local = demo.getJob(id);
  if (local || !API_URL) return local;
  try {
    return await apiFetch<Job>(`/api/jobs/${id}`);
  } catch {
    return null;
  }
}

/** GET /api/jobs/{id}/log */
export async function getJobLog(id: string): Promise<JobLogLine[]> {
  if (API_URL && id.startsWith("job_")) {
    try {
      return await apiFetch<JobLogLine[]>(`/api/jobs/${id}/log`);
    } catch {
      /* fall through */
    }
  }
  const local = demo.getJobLog(id);
  if (local.length || !API_URL) return local;
  try {
    return await apiFetch<JobLogLine[]>(`/api/jobs/${id}/log`);
  } catch {
    return [];
  }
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
  if (API_URL) {
    try {
      const remote = await apiFetch<{ video: VideoRecord; tracks: Track[] }>(`/api/videos/${videoId}/tracks`);
      demo.syncRemoteDebris(remote.video, remote.tracks);
      return remote;
    } catch {
      // Fall through to the demo store for sample jobs.
    }
  }
  return demo.getDebrisTracks(videoId);
}

/** Preview still for a model-backed video (JPEG). */
export function debrisPreviewUrl(videoId: string): string | null {
  if (!API_URL) return null;
  return `${API_URL}/api/videos/${videoId}/preview`;
}

/** Original upload for HTML5 playback with mask overlays. */
export function debrisMediaUrl(videoId: string): string | null {
  if (!API_URL) return null;
  return `${API_URL}/api/videos/${videoId}/media`;
}

/** PATCH /api/tracks/{id} */
export async function overrideMaterial(
  trackId: string,
  material: Material,
): Promise<{ ok: true; track: Track } | { ok: false; reason: string }> {
  if (API_URL) {
    try {
      const remote = await apiFetch<{ ok: true; track: Track } | { ok: false; reason: string }>(
        `/api/tracks/${trackId}`,
        { method: "PATCH", body: JSON.stringify({ material }) },
      );
      if (remote.ok) {
        demo.upsertRemoteTrack(remote.track);
        return remote;
      }
      return remote;
    } catch {
      // Sample tracks live only in the demo store.
    }
  }
  return demo.overrideMaterial(trackId, material);
}

/** POST /api/scenes — demo-gulf or SAR upload; runs the single active oil model when API_URL is set. */
export async function uploadScene(
  input: { source: "demo-gulf" } | { source: "file"; name: string; size: number; file?: File },
): Promise<UploadSceneResult> {
  if (API_URL) {
    try {
      const body = new FormData();
      if (input.source === "demo-gulf") {
        body.set("source", "demo-gulf");
      } else if (input.file) {
        body.set("file", input.file);
      } else {
        return demo.uploadScene(input);
      }
      const res = await fetch(`${API_URL}/api/scenes`, { method: "POST", body });
      const payload = (await res.json().catch(() => null)) as UploadSceneResult | null;
      if (!res.ok || !payload) {
        return {
          ok: false,
          reason: payload && "reason" in payload ? payload.reason : `Upload failed (${res.status})`,
        };
      }
      return payload;
    } catch (error) {
      return {
        ok: false,
        reason: error instanceof Error ? error.message : "Could not reach the oil API.",
      };
    }
  }
  return demo.uploadScene(input);
}

export async function getPendingScene(id: string): Promise<PendingScene | null> {
  if (API_URL && id.startsWith("pend_")) {
    try {
      return await apiFetch<PendingScene>(`/api/scenes/pending/${id}`);
    } catch {
      /* fall through */
    }
  }
  return demo.getPending(id);
}

export async function listPendingScenes(): Promise<PendingScene[]> {
  if (API_URL) {
    try {
      const remote = await apiFetch<PendingScene[]>("/api/scenes/pending");
      const local = demo.listPending();
      const seen = new Set(remote.map((item) => item.id));
      return [...remote, ...local.filter((item) => !seen.has(item.id))];
    } catch {
      /* fall through */
    }
  }
  return demo.listPending();
}

/** POST /api/scenes/pending/{id} */
export async function supplyScene(pendingId: string, input: SceneSupply): Promise<SupplySceneResult> {
  if (API_URL && pendingId.startsWith("pend_")) {
    try {
      return await apiFetch<SupplySceneResult>(`/api/scenes/pending/${pendingId}`, {
        method: "POST",
        body: JSON.stringify(input),
      });
    } catch (error) {
      return {
        ok: false,
        reason: error instanceof Error ? error.message : "Could not start the oil job.",
      };
    }
  }
  return demo.supplyScene(pendingId, input);
}

/** GET /api/scenes/{id}/slicks */
export async function getSlicks(
  sceneId: string,
): Promise<{ scene: SceneRecord; slicks: Slick[] } | null> {
  if (API_URL && sceneId.startsWith("scn_")) {
    try {
      const remote = await apiFetch<{ scene: SceneRecord; slicks: Slick[] }>(
        `/api/scenes/${sceneId}/slicks`,
      );
      demo.syncRemoteOil(remote.scene, remote.slicks);
      return remote;
    } catch {
      /* fall through for demo scenes */
    }
  }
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
