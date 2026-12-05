"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import StatusPill from "@/components/StatusPill";
import { listJobs, uploadVideo } from "@/lib/api";
import { formatBytes, formatClock, jobHref } from "@/lib/format";
import type { Job } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const finish = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => finish(null);
    video.src = url;
  });
}

export default function DebrisPage() {
  const rev = useDemoRevision();
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (rev === 0) return;
    let cancel = false;
    listJobs().then((rows) => {
      if (!cancel) setJobs(rows.filter((job) => job.type === "video"));
    });
    return () => {
      cancel = true;
    };
  }, [rev]);

  async function useDemo() {
    setBusy(true);
    setMessage(null);
    const result = await uploadVideo({ source: "demo" });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.reason);
      return;
    }
    router.push(`/debris/${result.jobId}`);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    const durationSec = await readDuration(file);
    const result = await uploadVideo({
      source: "file",
      name: file.name,
      size: file.size,
      durationSec,
      file,
    });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.reason);
      return;
    }
    router.push(`/debris/${result.jobId}`);
  }

  const recent = (jobs ?? []).slice(0, 4);

  return (
    <div className="page page-center">
      <p className="kicker">Debris</p>
      <h1>Upload video</h1>

      <details className="fold">
        <summary>Formats, limits, and how a job runs</summary>
        <div className="fold-body">
          <p>Accepted: MP4, MOV, AVI · up to 2 GB and 30 minutes.</p>
          <p>
            Choosing a file sends it to the local debris service (YOLOv8n-seg). The built-in demo sample uses stored tracks and does not run the model.
            Live clips from <code>test vids</code> (plastic-bottle first) usually yield selectable material masks.
          </p>
        </div>
      </details>

      <div className="stage-panel">
        <h2>Start a run</h2>
        <div className="row-actions">
          <button type="button" className="btn" disabled={busy} onClick={useDemo}>
            Use demo sample
          </button>
          <label className="btn secondary">
            Choose a file
            <input
              type="file"
              accept=".mp4,.mov,.avi,video/mp4,video/quicktime"
              style={{ display: "none" }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void onFile(file);
              }}
            />
          </label>
        </div>
        {message ? <p className="err">{message}</p> : null}
        <p className="meta">Demo sample: rov_transect_04.mp4 · {formatBytes(186_000_000)} · {formatClock(252)}</p>
      </div>

      <div className="quiet-links">
        <Link href="/debris/job_vid_01">Sample review</Link>
        <Link href="/debris/job_vid_empty">Empty sample</Link>
        <button
          type="button"
          className="btn secondary small"
          onClick={() => setMessage("Unsupported format. Accepted video formats are MP4, MOV, and AVI.")}
        >
          Preview rejection
        </button>
      </div>

      {recent.length > 0 ? (
        <section className="section-gap">
          <h2>Recent video jobs</h2>
          <ul className="job-list">
            {recent.map((job) => {
              const href = jobHref(job);
              return (
                <li key={job.id}>
                  <div className="job-row static">
                    <StatusPill status={job.status} />
                    <div className="job-row-main">
                      <p className="job-row-title" title={job.title}>{job.title}</p>
                      {job.status === "failed" && job.error ? <p className="err">{job.error.message}</p> : null}
                    </div>
                    <div className="job-row-actions">
                      {href ? (
                        <Link className="btn secondary small" href={href}>
                          Open
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
