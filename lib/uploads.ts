const VIDEO_EXT = [".mp4", ".mov", ".avi"];
const SCENE_EXT = [".tif", ".tiff", ".geotiff"];

export const VIDEO_LIMIT_BYTES = 2 * 1024 * 1024 * 1024;
export const VIDEO_LIMIT_SEC = 30 * 60;
export const SCENE_LIMIT_BYTES = 1 * 1024 * 1024 * 1024;

function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
}

/** Returns a reason to reject, or null when the metadata is acceptable. */
export function validateVideoFile(
  name: string,
  size: number,
  durationSec: number | null,
): string | null {
  if (!VIDEO_EXT.includes(extOf(name))) {
    return "Unsupported format. Accepted video formats are MP4, MOV, and AVI.";
  }
  if (size > VIDEO_LIMIT_BYTES) {
    return "This video is larger than 2 GB.";
  }
  if (durationSec == null || !Number.isFinite(durationSec)) {
    return "Could not read this video's duration, so it was not accepted. Use the demo sample, or choose an MP4, MOV, or AVI the browser can open.";
  }
  if (durationSec > VIDEO_LIMIT_SEC) {
    return "This video is longer than 30 minutes.";
  }
  return null;
}

export function validateSceneFile(name: string, size: number): string | null {
  if (!SCENE_EXT.includes(extOf(name))) {
    return "Unsupported format. A Sentinel-1 scene must be a GeoTIFF or TIFF.";
  }
  if (size > SCENE_LIMIT_BYTES) {
    return "This scene is larger than 1 GB.";
  }
  return null;
}
