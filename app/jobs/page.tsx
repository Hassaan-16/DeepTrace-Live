"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import StatusPill from "@/components/StatusPill";
import { cancelJob, getJobLog, listJobs, removeJob, retryJob } from "@/lib/api";
import { formatUtc, formatWhen, jobElapsed, jobHref, jobTypeLabel } from "@/lib/format";
import type { Job, JobLogLine } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

export default function JobsPage() {
  const rev = useDemoRevision();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [selectedId, setSelectedId] = useState("job_drift_fail");
  const [log, setLog] = useState<JobLogLine[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [replayCount, setReplayCount] = useState<number | null>(null);

  useEffect(() => {
    if (rev === 0) return;
    let cancel = false;
    listJobs().then((rows) => {
      if (cancel) return;
      setJobs(rows);
      setSelectedId((current) => current || rows[0]?.id || "");
    });
    return () => {
      cancel = true;
    };
  }, [rev]);

  useEffect(() => {
    if (rev === 0 || !selectedId) return;
    let cancel = false;
    getJobLog(selectedId).then((lines) => {
      if (!cancel) setLog(lines);
    });
    return () => {
      cancel = true;
    };
  }, [rev, selectedId]);

  useEffect(() => {
    setReplayCount(null);
  }, [selectedId]);

  useEffect(() => {
    if (replayCount === null || replayCount >= log.length) return;
    const timer = window.setTimeout(() => setReplayCount((count) => (count === null ? count : count + 1)), 700);
    return () => window.clearTimeout(timer);
  }, [replayCount, log.length]);

  if (!jobs) return <div className="pad">Loading jobs…</div>;
  const selected = jobs.find((job) => job.id === selectedId) ?? null;
  const now = Date.now();

  return (
    <div className="page page-wide page-center">
      <p className="kicker">Queue</p>
      <h1>Processing jobs</h1>

      <details className="fold">
        <summary>How the queue works</summary>
        <div className="fold-body">
          <p>
            One job runs at a time. Failed jobs stay listed; Retry creates a new job. Remove clears a finished job from this list.
            In production, uploads are deleted 24 hours after finish; detection-map records are kept unless you delete them on the map.
          </p>
        </div>
      </details>

      {note ? <div className="callout" style={{ width: "100%", maxWidth: 720, textAlign: "left" }}>{note}</div> : null}

      {jobs.length === 0 ? (
        <div className="callout">No jobs yet.</div>
      ) : (
        <ul className="job-list" style={{ maxWidth: 720 }}>
          {jobs.map((job) => {
            const href = jobHref(job);
            const on = job.id === selectedId;
            return (
              <li key={job.id}>
                <div
                  className={on ? "job-row on" : "job-row"}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(job.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedId(job.id);
                    }
                  }}
                >
                  <StatusPill status={job.status} />
                  <div className="job-row-main">
                    <p className="job-row-title" title={job.title}>{job.title}</p>
                    <p className="job-row-meta">
                      {jobTypeLabel(job.type)}
                      {job.startedAt ? ` · ${formatWhen(job.startedAt)} · ${jobElapsed(job, now)}` : " · not started"}
                    </p>
                    {job.status === "running" || job.status === "queued" ? (
                      <div className="meter job-row-progress" style={{ marginTop: 8 }} title={`${job.progress}%`}>
                        <span style={{ width: `${job.status === "queued" ? 0 : job.progress}%` }} />
                      </div>
                    ) : null}
                    {job.status === "failed" && job.error ? (
                      <p className="err">{job.error.message}</p>
                    ) : null}
                  </div>
                  <div className="job-row-actions" onClick={(event) => event.stopPropagation()}>
                    {href ? (
                      <Link className="btn secondary small" href={href}>
                        Open
                      </Link>
                    ) : null}
                    {job.status === "queued" || job.status === "running" ? (
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={async () => {
                          const result = await cancelJob(job.id);
                          setNote(result.ok ? "Cancelled." : result.reason);
                        }}
                      >
                        Cancel
                      </button>
                    ) : null}
                    {job.status === "failed" ? (
                      <button
                        type="button"
                        className="btn secondary small"
                        onClick={async () => {
                          const result = await retryJob(job.id);
                          setNote(
                            result.ok
                              ? "A new job was queued. The failed job is still listed as failed."
                              : result.reason,
                          );
                          if (result.ok) setSelectedId(result.jobId);
                        }}
                      >
                        Retry
                      </button>
                    ) : null}
                    {job.status === "completed" || job.status === "failed" || job.status === "cancelled" ? (
                      <button
                        type="button"
                        className="btn danger small"
                        onClick={async () => {
                          const result = await removeJob(job.id);
                          if (!result.ok) {
                            setNote(result.reason);
                            return;
                          }
                          setNote("Removed from the job list.");
                          setSelectedId((current) => (current === job.id ? "" : current));
                        }}
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selected ? (
        <section className="card section-gap" style={{ textAlign: "left" }}>
          <h2 className="title-ellipsis" title={selected.title}>Log · {selected.title}</h2>
          <button
            type="button"
            className="btn secondary small"
            onClick={() => {
              setReplayCount(0);
              setNote(null);
            }}
          >
            Replay stored log
          </button>
          {replayCount !== null && replayCount >= log.length ? (
            <p className="meta">Replay finished. Status stays {selected.status}. No new job was created.</p>
          ) : null}
          {selected.status === "failed" ? (
            <div className="callout bad">
              Failed during {selected.error?.stage ?? "an unknown stage"}.
              <div>{selected.error?.message}</div>
            </div>
          ) : null}
          {selected.filesDeleted ? <p className="meta">The uploaded file for this job has been deleted.</p> : null}
          {log.length === 0 ? (
            <p className="meta">No log lines.</p>
          ) : (
            <ul className="checks">
              {(replayCount === null ? log : log.slice(0, replayCount)).map((line, index) => (
                <li key={`${line.at}-${index}`}>
                  <span className="meta">{formatUtc(line.at)} · {line.stage}</span>
                  <div>{line.message}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
