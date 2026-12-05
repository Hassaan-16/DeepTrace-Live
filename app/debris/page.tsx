"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import StatusPill from "@/components/StatusPill";
import { listJobs } from "@/lib/api";
import { formatBytes, formatClock, jobHref } from "@/lib/format";
import type { Job } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

export default function DebrisPage() {
  const rev = useDemoRevision();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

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

  const recent = (jobs ?? []).slice(0, 4);

  return (
    <div className="page page-center">
      <p className="kicker">Debris</p>
      <h1>Recorded debris review</h1>

      <details className="fold">
        <summary>Formats, limits, and how a job runs</summary>
        <div className="fold-body">
          <p>Accepted: MP4, MOV, AVI · up to 2 GB and 30 minutes.</p>
          <p>
            The bottle clip and its masks are already in this site. There is no upload and no model call.
          </p>
        </div>
      </details>

      <div className="stage-panel">
        <h2>Open the case</h2>
        <div className="row-actions">
          <Link className="btn" href="/debris/job_vid_01">Open bottle review</Link>
        </div>
        {message ? <p className="err">{message}</p> : null}
        <p className="meta">plastic-bottle.mp4 · {formatBytes(917603)} · {formatClock(14)}</p>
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
