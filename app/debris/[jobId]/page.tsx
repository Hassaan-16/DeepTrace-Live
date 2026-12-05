"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Dialog from "@/components/Dialog";
import StatusPill from "@/components/StatusPill";
import { debrisMediaUrl, debrisPreviewUrl, getDebrisTracks, getJob, getJobLog, latestDebrisRun, overrideMaterial, saveDetection } from "@/lib/api";
import { formatBytes, formatClock, formatConfidence, formatUtc, jobElapsed } from "@/lib/format";
import { MATERIAL_BEHAVIOUR, MATERIAL_LABEL, MATERIALS, blockReason, materialForClass, materialLabel, trackColor } from "@/lib/materials";
import type { Job, JobLogLine, Material, Track, VideoRecord } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

function splitUtc(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "", time: "" };
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
    time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`,
  };
}

export default function DebrisReviewPage() {
  const params = useParams();
  const jobId = typeof params.jobId === "string" ? params.jobId : "";
  useDemoRevision(); // keep demo sample jobs advancing while this page is open
  const [job, setJob] = useState<Job | null | undefined>(undefined);
  const [log, setLog] = useState<JobLogLine[]>([]);
  const [video, setVideo] = useState<VideoRecord | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaUrl = video?.mediaPath || (video?.modelBacked && video.id ? debrisMediaUrl(video.id) : null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [choice, setChoice] = useState<Material>("plastic");
  const [saveOpen, setSaveOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sighting, setSighting] = useState({ lat: "36.72", lon: "134.85", date: "2026-03-18", time: "06:40", depth: "40", note: "" });

  // Load by jobId only — do not depend on demo-store ticks (they fire ~400ms and
  // were constantly resetting tracks, which broke mask selection / override).
  useEffect(() => {
    if (!jobId) return;
    let cancel = false;
    let pollId = 0;

    const sortTracks = (rows: Track[]) =>
      [...rows].sort((a, b) => {
        if (a.mapped !== b.mapped) return a.mapped ? -1 : 1;
        return b.meanConfidence - a.meanConfidence;
      });

    const applyReview = (ordered: Track[], videoRow: VideoRecord, initial: boolean) => {
      setVideo(videoRow);
      setTracks(ordered);
      if (!initial) return;
      const first = ordered.find((track) => track.mapped) || ordered[0];
      if (!first) return;
      setSelectedId(first.id);
      setPlayhead(first.startSec);
    };

    const load = async () => {
      const [nextJob, nextLog] = await Promise.all([getJob(jobId), getJobLog(jobId)]);
      if (cancel) return;
      setJob(nextJob);
      setLog(nextLog);
      if (!nextJob) return;
      if (nextJob.status === "queued" || nextJob.status === "running") return "poll";
      if (nextJob.status !== "completed" || !nextJob.refId) return "stop";
      const review = await getDebrisTracks(nextJob.refId);
      if (cancel || !review) return "stop";
      applyReview(sortTracks(review.tracks), review.video, true);
      return "stop";
    };

    void load().then((mode) => {
      if (cancel || mode !== "poll") return;
      pollId = window.setInterval(() => {
        void load().then((next) => {
          if (next === "stop" && pollId) window.clearInterval(pollId);
        });
      }, 2000);
    });

    return () => {
      cancel = true;
      if (pollId) window.clearInterval(pollId);
    };
  }, [jobId]);

  // Fake scrubber clock only for sample jobs (no real media file).
  useEffect(() => {
    if (mediaUrl || !playing || !video) return;
    const id = window.setInterval(() => {
      setPlayhead((value) => {
        const next = value + 0.25;
        if (next >= video.durationSec) {
          setPlaying(false);
          return video.durationSec;
        }
        return next;
      });
    }, 200);
    return () => window.clearInterval(id);
  }, [playing, video, mediaUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !mediaUrl) return;
    if (Math.abs(el.currentTime - playhead) > 0.35) {
      try {
        el.currentTime = playhead;
      } catch {
        /* ignore seek before metadata */
      }
    }
  }, [playhead, mediaUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !mediaUrl) return;
    if (playing) void el.play().catch(() => setPlaying(false));
    else el.pause();
  }, [playing, mediaUrl]);

  if (job === undefined) return <div className="pad">Loading job…</div>;
  if (!job || job.type !== "video") return <div className="page"><h1>No video job</h1><Link href="/debris">Back to debris</Link></div>;

  if (job.status !== "completed") {
    return (
      <div className="page">
        <p className="kicker">Debris video</p>
        <h1 className="title-ellipsis" title={job.title}>{job.title}</h1>
        <StatusPill status={job.status} />
        {job.status === "failed" ? (
          <div className="callout bad">
            This job failed. It is not complete.
            <div>{job.error?.message}</div>
            {job.filesDeleted ? <div>The upload has been deleted, so it cannot be retried.</div> : null}
          </div>
        ) : null}
        {job.status === "cancelled" ? <p>This job was cancelled.</p> : null}
        {job.status === "queued" ? (
          <p className="job-progress-label">Queued — one debris video runs at a time</p>
        ) : null}
        {job.status === "running" ? (
          <>
            <p className="job-progress-label">Running · {job.progress}% · {job.stage ?? "working"}</p>
            <div className="meter"><span style={{ width: `${job.progress}%` }} /></div>
          </>
        ) : null}
        <ul className="checks">
          {log.map((line, index) => (
            <li key={`${line.at}-${index}`}>{line.stage}: {line.message}</li>
          ))}
        </ul>
        <Link href="/jobs">Processing jobs</Link>
      </div>
    );
  }

  const selected = tracks.find((track) => track.id === selectedId) ?? null;
  const duration = video?.durationSec ?? 1;

  async function openSave() {
    if (!selected) return;
    setSaveError(null);
    const prior = await latestDebrisRun(selected.id);
    if (prior) {
      const parts = splitUtc(prior.timeUtc);
      setSighting({
        lat: String(prior.start.lat),
        lon: String(prior.start.lon),
        date: parts.date,
        time: parts.time,
        depth: prior.depthM == null ? "0" : String(prior.depthM),
        note: "",
      });
    }
    setSaveOpen(true);
  }

  async function confirmSave() {
    if (!selected) return;
    const time = sighting.date && sighting.time ? new Date(`${sighting.date}T${sighting.time}:00Z`).toISOString() : "";
    const result = await saveDetection({
      type: "debris",
      trackId: selected.id,
      lat: Number(sighting.lat),
      lon: Number(sighting.lon),
      time,
      depthM: Number(sighting.depth),
      note: sighting.note,
    });
    if (!result.ok) {
      setSaveError(result.reason);
      return;
    }
    setSaveOpen(false);
    setNotice("Saved to the detection map.");
  }

  async function confirmOverride() {
    if (!selected) return;
    const result = await overrideMaterial(selected.id, choice);
    if (!result.ok) {
      setNotice(result.reason);
      return;
    }
    setTracks((rows) => rows.map((row) => (row.id === result.track.id ? result.track : row)));
    setOverrideOpen(false);
    setNotice(`${MATERIAL_LABEL[choice]} will be used in later drift runs. The item is marked overridden.`);
  }

  return (
    <div className="split">
      <div className="review-main">
        <p className="kicker">{video?.modelBacked ? "YOLOv8n-seg on this A4000" : "Sample review · not a model output"}</p>
        <h1 className="title-ellipsis" title={video?.fileName}>{video?.fileName}</h1>
        <p className="meta">
          {video ? `${formatBytes(video.sizeBytes)} · ${formatClock(video.durationSec)}` : ""}
          {video?.modelBacked
            ? " · Boxes and confidences are from the live model run."
            : " · Confidences are sample figures, not scores from a trained model."}
        </p>
        {tracks.length === 0 ? (
          <div className="callout warn">
            No debris tracks from this run, so material override is unavailable.
            Prefer clips from <code>test vids</code> (plastic-bottle is the most reliable), or open the built-in demo sample which always has selectable masks.
          </div>
        ) : (
          <>
            <div className="frame frame-player" aria-label="Video with track outlines">
              {mediaUrl ? (
                <video
                  ref={videoRef}
                  className="review-video"
                  src={mediaUrl}
                  playsInline
                  preload="metadata"
                  poster={video?.posterPath || debrisPreviewUrl(video?.id ?? "") || undefined}
                  onTimeUpdate={(event) => setPlayhead(event.currentTarget.currentTime)}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onLoadedMetadata={(event) => {
                    if (playhead > 0) event.currentTarget.currentTime = playhead;
                  }}
                />
              ) : video?.modelBacked && video.id ? (
                <div
                  className="review-poster"
                  style={{
                    backgroundImage: `url(${debrisPreviewUrl(video.id) ?? ""})`,
                  }}
                />
              ) : null}
              {tracks.map((track) => {
                const active = playhead >= track.startSec && playhead <= track.endSec + 0.05;
                const selected = track.id === selectedId;
                if (!active && !selected) return null;
                return (
                  <button
                    key={track.id}
                    type="button"
                    className={selected ? "mask on" : "mask"}
                    style={{
                      left: `${track.x * 100}%`,
                      top: `${track.y * 100}%`,
                      width: `${Math.max(track.w * 100, 4)}%`,
                      height: `${Math.max(track.h * 100, 4)}%`,
                      borderColor: trackColor(track),
                      opacity: selected ? 1 : 0.9,
                      zIndex: selected ? 5 : 3,
                    }}
                    title={`T${track.trackNumber} · ${materialLabel(track.material, track.mapped)} · ${formatConfidence(track.meanConfidence)}`}
                    onClick={() => {
                      setSelectedId(track.id);
                      setPlayhead(track.startSec);
                      setPlaying(false);
                      setNotice(null);
                      const el = videoRef.current;
                      if (el) {
                        try {
                          el.currentTime = track.startSec;
                        } catch {
                          /* ignore */
                        }
                      }
                    }}
                  >
                    T{track.trackNumber}
                  </button>
                );
              })}
            </div>
            <div className="transport">
              <button
                type="button"
                className="btn secondary small"
                onClick={() => {
                  setPlaying((value) => !value);
                }}
              >
                {playing ? "Pause" : "Play"}
              </button>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.05}
                value={Math.min(playhead, duration)}
                aria-label="Playback position"
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setPlayhead(next);
                  const el = videoRef.current;
                  if (el) {
                    try {
                      el.currentTime = next;
                    } catch {
                      /* ignore */
                    }
                  }
                }}
              />
              <span className="clock-readout">{formatClock(playhead)} / {formatClock(duration)}</span>
            </div>
            <div className="lanes">
              {tracks.map((track) => (
                <div className="lane" key={track.id}>
                  <span>T{track.trackNumber}</span>
                  <div className="lane-bar">
                    <i
                      style={{
                        left: `${(track.startSec / duration) * 100}%`,
                        width: `${((track.endSec - track.startSec) / duration) * 100}%`,
                        background: trackColor(track),
                      }}
                    />
                    <b style={{ left: `${(playhead / duration) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <aside className="side">
        <h2>Tracks</h2>
        {tracks.map((track) => (
          <button
            key={track.id}
            type="button"
            className={track.id === selectedId ? "track-btn on" : "track-btn"}
            onClick={() => {
              setSelectedId(track.id);
              setPlayhead(track.startSec);
              setPlaying(false);
            }}
          >
            <i className="swatch" style={{ background: trackColor(track) }} />
            <span title={`T${track.trackNumber} · ${track.className} · ${materialLabel(track.material, track.mapped)}`}>
              T{track.trackNumber} · {materialLabel(track.material, track.mapped)}
              {track.materialOverridden ? " · overridden" : ""}
            </span>
            <span className="clock-readout">{formatConfidence(track.meanConfidence)}</span>
          </button>
        ))}
        {selected ? (
          <>
            <div className="kv">
              <span>Class</span><b>{selected.className}</b>
              <span>Material</span><b>{materialLabel(selected.material, selected.mapped)}</b>
              <span>Confidence</span>
              <b title={video?.modelBacked ? "Mean confidence from the model track" : "Sample figure, not a model score"}>
                {formatConfidence(selected.meanConfidence)}
              </b>
              <span>Frames</span><b>{selected.frameCount}</b>
              <span>Seen</span><b>{formatClock(selected.startSec)}–{formatClock(selected.endSec)}</b>
            </div>
            {selected.mapped && selected.material ? (
              <p className="meta">{MATERIAL_BEHAVIOUR[selected.material]}</p>
            ) : (
              <div className="callout warn">{blockReason(selected.className)}</div>
            )}
            {notice ? <p className="meta">{notice} {notice.startsWith("Saved") ? <Link href="/map">Open map</Link> : null}</p> : null}
            <div className="row-actions">
              <button
                type="button"
                className="btn"
                disabled={!selected.mapped || !selected.material}
                onClick={() => {
                  if (!selected.mapped || !selected.material) return;
                  window.location.href = `/drift/new?track=${selected.id}`;
                }}
              >
                Run drift simulation
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => {
                  setChoice(selected.material ?? "plastic");
                  setOverrideOpen(true);
                }}
              >
                Override material
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={!selected.mapped || !selected.material}
                onClick={() => void openSave()}
              >
                Save to map
              </button>
            </div>
            {!selected.mapped ? (
              <p className="meta">Override the material if the class is wrong — then drift and save unlock.</p>
            ) : null}
          </>
        ) : null}
        <p className="meta">Job {jobElapsed(job, Date.now())} · completed {formatUtc(job.finishedAt)}</p>
      </aside>
      {overrideOpen && selected ? (
        <Dialog title="Override material" onClose={() => setOverrideOpen(false)}>
          <p>
            {selected.mapped && materialForClass(selected.className)
              ? `Class ${selected.className} maps to ${MATERIAL_LABEL[materialForClass(selected.className) as Material]}.`
              : `Class ${selected.className} has no default material (biological or ROV). Assign one if the model was wrong.`}
            {selected.materialOverridden ? " The current category was overridden." : selected.mapped ? " That assigned category is marked below." : ""}
          </p>
          {MATERIALS.map((material) => (
            <label className="choice" key={material}>
              <input
                type="radio"
                name="material"
                checked={choice === material}
                onChange={() => setChoice(material)}
              />
              <span>
                <i className="swatch" style={{ background: trackColor({ className: selected.className, material }) }} />{" "}
                {MATERIAL_LABEL[material]}
                {materialForClass(selected.className) === material ? " · assigned from class" : ""}
                {selected.material === material ? " · current" : ""}
              </span>
            </label>
          ))}
          <div className="row-actions" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn"
              disabled={selected.mapped && choice === selected.material}
              onClick={() => void confirmOverride()}
            >
              Use this material
            </button>
            <button type="button" className="btn secondary" onClick={() => setOverrideOpen(false)}>Cancel</button>
          </div>
        </Dialog>
      ) : null}
      {saveOpen && selected ? (
        <Dialog title="Save to detection map" onClose={() => setSaveOpen(false)}>
          <p>Only the record is stored. The video is not copied onto the map. Enter the sighting if this track has no location yet.</p>
          <div className="two">
            <label className="field"><span className="label">Latitude</span><input value={sighting.lat} onChange={(event) => setSighting({ ...sighting, lat: event.target.value })} /></label>
            <label className="field"><span className="label">Longitude</span><input value={sighting.lon} onChange={(event) => setSighting({ ...sighting, lon: event.target.value })} /></label>
          </div>
          <div className="two">
            <label className="field"><span className="label">Date (UTC)</span><input type="date" value={sighting.date} onChange={(event) => setSighting({ ...sighting, date: event.target.value })} /></label>
            <label className="field"><span className="label">Time (UTC)</span><input type="time" value={sighting.time} onChange={(event) => setSighting({ ...sighting, time: event.target.value })} /></label>
          </div>
          <label className="field"><span className="label">Depth (m)</span><input value={sighting.depth} onChange={(event) => setSighting({ ...sighting, depth: event.target.value })} /></label>
          <label className="field"><span className="label">Note</span><textarea rows={2} value={sighting.note} onChange={(event) => setSighting({ ...sighting, note: event.target.value })} /></label>
          {saveError ? <p className="err">{saveError}</p> : null}
          <button type="button" className="btn" onClick={() => void confirmSave()}>Save record</button>
        </Dialog>
      ) : null}
    </div>
  );
}
