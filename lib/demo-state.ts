import type { Job, JobLogLine, PendingScene, DriftRequest } from "./types";

export interface InternalJob extends Job {
  logs: JobLogLine[];
  driftRequest?: DriftRequest;
}

export interface DemoState {
  jobs: InternalJob[];
  videos: import("./types").VideoRecord[];
  tracks: import("./types").Track[];
  scenes: import("./types").SceneRecord[];
  slicks: import("./types").Slick[];
  runs: import("./types").DriftRun[];
  detections: import("./types").DetectionRecord[];
  pending: PendingScene[];
  settings: import("./types").Settings;
}
