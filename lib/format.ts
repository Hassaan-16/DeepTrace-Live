import type { Job } from "./types";

export function jobHref(job: Pick<Job, "type" | "status" | "refId" | "id">): string | null {
  if (!job.refId || job.status === "failed" || job.status === "cancelled") return null;
  if (job.type === "video") return `/debris/${job.id}`;
  if (job.type === "sar") return `/oil/${job.id}`;
  if (job.type === "drift") return `/drift/${job.refId}`;
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h} h ${m % 60} min`;
  if (m > 0) return `${m} min ${total % 60} s`;
  return `${total} s`;
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatUtc(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** Format a `start → end` ISO period for UI copy. */
export function formatPeriodRange(periodLabel: string | null | undefined): string {
  if (!periodLabel) return "—";
  const parts = periodLabel.split("→").map((part) => part.trim());
  if (parts.length !== 2) return periodLabel;
  return `${formatUtc(parts[0])} → ${formatUtc(parts[1])}`;
}

export function formatConfidence(n: number): string {
  return `${Math.round(n * 1000) / 10}%`;
}

export function formatArea(km2: number): string {
  return `${km2.toFixed(1)} km²`;
}

export function jobElapsed(job: Pick<Job, "startedAt" | "finishedAt">, now: number): string {
  if (!job.startedAt) return "—";
  const end = job.finishedAt ? Date.parse(job.finishedAt) : now;
  return formatDuration(end - Date.parse(job.startedAt));
}

export function statusLabel(status: string): string {
  if (status === "queued") return "Queued";
  if (status === "running") return "Running";
  if (status === "completed") return "Completed";
  if (status === "failed") return "Failed";
  if (status === "cancelled") return "Cancelled";
  return status;
}

export function jobTypeLabel(type: string): string {
  if (type === "video") return "Debris video";
  if (type === "sar") return "SAR scene";
  if (type === "drift") return "Drift";
  return type;
}
