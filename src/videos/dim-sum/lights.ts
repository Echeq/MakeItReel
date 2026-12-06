// Light presets per time of day. The sun is CAMERA-RELATIVE and frozen per shot (world.ts update()):
// az = degrees from the shot camera's forward axis (0 = sun straight ahead = backlight, +90 = screen right,
// 180 = behind camera), el = elevation. lit/shade/lift are LINEAR RGB multipliers for shade.ts (may exceed 1).
// Field names follow lighting.md 9.1 exactly (the CHAR and POST agents read them); values are tuned on renders.
// dim-sum: ONE preset is actually used ("day") — the WARM RESTAURANT preset: amber key through the left window
// slit, deep warm shadow, lamp-pool bounce (the bloom + glow cards carry the practicals; this preset carries the
// two-tone albedo balance so the painted walls/table stay saturated and the white heads never clip).
type C3 = [number, number, number];
export type LightPreset = {
  az: number; el: number;
  lit: C3; shade: C3; lift: C3; lambert: number; sideK: number; term: number;      // world two-tone (shade.ts)
  charTint: C3; charShade: number; charGrad: number; bodyGrad: number; sideTint: C3; // character cards (cast.ts)
  blob: C3; actorShadow: boolean;                                                    // contact blobs / card shadows
  top: string; hor: string; skyCurve: C3; fog: string; fogNear: number; fogFar: number; sunDisc: string; // depth.md 6.5
  sunCol: string; sunI: number; sky: string; ground: string; hemiI: number;         // three lights (unpatched mats only)
  bias: number; normalBias: number;
};
export const LIGHTS: Record<"day" | "golden" | "blackout", LightPreset> = {
  day: {
    // dim-sum: warm restaurant day (sun direction fixed in world.ts: through the left-wall window slit; az/el unused).
    // Amber key, warm brown shadow, a little lift so the lacquer/terracotta keep their hue under the grade.
    az: 75, el: 48,
    lit: [1.46, 1.18, 0.86], shade: [0.32, 0.24, 0.23], lift: [0.10, 0.065, 0.05], lambert: 0.30, sideK: 0.9, term: 0.24,
    charTint: [1.0, 0.95, 0.86], charShade: 0.84, charGrad: 0.08, bodyGrad: 0.22, sideTint: [0.95, 0.87, 0.82],
    blob: [0.6, 0.5, 0.46], actorShadow: false,
    top: "#3e7fd2", hor: "#b8d0ec", skyCurve: [0.0, 0.5, 0.6], fog: "#3a2418", fogNear: 400, fogFar: 800, sunDisc: "#000000",
    sunCol: "#ffcf96", sunI: 2.7, sky: "#ffdca8", ground: "#6a4028", hemiI: 0.80,
    bias: -0.00025, normalBias: 0.015,
  },
  golden: {
    // unused in this short (kept so GRADES/LIGHTS stay symmetric with the pack contract)
    az: 6, el: 7,
    lit: [1.5, 0.68, 0.24], shade: [0.15, 0.15, 0.3], lift: [0.04, 0.06, 0.17], lambert: 0.35, sideK: 0.82, term: 0.07,
    charTint: [1.0, 0.78, 0.56], charShade: 0.88, charGrad: 0.1, bodyGrad: 0.25, sideTint: [0.85, 0.8, 0.95],
    blob: [0.75, 0.74, 0.9], actorShadow: true,
    top: "#6a4f8c", hor: "#ffd08a", skyCurve: [0.05, 0.6, 1.0], fog: "#efb489", fogNear: 50, fogFar: 380, sunDisc: "#ffcf9e",
    sunCol: "#ffab5e", sunI: 5.5, sky: "#d8b0b8", ground: "#8a6a60", hemiI: 0.5,
    bias: -0.0006, normalBias: 0.03,
  },
  blackout: {
    // unused in this short (day short: the interruption at the snap is a hard cut + flash, not a blackout)
    az: 75, el: 48,
    lit: [0.34, 0.35, 0.42], shade: [0.05, 0.055, 0.075], lift: [0.008, 0.008, 0.012], lambert: 0.35, sideK: 0.84, term: 0.2,
    charTint: [0.8, 0.82, 0.92], charShade: 0.86, charGrad: 0.07, bodyGrad: 0.2, sideTint: [0.82, 0.82, 0.9],
    blob: [0.3, 0.3, 0.36], actorShadow: false,
    top: "#0a0e18", hor: "#141a26", skyCurve: [0.0, 0.5, 0.6], fog: "#0d1119", fogNear: 400, fogFar: 800, sunDisc: "#000000",
    sunCol: "#40506a", sunI: 0.12, sky: "#1c2230", ground: "#0c0e14", hemiI: 0.14,
    bias: -0.00025, normalBias: 0.015,
  },
};

/** world-only look per light (sky stops by elevation in degrees, river colours, cloud palette). All colours are
 *  ON-SCREEN targets under the current PBR-Neutral tone map; world.ts pre-inverts the tone map (shade.ts untone).
 *  The stairwell is an enclosed interior: LOOK is carried for the pack contract but not consumed by world.ts. */
export type WorldLook = {
  sky: { c: string[]; e: number[] };                         // 5 stops: c[i] at elevation e[i] (deg), smoothstep between
  water: { near: string; mid: string; far: string; crest: string; trough: string; glint: string; shade: C3 };
  bounce: C3;                                                 // shade.ts uBounce: albedo x bounce on shaded faces turned to the lens
  sat: number;                                                // shade.ts uSat: world albedo saturation (1 = as painted)
  cloud: { lit: string; mid: string; shade: string };
};
export const LOOK: Record<"day" | "golden", WorldLook> = {
  day: {
    sky: { c: ["#b8d0ec", "#9cbfea", "#6a9fe0", "#4f8cdb", "#3373cc"], e: [0, 3, 8, 16, 40] },
    water: { near: "#22a7b6", mid: "#167fb2", far: "#1a5596", crest: "#7ddfe8", trough: "#0e4a80", glint: "#ffffff", shade: [0.5, 0.56, 0.72] },
    cloud: { lit: "#fbf8f1", mid: "#e1e5f3", shade: "#c3cbe9" },
    bounce: [0, 0, 0],
    sat: 1.08,
  },
  golden: {
    sky: { c: ["#ffc47c", "#f7ae78", "#e8967c", "#c4848e", "#8a6f8a"], e: [0, 4, 10, 20, 40] },
    water: { near: "#1e3a6e", mid: "#355f96", far: "#d4a48e", crest: "#d9a088", trough: "#16294f", glint: "#ffe2b0", shade: [0.42, 0.46, 0.72] },
    cloud: { lit: "#ffd2a8", mid: "#f2a08f", shade: "#a98fc4" },
    bounce: [0.04, 0.02, 0.0],
    sat: 1.1,
  },
};
