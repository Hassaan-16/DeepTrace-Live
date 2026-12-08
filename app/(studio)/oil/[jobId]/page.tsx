"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useEffect } from "react";
import Dialog from "@/components/Dialog";
import MapSlot from "@/components/MapSlot";
import StatusPill from "@/components/StatusPill";
import { getJob, getJobLog, getSlicks, saveDetection } from "@/lib/api";
import { formatArea, formatConfidence, formatUtc } from "@/lib/format";
import { SWATCH } from "@/lib/materials";
import type { Job, JobLogLine, SceneRecord, Slick } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

export default function OilReviewPage() {
  const params = useParams();
  const jobId = typeof params.jobId === "string" ? params.jobId : "";
  const rev = useDemoRevision();
  const [job, setJob] = useState<Job | null | undefined>(undefined);
  const [log, setLog] = useState<JobLogLine[]>([]);
  const [scene, setScene] = useState<SceneRecord | null>(null);
  const [slicks, setSlicks] = useState<Slick[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [saveOpen, setSaveOpen] = useState(false);
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (rev === 0 || !jobId) return;
    let cancel = false;
    Promise.all([getJob(jobId), getJobLog(jobId)]).then(async ([nextJob, nextLog]) => {
      if (cancel) return;
      setJob(nextJob);
      setLog(nextLog);
      if (nextJob?.status === "completed" && nextJob.refId) {
        const pack = await getSlicks(nextJob.refId);
        if (cancel || !pack) return;
        setScene(pack.scene);
        setSlicks(pack.slicks);
        setSelectedId((current) => current || pack.slicks[0]?.id || "");
      }
    });
    return () => {
      cancel = true;
    };
  }, [rev, jobId]);

  if (job === undefined) return <div className="pad">Loading job…</div>;
  if (!job || job.type !== "sar") return <div className="page"><h1>No scene job</h1><Link href="/oil">Back to oil</Link></div>;

  if (job.status !== "completed") {
    return (
      <div className="page">
        <p className="kicker">SAR scene</p>
        <h1 className="title-ellipsis" title={job.title}>{job.title}</h1>
        <StatusPill status={job.status} />
        {job.status === "failed" ? (
          <div className="callout bad">This job failed. It is not complete. {job.error?.message}</div>
        ) : null}
        {job.status === "queued" ? (
          <p className="job-progress-label">Queued — one model job runs at a time on this machine.</p>
        ) : null}
        {job.status === "running" ? (
          <>
            <p className="job-progress-label">Running · {job.progress}%</p>
            <div className="meter"><span style={{ width: `${job.progress}%` }} /></div>
          </>
        ) : null}
        {job.status === "cancelled" ? <p>This job was cancelled.</p> : null}
        <ul className="checks">{log.map((line, index) => <li key={`${line.at}-${index}`}>{line.message}</li>)}</ul>
        <Link href="/jobs">Processing jobs</Link>
      </div>
    );
  }

  const selected = slicks.find((slick) => slick.id === selectedId) ?? null;
  const focus = selected ? { lat: selected.centroid.lat, lon: selected.centroid.lon, zoom: 8 } : null;

  async function confirmSave() {
    if (!selected) return;
    const result = await saveDetection({ type: "oil", slickId: selected.id, note });
    if (!result.ok) {
      setSaveError(result.reason);
      return;
    }
    setSaveOpen(false);
    setNotice("Saved to the detection map.");
  }

  return (
    <div className="map-page">
      <MapSlot
        center={[28.4, -89.2]}
        zoom={7}
        polygons={slicks.map((slick) => ({
          id: slick.id,
          positions: slick.outline,
          color: SWATCH.oil,
          fillOpacity: slick.id === selectedId ? 0.45 : 0.25,
          selected: slick.id === selectedId,
          label: `${slick.areaKm2.toFixed(1)} km²`,
        }))}
        fitKey={scene?.id ?? job.id}
        focus={focus}
        onSelect={setSelectedId}
      />
      <div className="map-note">Schematic coastline · potential slicks · demo sample</div>
      <aside className="panel">
        <p className="kicker">Oil slicks</p>
        <h2 className="title-ellipsis" title={scene?.fileName}>{scene?.fileName}</h2>
        {scene?.imagePath ? (
          <figure className="scene-still">
            <img src={scene.imagePath} alt="Recorded Gulf oil probability for 18 Mar 2026" />
          </figure>
        ) : null}
        {slicks.length === 0 ? <div className="callout">No oil slicks detected in this scene.</div> : null}
        {slicks.map((slick) => (
          <button
            key={slick.id}
            type="button"
            className={slick.id === selectedId ? "slick-btn on" : "slick-btn"}
            onClick={() => setSelectedId(slick.id)}
          >
            <i className="swatch" style={{ background: SWATCH.oil }} />
            <span>{formatArea(slick.areaKm2)}</span>
            <span>{formatConfidence(slick.meanConfidence)}</span>
          </button>
        ))}
        {selected ? (
          <>
            <div className="callout warn">Potential slick. Look-alikes cannot be ruled out from SAR alone.</div>
            <div className="kv">
              <span>Area</span><b>{formatArea(selected.areaKm2)}</b>
              <span>Length</span><b>{selected.lengthKm.toFixed(1)} km</b>
              <span>Confidence</span><b title="Stored figure from the recorded Gulf scene">{formatConfidence(selected.meanConfidence)}</b>
              <span>Centre</span><b>{selected.centroid.lat.toFixed(3)}, {selected.centroid.lon.toFixed(3)}</b>
              <span>Time</span><b>{formatUtc(selected.acquisitionTime)}</b>
            </div>
            <p className="meta">
              {selected.timeEnteredManually ? "Acquisition time entered by the analyst." : "Acquisition time read from the scene."}
              {" "}
              {selected.locationEnteredManually
                ? "Location entered by the analyst. The image was treated as north-up, so the slick may be offset."
                : "Location read from the scene."}
            </p>
            {notice ? <p className="meta">{notice} {notice.startsWith("Saved") ? <Link href="/map">Open map</Link> : null}</p> : null}
            <div className="row-actions">
              <Link className="btn" href={`/drift/new?slick=${selected.id}`}>Run drift simulation</Link>
              <button type="button" className="btn secondary" onClick={() => { setSaveError(null); setSaveOpen(true); }}>
                Save to map
              </button>
            </div>
          </>
        ) : null}
      </aside>
      {saveOpen && selected ? (
        <Dialog title="Save to detection map" onClose={() => setSaveOpen(false)}>
          <div className="kv">
            <span>Type</span><b>Potential slick</b>
            <span>Area</span><b>{formatArea(selected.areaKm2)}</b>
            <span>Time</span><b>{formatUtc(selected.acquisitionTime)}</b>
            <span>Confidence</span><b>{formatConfidence(selected.meanConfidence)}</b>
          </div>
          <label className="field">
            <span className="label">Note</span>
            <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          {saveError ? <p className="err">{saveError}</p> : null}
          <button type="button" className="btn" onClick={() => void confirmSave()}>Save record</button>
        </Dialog>
      ) : null}
    </div>
  );
}
