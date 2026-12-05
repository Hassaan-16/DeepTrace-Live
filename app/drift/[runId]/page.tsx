"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Dialog from "@/components/Dialog";
import MapSlot from "@/components/MapSlot";
import StatusPill from "@/components/StatusPill";
import { exportDriftRun, getDriftLayer, getDriftRun, getJob } from "@/lib/api";
import { mixHex } from "@/lib/color";
import { downloadBlob, downloadText } from "@/lib/download";
import { drawDriftPng } from "@/lib/drift-png";
import { poolsFromFrame } from "@/lib/drift-pool";
import { formatPeriodRange, formatUtc } from "@/lib/format";
import { SWATCH } from "@/lib/materials";
import type { DriftFrame, DriftRun, Job } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function ShareBars({ rows }: { rows: { label: string; value: number }[] }) {
  return (
    <div className="share-list">
      {rows.map((row) => (
        <div className="share-row" key={row.label}>
          <div className="share-row-head">
            <span>{row.label}</span>
            <b>{percent(row.value)}</b>
          </div>
          <div className="share-track" aria-hidden="true">
            <i style={{ width: `${Math.max(2, Math.round(row.value * 100))}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function DriftResultsPage() {
  const params = useParams();
  const runId = typeof params.runId === "string" ? params.runId : "";
  const rev = useDemoRevision();
  const [run, setRun] = useState<DriftRun | null | undefined>(undefined);
  const [job, setJob] = useState<Job | null>(null);
  const [frame, setFrame] = useState<DriftFrame | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState<"outcome" | "inputs">("outcome");
  const [exportOpen, setExportOpen] = useState(false);
  const [formats, setFormats] = useState({ png: true, geojson: false, csv: false });
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (rev === 0 || !runId) return;
    let cancel = false;
    getDriftRun(runId).then(async (next) => {
      if (cancel) return;
      setRun(next);
      if (!next) return;
      const nextJob = await getJob(next.jobId);
      if (cancel) return;
      setJob(nextJob);
      if (nextJob?.status === "completed") {
        const layer = await getDriftLayer(next.id, index);
        if (!cancel) setFrame(layer);
      } else {
        setFrame(null);
      }
    });
    return () => {
      cancel = true;
    };
  }, [rev, runId, index]);

  useEffect(() => {
    if (!playing || !run) return;
    const id = window.setInterval(() => {
      setIndex((value) => {
        if (value >= run.frames.length - 1) {
          setPlaying(false);
          return value;
        }
        return value + 1;
      });
    }, 700);
    return () => window.clearInterval(id);
  }, [playing, run]);

  const done = job?.status === "completed";
  const color = run
    ? run.kind === "oil"
      ? SWATCH.oil
      : run.material
        ? SWATCH[run.material]
        : SWATCH.generic
    : SWATCH.generic;
  const shown = done && run ? frame : null;

  const fieldPools = useMemo(() => (shown ? poolsFromFrame(shown, color) : []), [shown, color]);

  if (run === undefined) return <div className="pad">Loading drift results…</div>;
  if (!run) return <div className="page"><h1>No drift run</h1><Link href="/jobs">Processing jobs</Link></div>;

  const line = done ? run.frames.slice(0, index + 1).map((item) => [item.center.lat, item.center.lon] as [number, number]) : [];
  const windLine = run.sources.wind ? `Wind: ${run.sources.wind}.` : "Wind not applied.";
  const move = run.direction === "backward"
    ? `Centre of the origin estimate sits ${run.centerShiftKm} km ${run.bearingLabel} of the sighting.`
    : `Centre of the particles moved ${run.centerShiftKm} km ${run.bearingLabel}.`;

  const centre = shown?.center ?? null;
  const dayLabel = centre && shown ? `Day ${Math.max(0, Math.round(shown.hours / 24))}` : null;

  async function download() {
    if (!formats.png && !formats.geojson && !formats.csv) return;
    setExportError(null);
    const payload = await exportDriftRun(runId);
    if (!payload) {
      setExportError("This run has no export.");
      return;
    }
    if (formats.geojson) downloadText(`${payload.filenameStem}.geojson`, payload.geojson, "application/geo+json");
    if (formats.csv) downloadText(`${payload.filenameStem}.csv`, payload.csv, "text/csv");
    if (formats.png) downloadBlob(`${payload.filenameStem}.png`, await drawDriftPng(payload));
    setExportOpen(false);
  }

  return (
    <div className="map-page">
      <MapSlot
        center={[run.start.lat, run.start.lon]}
        zoom={7}
        points={[
          { id: "start", lat: run.start.lat, lon: run.start.lon, color: "#ffefc4", label: "Start" },
          ...(centre
            ? [{ id: "centre", lat: centre.lat, lon: centre.lon, color, label: dayLabel ?? "Centre", selected: true }]
            : []),
        ]}
        polygons={[
          ...fieldPools,
          ...(run.outline ? [{ id: "release", positions: run.outline, color: SWATCH.oil, fillOpacity: 0.22, label: "Release" }] : []),
          ...(done && run.origin90
            ? [{ id: "o90", positions: run.origin90, color: "#4d8dba", fillOpacity: 0.08, dash: true, weight: 1.5, label: "90%" }]
            : []),
          ...(done && run.origin50
            ? [{ id: "o50", positions: run.origin50, color: "#97d7ff", fillOpacity: 0.14, weight: 2, label: "50%" }]
            : []),
        ]}
        lines={line.length > 1 ? [{ id: "path", positions: line, color: "#ffefc4", dash: true }] : []}
        fitKey={done ? `${run.id}-done` : run.id}
      />
      <div className="map-note">Probability field · schematic coastline · demo</div>
      {done ? (
        <div className="map-field-legend" aria-label="Field intensity">
          <strong>Relative field</strong>
          <div className="map-field-ramp">
            <span style={{ background: mixHex("#97d7ff", color, 0.3) }} />
            <span style={{ background: mixHex("#97d7ff", color, 0.55) }} />
            <span style={{ background: mixHex("#97d7ff", color, 0.8) }} />
            <span style={{ background: color }} />
          </div>
          <div className="map-field-scale">
            <span>Low</span>
            <span>Peak</span>
          </div>
        </div>
      ) : null}
      <aside className={done ? "panel lift" : "panel"}>
        <p className="kicker">Drift</p>
        <h2 className="title-ellipsis" title={run.label}>{run.label}</h2>
        {job ? <StatusPill status={job.status} /> : null}
        {job?.status === "failed" ? (
          <div className="callout bad">This job failed. It is not complete. {job.error?.message}</div>
        ) : null}
        {job && job.status !== "completed" && job.status !== "failed" ? (
          <>
            <p className="job-progress-label">
              {job.status === "queued" ? "Queued — one job runs at a time" : `Running · ${job.progress}%`}
            </p>
            <div className="meter"><span style={{ width: `${job.status === "queued" ? 0 : job.progress}%` }} /></div>
            <p className="meta">Demo timing. The field appears when the job completes. OpenDrift is not running.</p>
          </>
        ) : null}
        {done ? (
          <>
            <div className="callout info compact">
              The soft pool shows relative likelihood for this hour — not a single path.
              <details>
                <summary>Sources and period</summary>
                <p style={{ margin: "6px 0 0" }}>
                  Currents: {run.sources.currents}. {windLine}
                  Period: {formatPeriodRange(run.periodLabel)}. Cached demo sources; OpenDrift did not run.
                </p>
              </details>
            </div>
            {run.incomplete ? (
              <div className="callout bad">Most particles leave the cached coverage, so this result is incomplete.</div>
            ) : null}
            <div className="tabs">
              <button type="button" className={tab === "outcome" ? "tab on" : "tab"} onClick={() => setTab("outcome")}>Outcome</button>
              <button type="button" className={tab === "inputs" ? "tab on" : "tab"} onClick={() => setTab("inputs")}>Inputs</button>
            </div>
            {tab === "outcome" ? (
              <>
                <p>{move}</p>
                <p className="meta">Sample shares at the end of the run — not a measured budget.</p>
                {run.endState ? (
                  <ShareBars
                    rows={[
                      { label: "In water", value: run.endState.waterColumn },
                      { label: "Settled", value: run.endState.settled },
                      { label: "Stranded", value: run.endState.stranded },
                    ]}
                  />
                ) : null}
                {run.oilBudget ? (
                  <ShareBars
                    rows={[
                      { label: "Surface", value: run.oilBudget.surface },
                      { label: "Evaporated", value: run.oilBudget.evaporated },
                      { label: "Dispersed", value: run.oilBudget.dispersed },
                      { label: "Stranded", value: run.oilBudget.stranded },
                    ]}
                  />
                ) : null}
                {run.kind === "oil" && run.direction === "backward" ? (
                  <p className="meta">Weathering is off on a backward oil run, so there is no oil budget. The outlines are the sample region holding about half and about 90 percent of the particles.</p>
                ) : null}
              </>
            ) : (
              <div className="kv">
                <span>Direction</span><b>{run.direction}</b>
                <span>Duration</span><b>{run.durationDays} days</b>
                <span>Start</span><b>{run.start.lat.toFixed(3)}, {run.start.lon.toFixed(3)}</b>
                <span>Time</span><b>{formatUtc(run.timeUtc)}</b>
                <span>Depth</span><b>{run.depthM == null ? "surface oil" : `${run.depthM} m`}</b>
                <span>Particles</span><b>{run.advanced.particles}</b>
                <span>Time step</span><b>{run.advanced.timeStepMin} min</b>
                <span>Diffusivity</span><b>{run.advanced.horizontalDiffusivity} m²/s</b>
                <span>Wind factor</span><b>{(run.advanced.windDriftFactor * 100).toFixed(1)}%</b>
                <span>Mixing</span><b>{run.advanced.verticalMixing} m²/s</b>
                <span>Output</span><b>{run.advanced.outputIntervalMin} min</b>
                <span>Currents</span><b>{run.sources.currents}</b>
                <span>Wind</span><b>{run.sources.wind ?? "not used"}</b>
              </div>
            )}
            <p className="meta">
              {run.timeEnteredManually ? "Start time entered by the analyst. " : "Start time read from the scene. "}
              {run.locationEnteredManually ? "Location entered by the analyst." : "Location read from the scene."}
            </p>
            <button type="button" className="btn" onClick={() => setExportOpen(true)}>Export</button>
          </>
        ) : null}
        <p className="meta"><Link href="/jobs">Processing jobs</Link></p>
      </aside>
      {done ? (
        <div className="timeline">
          <div className="row-actions">
            <button type="button" className="btn secondary small" onClick={() => setPlaying((value) => !value)}>
              {playing ? "Pause" : "Play"}
            </button>
            <span className="clock-readout">
              {frame ? `${frame.hours} h` : "0 h"} / {Math.round(run.durationDays * 24)} h
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(0, run.frames.length - 1)}
            value={Math.min(index, run.frames.length - 1)}
            aria-label="Result time"
            onChange={(event) => {
              setPlaying(false);
              setIndex(Number(event.target.value));
            }}
          />
          <span className="hint">Scrub or play to move the probability field through the run.</span>
        </div>
      ) : null}
      {exportOpen ? (
        <Dialog title="Export results" onClose={() => setExportOpen(false)}>
          <p>Job outputs are deleted 24 hours after the job finishes. Export anything you need to keep. Detection map records are kept separately.</p>
          <label className="choice"><input type="checkbox" checked={formats.png} onChange={(event) => setFormats({ ...formats, png: event.target.checked })} /> PNG map image</label>
          <label className="choice"><input type="checkbox" checked={formats.geojson} onChange={(event) => setFormats({ ...formats, geojson: event.target.checked })} /> GeoJSON (density, origin, outlines)</label>
          <label className="choice"><input type="checkbox" checked={formats.csv} onChange={(event) => setFormats({ ...formats, csv: event.target.checked })} /> CSV of sample particle positions</label>
          {exportError ? <p className="err">{exportError}</p> : null}
          <div className="dialog-actions">
            <button
              type="button"
              className="btn"
              disabled={!formats.png && !formats.geojson && !formats.csv}
              onClick={() => void download()}
            >
              Download
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
