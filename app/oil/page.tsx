"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import MapSlot from "@/components/MapSlot";
import StatusPill from "@/components/StatusPill";
import { listJobs, listPendingScenes, supplyScene, uploadScene } from "@/lib/api";
import { formatBytes, jobHref } from "@/lib/format";
import type { Bounds, Job, PendingScene } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

function ring(bounds: Bounds): [number, number][] {
  return [
    [bounds.north, bounds.west],
    [bounds.north, bounds.east],
    [bounds.south, bounds.east],
    [bounds.south, bounds.west],
  ];
}

export default function OilPage() {
  const rev = useDemoRevision();
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [pending, setPending] = useState<PendingScene | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vv, setVv] = useState(true);
  const [georef, setGeoref] = useState(true);
  const [timeInFile, setTimeInFile] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [bounds, setBounds] = useState({ north: "", south: "", east: "", west: "" });

  useEffect(() => {
    if (rev === 0) return;
    let cancel = false;
    Promise.all([listJobs(), listPendingScenes()]).then(([all, waiting]) => {
      if (cancel) return;
      setJobs(all.filter((job) => job.type === "sar"));
      setPending((current) => current ?? waiting[0] ?? null);
    });
    return () => {
      cancel = true;
    };
  }, [rev]);

  useEffect(() => {
    if (!pending) return;
    if (pending.checks.bandsRead) {
      setVv(pending.checks.vv);
      setGeoref(pending.checks.georeferenced);
      setTimeInFile(pending.checks.acquisitionTimePresent);
    }
  }, [pending]);

  async function begin(
    input: { source: "demo-gulf" } | { source: "file"; name: string; size: number; file?: File },
  ) {
    setBusy(true);
    setMessage(null);
    const result = await uploadScene(input);
    setBusy(false);
    if (!result.ok) {
      setMessage(result.reason);
      return;
    }
    setPending({
      id: result.pendingId,
      checks: result.checks,
      footprint: result.footprint,
    });
    setDate("");
    setTime("");
  }

  async function submitPending() {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    const manualBounds: Bounds | null = georef
      ? null
      : {
          north: Number(bounds.north),
          south: Number(bounds.south),
          east: Number(bounds.east),
          west: Number(bounds.west),
        };
    const result = await supplyScene(pending.id, {
      vvPresent: vv,
      georeferenced: georef,
      timeInFile,
      acquisitionTime: timeInFile ? null : date && time ? `${date}T${time}:00Z` : null,
      bounds: manualBounds,
    });
    setBusy(false);
    if (!result.ok) {
      setMessage(result.reason);
      return;
    }
    setPending(null);
    router.push(`/oil/${result.jobId}`);
  }

  const footprint = pending?.footprint;
  const recent = (jobs ?? []).slice(0, 4);

  return (
    <div className="page page-center">
      <p className="kicker">Oil · work in progress</p>
      <h1>Upload SAR scene</h1>

      <details className="fold">
        <summary>Scene requirements and demo notes</summary>
        <div className="fold-body">
          <p>
            GeoTIFF or TIFF, calibrated backscatter in dB, with a VV band, up to 1 GB. With the FastAPI server and{" "}
            <code>NEXT_PUBLIC_API_URL</code> set, DeepTrace runs the <strong>single active</strong> oil-slick
            checkpoint under <code>training/oilslick/active/</code>. Without the API, Gulf demo uses sample slicks only.
          </p>
          <p>A valid scene needs VV (VH optional), georeferencing or limits you enter, and acquisition time (or a UTC time you supply).</p>
        </div>
      </details>

      <div className="stage-panel">
        <h2>Start a scene</h2>
        <div className="row-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => void begin({ source: "demo-gulf" })}>
            Use Gulf demo
          </button>
          <label className="btn secondary">
            Choose a scene
            <input
              type="file"
              accept=".tif,.tiff,.geotiff"
              style={{ display: "none" }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void begin({ source: "file", name: file.name, size: file.size, file });
              }}
            />
          </label>
        </div>
        {message ? <p className="err">{message}</p> : null}

        {pending ? (
          <div className="panel-block">
            <p className="job-row-title" title={pending.checks.fileName}>{pending.checks.fileName}</p>
            <p className="meta">
              {formatBytes(pending.checks.sizeBytes)}
              {pending.checks.bandsRead ? "" : " · bands were not read in this demo"}
            </p>
            {pending.checks.bandsRead ? (
              <ul className="checks">
                <li>VV band — {pending.checks.vv ? "found" : "missing"}</li>
                <li>VH band — {pending.checks.vh ? "found" : "not required"}</li>
                <li>Georeferencing — {pending.checks.georeferenced ? "found" : "missing"}</li>
                <li className={pending.checks.acquisitionTimePresent ? "" : "miss"}>
                  Acquisition time — {pending.checks.acquisitionTimePresent ? "found" : "missing"}
                </li>
              </ul>
            ) : (
              <>
                <p>Confirm what the file contains.</p>
                <label className="choice">
                  <input type="checkbox" checked={vv} onChange={(event) => setVv(event.target.checked)} /> VV backscatter band in dB
                </label>
                <label className="choice">
                  <input type="checkbox" checked={georef} onChange={(event) => setGeoref(event.target.checked)} /> Georeferenced
                </label>
                <label className="choice">
                  <input type="checkbox" checked={timeInFile} onChange={(event) => setTimeInFile(event.target.checked)} /> Acquisition time is in the file
                </label>
              </>
            )}
            {!georef ? (
              <>
                <div className="callout warn">
                  The image will be treated as north-up. A manually located slick may be offset.
                </div>
                <div className="two">
                  <label className="field"><span className="label">North</span><input value={bounds.north} onChange={(event) => setBounds({ ...bounds, north: event.target.value })} /></label>
                  <label className="field"><span className="label">South</span><input value={bounds.south} onChange={(event) => setBounds({ ...bounds, south: event.target.value })} /></label>
                  <label className="field"><span className="label">East</span><input value={bounds.east} onChange={(event) => setBounds({ ...bounds, east: event.target.value })} /></label>
                  <label className="field"><span className="label">West</span><input value={bounds.west} onChange={(event) => setBounds({ ...bounds, west: event.target.value })} /></label>
                </div>
              </>
            ) : null}
            {!timeInFile ? (
              <div className="two">
                <label className="field"><span className="label">Date (UTC)</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
                <label className="field"><span className="label">Time (UTC)</span><input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
              </div>
            ) : null}
            {footprint ? (
              <details className="fold panel-block">
                <summary>Scene footprint</summary>
                <div className="fold-body">
                  <div className="preview-map">
                    <MapSlot
                      center={[(footprint.north + footprint.south) / 2, (footprint.east + footprint.west) / 2]}
                      zoom={6}
                      polygons={[{ id: "foot", positions: ring(footprint), color: "#086288", fillOpacity: 0.12, dash: true, label: "Scene" }]}
                      fitKey={pending?.id}
                    />
                  </div>
                </div>
              </details>
            ) : null}
            <button type="button" className="btn panel-block" disabled={busy} onClick={() => void submitPending()} style={{ width: "100%" }}>
              Queue scene job
            </button>
          </div>
        ) : null}
      </div>

      <div className="quiet-links">
        <Link href="/oil/job_sar_01">Gulf sample</Link>
        <Link href="/oil/job_sar_empty">Empty scene</Link>
        <button
          type="button"
          className="btn secondary small"
          onClick={() => setMessage("This file has no VV backscatter band. DeepTrace needs a VV band in decibels.")}
        >
          Preview missing VV
        </button>
      </div>

      {recent.length > 0 ? (
        <section className="section-gap">
          <h2>Recent scene jobs</h2>
          <ul className="job-list">
            {recent.map((job) => {
              const href = jobHref(job);
              return (
                <li key={job.id}>
                  <div className="job-row static">
                    <StatusPill status={job.status} />
                    <div className="job-row-main">
                      <p className="job-row-title" title={job.title}>{job.title}</p>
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
