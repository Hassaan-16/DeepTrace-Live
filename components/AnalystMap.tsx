"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  CircleMarker,
  MapContainer,
  Polygon,
  Polyline,
  Rectangle,
  Tooltip,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import { LAND } from "@/lib/coast";
import type { AnalystMapProps } from "@/lib/map-types";
import "leaflet/dist/leaflet.css";

function envelope(props: AnalystMapProps): LatLngBoundsExpression | null {
  let minLat = 90;
  let maxLat = -90;
  let minLon = 180;
  let maxLon = -180;
  let n = 0;
  const add = (lat: number, lon: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    n += 1;
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLon = Math.min(minLon, lon);
    maxLon = Math.max(maxLon, lon);
  };
  props.points?.forEach((p) => add(p.lat, p.lon));
  props.polygons?.forEach((poly) => poly.positions.forEach(([lat, lon]) => add(lat, lon)));
  props.lines?.forEach((line) => line.positions.forEach(([lat, lon]) => add(lat, lon)));
  props.cells?.forEach((cell) => {
    add(cell.south, cell.west);
    add(cell.north, cell.east);
  });
  if (!n) return null;
  return [
    [minLat, minLon],
    [maxLat, maxLon],
  ];
}

function Fit({ fitKey, bounds }: { fitKey?: string; bounds: LatLngBoundsExpression | null }) {
  const map = useMap();
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  useEffect(() => {
    if (!fitKey || !boundsRef.current) return;
    map.fitBounds(boundsRef.current, {
      paddingTopLeft: [48, 48],
      paddingBottomRight: [420, 120],
      maxZoom: 9,
    });
  }, [fitKey, map]);
  return null;
}

function Focus({ focus }: { focus?: AnalystMapProps["focus"] }) {
  const map = useMap();
  const lat = focus?.lat;
  const lon = focus?.lon;
  const zoom = focus?.zoom;
  useEffect(() => {
    if (lat == null || lon == null) return;
    map.flyTo([lat, lon], zoom ?? Math.max(map.getZoom(), 7), { duration: 0.5 });
  }, [lat, lon, zoom, map]);
  return null;
}

function Pick({ onPick }: { onPick: (lat: number, lon: number) => void }) {
  useMapEvents({
    click(event) {
      const target = event.originalEvent.target as HTMLElement | null;
      if (target?.classList?.contains("leaflet-interactive")) return;
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

export default function AnalystMap(props: AnalystMapProps) {
  const bounds = useMemo(() => envelope(props), [props]);
  return (
    <MapContainer
      center={props.center}
      zoom={props.zoom}
      minZoom={3}
      maxZoom={12}
      zoomControl={false}
      attributionControl={false}
      style={{ height: "100%", width: "100%", background: "#071820" }}
    >
      <ZoomControl position="bottomright" />
      {LAND.map((land) => (
        <Polygon
          key={land.id}
          positions={land.ring}
          pathOptions={{ color: "#3d6a55", weight: 1.25, fillColor: "#1c3d30", fillOpacity: 1 }}
          interactive={false}
        />
      ))}
      {props.cells?.map((cell) => {
        const rel = cell.weight ?? cell.opacity;
        return (
          <Rectangle
            key={cell.id}
            bounds={[
              [cell.south, cell.west],
              [cell.north, cell.east],
            ]}
            pathOptions={{
              color: "#ffffff",
              weight: rel > 0.55 ? 1.25 : 0.5,
              opacity: 0.12 + rel * 0.35,
              fillColor: cell.color,
              fillOpacity: Math.max(0.1, Math.min(0.82, cell.opacity)),
            }}
            interactive={false}
          />
        );
      })}
      {props.polygons?.map((poly) => (
        <Polygon
          key={poly.id}
          positions={poly.positions}
          pathOptions={{
            color: poly.soft ? poly.color : poly.selected ? "#f4f7f6" : poly.color,
            weight: poly.soft ? poly.weight ?? 0 : poly.selected ? 3 : poly.weight ?? 2,
            opacity: poly.soft ? 0.35 : 1,
            fillColor: poly.color,
            fillOpacity: poly.fillOpacity ?? 0.28,
            dashArray: poly.dash ? "6 5" : undefined,
            lineJoin: "round",
            lineCap: "round",
          }}
          interactive={!poly.soft}
          eventHandlers={
            props.onSelect && !poly.soft ? { click: () => props.onSelect?.(poly.id) } : undefined
          }
        >
          {poly.label && !poly.soft ? (
            <Tooltip permanent direction="center" className="map-tip">
              {poly.label}
            </Tooltip>
          ) : null}
        </Polygon>
      ))}
      {props.lines?.map((line) => (
        <Polyline
          key={line.id}
          positions={line.positions}
          pathOptions={{
            color: line.color,
            weight: 3,
            opacity: 0.92,
            dashArray: line.dash ? "8 7" : undefined,
            lineCap: "round",
            lineJoin: "round",
          }}
          interactive={false}
        />
      ))}
      {props.points?.map((point) => (
        <CircleMarker
          key={point.id}
          center={[point.lat, point.lon]}
          radius={point.selected ? 9 : point.hollow ? 7 : 7}
          pathOptions={{
            color: point.selected || point.hollow ? "#ffefc4" : "#ffffff",
            weight: point.hollow ? 2.5 : point.selected ? 3 : 2,
            fillColor: point.color,
            fillOpacity: point.hollow ? 0.12 : 0.95,
          }}
          eventHandlers={props.onSelect ? { click: () => props.onSelect?.(point.id) } : undefined}
        >
          {point.label ? (
            <Tooltip className="map-tip" direction="top" offset={[0, -6]}>
              {point.label}
            </Tooltip>
          ) : null}
        </CircleMarker>
      ))}
      <Fit fitKey={props.fitKey} bounds={bounds} />
      <Focus focus={props.focus} />
      {props.onPick ? <Pick onPick={props.onPick} /> : null}
    </MapContainer>
  );
}
