import { isOnLand, demoSeafloorM } from "./coast";
import { GULF_BOUNDS, sampleSlicks, sampleTracks, seedState } from "./demo-seed";
import type { DemoState, InternalJob } from "./demo-state";
import { validateAdvanced } from "./drift-params";
import { buildDriftField } from "./drift-field";
import { COVERAGE_END, COVERAGE_START, coverageWindow } from "./geo";
import { MATERIALS, MATERIAL_LABEL, blockReason } from "./materials";
import type {
  Bounds,
  DataSource,
  DetectionFilters,
  DetectionRecord,
  DriftRequest,
  DriftRun,
  FieldError,
  Job,
  JobLogLine,
  JobType,
  Material,
  PendingScene,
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
import { validateSceneFile, validateVideoFile } from "./uploads";

const KEY = "deeptrace.demo.v2";
const DEMO_MS = 7000;

const STAGES: Record<JobType, { at: number; id: string; message: string }[]> = {
  video: [
    { at: 8, id: "check", message: "Checked format, size, and duration." },
    { at: 40, id: "segment", message: "Segment step (demo). YOLOv8-seg weights are not attached, so no frames were scored." },
    { at: 72, id: "track", message: "Linking the sample detections into tracks." },
    { at: 90, id: "material", message: "Assigning a material from the class table." },
  ],
  sar: [
    { at: 12, id: "check", message: "Checked the scene record." },
    {
      at: 48,
      id: "segment",
      message:
        "Outline step (demo sample). Connect NEXT_PUBLIC_API_URL to run the active oil-slick model instead.",
    },
    { at: 82, id: "measure", message: "Measuring sample area, length, and centroid." },
  ],
  drift: [
    { at: 15, id: "check", message: "Checked the start against the demo land boxes, bathymetry, and cached coverage." },
    { at: 48, id: "forcing", message: "Reading cached demo currents, and wind when this run uses it." },
    { at: 80, id: "run", message: "Building the sample probability field. OpenDrift is not running." },
  ],
};

let state: DemoState | null = null;
const listeners = new Set<() => void>();

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function nid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

function load(): DemoState {
  if (typeof window === "undefined") return seedState();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw) as DemoState;
    if (!parsed.jobs || !parsed.settings || !parsed.tracks) return seedState();
    return parsed;
  } catch {
    return seedState();
  }
}

function get(): DemoState {
  if (!state) state = load();
  return state;
}

function commit(): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  }
  listeners.forEach((fn) => fn());
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function pushLog(job: InternalJob, stage: string, message: string, level: "info" | "error" = "info"): void {
  job.logs.push({ at: new Date().toISOString(), stage, level, message });
}

function stageFor(type: JobType, progress: number): { id: string; message: string } {
  const list = STAGES[type];
  let current = list[0];
  for (const stage of list) {
    if (progress >= stage.at) current = stage;
  }
  return current;
}

function finish(s: DemoState, job: InternalJob): void {
  if (job.status !== "running") return;
  job.status = "completed";
  job.progress = 100;
  job.finishedAt = new Date().toISOString();
  job.stage = null;
  job.error = null;
  pushLog(job, "done", "Completed.");
  if (job.type === "video") {
    const video = s.videos.find((v) => v.id === job.refId);
    if (video && video.sample === "tracks" && !s.tracks.some((t) => t.videoId === video.id)) {
      s.tracks.push(...sampleTracks(video.id));
    }
  }
  if (job.type === "sar") {
    const scene = s.scenes.find((sc) => sc.id === job.refId);
    if (scene && scene.sample === "slicks" && scene.acquisitionTime && !s.slicks.some((sl) => sl.sceneId === scene.id)) {
      const made = sampleSlicks({
        id: scene.id,
        acquisitionTime: scene.acquisitionTime,
        timeEnteredManually: scene.timeEnteredManually,
        locationEnteredManually: scene.locationEnteredManually,
        bounds: scene.bounds,
      });
      if (scene.locationEnteredManually) {
        s.slicks.push(...made);
      } else if (scene.id === "scn_01") {
        s.slicks.push(...made);
      } else {
        s.slicks.push(
          ...made.map((sl, i) => ({
            ...sl,
            id: `slk_${scene.id}_${i}`,
          })),
        );
      }
    }
  }
}

function advance(s: DemoState): boolean {
  let changed = false;
  const running = s.jobs.find((j) => j.status === "running");
  if (running && running.startedAt) {
    const elapsed = Date.now() - Date.parse(running.startedAt);
    if (elapsed >= DEMO_MS) {
      finish(s, running);
      changed = true;
    } else {
      const progress = Math.max(1, Math.min(99, Math.floor((elapsed / DEMO_MS) * 100)));
      const stage = stageFor(running.type, progress);
      if (running.progress !== progress) {
        running.progress = progress;
        changed = true;
      }
      if (running.stage !== stage.id) {
        running.stage = stage.id;
        pushLog(running, stage.id, stage.message);
        changed = true;
      }
    }
  }
  if (!s.jobs.some((j) => j.status === "running")) {
    const next = s.jobs
      .filter((j) => j.status === "queued")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (next) {
      next.status = "running";
      next.startedAt = new Date().toISOString();
      next.progress = 1;
      next.stage = "start";
      pushLog(next, "start", "Worker picked up the job. One job runs at a time.");
      changed = true;
    }
  }
  return changed;
}

export function tick(): void {
  if (advance(get())) commit();
}

function toJob(job: InternalJob): Job {
  return {
    id: job.id,
    type: job.type,
    status: job.status,
    progress: job.progress,
    title: job.title,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    stage: job.stage,
    error: job.error,
    filesDeleted: job.filesDeleted,
    refId: job.refId,
  };
}

function queue(s: DemoState, job: InternalJob): void {
  s.jobs.push(job);
  advance(s);
}

export function listJobs(): Job[] {
  return get()
    .jobs.map(toJob)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getJob(id: string): Job | null {
  const job = get().jobs.find((j) => j.id === id);
  return job ? toJob(job) : null;
}

export function getJobLog(id: string): JobLogLine[] {
  const job = get().jobs.find((j) => j.id === id);
  return job ? copy(job.logs) : [];
}

export function cancelJob(id: string): { ok: true } | { ok: false; reason: string } {
  const s = get();
  const job = s.jobs.find((j) => j.id === id);
  if (!job || (job.status !== "queued" && job.status !== "running")) {
    return { ok: false, reason: "Only a queued or running job can be cancelled." };
  }
  job.status = "cancelled";
  job.finishedAt = new Date().toISOString();
  job.stage = null;
  pushLog(job, "cancel", "Cancelled by the analyst.");
  advance(s);
  commit();
  return { ok: true };
}

/** Remove a finished job from the list (and its demo-only linked records). */
export function removeJob(id: string): { ok: true } | { ok: false; reason: string } {
  const s = get();
  const job = s.jobs.find((j) => j.id === id);
  if (!job) return { ok: false, reason: "That job is not in the list." };
  if (job.status === "queued" || job.status === "running") {
    return { ok: false, reason: "Cancel the job first, then remove it from the list." };
  }
  s.jobs = s.jobs.filter((j) => j.id !== id);
  if (job.type === "video" && job.refId) {
    const stillUsed = s.jobs.some((j) => j.refId === job.refId);
    if (!stillUsed) {
      s.videos = s.videos.filter((v) => v.id !== job.refId);
      s.tracks = s.tracks.filter((t) => t.videoId !== job.refId);
    }
  }
  if (job.type === "sar" && job.refId) {
    const stillUsed = s.jobs.some((j) => j.refId === job.refId);
    if (!stillUsed) {
      s.scenes = s.scenes.filter((sc) => sc.id !== job.refId);
      s.slicks = s.slicks.filter((sl) => sl.sceneId !== job.refId);
    }
  }
  if (job.type === "drift" && job.refId) {
    s.runs = s.runs.filter((run) => run.id !== job.refId);
  }
  commit();
  return { ok: true };
}

export function retryJob(id: string): { ok: true; jobId: string; refId: string } | { ok: false; reason: string } {
  const s = get();
  const job = s.jobs.find((j) => j.id === id);
  if (!job || job.status !== "failed") {
    return { ok: false, reason: "Only a failed job can be retried. The failed attempt stays in the list." };
  }
  if (job.type !== "drift" && job.filesDeleted) {
    return { ok: false, reason: "The uploaded file has been deleted, so this job cannot be retried." };
  }
  if (job.type === "drift") {
    if (!job.driftRequest) {
      return { ok: false, reason: "The inputs for this run were not kept." };
    }
    const started = startDrift(job.driftRequest);
    if (!started.ok) return { ok: false, reason: started.errors.map((e) => e.message).join(" ") };
    return { ok: true, jobId: started.jobId, refId: started.runId };
  }
  if (job.type === "video") {
    const video = s.videos.find((v) => v.id === job.refId);
    if (!video) return { ok: false, reason: "The uploaded file has been deleted, so this job cannot be retried." };
    const created = uploadVideo(
      video.sample === "empty"
        ? { source: "empty" }
        : { source: "file", name: video.fileName, size: video.sizeBytes, durationSec: video.durationSec },
    );
    if (!created.ok) return created;
    return { ok: true, jobId: created.jobId, refId: created.videoId };
  }
  const scene = s.scenes.find((sc) => sc.id === job.refId);
  if (!scene || !scene.acquisitionTime) {
    return { ok: false, reason: "The uploaded file has been deleted, so this job cannot be retried." };
  }
  return recreateScene(scene);
}

function recreateScene(scene: DemoState["scenes"][number]): { ok: true; jobId: string; refId: string } {
  const s = get();
  const sceneId = nid("scn");
  const jobId = nid("job");
  const now = new Date().toISOString();
  s.scenes.push({ ...scene, id: sceneId, jobId });
  queue(s, {
    id: jobId,
    type: "sar",
    status: "queued",
    progress: 0,
    title: scene.fileName,
    createdAt: now,
    startedAt: null,
    finishedAt: null,
    stage: null,
    error: null,
    filesDeleted: false,
    refId: sceneId,
    logs: [],
  });
  commit();
  return { ok: true, jobId, refId: sceneId };
}

export function uploadVideo(
  input:
    | { source: "demo" }
    | { source: "empty" }
    | { source: "file"; name: string; size: number; durationSec: number | null },
): UploadVideoResult {
  if (input.source === "file") {
    const reason = validateVideoFile(input.name, input.size, input.durationSec);
    if (reason) return { ok: false, reason };
  }
  const s = get();
  const videoId = nid("vid");
  const jobId = nid("job");
  const now = new Date().toISOString();
  const sample = input.source === "empty" ? "empty" : "tracks";
  const fileName =
    input.source === "demo" ? "rov_transect_04.mp4" : input.source === "empty" ? "rov_transect_empty.mp4" : input.name;
  const sizeBytes = input.source === "file" ? input.size : input.source === "empty" ? 42_000_000 : 186_000_000;
  const durationSec = input.source === "file" ? input.durationSec ?? 60 : input.source === "empty" ? 90 : 252;
  s.videos.push({ id: videoId, jobId, fileName, sizeBytes, durationSec, sample });
  queue(s, {
    id: jobId,
    type: "video",
    status: "queued",
    progress: 0,
    title: fileName,
    createdAt: now,
    startedAt: null,
    finishedAt: null,
    stage: null,
    error: null,
    filesDeleted: false,
    refId: videoId,
    logs: [pushable("Queued. The demo finishes in a few seconds and does not run a model.")],
  });
  commit();
  return { ok: true, jobId, videoId };
}

function pushable(message: string): JobLogLine {
  return { at: new Date().toISOString(), stage: "queue", level: "info", message };
}

export function getVideo(videoId: string): VideoRecord | null {
  const video = get().videos.find((v) => v.id === videoId);
  return video ? { ...video } : null;
}

export function getDebrisTracks(videoId: string): { video: VideoRecord; tracks: Track[] } | null {
  const video = get().videos.find((v) => v.id === videoId);
  if (!video) return null;
  return {
    video: { ...video },
    tracks: get()
      .tracks.filter((t) => t.videoId === videoId)
      .map((t) => ({ ...t }))
      .sort((a, b) => a.trackNumber - b.trackNumber),
  };
}

export function overrideMaterial(trackId: string, material: Material): { ok: true; track: Track } | { ok: false; reason: string } {
  const track = get().tracks.find((t) => t.id === trackId);
  if (!track) return { ok: false, reason: "That track is not on this installation." };
  if (!MATERIALS.includes(material)) return { ok: false, reason: "Choose plastic, metal, fabric, rope and fishing gear, or generic." };
  // Allow remapping biological / ROV classes when the model labelled debris wrongly.
  if (track.material !== material || !track.mapped) {
    track.material = material;
    track.mapped = true;
    track.materialOverridden = true;
    commit();
  }
  return { ok: true, track: { ...track } };
}

/** Keep API-backed tracks in the demo store so drift / save / override stay consistent. */
export function syncRemoteDebris(
  video: VideoRecord,
  tracks: Track[],
): void {
  const s = get();
  const existingVideo = s.videos.find((item) => item.id === video.id);
  if (!existingVideo) {
    s.videos.push({ ...video });
  } else {
    Object.assign(existingVideo, video);
  }
  for (const track of tracks) {
    const index = s.tracks.findIndex((item) => item.id === track.id);
    if (index >= 0) s.tracks[index] = { ...track };
    else s.tracks.push({ ...track });
  }
  commit();
}

export function upsertRemoteTrack(track: Track): void {
  const s = get();
  const index = s.tracks.findIndex((item) => item.id === track.id);
  if (index >= 0) s.tracks[index] = { ...track };
  else s.tracks.push({ ...track });
  if (!s.videos.some((item) => item.id === track.videoId)) {
    s.videos.push({
      id: track.videoId,
      jobId: "",
      fileName: "uploaded video",
      sizeBytes: 0,
      durationSec: Math.max(track.endSec, 1),
      sample: "tracks",
      modelBacked: true,
    });
  }
  commit();
}

/** Keep API-backed oil slicks in the demo store so drift / save stay consistent. */
export function syncRemoteOil(
  scene: DemoState["scenes"][number],
  slicks: Slick[],
): void {
  const s = get();
  const existing = s.scenes.find((item) => item.id === scene.id);
  if (!existing) {
    s.scenes.push({ ...scene, sample: scene.sample ?? "model" });
  } else {
    Object.assign(existing, scene);
  }
  s.slicks = s.slicks.filter((sl) => sl.sceneId !== scene.id);
  s.slicks.push(...slicks.map((sl) => ({ ...sl })));
  commit();
}

export function uploadScene(
  input: { source: "demo-gulf" } | { source: "file"; name: string; size: number },
): UploadSceneResult {
  if (input.source === "file") {
    const reason = validateSceneFile(input.name, input.size);
    if (reason) return { ok: false, reason };
  }
  const pending: PendingScene =
    input.source === "demo-gulf"
      ? {
          id: nid("pend"),
          checks: {
            fileName: "S1A_IW_GRDH_gulf_demo.tif",
            sizeBytes: 186_000_000,
            vv: true,
            vh: true,
            georeferenced: true,
            acquisitionTimePresent: false,
            bandsRead: true,
          },
          footprint: GULF_BOUNDS,
        }
      : {
          id: nid("pend"),
          checks: {
            fileName: input.name,
            sizeBytes: input.size,
            vv: false,
            vh: false,
            georeferenced: false,
            acquisitionTimePresent: false,
            bandsRead: false,
          },
          footprint: null,
        };
  get().pending.push(pending);
  commit();
  return { ok: true, pendingId: pending.id, checks: pending.checks, footprint: pending.footprint };
}

export function getPending(id: string): PendingScene | null {
  const pending = get().pending.find((p) => p.id === id);
  return pending ? copy(pending) : null;
}

export function listPending(): PendingScene[] {
  return copy(get().pending);
}

export function supplyScene(pendingId: string, input: SceneSupply): SupplySceneResult {
  const s = get();
  const pending = s.pending.find((p) => p.id === pendingId);
  if (!pending) return { ok: false, reason: "This upload is no longer waiting. Choose the scene again." };
  if (!input.vvPresent) {
    return {
      ok: false,
      field: "vv",
      reason: "This file has no VV backscatter band. DeepTrace needs a VV band in decibels.",
    };
  }
  let bounds: Bounds | null = input.georeferenced ? pending.footprint : input.bounds;
  if (!input.georeferenced) {
    const b = input.bounds;
    if (!b || ![b.north, b.south, b.east, b.west].every((n) => Number.isFinite(n))) {
      return { ok: false, field: "bounds", reason: "Enter the northern, southern, eastern, and western limits." };
    }
    if (b.north <= b.south || b.north > 90 || b.south < -90 || b.west < -180 || b.east > 180) {
      return { ok: false, field: "bounds", reason: "Those limits are not a valid box. North must be above south." };
    }
    bounds = b;
  }
  if (!bounds) {
    return { ok: false, field: "bounds", reason: "This scene has no footprint. Enter its limits." };
  }
  let acquisitionTime: string | null = null;
  let timeEnteredManually = false;
  if (input.timeInFile) {
    acquisitionTime = "2026-03-18T14:20:00Z";
  } else {
    if (!input.acquisitionTime || Number.isNaN(Date.parse(input.acquisitionTime))) {
      return {
        ok: false,
        field: "time",
        reason: "Enter the acquisition date and time in UTC. Oil drift starts at that time.",
      };
    }
    acquisitionTime = new Date(input.acquisitionTime).toISOString();
    timeEnteredManually = true;
  }
  const sceneId = nid("scn");
  const jobId = nid("job");
  s.pending = s.pending.filter((p) => p.id !== pendingId);
  s.scenes.push({
    id: sceneId,
    jobId,
    fileName: pending.checks.fileName,
    sizeBytes: pending.checks.sizeBytes,
    sample: "slicks",
    locationEnteredManually: !input.georeferenced,
    timeEnteredManually,
    bounds,
    acquisitionTime,
  });
  queue(s, {
    id: jobId,
    type: "sar",
    status: "queued",
    progress: 0,
    title: pending.checks.fileName,
    createdAt: new Date().toISOString(),
    startedAt: null,
    finishedAt: null,
    stage: null,
    error: null,
    filesDeleted: false,
    refId: sceneId,
    logs: [
      pushable(
        "Queued as a demo sample job (no model). Start the FastAPI server with NEXT_PUBLIC_API_URL to run the active oil-slick model.",
      ),
    ],
  });
  commit();
  return { ok: true, jobId, sceneId };
}

export function getScene(sceneId: string): DemoState["scenes"][number] | null {
  const scene = get().scenes.find((sc) => sc.id === sceneId);
  return scene ? copy(scene) : null;
}

export function getSlicks(sceneId: string): { scene: DemoState["scenes"][number]; slicks: Slick[] } | null {
  const scene = get().scenes.find((sc) => sc.id === sceneId);
  if (!scene) return null;
  return {
    scene: copy(scene),
    slicks: get()
      .slicks.filter((sl) => sl.sceneId === sceneId)
      .map((sl) => copy(sl)),
  };
}

function endStateFor(material: Material | null): DriftRun["endState"] {
  if (material === "metal") return { waterColumn: 0.22, settled: 0.71, stranded: 0.07 };
  if (material === "fabric") return { waterColumn: 0.48, settled: 0.4, stranded: 0.12 };
  if (material === "rope_and_fishing_gear") return { waterColumn: 0.55, settled: 0.3, stranded: 0.15 };
  if (material === "generic") return { waterColumn: 0.5, settled: 0.35, stranded: 0.15 };
  return { waterColumn: 0.62, settled: 0.28, stranded: 0.1 };
}

function validateDrift(s: DemoState, req: DriftRequest): FieldError[] {
  const errors: FieldError[] = [...validateAdvanced(req.advanced, req.kind)];
  if (req.direction !== "forward" && req.direction !== "backward") {
    errors.push({ field: "direction", message: "Choose forward or backward. Each run is one direction." });
  }
  if (!Number.isFinite(req.durationDays) || req.durationDays < 1 || req.durationDays > 30) {
    errors.push({ field: "durationDays", message: "Duration must be between 1 and 30 days." });
  }
  let timeUtc = "";
  if (req.kind === "debris") {
    const track = s.tracks.find((t) => t.id === req.trackId);
    if (!track) errors.push({ field: "track", message: "Choose a debris track." });
    else if (!track.mapped) errors.push({ field: "track", message: blockReason(track.className) });
    if (req.lat == null || req.lon == null || !Number.isFinite(req.lat) || !Number.isFinite(req.lon)) {
      errors.push({ field: "lat", message: "Enter a latitude and a longitude." });
    } else if (req.lat < -90 || req.lat > 90 || req.lon < -180 || req.lon > 180) {
      errors.push({ field: "lat", message: "Latitude must be between −90 and 90, and longitude between −180 and 180." });
    } else if (isOnLand(req.lat, req.lon)) {
      errors.push({ field: "lat", message: "This position is on land. Enter a point at sea." });
    } else if (req.depthM == null || !Number.isFinite(req.depthM) || req.depthM < 0) {
      errors.push({ field: "depthM", message: "Enter a depth of 0 m or deeper. Use 0 for the surface." });
    } else {
      const floor = demoSeafloorM(req.lat, req.lon);
      if (req.depthM > floor) {
        errors.push({
          field: "depthM",
          message: `Depth is below the seafloor here (demo bathymetry, about ${floor} m).`,
        });
      }
    }
    if (!req.timeUtc || Number.isNaN(Date.parse(req.timeUtc))) {
      errors.push({ field: "timeUtc", message: "Enter the sighting date and time in UTC." });
    } else {
      timeUtc = new Date(req.timeUtc).toISOString();
    }
  } else {
    const slick = s.slicks.find((sl) => sl.id === req.slickId);
    if (!slick) errors.push({ field: "slick", message: "Choose an oil slick." });
    else timeUtc = slick.acquisitionTime;
    if (!req.oilType) errors.push({ field: "oilType", message: "Choose an oil type." });
    if (req.lat != null && req.lon != null && isOnLand(req.lat, req.lon)) {
      errors.push({ field: "slick", message: "This slick is on land in the demo land check, so a drift run cannot start." });
    }
  }
  if (timeUtc && Number.isFinite(req.durationDays) && req.durationDays >= 1 && req.durationDays <= 30 && (req.direction === "forward" || req.direction === "backward")) {
    const span = coverageWindow(timeUtc, req.direction, req.durationDays);
    if (!span.inside) {
      errors.push({
        field: "durationDays",
        message: `Cached demo data covers 1 Jan 2024 to 1 Oct 2026 UTC (${COVERAGE_START.slice(0, 10)} to ${COVERAGE_END.slice(0, 10)}). This ${req.direction} run would leave that range. Shorten the duration or move the start time.`,
      });
    }
  }
  return errors;
}

export function startDrift(req: DriftRequest): StartDriftResult {
  const s = get();
  const errors = validateDrift(s, req);
  if (errors.length) return { ok: false, errors };
  const currents = s.settings.sources.find((src) => src.role === "primary_currents")?.name ?? "Copernicus Marine";
  const windName = s.settings.sources.find((src) => src.role === "primary_wind")?.name ?? "ECMWF Open Data";
  const runId = nid("run");
  const jobId = nid("job");
  const now = new Date().toISOString();

  if (req.kind === "debris") {
    const track = s.tracks.find((t) => t.id === req.trackId)!;
    const start = { lat: req.lat!, lon: req.lon! };
    const timeUtc = new Date(req.timeUtc!).toISOString();
    const depth = req.depthM ?? 0;
    const field = buildDriftField({ start, direction: req.direction, durationDays: req.durationDays, kind: "debris" });
    const span = coverageWindow(timeUtc, req.direction, req.durationDays);
    const useWind = depth === 0;
    const run: DriftRun = {
      id: runId,
      jobId,
      kind: "debris",
      direction: req.direction,
      durationDays: req.durationDays,
      label: `${track.className} · ${track.material ? MATERIAL_LABEL[track.material] : "not mapped"}`,
      material: track.material,
      className: track.className,
      oilType: null,
      start,
      outline: null,
      timeUtc,
      depthM: depth,
      timeEnteredManually: true,
      locationEnteredManually: true,
      advanced: { ...req.advanced },
      sources: {
        currents: `${currents} (cached demo)`,
        wind: useWind ? `${windName} (cached demo)` : null,
      },
      periodLabel: `${span.start} → ${span.end}`,
      centerShiftKm: field.centerShiftKm,
      bearingLabel: field.bearingLabel,
      endState: endStateFor(track.material),
      oilBudget: null,
      incomplete: req.durationDays >= 21,
      frames: field.frames,
      origin50: field.origin50,
      origin90: field.origin90,
      request: copy(req),
    };
    s.runs.push(run);
    queue(s, {
      id: jobId,
      type: "drift",
      status: "queued",
      progress: 0,
      title: `Debris drift · ${run.label} · ${req.direction} ${req.durationDays} d`,
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      stage: null,
      error: null,
      filesDeleted: false,
      refId: runId,
      driftRequest: copy(req),
      logs: [pushable("Queued. The probability field is a demo estimate, not an OpenDrift run.")],
    });
  } else {
    const slick = s.slicks.find((sl) => sl.id === req.slickId)!;
    const field = buildDriftField({
      start: slick.centroid,
      direction: req.direction,
      durationDays: req.durationDays,
      kind: "oil",
    });
    const span = coverageWindow(slick.acquisitionTime, req.direction, req.durationDays);
    const run: DriftRun = {
      id: runId,
      jobId,
      kind: "oil",
      direction: req.direction,
      durationDays: req.durationDays,
      label: `Potential slick · ${req.oilType}`,
      material: null,
      className: null,
      oilType: req.oilType ?? null,
      start: slick.centroid,
      outline: copy(slick.outline),
      timeUtc: slick.acquisitionTime,
      depthM: null,
      timeEnteredManually: slick.timeEnteredManually,
      locationEnteredManually: slick.locationEnteredManually,
      advanced: { ...req.advanced, releaseRadiusM: 0 },
      sources: {
        currents: `${currents} (cached demo)`,
        wind: `${windName} (cached demo)`,
      },
      periodLabel: `${span.start} → ${span.end}`,
      centerShiftKm: field.centerShiftKm,
      bearingLabel: field.bearingLabel,
      endState: null,
      oilBudget:
        req.direction === "forward"
          ? { surface: 0.41, evaporated: 0.27, dispersed: 0.18, stranded: 0.14 }
          : null,
      incomplete: req.durationDays >= 21,
      frames: field.frames,
      origin50: field.origin50,
      origin90: field.origin90,
      request: copy(req),
    };
    s.runs.push(run);
    queue(s, {
      id: jobId,
      type: "drift",
      status: "queued",
      progress: 0,
      title: `Oil drift · ${req.direction} ${req.durationDays} d`,
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      stage: null,
      error: null,
      filesDeleted: false,
      refId: runId,
      driftRequest: copy(req),
      logs: [pushable("Queued. Particles would be released over the slick outline. This demo draws a sample field.")],
    });
  }
  commit();
  return { ok: true, jobId, runId };
}

export function getDriftRun(runId: string): DriftRun | null {
  const run = get().runs.find((r) => r.id === runId);
  return run ? copy(run) : null;
}

export function getDriftLayer(runId: string, timeIndex: number): DriftRun["frames"][number] | null {
  const run = get().runs.find((r) => r.id === runId);
  if (!run) return null;
  return copy(run.frames[timeIndex] ?? null);
}

export function latestRunForTrack(trackId: string): DriftRun | null {
  const runs = get()
    .runs.filter((r) => r.request.trackId === trackId)
    .sort((a, b) => b.timeUtc.localeCompare(a.timeUtc));
  return runs[0] ? copy(runs[0]) : null;
}

function matches(record: DetectionRecord, filters: DetectionFilters): boolean {
  if (filters.type !== "all" && record.type !== filters.type) return false;
  if (filters.material !== "all" && record.material !== filters.material) return false;
  const day = record.time.slice(0, 10);
  if (filters.from && day < filters.from) return false;
  if (filters.to && day > filters.to) return false;
  if (filters.installation && record.installation !== filters.installation) return false;
  return true;
}

export function listDetections(filters: DetectionFilters): DetectionRecord[] {
  return get()
    .detections.filter((d) => matches(d, filters))
    .map((d) => copy(d))
    .sort((a, b) => b.time.localeCompare(a.time));
}

export function saveDetection(input: {
  type: "debris" | "oil";
  trackId?: string;
  slickId?: string;
  lat?: number;
  lon?: number;
  time?: string;
  depthM?: number;
  note?: string;
}): { ok: true; id: string } | { ok: false; reason: string; field?: string } {
  const s = get();
  const note = (input.note ?? "").slice(0, 500);
  if (input.type === "debris") {
    const track = s.tracks.find((t) => t.id === input.trackId);
    if (!track) return { ok: false, reason: "Choose a debris track." };
    if (!track.mapped || !track.material) return { ok: false, reason: blockReason(track.className) };
    if (input.lat == null || input.lon == null || !Number.isFinite(input.lat) || !Number.isFinite(input.lon)) {
      return { ok: false, field: "lat", reason: "Enter the sighting latitude and longitude before saving." };
    }
    if (isOnLand(input.lat, input.lon)) {
      return { ok: false, field: "lat", reason: "This position is on land. Enter a point at sea." };
    }
    if (!input.time || Number.isNaN(Date.parse(input.time))) {
      return { ok: false, field: "time", reason: "Enter the sighting date and time in UTC." };
    }
    if (input.depthM == null || !Number.isFinite(input.depthM) || input.depthM < 0) {
      return { ok: false, field: "depthM", reason: "Enter the sighting depth in metres." };
    }
    const floor = demoSeafloorM(input.lat, input.lon);
    if (input.depthM > floor) {
      return { ok: false, field: "depthM", reason: `Depth is below the seafloor here (demo bathymetry, about ${floor} m).` };
    }
    const id = nid("det");
    s.detections.push({
      id,
      type: "debris",
      classOrMaterial: track.className,
      material: track.material,
      lat: input.lat,
      lon: input.lon,
      depthM: input.depthM,
      outline: null,
      time: new Date(input.time).toISOString(),
      confidence: track.meanConfidence,
      note,
      installation: s.settings.installationName,
      imported: false,
    });
    commit();
    return { ok: true, id };
  }
  const slick = s.slicks.find((sl) => sl.id === input.slickId);
  if (!slick) return { ok: false, reason: "Choose an oil slick." };
  const id = nid("det");
  s.detections.push({
    id,
    type: "oil",
    classOrMaterial: "potential slick",
    material: null,
    lat: slick.centroid.lat,
    lon: slick.centroid.lon,
    depthM: null,
    outline: copy(slick.outline),
    time: slick.acquisitionTime,
    confidence: slick.meanConfidence,
    note,
    installation: s.settings.installationName,
    imported: false,
  });
  commit();
  return { ok: true, id };
}

export function deleteDetection(id: string): { ok: true } | { ok: false; reason: string } {
  const s = get();
  const before = s.detections.length;
  s.detections = s.detections.filter((d) => d.id !== id);
  if (s.detections.length === before) return { ok: false, reason: "That record is not on the map." };
  commit();
  return { ok: true };
}

export function exportDetections(filters: DetectionFilters | null): { filename: string; body: string } {
  const s = get();
  const records = filters ? s.detections.filter((d) => matches(d, filters)) : s.detections.slice();
  const body = JSON.stringify(
    {
      type: "FeatureCollection",
      deeptrace: "detection-map",
      exportedFrom: s.settings.installationName,
      features: records.map((d) => ({
        type: "Feature",
        id: d.id,
        geometry: d.outline
          ? { type: "Polygon", coordinates: [closeRing(d.outline)] }
          : { type: "Point", coordinates: [d.lon, d.lat] },
        properties: {
          id: d.id,
          type: d.type,
          classOrMaterial: d.classOrMaterial,
          material: d.material,
          time: d.time,
          confidence: d.confidence,
          note: d.note,
          installation: d.installation,
          depthM: d.depthM,
          imported: d.imported,
        },
      })),
    },
    null,
    2,
  );
  return { filename: "deeptrace-detection-map.geojson", body };
}

function closeRing(ring: [number, number][]): number[][] {
  const coords = ring.map(([lat, lon]) => [lon, lat]);
  const first = coords[0];
  const last = coords[coords.length - 1];
  if (!last || first[0] !== last[0] || first[1] !== last[1]) coords.push([first[0], first[1]]);
  return coords;
}

export function importDetections(text: string): { ok: true; added: number; skipped: number } | { ok: false; reason: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: "This file was not exported by DeepTrace." };
  }
  if (!parsed || typeof parsed !== "object") {
    return { ok: false, reason: "This file was not exported by DeepTrace." };
  }
  const doc = parsed as { type?: string; deeptrace?: string; features?: unknown[] };
  if (doc.type !== "FeatureCollection" || doc.deeptrace !== "detection-map" || !Array.isArray(doc.features)) {
    return { ok: false, reason: "This file was not exported by DeepTrace." };
  }
  const s = get();
  let added = 0;
  let skipped = 0;
  for (const feature of doc.features) {
    const record = readFeature(feature);
    if (!record) return { ok: false, reason: "This file was not exported by DeepTrace. A feature is missing an id, type, time, or location." };
    if (s.detections.some((d) => d.id === record.id)) {
      skipped += 1;
      continue;
    }
    s.detections.push(record);
    added += 1;
  }
  commit();
  return { ok: true, added, skipped };
}

function readFeature(feature: unknown): DetectionRecord | null {
  if (!feature || typeof feature !== "object") return null;
  const f = feature as {
    geometry?: { type?: string; coordinates?: unknown };
    properties?: Record<string, unknown>;
  };
  const p = f.properties;
  if (!p) return null;
  const id = typeof p.id === "string" ? p.id : "";
  const type = p.type === "debris" || p.type === "oil" ? p.type : null;
  const classOrMaterial = typeof p.classOrMaterial === "string" ? p.classOrMaterial : "";
  const time = typeof p.time === "string" ? p.time : "";
  const installation = typeof p.installation === "string" ? p.installation : "";
  const confidence = typeof p.confidence === "number" ? p.confidence : null;
  if (!id || !type || !classOrMaterial || !time || !installation || confidence == null) return null;
  if (type === "debris") {
    const material = p.material;
    if (typeof material !== "string" || !MATERIALS.includes(material as Material)) return null;
  }
  let lat = 0;
  let lon = 0;
  let outline: [number, number][] | null = null;
  const geom = f.geometry;
  if (geom?.type === "Point" && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
    lon = Number(geom.coordinates[0]);
    lat = Number(geom.coordinates[1]);
  } else if (geom?.type === "Polygon" && Array.isArray(geom.coordinates)) {
    const ring = (geom.coordinates as unknown[])[0];
    if (!Array.isArray(ring)) return null;
    outline = [];
    for (const pair of ring) {
      if (!Array.isArray(pair) || pair.length < 2) return null;
      outline.push([Number(pair[1]), Number(pair[0])]);
    }
    if (!outline.length) return null;
    lat = outline.reduce((sum, pt) => sum + pt[0], 0) / outline.length;
    lon = outline.reduce((sum, pt) => sum + pt[1], 0) / outline.length;
  } else {
    return null;
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const material =
    type === "debris" && typeof p.material === "string" ? (p.material as Material) : null;
  return {
    id,
    type,
    classOrMaterial,
    material,
    lat,
    lon,
    depthM: typeof p.depthM === "number" ? p.depthM : null,
    outline,
    time,
    confidence,
    note: typeof p.note === "string" ? p.note : "",
    installation,
    imported: true,
  };
}

export function getSettings(): Settings {
  return copy(get().settings);
}

export function updateInstallation(name: string): { ok: true } | { ok: false; reason: string } {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, reason: "Enter an installation name. Exports use it as the source of new records." };
  get().settings.installationName = trimmed;
  commit();
  return { ok: true };
}

export function updateSource(
  id: string,
  patch: { name: string; password?: string },
): { ok: true; source: DataSource } | { ok: false; reason: string } {
  const source = get().settings.sources.find((src) => src.id === id);
  if (!source) return { ok: false, reason: "That source is not configured." };
  const name = patch.name.trim();
  if (!name) return { ok: false, reason: "Enter a name for this source." };
  source.name = name;
  if (patch.password && patch.password.trim()) {
    source.passwordSaved = true;
  }
  commit();
  return { ok: true, source: copy(source) };
}

export function testSource(id: string, name: string): { ok: boolean; message: string } {
  const source = get().settings.sources.find((src) => src.id === id);
  if (!source) return { ok: false, message: "That source is not configured." };
  const trimmed = name.trim();
  let result: { ok: boolean; message: string };
  if (!trimmed) result = { ok: false, message: "Enter a source name before testing." };
  else if (/timeout|offline|down/i.test(trimmed)) {
    result = { ok: false, message: "No response within 60 seconds." };
  } else {
    result = { ok: true, message: "Retrieved a small cached sample. This demo did not contact the service." };
  }
  source.status = result.ok ? "ok" : "failed";
  source.statusDetail = result.message;
  commit();
  return result;
}

export function resetDemo(): void {
  state = seedState();
  commit();
}

export function countActiveJobs(): { running: number; queued: number } {
  const jobs = get().jobs;
  return {
    running: jobs.filter((j) => j.status === "running").length,
    queued: jobs.filter((j) => j.status === "queued").length,
  };
}
