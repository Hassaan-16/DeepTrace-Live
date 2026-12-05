import { existsSync, readFileSync } from "node:fs";
import { BAG_MEDIA, BOTTLE_MEDIA, DRIFT_DAYS, DRIFT_DIRECTION, DRIFT_START, GULF_MEDIA, POSTER_MEDIA, buildDriftField, periodEnd } from "./field.mjs";

const catalog = JSON.parse(readFileSync(new URL("../catalog/case.json", import.meta.url), "utf8"));
const errors = [];

function fail(message) {
  errors.push(message);
}

for (const file of [BOTTLE_MEDIA, BAG_MEDIA, POSTER_MEDIA, GULF_MEDIA]) {
  if (!existsSync(new URL(`../${file}`, import.meta.url))) fail(`missing media file ${file}`);
}

if (catalog.drift?.start !== DRIFT_START) fail(`drift start must be ${DRIFT_START}`);
if (catalog.drift?.direction !== DRIFT_DIRECTION) fail("drift direction must be forward");
if (catalog.drift?.durationDays !== DRIFT_DAYS) fail("drift duration must be 7 days");

const expectedEnd = periodEnd(DRIFT_START, DRIFT_DAYS);
if (catalog.drift?.periodLabel !== `${DRIFT_START} → ${expectedEnd}`) {
  fail(`period label must run from ${DRIFT_START} for 7 days`);
}

const rebuilt = buildDriftField({
  start: { lat: 36.72, lon: 134.85 },
  direction: DRIFT_DIRECTION,
  durationDays: DRIFT_DAYS,
  kind: "debris",
});
const stored = catalog.runs?.[0];
if (!stored || stored.id !== "run_01") fail("run_01 is missing");
if (stored && stored.frames?.length !== rebuilt.frames.length) {
  fail(`frame count ${stored?.frames?.length} does not match the stored field ${rebuilt.frames.length}`);
}
if (stored && catalog.drift?.frameCount !== stored.frames.length) fail("drift.frameCount does not match run_01 frames");
if (stored && JSON.stringify(stored.frames) !== JSON.stringify(rebuilt.frames)) {
  fail("run_01 frames differ from the stored 18 Mar 2026 field");
}

const bottle = catalog.videos?.find((video) => video.id === "vid_01");
if (!bottle || bottle.mediaPath !== "/samples/plastic-bottle.mp4") fail("bottle media path changed");
if (bottle && bottle.durationSec <= 0) fail("bottle duration missing");
const gulf = catalog.scenes?.find((scene) => scene.id === "scn_01");
if (!gulf || gulf.imagePath !== "/samples/gulf-oil.png") fail("Gulf image path changed");
if (gulf?.acquisitionTime !== "2026-03-18T14:20:00Z") fail("Gulf acquisition time changed");

if (errors.length) {
  for (const error of errors) console.error(error);
  process.exit(1);
}
console.log("catalog ok");
