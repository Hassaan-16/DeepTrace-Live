import { buildDriftField } from "./drift-field";
import { defaultAdvanced } from "./drift-params";
import { coverageWindow } from "./geo";
import type { DemoState, InternalJob } from "./demo-state";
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

function log(at: string, stage: string, message: string, level: "info" | "error" = "info") {
  return { at, stage, level, message };
}

export function seedState(): DemoState {
  const tracks = sampleTracks("vid_01", [
    "trk_bag",
    "trk_bottle",
    "trk_can",
    "trk_clothing",
    "trk_net",
    "trk_branch",
    "trk_fish",
    "trk_rov",
  ]);
  const bottle = tracks.find((t) => t.id === "trk_bottle");
  if (bottle) {
    bottle.material = "fabric";
    bottle.materialOverridden = true;
  }

  const oilTime = "2026-03-18T14:20:00Z";
  const slicks = sampleSlicks({
    id: "scn_01",
    acquisitionTime: oilTime,
    timeEnteredManually: true,
    locationEnteredManually: false,
    bounds: GULF_BOUNDS,
  });

  const sighting = { lat: 36.72, lon: 134.85 };
  const driftTime = "2026-03-18T06:40:00Z";
  const advanced = defaultAdvanced("debris");
  const field = buildDriftField({
    start: sighting,
    direction: "forward",
    durationDays: 7,
    kind: "debris",
  });
  const window = coverageWindow(driftTime, "forward", 7);

  const failedRequest = {
    kind: "oil" as const,
    slickId: "slk_a",
    direction: "forward" as const,
    durationDays: 7,
    oilType: "Medium crude",
    advanced: defaultAdvanced("oil"),
  };

  const jobs: InternalJob[] = [
    {
      id: "job_vid_01",
      type: "video",
      status: "completed",
      progress: 100,
      title: "rov_transect_04.mp4",
      createdAt: "2026-10-15T10:24:00Z",
      startedAt: "2026-10-15T10:24:05Z",
      finishedAt: "2026-10-15T10:30:40Z",
      stage: null,
      error: null,
      filesDeleted: false,
      refId: "vid_01",
      logs: [
        log("2026-10-15T10:24:05Z", "check", "Checked format, size, and duration."),
        log("2026-10-15T10:26:00Z", "segment", "Demo segment step. No trained weights were loaded."),
        log("2026-10-15T10:30:40Z", "done", "Completed."),
      ],
    },
    {
      id: "job_vid_empty",
      type: "video",
      status: "completed",
      progress: 100,
      title: "rov_transect_empty.mp4",
      createdAt: "2026-10-15T09:15:00Z",
      startedAt: "2026-10-15T09:15:04Z",
      finishedAt: "2026-10-15T09:18:10Z",
      stage: null,
      error: null,
      filesDeleted: false,
      refId: "vid_empty",
      logs: [log("2026-10-15T09:18:10Z", "done", "Completed. No debris in the sample.")],
    },
    {
      id: "job_sar_01",
      type: "sar",
      status: "completed",
      progress: 100,
      title: "S1A_IW_GRDH_gulf_demo.tif",
      createdAt: "2026-10-15T08:02:00Z",
      startedAt: "2026-10-15T08:02:08Z",
      finishedAt: "2026-10-15T08:11:00Z",
      stage: null,
      error: null,
      filesDeleted: false,
      refId: "scn_01",
      logs: [log("2026-10-15T08:11:00Z", "done", "Completed. Acquisition time was entered by the analyst.")],
    },
    {
      id: "job_sar_empty",
      type: "sar",
      status: "completed",
      progress: 100,
      title: "S1A_IW_GRDH_clear_demo.tif",
      createdAt: "2026-10-15T07:10:00Z",
      startedAt: "2026-10-15T07:10:06Z",
      finishedAt: "2026-10-15T07:16:40Z",
      stage: null,
      error: null,
      filesDeleted: false,
      refId: "scn_empty",
      logs: [log("2026-10-15T07:16:40Z", "done", "Completed. No slicks in the sample.")],
    },
    {
      id: "job_drift_01",
      type: "drift",
      status: "completed",
      progress: 100,
      title: "Debris drift · bag · forward 7 d",
      createdAt: "2026-10-14T18:40:00Z",
      startedAt: "2026-10-14T18:40:04Z",
      finishedAt: "2026-10-14T18:44:20Z",
      stage: null,
      error: null,
      filesDeleted: false,
      refId: "run_01",
      logs: [log("2026-10-14T18:44:20Z", "done", "Completed from cached demo currents.")],
    },
    {
      id: "job_drift_fail",
      type: "drift",
      status: "failed",
      progress: 36,
      title: "Oil drift · slick A · forward 7 d",
      createdAt: "2026-10-14T16:05:00Z",
      startedAt: "2026-10-14T16:05:02Z",
      finishedAt: "2026-10-14T16:06:12Z",
      stage: "fetch_wind",
      error: {
        stage: "fetch_wind",
        message:
          "Stopped while fetching wind. Primary wind source (ECMWF Open Data) does not cover this period, and the backup (ERA5) did not respond within 60 seconds.",
      },
      filesDeleted: false,
      refId: "",
      driftRequest: failedRequest,
      logs: [
        log("2026-10-14T16:05:02Z", "check", "Checked the slick outline and the requested period."),
        log("2026-10-14T16:05:40Z", "fetch_currents", "Cached demo currents were available."),
        log(
          "2026-10-14T16:06:12Z",
          "fetch_wind",
          "Primary wind source (ECMWF Open Data) does not cover this period. Backup wind source (ERA5) did not respond within 60 seconds.",
          "error",
        ),
      ],
    },
    {
      id: "job_vid_gone",
      type: "video",
      status: "failed",
      progress: 22,
      title: "rov_old_pass.mp4",
      createdAt: "2026-10-13T11:20:00Z",
      startedAt: "2026-10-13T11:20:04Z",
      finishedAt: "2026-10-13T11:21:30Z",
      stage: "segment",
      error: {
        stage: "segment",
        message: "Stopped during the segment step. The demo worker has no debris weights loaded.",
      },
      filesDeleted: true,
      refId: "vid_gone",
      logs: [
        log("2026-10-13T11:20:04Z", "check", "Checked format, size, and duration."),
        log(
          "2026-10-13T11:21:30Z",
          "segment",
          "Stopped during the segment step. The demo worker has no debris weights loaded.",
          "error",
        ),
      ],
    },
    {
      id: "job_cancel",
      type: "video",
      status: "cancelled",
      progress: 0,
      title: "rov_clip_cancelled.mp4",
      createdAt: "2026-10-12T08:00:00Z",
      startedAt: null,
      finishedAt: "2026-10-12T08:04:00Z",
      stage: null,
      error: null,
      filesDeleted: false,
      refId: "vid_cancel",
      logs: [log("2026-10-12T08:04:00Z", "cancel", "Cancelled while queued.")],
    },
  ];

  return {
    jobs,
    videos: [
      { id: "vid_01", jobId: "job_vid_01", fileName: "rov_transect_04.mp4", sizeBytes: 186_000_000, durationSec: 252, sample: "tracks" },
      { id: "vid_empty", jobId: "job_vid_empty", fileName: "rov_transect_empty.mp4", sizeBytes: 42_000_000, durationSec: 90, sample: "empty" },
      { id: "vid_gone", jobId: "job_vid_gone", fileName: "rov_old_pass.mp4", sizeBytes: 120_000_000, durationSec: 400, sample: "tracks" },
      { id: "vid_cancel", jobId: "job_cancel", fileName: "rov_clip_cancelled.mp4", sizeBytes: 80_000_000, durationSec: 180, sample: "tracks" },
    ],
    tracks,
    scenes: [
      {
        id: "scn_01",
        jobId: "job_sar_01",
        fileName: "S1A_IW_GRDH_gulf_demo.tif",
        sizeBytes: 186_000_000,
        sample: "slicks",
        locationEnteredManually: false,
        timeEnteredManually: true,
        bounds: GULF_BOUNDS,
        acquisitionTime: oilTime,
      },
      {
        id: "scn_empty",
        jobId: "job_sar_empty",
        fileName: "S1A_IW_GRDH_clear_demo.tif",
        sizeBytes: 140_000_000,
        sample: "empty",
        locationEnteredManually: false,
        timeEnteredManually: false,
        bounds: GULF_BOUNDS,
        acquisitionTime: "2026-03-02T09:10:00Z",
      },
    ],
    slicks,
    runs: [
      {
        id: "run_01",
        jobId: "job_drift_01",
        kind: "debris",
        direction: "forward",
        durationDays: 7,
        label: "Bag · plastic",
        material: "plastic",
        className: "bag",
        oilType: null,
        start: sighting,
        outline: null,
        timeUtc: driftTime,
        depthM: 40,
        timeEnteredManually: true,
        locationEnteredManually: true,
        advanced,
        sources: { currents: "Copernicus Marine (cached demo)", wind: null },
        periodLabel: `${window.start} → ${window.end}`,
        centerShiftKm: field.centerShiftKm,
        bearingLabel: field.bearingLabel,
        endState: { waterColumn: 0.62, settled: 0.28, stranded: 0.1 },
        oilBudget: null,
        incomplete: false,
        frames: field.frames,
        origin50: null,
        origin90: null,
        request: {
          kind: "debris",
          trackId: "trk_bag",
          direction: "forward",
          durationDays: 7,
          lat: sighting.lat,
          lon: sighting.lon,
          timeUtc: driftTime,
          depthM: 40,
          advanced,
        },
      },
    ],
    detections: [
      {
        id: "det_bag",
        type: "debris",
        classOrMaterial: "bag",
        material: "plastic",
        lat: 36.72,
        lon: 134.85,
        depthM: 40,
        outline: null,
        time: driftTime,
        confidence: 0.81,
        note: "Sample sighting from the transect review.",
        installation: "DeepTrace Lab",
        imported: false,
      },
      {
        id: "det_net",
        type: "debris",
        classOrMaterial: "net",
        material: "rope_and_fishing_gear",
        lat: 36.4,
        lon: 135.1,
        depthM: 25,
        outline: null,
        time: "2026-03-18T07:05:00Z",
        confidence: 0.77,
        note: "",
        installation: "DeepTrace Lab",
        imported: false,
      },
      {
        id: "det_can_import",
        type: "debris",
        classOrMaterial: "can",
        material: "metal",
        lat: 37.15,
        lon: 134.2,
        depthM: 12,
        outline: null,
        time: "2026-02-02T11:00:00Z",
        confidence: 0.66,
        note: "Brought in from another installation.",
        installation: "Harbour Lab",
        imported: true,
      },
      {
        id: "det_slick",
        type: "oil",
        classOrMaterial: "potential slick",
        material: null,
        lat: 28.43,
        lon: -89.18,
        depthM: null,
        outline: GULF_A,
        time: oilTime,
        confidence: 0.73,
        note: "Time entered by the analyst.",
        installation: "DeepTrace Lab",
        imported: false,
      },
    ],
    pending: [],
    settings: {
      installationName: "DeepTrace Lab",
      sources: [
        {
          id: "src_cur_p",
          role: "primary_currents",
          name: "Copernicus Marine",
          status: "ok",
          statusDetail: "Cached demo catalogue is on this computer.",
          passwordSaved: false,
        },
        {
          id: "src_cur_b",
          role: "backup_currents",
          name: "HYCOM",
          status: "untested",
          statusDetail: "Not tested in this demo.",
          passwordSaved: false,
        },
        {
          id: "src_wnd_p",
          role: "primary_wind",
          name: "ECMWF Open Data",
          status: "untested",
          statusDetail: "Not tested in this demo.",
          passwordSaved: false,
        },
        {
          id: "src_wnd_b",
          role: "backup_wind",
          name: "ERA5 (Climate Data Store)",
          status: "untested",
          statusDetail: "Not tested in this demo.",
          passwordSaved: false,
        },
      ],
    },
  };
}
