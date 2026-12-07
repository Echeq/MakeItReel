// Four flat parallax bands, drawn back to front.
//
// Time sources in this module: `offsetX` (produced by cameraX(action, t), i.e.
// the beat-local `t`), `seed` and the tile index derived from `offsetX`. That
// is the whole input. No clock, no Math.random, no devicePixelRatio: a frame is
// a pure function of (action, t, seed). Tiles are stateless — nothing is cached
// between frames, so parallel workers cannot drift.
//
// Depth cues are scroll speed + value only (references/LOOK.md): each band
// multiplies the camera offset, every shape is a flat fill, never a gradient.

import type { Action } from "./manifest";
import type { Layout } from "./layout";
import { PALETTE } from "./layout";
import { STYLE, type Style } from "./style";

export type BandId = "sky" | "far" | "mid" | "ground";

/**
 * Back to front. `mult` scales the camera offset (depth illusion), `value` is
 * the mix toward paper used for that band's fill. The style pack owns both.
 */
export const BANDS: Style["bands"] = STYLE.bands;

/**
 * The parallax bands for `style`. The trailing parameter defaults to the
 * canonical `STYLE`, so omitted calls keep today's bands exactly; a pack can
 * pass its own style through the engine.
 */
export function styleBands(style: Style = STYLE): Style["bands"] {
  return style.bands;
}

/** Camera travel in px: the rig walks in place, the world moves. */
export function cameraX(action: Action, t: number): number {
  const s = t > 0 ? t : 0;
  switch (action) {
    case "walk":
      return 120 * s;
    case "run":
      return 320 * s;
    default:
      // A slow push even on held beats: a real camera move over the beat, not
      // per-frame noise, so two frames of one idle beat still differ.
      return 24 * s;
  }
}

// ---------------------------------------------------------------------------
// Seeded randomness
// ---------------------------------------------------------------------------

/** Mulberry32: tiny, fast, identical across JS engines (choice-cut prng). */
const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const parseHex = (c: string): [number, number, number] => {
  const raw = c.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`stickman-2d parallax: not a hex colour: ${c}`);
  }
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
};

const toHex = (v: number): string => Math.round(clamp01(v / 255) * 255).toString(16).padStart(2, "0");

/** Linear mix in sRGB between two hex colours; `t` is clamped to [0, 1]. */
export const mix = (a: string, b: string, t: number): string => {
  const u = clamp01(t);
  const ca = parseHex(a);
  const cb = parseHex(b);
  const ch = (i: number): string => toHex(ca[i] + (cb[i] - ca[i]) * u);
  return `#${ch(0)}${ch(1)}${ch(2)}`.toUpperCase();
};

// ---------------------------------------------------------------------------
// Tiling
// ---------------------------------------------------------------------------

/**
 * Seamless tiling: the period is exactly `width`, so the shape drawn at
 * `k * width - scroll` and the one at `(k + 1) * width - scroll` are the same
 * figure translated by one period. Each tile keeps its own mulberry32 stream
 * keyed on `k`, so a tile looks the same whenever it scrolls back in.
 */
const forTiles = (
  width: number,
  scroll: number,
  draw: (x0: number, index: number) => void,
): void => {
  const first = Math.floor(scroll / width) - 1;
  const last = first + 3; // viewport (one period) plus one period of slack per side
  for (let k = first; k <= last; k++) draw(k * width - scroll, k);
};

// ---------------------------------------------------------------------------
// Band painters
// ---------------------------------------------------------------------------

/** Band geometry is shared: every band hangs off this same contact line. */
interface BandFrame {
  ctx: CanvasRenderingContext2D;
  width: number;
  top: number;
  bottom: number;
  base: number;
  height: number;
  seed: number;
  scroll: number;
  /** mix(ground, paper, value) for this band's flat fill */
  value: number;
  /** the style's colour table, passed in by the caller */
  palette: Style["palette"];
}

const drawSky = (f: BandFrame): void => {
  f.ctx.fillStyle = f.palette.ground;
  f.ctx.fillRect(0, f.top, f.width, f.bottom - f.top);
};

/** Tallest allowed silhouette: hood to contact line, never over the safe top. */
const silhouetteMax = (f: BandFrame): number => (f.base - f.top) * 0.55;

const drawFar = (f: BandFrame): void => {
  const fill = mix(f.palette.ground, f.palette.paper, f.value);
  const maxH = silhouetteMax(f);
  const cells = 6;
  const cell = f.width / cells;
  f.ctx.fillStyle = fill;
  forTiles(f.width, f.scroll, (x0, k) => {
    const rnd = mulberry32(f.seed + k);
    for (let i = 0; i < cells; i++) {
      const bw = cell * (0.5 + 0.4 * rnd());
      const bh = maxH * (0.25 + 0.7 * rnd());
      // Inside the tile: x in [x0, x0 + width], so the tile edge is seamless.
      const bx = x0 + i * cell + (cell - bw) * 0.5;
      // Inside the safe band: base - maxH >= top (0.55 factor) and base <= bottom.
      f.ctx.fillRect(bx, f.base - bh, bw, bh);
    }
  });
};

const drawMid = (f: BandFrame): void => {
  const fill = mix(f.palette.ground, f.palette.paper, f.value);
  const maxH = silhouetteMax(f);
  const cells = 4; // a different internal rhythm than `far`, same tile period
  const cell = f.width / cells;
  const post = f.width * 0.012;
  f.ctx.fillStyle = fill;
  forTiles(f.width, f.scroll, (x0, k) => {
    const rnd = mulberry32(f.seed + 1009 + k);
    for (let i = 0; i < cells; i++) {
      const ph = maxH * (0.35 + 0.45 * rnd());
      const px = x0 + i * cell + cell * (0.15 + 0.5 * rnd());
      f.ctx.fillRect(px, f.base - ph, post, ph);
    }
    // One pipe rail per tile: full period wide, so the rail is continuous.
    f.ctx.fillRect(x0, f.base - maxH * 0.55, f.width, f.width * 0.008);
  });
};

const drawGround = (f: BandFrame): void => {
  // Baseline band: from the contact line down, never past the safe bottom.
  const bandH = Math.max(0, Math.min(f.height * 0.055, f.bottom - f.base));
  if (bandH <= 0) return;
  f.ctx.fillStyle = mix(f.palette.ground, f.palette.paper, f.value);
  f.ctx.fillRect(0, f.base, f.width, bandH);

  // Contact line: the one place the rig touches the world.
  f.ctx.fillStyle = mix(f.palette.ground, f.palette.paper, 0.2);
  f.ctx.fillRect(0, f.base, f.width, f.height * 0.006);

  // Dashes: 12 per period, so the pattern meets itself at the tile edge.
  const unit = f.width / 12;
  const dw = unit * 0.5;
  const dh = f.height * 0.012;
  const dy = f.base + bandH * 0.55;
  f.ctx.fillStyle = mix(f.palette.ground, f.palette.paper, 0.12);
  forTiles(f.width, f.scroll, (x0) => {
    for (let i = 0; i < 12; i++) {
      f.ctx.fillRect(x0 + i * unit, dy, dw, dh);
    }
  });
};

/**
 * Draw one horizontal strip. `offsetX` is the camera position from cameraX();
 * each band applies its own multiplier, so a stopped beat freezes the world.
 *
 * Every shape is clipped to [safe.top, safe.bottom]; the numeric bounds are
 * also argued per band above (silhouettes rise at most 0.55 of the hood height,
 * the ground band is capped by `safe.bottom - groundY`).
 */
export function drawBand(
  ctx: CanvasRenderingContext2D,
  band: BandId,
  offsetX: number,
  layout: Layout,
  seed: number,
  palette: Style["palette"] = PALETTE,
  bands: Style["bands"] = BANDS,
): void {
  const meta = bands.find((b) => b.id === band);
  if (!meta) throw new Error(`stickman-2d parallax: unknown band ${band}`);
  const width = layout.width;
  const top = layout.safe.top;
  const bottom = layout.safe.bottom;
  if (!(width > 0) || !(bottom > top)) {
    throw new Error("stickman-2d parallax: layout has no drawable safe area");
  }

  const frame: BandFrame = {
    ctx,
    width,
    top,
    bottom,
    base: layout.groundY,
    height: layout.height,
    seed,
    scroll: offsetX * meta.mult,
    value: meta.value,
    palette,
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, width, bottom - top);
  ctx.clip();

  switch (band) {
    case "sky":
      drawSky(frame);
      break;
    case "far":
      drawFar(frame);
      break;
    case "mid":
      drawMid(frame);
      break;
    case "ground":
      drawGround(frame);
      break;
  }

  ctx.restore();
}
