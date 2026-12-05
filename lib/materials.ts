import type { Material, Track } from "./types";

/**
 * TrashCan class → material. Matches the design table.
 * Biological classes and rov start unmapped; the analyst can override onto a
 * debris material when the model misclassified trash as animal / ROV.
 */
const CLASS_TO_MATERIAL: Record<string, Material | null> = {
  bag: "plastic",
  bottle: "plastic",
  container: "plastic",
  cup: "plastic",
  "snack wrapper": "plastic",
  tarp: "plastic",
  can: "metal",
  wreckage: "metal",
  clothing: "fabric",
  net: "rope_and_fishing_gear",
  rope: "rope_and_fishing_gear",
  branch: "generic",
  pipe: "generic",
  unknown: "generic",
  "unknown instance": "generic",
  crab: null,
  eel: null,
  fish: null,
  shells: null,
  starfish: null,
  "other animal": null,
  plant: null,
  rov: null,
  trash_bag: "plastic",
  trash_bottle: "plastic",
  trash_container: "plastic",
  trash_cup: "plastic",
  trash_snack_wrapper: "plastic",
  trash_tarp: "plastic",
  trash_can: "metal",
  trash_wreckage: "metal",
  trash_clothing: "fabric",
  trash_net: "rope_and_fishing_gear",
  trash_rope: "rope_and_fishing_gear",
  trash_branch: "generic",
  trash_pipe: "generic",
  trash_unknown_instance: "generic",
  animal_crab: null,
  animal_eel: null,
  animal_fish: null,
  animal_shells: null,
  animal_starfish: null,
  animal_etc: null,
};

export const MATERIALS: Material[] = [
  "plastic",
  "metal",
  "fabric",
  "rope_and_fishing_gear",
  "generic",
];

export const MATERIAL_LABEL: Record<Material, string> = {
  plastic: "Plastic",
  metal: "Metal",
  fabric: "Fabric",
  rope_and_fishing_gear: "Rope and fishing gear",
  generic: "Generic",
};

export const SWATCH: Record<Material | "biological" | "rov" | "oil", string> = {
  plastic: "#e07a3d",
  metal: "#2f9e8f",
  fabric: "#c4a574",
  rope_and_fishing_gear: "#e6c15a",
  generic: "#8d99a6",
  biological: "#6ea86a",
  rov: "#7f93a3",
  oil: "#8b7ec8",
};

/** How the material behaves in a debris drift run. Sample text, not a tuned coefficient. */
export const MATERIAL_BEHAVIOUR: Record<Material, string> = {
  plastic: "Wide range, from slowly rising to slowly sinking. The field spreads because plastic items differ.",
  metal: "Sinking.",
  fabric: "Slowly sinking.",
  rope_and_fishing_gear: "Slowly sinking to near neutral.",
  generic: "Widest range, because the material is unknown.",
};

export function materialForClass(className: string): Material | null | undefined {
  const key = className.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CLASS_TO_MATERIAL, key)) {
    return CLASS_TO_MATERIAL[key];
  }
  return undefined;
}

export function blockReason(className: string): string {
  if (className.trim().toLowerCase() === "rov") {
    return "The model labelled this as ROV, so it has no drift material yet. If that is wrong, use Override material to assign plastic, metal, fabric, rope and fishing gear, or generic — then drift and save unlock.";
  }
  return `The model labelled this as ${className} (biological), so it has no drift material yet. If that is wrong, use Override material to assign a debris material — then drift and save unlock.`;
}

export function trackColor(track: Pick<Track, "className" | "material">): string {
  if (track.material) return SWATCH[track.material];
  if (track.className.trim().toLowerCase() === "rov") return SWATCH.rov;
  return SWATCH.biological;
}

export function materialLabel(material: Material | null, mapped: boolean): string {
  if (!mapped || !material) return "Not mapped";
  return MATERIAL_LABEL[material];
}
