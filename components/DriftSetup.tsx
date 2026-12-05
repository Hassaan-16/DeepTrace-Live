"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import MapSlot from "@/components/MapSlot";
import { getDebrisTracks, getSettings, getSlicks, latestDebrisRun, listJobs, startDrift } from "@/lib/api";
import { ADVANCED_SPEC, defaultAdvanced, validateAdvanced } from "@/lib/drift-params";
import { COVERAGE_END, COVERAGE_START } from "@/lib/geo";
import { MATERIAL_BEHAVIOUR, MATERIAL_LABEL, SWATCH, blockReason } from "@/lib/materials";
import type { AdvancedParams, DriftDirection, FieldError, SceneRecord, Settings, Slick, Track } from "@/lib/types";

const OIL_TYPES = ["Medium crude", "Light crude", "Heavy crude", "Diesel"];

function splitUtc(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: "2026-03-18", time: "06:40" };
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
    time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`,
  };
}

export default function DriftSetup() {
  const params = useSearchParams();
  const trackId = params.get("track");
  const slickId = params.get("slick");
  const router = useRouter();
  const [track, setTrack] = useState<Track | null>(null);
  const [slick, setSlick] = useState<Slick | null>(null);
  const [scene, setScene] = useState<SceneRecord | null>(null);
  const [backHref, setBackHref] = useState("/debris");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [lat, setLat] = useState("36.72");
  const [lon, setLon] = useState("134.85");
  const [date, setDate] = useState("2026-03-18");
  const [time, setTime] = useState("06:40");
  const [depth, setDepth] = useState("40");
  const [direction, setDirection] = useState<DriftDirection>("forward");
  const [days, setDays] = useState("7");
  const [oilType, setOilType] = useState(OIL_TYPES[0]);
  const [advanced, setAdvanced] = useState<AdvancedParams>(defaultAdvanced("debris"));
  const [openAdvanced, setOpenAdvanced] = useState(false);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancel = false;
    (async () => {
      const [nextSettings, jobs] = await Promise.all([getSettings(), listJobs()]);
      if (cancel) return;
      setSettings(nextSettings);
      if (trackId) {
        setAdvanced(defaultAdvanced("debris"));
        let foundTrack = false;
        for (const job of jobs) {
          if (job.type !== "video" || !job.refId) continue;
          const review = await getDebrisTracks(job.refId);
          const found = review?.tracks.find((item) => item.id === trackId);
          if (found) {
            if (cancel) return;
            foundTrack = true;
            setTrack(found);
            setBackHref(`/debris/${job.id}`);
            const prior = await latestDebrisRun(found.id);
            if (prior) {
              const parts = splitUtc(prior.timeUtc);
              setLat(String(prior.start.lat));
              setLon(String(prior.start.lon));
              setDate(parts.date);
              setTime(parts.time);
              setDepth(prior.depthM == null ? "0" : String(prior.depthM));
            }
            break;
          }
        }
        if (!cancel) {
          if (!foundTrack) setMissing(true);
          setReady(true);
        }
        return;
      }
      if (slickId) {
        setAdvanced(defaultAdvanced("oil"));
        let foundSlick = false;
        for (const job of jobs) {
          if (job.type !== "sar" || !job.refId) continue;
          const pack = await getSlicks(job.refId);
          const found = pack?.slicks.find((item) => item.id === slickId);
          if (found && pack) {
            if (cancel) return;
            foundSlick = true;
            setSlick(found);
            setScene(pack.scene);
            setBackHref(`/oil/${job.id}`);
            const parts = splitUtc(found.acquisitionTime);
            setDate(parts.date);
            setTime(parts.time);
            setLat(String(found.centroid.lat));
            setLon(String(found.centroid.lon));
            break;
          }
        }
        if (!cancel) {
          if (!foundSlick) setMissing(true);
          setReady(true);
        }
        return;
      }
      setMissing(true);
      setReady(true);
    })();
    return () => {
      cancel = true;
    };
  }, [trackId, slickId]);

  if (!ready) return <div className="pad">Loading drift setup…</div>;
  if (missing || (!trackId && !slickId)) {
    return (
      <div className="page">
        <h1>Drift setup</h1>
        <p className="lede">Choose one debris item or one slick from its review. Biological classes and ROV parts are not a start.</p>
        <div className="row-actions">
          <Link className="btn" href="/debris/job_vid_01">Open sample debris</Link>
          <Link className="btn secondary" href="/oil/job_sar_01">Open sample slicks</Link>
        </div>
      </div>
    );
  }

  const kind = slick ? "oil" : "debris";
  const blocked = track && !track.mapped ? blockReason(track.className) : null;
  const err = (field: string) => errors.find((item) => item.field === field)?.message;
  const rangeErrors = validateAdvanced(advanced, kind);
  const currents = settings?.sources.find((source) => source.role === "primary_currents")?.name ?? "Copernicus Marine";
  const wind = settings?.sources.find((source) => source.role === "primary_wind")?.name ?? "ECMWF Open Data";
  const depthN = Number(depth);
  const windLine = kind === "oil" || depthN === 0
    ? `Wind from cached demo ${wind}, applied at the surface.`
    : "Wind is not applied at this depth.";
  const center: [number, number] = [Number(lat) || 36.72, Number(lon) || 134.85];
  const color = kind === "oil" ? SWATCH.oil : track?.material ? SWATCH[track.material] : SWATCH.generic;

  async function submit() {
    setBusy(true);
    const result = await startDrift({
      kind,
      trackId: track?.id,
      slickId: slick?.id,
      direction,
      durationDays: Number(days),
      lat: kind === "debris" ? Number(lat) : slick?.centroid.lat,
      lon: kind === "debris" ? Number(lon) : slick?.centroid.lon,
      timeUtc: kind === "debris" ? `${date}T${time}:00Z` : slick?.acquisitionTime,
      depthM: kind === "debris" ? Number(depth) : undefined,
      oilType: kind === "oil" ? oilType : undefined,
      advanced,
    });
    setBusy(false);
    if (!result.ok) {
      setErrors(result.errors);
      if (result.errors.some((item) => ADVANCED_SPEC.some((spec) => spec.key === item.field))) setOpenAdvanced(true);
      return;
    }
    router.push(`/drift/${result.runId}`);
  }

  return (
    <div className="map-page">
      <MapSlot
        center={center}
        zoom={7}
        points={[{ id: "start", lat: center[0], lon: center[1], color, label: kind === "oil" ? "Release" : "Sighting" }]}
        polygons={slick ? [{ id: slick.id, positions: slick.outline, color: SWATCH.oil, fillOpacity: 0.35, label: "Release area" }] : []}
        fitKey={slick?.id ?? track?.id ?? "drift"}
        onPick={kind === "debris" ? (nextLat, nextLon) => { setLat(nextLat.toFixed(4)); setLon(nextLon.toFixed(4)); } : undefined}
      />
      <div className="map-note">Schematic coastline · click the sea to set a debris sighting</div>
      <aside className="panel">
        <p className="kicker">{kind === "oil" ? "Oil drift" : "Debris drift"}</p>
        <h2>{track ? `${track.className} · T${track.trackNumber}` : slick ? "Potential slick" : "Drift"}</h2>
        <Link href={backHref}>Back to review</Link>
        {blocked ? <div className="callout bad">{blocked}</div> : null}
        {track?.mapped && track.material ? (
          <p className="meta">{MATERIAL_LABEL[track.material]}. {MATERIAL_BEHAVIOUR[track.material]}{track.materialOverridden ? " Material was overridden." : ""}</p>
        ) : null}
        {slick ? (
          <p className="meta">
            Release is the slick outline. Start {date} {time} UTC.
            {slick.timeEnteredManually ? " Time was entered by the analyst." : ""}
            {scene?.locationEnteredManually ? " Location was entered by the analyst." : ""}
          </p>
        ) : null}
        {!blocked && kind === "debris" ? (
          <>
            <div className="two">
              <label className={err("lat") ? "field invalid" : "field"}>
                <span className="label">Latitude</span>
                <input value={lat} onChange={(event) => setLat(event.target.value)} />
              </label>
              <label className={err("lat") ? "field invalid" : "field"}>
                <span className="label">Longitude</span>
                <input value={lon} onChange={(event) => setLon(event.target.value)} />
              </label>
            </div>
            {err("lat") ? <p className="err">{err("lat")}</p> : null}
            <div className="two">
              <label className={err("timeUtc") ? "field invalid" : "field"}>
                <span className="label">Date (UTC)</span>
                <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              </label>
              <label className="field">
                <span className="label">Time (UTC)</span>
                <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
              </label>
            </div>
            {err("timeUtc") ? <p className="err">{err("timeUtc")}</p> : null}
            <label className={err("depthM") ? "field invalid" : "field"}>
              <span className="label">Depth (m)</span>
              <input value={depth} onChange={(event) => setDepth(event.target.value)} />
              <span className="hint">0 is the surface. A depth below the demo seafloor is rejected.</span>
            </label>
            {err("depthM") ? <p className="err">{err("depthM")}</p> : null}
          </>
        ) : null}
        {!blocked ? (
          <>
            <div className="field">
              <span className="label">Direction</span>
              <div className="row-actions">
                <label className="choice"><input type="radio" checked={direction === "forward"} onChange={() => setDirection("forward")} /> Forward</label>
                <label className="choice"><input type="radio" checked={direction === "backward"} onChange={() => setDirection("backward")} /> Backward</label>
              </div>
              <span className="hint">Each run is one direction. Start another run for the opposite direction.</span>
            </div>
            <label className={err("durationDays") ? "field invalid" : "field"}>
              <span className="label">Duration (days)</span>
              <input value={days} onChange={(event) => setDays(event.target.value)} />
              <span className="hint">Default 7. Range 1–30. Cached demo coverage is {COVERAGE_START.slice(0, 10)} to {COVERAGE_END.slice(0, 10)}.</span>
            </label>
            {err("durationDays") ? <p className="err">{err("durationDays")}</p> : null}
            {kind === "oil" ? (
              <label className={err("oilType") ? "field invalid" : "field"}>
                <span className="label">Oil type</span>
                <select value={oilType} onChange={(event) => setOilType(event.target.value)}>
                  {OIL_TYPES.map((item) => <option key={item}>{item}</option>)}
                </select>
                <span className="hint">Forward runs use this type for weathering. Backward runs turn weathering off, so there is no oil budget.</span>
              </label>
            ) : null}
            <button type="button" className="btn secondary small" onClick={() => setOpenAdvanced((value) => !value)}>
              {openAdvanced ? "Hide advanced settings" : "Advanced settings"}
            </button>
            {openAdvanced ? (
              <div style={{ marginTop: 8 }}>
                {ADVANCED_SPEC.map((spec) => {
                  if (spec.debrisOnly && kind === "oil") {
                    return <p key={spec.key} className="meta">Release area is fixed to the slick outline. There is no release radius.</p>;
                  }
                  const shown = spec.key === "windDriftFactor" ? advanced.windDriftFactor * 100 : advanced[spec.key];
                  const problem = rangeErrors.find((item) => item.field === spec.key)?.message ?? err(spec.key);
                  const fallback = defaultAdvanced(kind)[spec.key];
                  const def = spec.key === "windDriftFactor" ? fallback * 100 : fallback;
                  return (
                    <label key={spec.key} className={problem ? "field invalid" : "field"}>
                      <span className="label">{spec.label}{spec.unit ? ` (${spec.unit})` : ""}</span>
                      <input
                        type="number"
                        min={spec.min}
                        max={spec.max}
                        step={spec.step}
                        value={shown}
                        title={spec.help}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          setAdvanced({
                            ...advanced,
                            [spec.key]: spec.key === "windDriftFactor" ? next / 100 : next,
                          });
                        }}
                      />
                      <span className="hint" title={spec.help}>Default {def}. Range {spec.min}–{spec.max}. {spec.help}</span>
                      {problem ? <span className="err">{problem}</span> : null}
                    </label>
                  );
                })}
                <button type="button" className="btn secondary small" onClick={() => setAdvanced(defaultAdvanced(kind))}>
                  Reset to defaults
                </button>
              </div>
            ) : (
              <p className="meta">Advanced settings are at their defaults. A run does not need them changed.</p>
            )}
            {!openAdvanced && rangeErrors[0] ? <p className="err">{rangeErrors[0].message}</p> : null}
            <div className="callout">
              Cached demo data, not a live download. Currents: {currents}. {windLine}
            </div>
            {err("track") ? <p className="err">{err("track")}</p> : null}
            {err("slick") ? <p className="err">{err("slick")}</p> : null}
            <button type="button" className="btn" disabled={busy || rangeErrors.length > 0} onClick={() => void submit()}>
              Queue drift job
            </button>
          </>
        ) : null}
      </aside>
    </div>
  );
}
