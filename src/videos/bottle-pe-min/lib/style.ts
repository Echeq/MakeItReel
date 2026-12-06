// The style layer: every visual constant a pack is allowed to own.
//
// This file is the ONE file a pack may differ in. `scripts/sync_templates.py`
// copies the rest of templates/ verbatim and regenerates this file from the
// pack's style.json, so the engine is never forked: a pack changes the palette,
// the parallax band colours, the figure proportions or the prop vocabulary by
// editing style.json, and every shot follows. In a pack, edit style.json and
// re-sync — never this file. The canonical copy records the default style.
//
// Time sources are unaffected: this module is pure data, read once at import.
// No clock, no Math.random, so frames stay a pure function of the manifest.

export interface Style {
  palette: { ground: string; paper: string; accent: string; far: string; mid: string; ink: string };
  bands: { id: "sky" | "far" | "mid" | "ground"; mult: number; value: number }[];
  figure: { headRadius: number; neck: number; shoulder: number; pelvis: number; shoulderHalfWidth: number; upperArm: number; lowerArm: number; upperLeg: number; lowerLeg: number };
  props: string[];
}

// Palette: `ground` is the page, `paper` the light, `accent` the one hot colour.
// `far` / `mid` / `ink` are the band and figure tones.
// Bands: back to front; `mult` scales the camera offset, `value` mixes toward paper.
// Figure: fractions of the figure height, feet at y; segments are per limb part.
// Props: the vocabulary this pack draws; "none" is the absence of a prop.
export const STYLE: Style = {
  palette: {
    ground: "#101014",
    paper: "#F7F7F5",
    accent: "#2F6BFF",
    far: "#1A1A20",
    mid: "#141418",
    ink: "#101014",
  },
  bands: [
    { id: "sky", mult: 0.06, value: 0.18 },
    { id: "far", mult: 0.2, value: 0.12 },
    { id: "mid", mult: 0.45, value: 0.06 },
    { id: "ground", mult: 1.0, value: 0.0 },
  ],
  figure: {
    headRadius: 0.075,
    neck: 0.8,
    shoulder: 0.76,
    pelvis: 0.46,
    shoulderHalfWidth: 0.1,
    upperArm: 0.2,
    lowerArm: 0.2,
    upperLeg: 0.23,
    lowerLeg: 0.23,
  },
  props: [
    "none",
    "door",
    "fountain",
    "machine",
    "bus",
    "gate",
    "bench",
    "bottle",
    "label",
    "light",
  ],
};
