// The style loader: one pack `style.json` in, one canonical `Style` out.
//
// A style pack owns exactly one file — its `style.json`. There is no
// `templates/` copy to keep in step. This module is the runtime counterpart of
// the generated `lib/style.ts` this merge replaces: it normalizes the pack's
// JSON onto the canonical default style so the shared `CanvasStage` can paint
// every pack without importing a per-pack `lib/style.ts`.
//
// Merge rules (they mirror the canonical stickman-2d/templates/lib/style.ts):
//   * `palette` and `figure` are merged key-by-key onto the defaults, so a pack
//     may override one tone or one limb without restating the rest;
//   * `bands` is replaced wholesale when present (the generated file always
//     carries all four, ordered sky → far → mid → ground);
//   * `props` is replaced when present;
//   * `renderer` defaults to "flat" when absent, exactly as the generated
//     style.ts this merge replaces did.
//
// `stickman-2d` is the canonical pack and owns no `style.json` — the default
// style recorded in the canonical `lib/style.ts` is its style. `loadStyle`
// returns that default for it, byte-for-byte.

import {
  STYLE as DEFAULT_STYLE,
  type Style,
} from "../../../.opencode/skills/stickman-2d/templates/lib/style";
import minimalisticGraphicsStyle from "../../../.opencode/skills/minimalistic-graphics/style.json";
import lowPolyStyle from "../../../.opencode/skills/low-poly/style.json";
import minecraftStyle from "../../../.opencode/skills/minecraft/style.json";
import zachDFilmsStyle from "../../../.opencode/skills/zach-d-films/style.json";
import graphStyle from "../../../.opencode/skills/graph/style.json";
import mapRouteStyle from "../../../.opencode/skills/map-route/style.json";
import kurzgesagtStyle from "../../../.opencode/skills/kurzgesagt/style.json";
import breakdownStyle from "../../../.opencode/skills/breakdown/style.json";
import danKoeStyle from "../../../.opencode/skills/dan-koe/style.json";

/** The pack whose canonical `lib/style.ts` is the default, with no JSON. */
export const DEFAULT_PACK = "stickman-2d";

const PALETTE_KEYS = ["ground", "paper", "accent", "far", "mid", "ink"] as const;
const FIGURE_KEYS = [
  "headRadius",
  "neck",
  "shoulder",
  "pelvis",
  "shoulderHalfWidth",
  "upperArm",
  "lowerArm",
  "upperLeg",
  "lowerLeg",
] as const;
const BAND_IDS = ["sky", "far", "mid", "ground"] as const;
const RENDERERS = [
  "flat",
  "facets",
  "voxel",
  "cartoon",
  "perspective",
  "plot",
  "map",
  "diagram",
  "callout",
  "ink",
] as const;

type Dict = Record<string, unknown>;

const isDict = (value: unknown): value is Dict =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The pack name for an error message: `style.json` carries it as `name`. */
const packNameOf = (raw: unknown): string =>
  isDict(raw) && typeof raw.name === "string" ? raw.name : DEFAULT_PACK;

/**
 * Normalize a pack's parsed `style.json` onto the canonical default style.
 *
 * Missing palette/figure keys inherit the default; bands and props are replaced
 * when present. A malformed or missing required value throws with the pack name,
 * so a bad JSON fails at import instead of painting a half-styled frame.
 */
export function normalizeStyle(raw: unknown): Style {
  const pack = packNameOf(raw);
  const fail: (message: string) => never = (message) => {
    throw new Error(`style.json for pack "${pack}": ${message}`);
  };

  if (raw !== undefined && !isDict(raw)) fail("must be a JSON object");
  const data: Dict = isDict(raw) ? raw : {};

  // renderer: absent means "flat" (not the canonical "cartoon"); see
  // DEFAULT_RENDERER in the generated style.ts this merge replaces.
  let renderer: Style["renderer"] = "flat";
  if (data.renderer !== undefined) {
    const value = data.renderer;
    if (typeof value !== "string" || !(RENDERERS as readonly string[]).includes(value)) {
      fail(`renderer must be one of ${RENDERERS.join(", ")}, got ${JSON.stringify(value)}`);
    }
    renderer = value as Style["renderer"];
  }

  const palette: Style["palette"] = { ...DEFAULT_STYLE.palette };
  const paletteRaw = data.palette;
  if (paletteRaw !== undefined) {
    if (!isDict(paletteRaw)) fail("palette must be an object");
    const paletteIn: Dict = paletteRaw;
    for (const key of PALETTE_KEYS) {
      const value = paletteIn[key];
      if (value === undefined) continue;
      if (typeof value !== "string" || value.length === 0) {
        fail(`palette.${key} must be a non-empty string`);
      }
      palette[key] = value;
    }
  }
  for (const key of PALETTE_KEYS) {
    if (typeof palette[key] !== "string") fail(`palette.${key} is missing`);
  }

  let bands: Style["bands"] = DEFAULT_STYLE.bands;
  const bandsRaw = data.bands;
  if (bandsRaw !== undefined) {
    if (!Array.isArray(bandsRaw)) fail("bands must be a list");
    const list: unknown[] = bandsRaw;
    if (list.length !== 4) {
      fail(`bands must contain exactly four entries, got ${list.length}`);
    }
    const byId = new Map<string, { mult: number; value: number }>();
    list.forEach((band: unknown, index: number) => {
      if (!isDict(band)) fail(`bands[${index}] must be an object`);
      const bandIn: Dict = band;
      const id = bandIn.id;
      if (typeof id !== "string" || !(BAND_IDS as readonly string[]).includes(id)) {
        fail(`bands[${index}].id must be one of ${BAND_IDS.join(", ")}, got ${JSON.stringify(id)}`);
      }
      if (byId.has(id)) fail(`bands contains id "${id}" more than once`);
      const mult = bandIn.mult;
      const value = bandIn.value;
      if (typeof mult !== "number" || !Number.isFinite(mult)) {
        fail(`bands[${index}].mult must be a finite number`);
      }
      if (typeof value !== "number" || !Number.isFinite(value)) {
        fail(`bands[${index}].value must be a finite number`);
      }
      byId.set(id, { mult, value });
    });
    for (const id of BAND_IDS) {
      if (!byId.has(id)) fail(`bands missing id "${id}"`);
    }
    bands = BAND_IDS.map((id) => {
      const band = byId.get(id);
      if (band === undefined) fail(`bands missing id "${id}"`);
      return { id, mult: band.mult, value: band.value };
    });
  }

  const figure: Style["figure"] = { ...DEFAULT_STYLE.figure };
  const figureRaw = data.figure;
  if (figureRaw !== undefined) {
    if (!isDict(figureRaw)) fail("figure must be an object");
    const figureIn: Dict = figureRaw;
    for (const key of FIGURE_KEYS) {
      const value = figureIn[key];
      if (value === undefined) continue;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        fail(`figure.${key} must be a finite number`);
      }
      if (!(value > 0)) fail(`figure.${key} must be > 0`);
      figure[key] = value;
    }
  }
  for (const key of FIGURE_KEYS) {
    if (typeof figure[key] !== "number") fail(`figure.${key} is missing`);
  }

  let props: string[] = DEFAULT_STYLE.props;
  const propsRaw = data.props;
  if (propsRaw !== undefined) {
    if (!Array.isArray(propsRaw) || propsRaw.length === 0) {
      fail("props must be a non-empty list");
    }
    const list: unknown[] = propsRaw;
    const seen = new Set<string>();
    list.forEach((prop: unknown, index: number) => {
      if (typeof prop !== "string" || prop.trim().length === 0) {
        fail(`props[${index}] must be a non-empty string`);
      }
      if (seen.has(prop)) fail(`props contains duplicate "${prop}"`);
      seen.add(prop);
    });
    props = list as string[];
  }

  return { renderer, palette, bands, figure, props };
}

/** Statically imported pack styles. `stickman-2d` has none: it is the default. */
const STYLE_JSON: Record<string, unknown> = {
  "minimalistic-graphics": minimalisticGraphicsStyle,
  "low-poly": lowPolyStyle,
  minecraft: minecraftStyle,
  "zach-d-films": zachDFilmsStyle,
  graph: graphStyle,
  "map-route": mapRouteStyle,
  kurzgesagt: kurzgesagtStyle,
  breakdown: breakdownStyle,
  "dan-koe": danKoeStyle,
};

/** Load and normalize the style a pack owns, by pack id. */
export function loadStyle(pack: string): Style {
  if (pack === DEFAULT_PACK) return DEFAULT_STYLE;
  const raw = STYLE_JSON[pack];
  if (raw === undefined) {
    throw new Error(`loadStyle: no style.json registered for pack "${pack}"`);
  }
  return normalizeStyle(raw);
}
