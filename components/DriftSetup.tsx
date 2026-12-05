"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import MapSlot from "@/components/MapSlot";
import { getDebrisTracks, getSettings, getSlicks, latestDebrisRun, listJobs } from "@/lib/api";
import { defaultAdvanced } from "@/lib/drift-params";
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
  const currents = settings?.sources.find((source) => source.role === "primary_currents")?.name ?? "Copernicus Marine";
  const wind = settings?.sources.find((source) => source.role === "primary_wind")?.name ?? "ECMWF Open Data";
  const depthN = Number(depth);
  const windLine = kind === "oil" || depthN === 0
    ? `Wind from cached demo ${wind}, applied at the surface.`
    : "Wind is not applied at this depth.";
  const center: [number, number] = [Number(lat) || 36.72, Number(lon) || 134.85];
  const color = kind === "oil" ? SWATCH.oil : track?.material ? SWATCH[track.material] : SWATCH.generic;

  return (
    <div className="map-page">
      <MapSlot
        center={center}
        zoom={7}
        points={[{ id: "start", lat: center[0], lon: center[1], color, label: kind === "oil" ? "Release" : "Sighting" }]}
        polygons={slick ? [{ id: slick.id, positions: slick.outline, color: SWATCH.oil, fillOpacity: 0.35, label: "Release area" }] : []}
        fitKey={slick?.id ?? track?.id ?? "drift"}
      />
      <div className="map-note">Schematic coastline · stored case 18 Mar 2026, forward 7 days</div>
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
        {!blocked ? (
          <>
            <div className="kv">
              <span>Latitude</span><b>36.72</b>
              <span>Longitude</span><b>134.85</b>
              <span>Date (UTC)</span><b>2026-03-18</b>
              <span>Time (UTC)</span><b>06:40</b>
              <span>Depth</span><b>40 m</b>
              <span>Direction</span><b>Forward</b>
              <span>Duration</span><b>7 days</b>
            </div>
            <p className="meta">This case is fixed. Catalogue coverage is {COVERAGE_START.slice(0, 10)} to {COVERAGE_END.slice(0, 10)}. The scrubber plays the stored frames only.</p>
            <div className="callout">
              Stored sample field. Currents: {currents}. {windLine}
            </div>
            <Link className="btn" href="/drift/run_01">Open stored drift run</Link>
          </>
        ) : null}
      </aside>
    </div>
  );
}
