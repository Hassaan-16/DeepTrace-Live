"use client";

import { useEffect, useMemo, useState } from "react";
import Dialog from "@/components/Dialog";
import MapSlot from "@/components/MapSlot";
import { deleteDetection, exportDetectionMap, importDetectionMap, listDetections } from "@/lib/api";
import { downloadText } from "@/lib/download";
import { formatConfidence, formatUtc } from "@/lib/format";
import { haversineKm } from "@/lib/geo";
import { MATERIAL_LABEL, MATERIALS, SWATCH } from "@/lib/materials";
import type { DetectionFilters, DetectionRecord, Material } from "@/lib/types";
import { useDemoRevision } from "@/lib/use-demo";

const EMPTY: DetectionFilters = { type: "all", material: "all", from: "", to: "", installation: "" };

function colorOf(row: DetectionRecord): string {
  if (row.type === "oil") return SWATCH.oil;
  return row.material ? SWATCH[row.material] : SWATCH.generic;
}

export default function DetectionMapPage() {
  const rev = useDemoRevision();
  const [filters, setFilters] = useState<DetectionFilters>(EMPTY);
  const [rows, setRows] = useState<DetectionRecord[] | null>(null);
  const [allInstallations, setAllInstallations] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [focus, setFocus] = useState<{ lat: number; lon: number; zoom?: number } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFiltered, setExportFiltered] = useState(true);
  const [removeId, setRemoveId] = useState<string | null>(null);

  useEffect(() => {
    if (rev === 0) return;
    let cancel = false;
    listDetections(filters).then(async (matched) => {
      if (cancel) return;
      setRows(matched);
      const everything = await listDetections(EMPTY);
      if (!cancel) {
        setAllInstallations(Array.from(new Set(everything.map((row) => row.installation))).sort());
      }
    });
    return () => {
      cancel = true;
    };
  }, [rev, filters]);

  const selected = rows?.find((row) => row.id === selectedId) ?? null;
  const nearby = useMemo(() => {
    if (!selected || !rows) return [];
    return rows
      .filter((row) => row.id !== selected.id)
      .map((row) => ({ row, km: haversineKm(selected, row) }))
      .filter((item) => item.km < 400)
      .sort((a, b) => a.km - b.km)
      .slice(0, 4);
  }, [selected, rows]);

  const fitKey = `${filters.type}|${filters.material}|${filters.from}|${filters.to}|${filters.installation}|${rows?.length ?? 0}`;

  async function runExport() {
    const file = await exportDetectionMap(exportFiltered ? filters : null);
    downloadText(file.filename, file.body);
    setExportOpen(false);
    setNote(exportFiltered ? "Exported the records that match the current filters." : "Exported every record on the map.");
  }

  async function onImport(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    const result = await importDetectionMap(text);
    if (!result.ok) {
      setNote(result.reason);
      return;
    }
    if (result.added === 0) setNote("No new records were found.");
    else setNote(`Added ${result.added}. Skipped ${result.skipped} already on the map.`);
  }

  return (
    <div className="map-page">
      <MapSlot
        center={[32, 40]}
        zoom={3}
        points={(rows ?? []).filter((row) => row.type === "debris").map((row) => ({
          id: row.id,
          lat: row.lat,
          lon: row.lon,
          color: colorOf(row),
          hollow: row.imported,
          selected: row.id === selectedId,
          label: row.classOrMaterial,
        }))}
        polygons={(rows ?? []).filter((row) => row.outline).map((row) => ({
          id: row.id,
          positions: row.outline ?? [],
          color: colorOf(row),
          fillOpacity: row.imported ? 0.08 : 0.3,
          dash: row.imported,
          selected: row.id === selectedId,
        }))}
        fitKey={rows && rows.length ? fitKey : undefined}
        focus={focus}
        onSelect={(id) => {
          setSelectedId(id);
          const row = rows?.find((item) => item.id === id);
          if (row) setFocus({ lat: row.lat, lon: row.lon, zoom: 7 });
        }}
      />
      <div className="map-note">Schematic coastline · filled markers are local · hollow markers are imported</div>
      <div className="legend" aria-label="Material legend">
        {MATERIALS.map((material) => (
          <div key={material} title={MATERIAL_LABEL[material]}>
            <i style={{ background: SWATCH[material] }} />
            {material === "rope_and_fishing_gear" ? "Rope / gear" : MATERIAL_LABEL[material]}
          </div>
        ))}
        <div><i style={{ background: SWATCH.oil }} />Oil</div>
        <div><i style={{ background: "transparent", border: "2px solid #7a8490" }} />Imported</div>
      </div>
      <aside className="panel">
        <p className="kicker">Detection map</p>
        <div className="filters">
          <label>Type
            <select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value as DetectionFilters["type"] })}>
              <option value="all">All</option>
              <option value="debris">Debris</option>
              <option value="oil">Oil</option>
            </select>
          </label>
          <label>Material
            <select value={filters.material} onChange={(event) => setFilters({ ...filters, material: event.target.value as Material | "all" })}>
              <option value="all">All</option>
              {MATERIALS.map((material) => <option key={material} value={material}>{MATERIAL_LABEL[material]}</option>)}
            </select>
          </label>
          <label>From
            <input type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} />
          </label>
          <label>To
            <input type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} />
          </label>
          <label>Installation
            <select value={filters.installation} onChange={(event) => setFilters({ ...filters, installation: event.target.value })}>
              <option value="">All</option>
              {allInstallations.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className="row-actions">
          <button type="button" className="btn secondary small" onClick={() => setExportOpen(true)}>Export map data</button>
          <label className="btn secondary small">
            Import map data
            <input
              type="file"
              accept=".json,.geojson,application/json"
              style={{ display: "none" }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                void onImport(file);
              }}
            />
          </label>
        </div>
        {note ? <p className="meta">{note}</p> : null}
        {rows && rows.length === 0 ? <div className="callout">No detections match these filters.</div> : null}
        {rows === null ? <p>Loading…</p> : rows.map((row) => (
          <button
            key={row.id}
            type="button"
            className={row.id === selectedId ? "slick-btn on" : "slick-btn"}
            onClick={() => {
              setSelectedId(row.id);
              setFocus({ lat: row.lat, lon: row.lon, zoom: 7 });
            }}
          >
            <i className="swatch" style={{ background: colorOf(row), outline: row.imported ? "1px solid #e4eee9" : "none" }} />
            <span>{row.type === "oil" ? "Oil" : row.classOrMaterial}{row.material ? ` · ${MATERIAL_LABEL[row.material]}` : ""}</span>
            <span>{row.imported ? "import" : "local"}</span>
          </button>
        ))}
        {selected ? (
          <>
            <div className="kv">
              <span>Type</span><b>{selected.type === "oil" ? "Potential slick" : selected.classOrMaterial}</b>
              <span>Material</span><b>{selected.material ? MATERIAL_LABEL[selected.material] : "—"}</b>
              <span>Location</span><b>{selected.lat.toFixed(3)}, {selected.lon.toFixed(3)}</b>
              <span>Depth</span><b>{selected.depthM == null ? "—" : `${selected.depthM} m`}</b>
              <span>Time</span><b>{formatUtc(selected.time)}</b>
              <span>Confidence</span><b title="Sample figure when it came from the demo">{formatConfidence(selected.confidence)}</b>
              <span>Installation</span><b>{selected.installation}{selected.imported ? " (imported)" : ""}</b>
              <span>Note</span><b>{selected.note || "—"}</b>
            </div>
            {nearby.length ? (
              <>
                <p className="kicker">Nearby</p>
                <ul className="checks">
                  {nearby.map((item) => (
                    <li key={item.row.id}>{item.row.classOrMaterial} · {Math.round(item.km)} km</li>
                  ))}
                </ul>
              </>
            ) : null}
            <button type="button" className="btn danger" onClick={() => setRemoveId(selected.id)}>Remove from map</button>
          </>
        ) : (
          <p className="meta">Select a marker or an outline. Removing a record only affects this installation.</p>
        )}
      </aside>
      {exportOpen ? (
        <Dialog title="Export map data" onClose={() => setExportOpen(false)}>
          <label className="choice">
            <input type="radio" checked={exportFiltered} onChange={() => setExportFiltered(true)} />
            Records matching the current filters
          </label>
          <label className="choice">
            <input type="radio" checked={!exportFiltered} onChange={() => setExportFiltered(false)} />
            All records
          </label>
          <p className="meta">The file is GeoJSON with a DeepTrace marker, so another installation can import it.</p>
          <button type="button" className="btn" onClick={() => void runExport()}>Download JSON</button>
        </Dialog>
      ) : null}
      {removeId ? (
        <Dialog title="Remove detection" onClose={() => setRemoveId(null)}>
          <p>Remove this record from the detection map on this installation?</p>
          <div className="row-actions">
            <button
              type="button"
              className="btn danger"
              onClick={async () => {
                const result = await deleteDetection(removeId);
                setRemoveId(null);
                setSelectedId("");
                setNote(result.ok ? "Removed from the map." : result.reason);
              }}
            >
              Remove
            </button>
            <button type="button" className="btn secondary" onClick={() => setRemoveId(null)}>Keep</button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
