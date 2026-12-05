import { formatUtc } from "./format";
import type { DriftExportPayload } from "./types";

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: (n) & 255 };
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function shortPeriod(periodLabel: string): string {
  const parts = periodLabel.split("→").map((part) => part.trim());
  if (parts.length !== 2) return periodLabel;
  const a = formatUtc(parts[0]).replace(" UTC", "");
  const b = formatUtc(parts[1]).replace(" UTC", "");
  if (a === "—" || b === "—") return periodLabel;
  return `${a} → ${b} UTC`;
}

/** Readable schematic PNG for a drift export (start, path, probability field, legend). */
export async function drawDriftPng(payload: DriftExportPayload): Promise<Blob> {
  const W = 960;
  const H = 640;
  // Header band keeps titles clear of the map; axis labels sit in the gutters.
  const pad = { left: 64, right: 24, top: 92, bottom: 96 };
  const mapW = W - pad.left - pad.right;
  const mapH = H - pad.top - pad.bottom;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw the map image.");

  const frames = payload.frames;
  const last = frames[frames.length - 1];
  const allCells = frames.flatMap((frame) => frame.cells);
  const start = payload.start;
  const path = frames.map((frame) => frame.center);

  let south = Math.min(...allCells.map((c) => c.south), start.lat, ...path.map((p) => p.lat));
  let north = Math.max(...allCells.map((c) => c.north), start.lat, ...path.map((p) => p.lat));
  let west = Math.min(...allCells.map((c) => c.west), start.lon, ...path.map((p) => p.lon));
  let east = Math.max(...allCells.map((c) => c.east), start.lon, ...path.map((p) => p.lon));
  const padFrac = 0.08;
  const dLat = Math.max(0.05, north - south);
  const dLon = Math.max(0.05, east - west);
  south -= dLat * padFrac;
  north += dLat * padFrac;
  west -= dLon * padFrac;
  east += dLon * padFrac;

  const sx = (lon: number) => pad.left + ((lon - west) / (east - west)) * mapW;
  const sy = (lat: number) => pad.top + ((north - lat) / (north - south)) * mapH;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0a2a3c");
  bg.addColorStop(1, "#071820");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#0d3a52";
  ctx.fillRect(pad.left, pad.top, mapW, mapH);

  ctx.fillStyle = "rgba(255, 239, 196, 0.14)";
  ctx.beginPath();
  ctx.moveTo(pad.left, pad.top + mapH * 0.55);
  ctx.quadraticCurveTo(pad.left + mapW * 0.18, pad.top + mapH * 0.7, pad.left + mapW * 0.12, pad.top + mapH);
  ctx.lineTo(pad.left, pad.top + mapH);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(pad.left + mapW, pad.top + mapH * 0.2);
  ctx.quadraticCurveTo(pad.left + mapW * 0.82, pad.top + mapH * 0.35, pad.left + mapW, pad.top + mapH * 0.55);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(151, 215, 255, 0.18)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const x = pad.left + (mapW * i) / 4;
    const y = pad.top + (mapH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + mapH);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + mapW, y);
    ctx.stroke();
  }

  const KEEP_REL = 0.28;
  const drawPool = (
    frame: (typeof frames)[number],
    alphaScale: number,
    withStroke: boolean,
  ) => {
    const peak = Math.max(1e-6, ...frame.cells.map((c) => c.probability));
    const kept = frame.cells.filter((c) => c.probability / peak >= KEEP_REL);
    if (!kept.length) return;
    let wLat = 0;
    let wLon = 0;
    let wSum = 0;
    let maxLat = 0;
    let maxLon = 0;
    for (const cell of kept) {
      const lat = (cell.south + cell.north) / 2;
      const lon = (cell.west + cell.east) / 2;
      wLat += lat * cell.probability;
      wLon += lon * cell.probability;
      wSum += cell.probability;
      maxLat = Math.max(maxLat, (cell.north - cell.south) / 2 + Math.abs(lat - frame.center.lat));
      maxLon = Math.max(maxLon, (cell.east - cell.west) / 2 + Math.abs(lon - frame.center.lon));
    }
    const clat = wSum ? wLat / wSum : frame.center.lat;
    const clon = wSum ? wLon / wSum : frame.center.lon;
    const rx = Math.max(0.04, maxLon * 1.05);
    const ry = Math.max(0.03, maxLat * 1.05);
    const layers = [
      { scale: 1, alpha: 0.16 * alphaScale },
      { scale: 0.72, alpha: 0.26 * alphaScale },
      { scale: 0.48, alpha: 0.4 * alphaScale },
      { scale: 0.28, alpha: 0.55 * alphaScale },
    ];
    for (const layer of layers) {
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const px = sx(clon + Math.cos(a) * rx * layer.scale);
        const py = sy(clat + Math.sin(a) * ry * layer.scale);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = rgba(payload.color, Math.min(0.75, layer.alpha));
      ctx.fill();
      if (withStroke && layer.scale < 0.35) {
        ctx.strokeStyle = rgba("#ffffff", 0.28);
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  };

  for (let fi = 0; fi < frames.length - 1; fi++) {
    const alphaScale = 0.35 + (fi / Math.max(1, frames.length - 1)) * 0.35;
    drawPool(frames[fi], alphaScale, false);
  }
  if (last) drawPool(last, 1, true);

  if (path.length > 1) {
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    path.forEach((pt, i) => {
      const x = sx(pt.lon);
      const y = sy(pt.lat);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    path.forEach((pt, i) => {
      const x = sx(pt.lon);
      const y = sy(pt.lat);
      ctx.beginPath();
      ctx.arc(x, y, i === path.length - 1 ? 5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  const sx0 = sx(start.lon);
  const sy0 = sy(start.lat);
  ctx.fillStyle = "#ffefc4";
  ctx.strokeStyle = "#086288";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx0, sy0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#ffe8a3";
  ctx.font = "600 12px 'Segoe UI', sans-serif";
  ctx.fillText("Start", sx0 + 10, sy0 - 8);

  if (path.length) {
    const end = path[path.length - 1];
    const ex = sx(end.lon);
    const ey = sy(end.lat);
    ctx.fillStyle = payload.color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, ey, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`Day ${payload.durationDays}`, ex + 10, ey - 8);
  }

  ctx.strokeStyle = "rgba(151, 215, 255, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad.left, pad.top, mapW, mapH);

  // Axis labels — inside the map corners so they never collide with the title band.
  ctx.fillStyle = "rgba(200, 220, 235, 0.92)";
  ctx.font = "11px 'Segoe UI', sans-serif";
  ctx.fillText(`${north.toFixed(2)}°N`, pad.left + 8, pad.top + 16);
  ctx.fillText(`${south.toFixed(2)}°N`, pad.left + 8, pad.top + mapH - 10);
  ctx.fillText(`${west.toFixed(2)}°E`, pad.left + 8, pad.top + mapH - 26);
  ctx.textAlign = "right";
  ctx.fillText(`${east.toFixed(2)}°E`, pad.left + mapW - 8, pad.top + mapH - 10);
  ctx.textAlign = "left";

  // Title band (above the map)
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 20px Georgia, 'Times New Roman', serif";
  ctx.fillText(fitText(ctx, payload.title, W - 48), 24, 34);

  ctx.font = "13px 'Segoe UI', sans-serif";
  ctx.fillStyle = "rgba(200, 220, 235, 0.95)";
  const subtitle = fitText(
    ctx,
    `${payload.shiftLabel} · ${shortPeriod(payload.periodLabel)}`,
    W - 48,
  );
  ctx.fillText(subtitle, 24, 56);

  // Legend
  const legendW = 168;
  const legendH = 98;
  const legendX = pad.left + mapW - legendW - 10;
  const legendY = pad.top + 10;
  ctx.fillStyle = "rgba(7, 24, 32, 0.78)";
  ctx.fillRect(legendX, legendY, legendW, legendH);
  ctx.strokeStyle = "rgba(151, 215, 255, 0.35)";
  ctx.strokeRect(legendX, legendY, legendW, legendH);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 12px 'Segoe UI', sans-serif";
  ctx.fillText("Relative field (final day)", legendX + 10, legendY + 18);
  const stops = [0.25, 0.5, 0.75, 1];
  stops.forEach((p, i) => {
    const y = legendY + 34 + i * 15;
    ctx.fillStyle = rgba(payload.color, 0.18 + p * 0.72);
    ctx.fillRect(legendX + 10, y - 8, 18, 10);
    ctx.fillStyle = "rgba(220, 230, 240, 0.95)";
    ctx.font = "11px 'Segoe UI', sans-serif";
    ctx.fillText(`${Math.round(p * 100)}% of peak`, legendX + 36, y);
  });

  const nx = pad.left + mapW - 28;
  const ny = pad.top + mapH - 36;
  ctx.fillStyle = "#ffefc4";
  ctx.beginPath();
  ctx.moveTo(nx, ny - 14);
  ctx.lineTo(nx - 7, ny + 8);
  ctx.lineTo(nx + 7, ny + 8);
  ctx.closePath();
  ctx.fill();
  ctx.font = "600 11px 'Segoe UI', sans-serif";
  ctx.fillText("N", nx - 4, ny + 22);

  ctx.fillStyle = "rgba(200, 220, 235, 0.88)";
  ctx.font = "12px 'Segoe UI', sans-serif";
  const footer = payload.footer;
  const maxWidth = W - 48;
  if (ctx.measureText(footer).width <= maxWidth) {
    ctx.fillText(footer, 24, H - 36);
  } else {
    const mid = Math.floor(footer.length / 2);
    const split = footer.lastIndexOf(" ", mid);
    ctx.fillText(footer.slice(0, split), 24, H - 48);
    ctx.fillText(footer.slice(split + 1), 24, H - 32);
  }
  ctx.fillStyle = "rgba(151, 215, 255, 0.7)";
  ctx.font = "11px 'Segoe UI', sans-serif";
  ctx.fillText("DeepTrace demo export · schematic map (not a charted nautical product)", 24, H - 14);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not draw the map image.");
  return blob;
}
