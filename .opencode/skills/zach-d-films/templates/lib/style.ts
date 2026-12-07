// The style layer: every visual constant a pack is allowed to own.
//
// This file is the ONE file a pack may differ in. `scripts/sync_templates.py`
// copies the rest of templates/ verbatim and regenerates this file from the
// pack's style.json, so the engine is never forked: a pack changes the palette,
// the parallax band colours, the figure proportions or the prop vocabulary by
// editing style.json, and every shot follows. In a pack, edit style.json and
// re-sync — never this file. The canonical copy records the default style,
// which is now the cheerful cartoon look (see lib/world.ts).
//
// Time sources are unaffected: this module is pure data, read once at import.
// No clock, no Math.random, so frames stay a pure function of the manifest.
//
// The cartoon ground: the world is drawn on a pale-blue page. `ground` is set
// to the sky's top colour #A8DCF2, so the sky gradient starts exactly where the
// page ends (y 220) and the QA content gate reads a clean edge. Every painter
// stays inside y 220..1500, and the bottom 420 px (y 1500..1920) is left at the
// ground colour — Instagram's UI covers it, and nothing down there can leak ink
// past the gate.
//
// The cartoon figure's own palette is not here: it lives in lib/character.ts as
// CUTE_LOOK, and draw.ts reads it directly when `renderer === "cartoon"`. That
// keeps this file's generated form (palette/bands/figure/props) byte-identical
// to what style.json round-trips, while the figure's trim tones stay editable
// in one place.

// `renderer` selects the world painter: "flat" is the canonical four-band
// painter, "facets" replaces it with flat-shaded low-poly terrain, "voxel"
// with isometric blocks, "cartoon" with the cheerful street in lib/world.ts
// (sky, sun, cloud, houses, road) plus the dressed figure in lib/character.ts,
// "perspective" with a real pinhole camera in lib/perspective.ts (projected
// ground grid, lit boxes, a figure sized by its depth), "plot" with the
// graph pack's chart in lib/plot.ts (grid, axis, self-drawing line, count-up
// number) plus the same dressed figure as a small presenter, and "map" with the
// map pack's plate in lib/map.ts (street grid, self-drawing route, pin, ETA
// card) plus the dressed figure standing at the plate's edge, and "diagram" with
// the kurzgesagt pack's value bands, ring diagram and label pills in
// lib/diagram.ts plus a small dressed figure. The pose rig is identical in
// every mode.
export interface Style {
  renderer: "flat" | "facets" | "voxel" | "cartoon" | "perspective" | "plot" | "map" | "diagram" | "callout" | "ink";
  palette: { ground: string; paper: string; accent: string; far: string; mid: string; ink: string };
  bands: { id: "sky" | "far" | "mid" | "ground"; mult: number; value: number }[];
  figure: { headRadius: number; neck: number; shoulder: number; pelvis: number; shoulderHalfWidth: number; upperArm: number; lowerArm: number; upperLeg: number; lowerLeg: number };
  props: string[];
}

// Palette: `ground` is the page, `paper` the light, `accent` the one hot colour.
// `far` / `mid` / `ink` are the band and figure tones.
// Bands: back to front; `mult` scales the camera offset, `value` mixes toward
// paper. The cartoon painter owns its own sky/hill/road geometry and ignores
// these values, but the table stays populated so the generated file has the
// same shape in every style.
// Figure: fractions of the figure height, feet at y; segments are per limb part.
// Props: the vocabulary this pack draws; "none" is the absence of a prop.
export const STYLE: Style = {
  renderer: "perspective",
  palette: {
    ground: "#0B1017",
    paper: "#F5F7FA",
    accent: "#D7263D",
    far: "#1B3D5C",
    mid: "#3A7CA5",
    ink: "#0B1017",
  },
  bands: [
    { id: "sky", mult: 0.04, value: 0.18 },
    { id: "far", mult: 0.18, value: 0.12 },
    { id: "mid", mult: 0.45, value: 0.06 },
    { id: "ground", mult: 1.0, value: 0.0 },
  ],
  figure: {
    headRadius: 0.085,
    neck: 0.8,
    shoulder: 0.76,
    pelvis: 0.46,
    shoulderHalfWidth: 0.12,
    upperArm: 0.2,
    lowerArm: 0.21,
    upperLeg: 0.24,
    lowerLeg: 0.24,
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
