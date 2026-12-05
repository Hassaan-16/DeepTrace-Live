import type { AdvancedParams, FieldError } from "./types";

export interface AdvancedSpec {
  key: keyof AdvancedParams;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  /** Debris-only control. Oil releases over the slick outline. */
  debrisOnly?: boolean;
  help: string;
}

export const ADVANCED_SPEC: AdvancedSpec[] = [
  {
    key: "particles",
    label: "Particles",
    unit: "",
    min: 100,
    max: 20000,
    step: 100,
    help: "How many particles are released. More particles make a smoother probability field and a longer run.",
  },
  {
    key: "releaseRadiusM",
    label: "Release radius",
    unit: "m",
    min: 0,
    max: 5000,
    step: 10,
    debrisOnly: true,
    help: "Debris only. Particles start inside this radius around the sighting. Oil is released over the slick outline.",
  },
  {
    key: "timeStepMin",
    label: "Time step",
    unit: "min",
    min: 1,
    max: 60,
    step: 1,
    help: "How often the model moves the particles.",
  },
  {
    key: "horizontalDiffusivity",
    label: "Horizontal diffusivity",
    unit: "m²/s",
    min: 0,
    max: 100,
    step: 0.1,
    help: "Random horizontal spreading added to the currents.",
  },
  {
    key: "windDriftFactor",
    label: "Wind drift factor",
    unit: "%",
    min: 0,
    max: 5,
    step: 0.1,
    help: "Percent of the wind speed added at the surface. Permitted range is 0 to 5. Debris uses wind only if a particle is at the surface.",
  },
  {
    key: "verticalMixing",
    label: "Vertical mixing",
    unit: "m²/s",
    min: 0,
    max: 1,
    step: 0.01,
    help: "Vertical exchange used by the oil model. Debris settling comes from the material, not from this value.",
  },
  {
    key: "outputIntervalMin",
    label: "Output interval",
    unit: "min",
    min: 15,
    max: 360,
    step: 15,
    help: "How often a probability layer is saved. The demo map plays daily frames of that layer.",
  },
];

export function defaultAdvanced(kind: "debris" | "oil"): AdvancedParams {
  return {
    particles: kind === "oil" ? 5000 : 1000,
    releaseRadiusM: 200,
    timeStepMin: 15,
    horizontalDiffusivity: 1,
    windDriftFactor: kind === "oil" ? 0.03 : 0,
    verticalMixing: kind === "oil" ? 0.1 : 0,
    outputIntervalMin: 60,
  };
}

export function validateAdvanced(
  params: AdvancedParams,
  kind: "debris" | "oil",
): FieldError[] {
  const errors: FieldError[] = [];
  for (const spec of ADVANCED_SPEC) {
    if (spec.debrisOnly && kind === "oil") continue;
    const raw = params[spec.key];
    const value = spec.key === "windDriftFactor" ? raw * 100 : raw;
    if (!Number.isFinite(value)) {
      errors.push({ field: spec.key, message: `Enter a number for ${spec.label}.` });
      continue;
    }
    if (value < spec.min || value > spec.max) {
      errors.push({
        field: spec.key,
        message: `${spec.label} must be between ${spec.min} and ${spec.max}${spec.unit ? " " + spec.unit : ""}.`,
      });
    }
  }
  return errors;
}
