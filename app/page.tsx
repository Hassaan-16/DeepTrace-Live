"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import StatusPill from "@/components/StatusPill";
import { listJobs } from "@/lib/api";
import { formatWhen, jobElapsed, jobHref, jobTypeLabel } from "@/lib/format";
import type { Job } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

export default function HomePage() {
  const rev = useDemoRevision();
  const [jobs, setJobs] = useState<Job[] | null>(null);

  useEffect(() => {
    if (rev === 0) return;
    let cancel = false;
    listJobs().then((nextJobs) => {
      if (!cancel) setJobs(nextJobs);
    });
    return () => {
      cancel = true;
    };
  }, [rev]);

  if (!jobs) return <div className="pad">Loading the installation…</div>;
  const latest = jobs.slice(0, 5);

  return (
    <div className="page page-center">
      <p className="kicker">DeepTrace</p>
      <h1>Analyst home</h1>

      <details className="fold">
        <summary>About this installation</summary>
        <div className="fold-body">
          <p>
            Debris video upload runs the live YOLOv8n-seg model on this machine. Oil is sample-only while that model is still in progress.
            Drift uses a cached demo probability field. One processing job runs at a time.
          </p>
        </div>
      </details>

      <div className="grid-home home-actions">
        <Link className="home-link-card" href="/debris">
          <h2>Debris</h2>
          <p>Upload underwater video and review material tracks.</p>
        </Link>
        <Link className="home-link-card" href="/oil">
          <h2>Oil</h2>
          <p>Open a SAR scene and review potential slicks.</p>
        </Link>
        <Link className="home-link-card" href="/map">
          <h2>Map</h2>
          <p>Browse saved detections for this installation.</p>
        </Link>
      </div>

      <section className="section-gap">
        <div className="section-head">
          <h2>Recent jobs</h2>
          <Link href="/jobs">All jobs</Link>
        </div>
        {latest.length === 0 ? (
          <p className="meta">No jobs yet.</p>
        ) : (
          <ul className="job-list">
            {latest.map((job) => {
              const href = jobHref(job);
              return (
                <li key={job.id}>
                  <div className="job-row static">
                    <StatusPill status={job.status} />
                    <div className="job-row-main">
                      <p className="job-row-title" title={job.title}>{job.title}</p>
                      <p className="job-row-meta">
                        {jobTypeLabel(job.type)} · {formatWhen(job.startedAt ?? job.createdAt)} · {jobElapsed(job, Date.now())}
                      </p>
                      {job.status === "running" ? (
                        <div className="meter" style={{ marginTop: 8 }}>
                          <span style={{ width: `${job.progress}%` }} />
                        </div>
                      ) : null}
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
        )}
      </section>
    </div>
  );
}
