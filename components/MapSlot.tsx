"use client";

import dynamic from "next/dynamic";
import type { AnalystMapProps } from "@/lib/map-types";

const AnalystMap = dynamic(() => import("./AnalystMap"), {
  ssr: false,
  loading: () => <div className="map-fallback">Loading map…</div>,
});

export default function MapSlot(props: AnalystMapProps) {
  return (
    <div className="map-slot">
      <AnalystMap {...props} />
    </div>
  );
}
