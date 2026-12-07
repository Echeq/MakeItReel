// The cartoon world: a cheerful daytime street, painted behind the figure.
//
// Reference: the "doors" style still (third-party research, not shipped with this repo) — a pale
// blue sky with a soft sun, a drifting cloud, a row of saturated houses in
// front of green hills, and a grey road with yellow dashes.
//
// QA contract (qa.py check 9): every drawn pixel must sit inside the design
// band y 220..1500, and "ink" is any pixel farther than 12 (per channel) from
// the style ground. The cartoon style therefore sets `ground` to the sky's top
// colour #A8DCF2 — so the gradient's first row IS the page and the cut at
// y 220 is invisible — draws only from y 220 to y 1500, and leaves the bottom
// 420 px (y 1500..1920) at the ground colour: Instagram's UI covers it and a
// pixel down there could never fail the gate.
//
// Time sources: `t` (seconds; the caller passes the global clock so the sun
// and cloud do not jump on a beat cut) and `offsetX` (cameraX, already scaled
// by the caller). No clock, no Math.random: a frame is a pure function of its
// inputs, and every house column draws from mulberry32(seed + column), so a
// column keeps its height whenever it scrolls back in.

import type { Layout } from "./layout";
import { mix } from "./parallax";

const TAU = Math.PI * 2;

/** Road / house foot line: the horizon sits at 56 % of the output height. */
const ROAD_TOP = 0.56;

const SKY_TOP = "#A8DCF2"; // == the style ground, so the y 220 cut is invisible
const SKY_LOW = "#DFF3FA";
const SUN_DISC = "#F7E9A8";
const SUN_RIM = "#EFD88C";
const SUN_RAY = "#FBF4D2";
const CLOUD_BODY = "#FFFFFF";
const CLOUD_BELLY = "#D8DDE3";
const HILL = "#7CC576";
const ROAD = "#9E9EA6";
const ROAD_KERB = "#8B8B94";
const DASH = "#E8C547";
const INK = "#141414";

/** The five-column house cycle from the reference (the fifth is a repeat). */
const HOUSE_COLOURS = ["#E8654F", "#F2B134", "#4FBFA8", "#9B72CF", "#E8654F"] as const;

/** Stable seeds: the column height and the hill ridge never drift. */
const HOUSE_SEED = 0x5eed1;
const HILL_SEED = 0x5eed2;

// ---------------------------------------------------------------------------
// Seeded randomness and tiling
// ---------------------------------------------------------------------------

/** Mulberry32: tiny, fast, identical across JS engines (same as parallax). */
const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * Seamless tiling: the period is exactly the frame width, so the tile at
 * `k * width - scroll` and the one at `(k + 1) * width - scroll` are the same
 * figure translated by one period.
 */
const forTiles = (
  width: number,
  scroll: number,
  draw: (x0: number, index: number) => void,
): void => {
  const first = Math.floor(scroll / width) - 1;
  const last = first + 3; // viewport plus one period of slack per side
  for (let k = first; k <= last; k++) draw(k * width - scroll, k);
};

/** Rounded-rectangle path; the caller owns beginPath(). */
const roundRectPath = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void => {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
};

// ---------------------------------------------------------------------------
// Sky and sun
// ---------------------------------------------------------------------------

/**
 * Vertical sky wash from #A8DCF2 at y 220 to #DFF3FA at the horizon. The first
 * stop is the ground colour, so the gradient starts exactly where the page
 * does; the strip above is the page itself.
 */
export function drawSky(ctx: CanvasRenderingContext2D, layout: Layout, _t: number): void {
  const top = layout.safe.top;
  const bottom = ROAD_TOP * layout.height;
  if (!(bottom > top)) return;
  const wash = ctx.createLinearGradient(0, top, 0, bottom);
  wash.addColorStop(0, SKY_TOP);
  wash.addColorStop(1, SKY_LOW);
  ctx.fillStyle = wash;
  ctx.fillRect(0, top, layout.width, bottom - top);
}

/**
 * Pale sun at (0.22w, 0.16h): a soft radial glow, 12 triangular rays and a
 * cream disc. Ray length breathes 5 % on a 6 s sine. The disc sits above the
 * safe top at design scale, so the caller's clip to y 220 crops it exactly the
 * way the reference frame is cropped.
 */
export function drawSun(ctx: CanvasRenderingContext2D, layout: Layout, t: number): void {
  const s = layout.scale;
  const cx = 0.22 * layout.width;
  const cy = 0.16 * layout.height;
  const r = 96 * s;
  const wobble = 1 + 0.05 * Math.sin((TAU * t) / 6);

  ctx.save();

  // The glow, the rays and the disc are clipped 2 px below the safe top: at the
  // bare y 220 edge the antialiased rim of the glow leaks a 2x2 px smear to
  // y 218 and trips QA check 9. The inset absorbs it; the bottom stays at
  // safe.bottom.
  const clipTop = layout.safe.top + 2;
  ctx.beginPath();
  ctx.rect(0, clipTop, layout.width, layout.safe.bottom - clipTop);
  ctx.clip();

  // Soft glow: white at the disc, gone by 3.4 r. One gradient, no blur.
  const glow = ctx.createRadialGradient(cx, cy, r * 0.45, cx, cy, r * 3.4);
  glow.addColorStop(0, "rgba(255,255,255,0.85)");
  glow.addColorStop(0.45, "rgba(255,255,255,0.35)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 3.4, 0, TAU);
  ctx.fill();

  // 12 rays, evenly spaced, with one thin wedge each.
  const inner = r * 1.2;
  const outer = r * 2.15 * wobble;
  const half = 0.1;
  ctx.fillStyle = SUN_RAY;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2 + 0.13;
    ctx.beginPath();
    ctx.moveTo(cx + inner * Math.cos(a - half), cy + inner * Math.sin(a - half));
    ctx.lineTo(cx + outer * Math.cos(a), cy + outer * Math.sin(a));
    ctx.lineTo(cx + inner * Math.cos(a + half), cy + inner * Math.sin(a + half));
    ctx.closePath();
    ctx.fill();
  }

  // Disc and its cream rim.
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fillStyle = SUN_DISC;
  ctx.fill();
  ctx.lineWidth = 5 * s;
  ctx.strokeStyle = SUN_RIM;
  ctx.stroke();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Cloud
// ---------------------------------------------------------------------------

/**
 * One white cloud with a #D8DDE3 belly, drifting 8 design px per second and
 * wrapping one cloud width past the frame on either side, so it re-enters
 * cleanly instead of popping.
 */
export function drawCloud(ctx: CanvasRenderingContext2D, layout: Layout, t: number): void {
  const s = layout.scale;
  const cw = 300 * s;
  const ch = 92 * s;
  const period = layout.width + cw;
  const travel = ((0.6 * layout.width + 8 * s * t) % period + period) % period;
  const x = travel - cw;
  const y = 0.26 * layout.height;

  const puff = (px: number, py: number, pr: number): void => {
    ctx.moveTo(px + pr, py);
    ctx.arc(px, py, pr, 0, TAU);
  };

  ctx.save();
  // Silhouette: three puffs over a rounded base, one path, nonzero fill.
  ctx.beginPath();
  puff(x + 0.31 * cw, y + 0.56 * ch, 0.32 * ch);
  puff(x + 0.55 * cw, y + 0.42 * ch, 0.4 * ch);
  puff(x + 0.76 * cw, y + 0.58 * ch, 0.29 * ch);
  roundRectPath(ctx, x + 0.08 * cw, y + 0.55 * ch, 0.84 * cw, 0.45 * ch, 0.2 * ch);
  ctx.fillStyle = CLOUD_BODY;
  ctx.fill();

  // Belly: the lower band of the same silhouette, clipped so the puffs keep
  // their round tops white.
  ctx.beginPath();
  puff(x + 0.31 * cw, y + 0.56 * ch, 0.32 * ch);
  puff(x + 0.55 * cw, y + 0.42 * ch, 0.4 * ch);
  puff(x + 0.76 * cw, y + 0.58 * ch, 0.29 * ch);
  roundRectPath(ctx, x + 0.08 * cw, y + 0.55 * ch, 0.84 * cw, 0.45 * ch, 0.2 * ch);
  ctx.clip();
  ctx.fillStyle = CLOUD_BELLY;
  ctx.fillRect(x, y + 0.68 * ch, cw, 0.32 * ch);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Houses and hills
// ---------------------------------------------------------------------------

/** Green hill band: three rounded humps per tile, ink-edged at 6 px. */
const drawHills = (
  ctx: CanvasRenderingContext2D,
  scroll: number,
  layout: Layout,
): void => {
  const s = layout.scale;
  const base = ROAD_TOP * layout.height;
  const period = layout.width;
  const humps = 3;
  const humpW = period / humps;

  ctx.lineJoin = "round";
  forTiles(period, scroll, (x0, k) => {
    const rnd = mulberry32(HILL_SEED + k);
    ctx.beginPath();
    ctx.moveTo(x0, base);
    for (let i = 0; i < humps; i++) {
      const rise = (0.22 + 0.05 * rnd()) * layout.height;
      // A quadratic's apex is halfway to its control point, so the control
      // sits twice the wanted rise above the base.
      ctx.quadraticCurveTo(
        x0 + (i + 0.5) * humpW,
        base - 2 * rise,
        x0 + (i + 1) * humpW,
        base,
      );
    }
    ctx.closePath();
    ctx.fillStyle = HILL;
    ctx.fill();
    ctx.lineWidth = 6 * s;
    ctx.strokeStyle = INK;
    ctx.stroke();
  });
};

/** One 4-pane window: white glass, ink frame, one cross mullion. */
const drawWindow = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  s: number,
): void => {
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 6 * s;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h / 2);
  ctx.lineTo(x + w, y + h / 2);
  ctx.lineWidth = 3.5 * s;
  ctx.stroke();
};

/** One house: body, roof, two windows, a door with a step block. */
const drawHouse = (
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  x: number,
  base: number,
  column: number,
): void => {
  const s = layout.scale;
  const rnd = mulberry32(HOUSE_SEED + column);
  const bodyW = 232 * s;
  const bodyH = (270 + 110 * rnd()) * s;
  const roofH = bodyH * (0.34 + 0.12 * rnd());
  const topY = base - bodyH;
  const apexY = topY - roofH;
  const index = ((column % HOUSE_COLOURS.length) + HOUSE_COLOURS.length) % HOUSE_COLOURS.length;
  const body = HOUSE_COLOURS[index];
  const ink = 6 * s;

  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Body.
  ctx.beginPath();
  ctx.rect(x, topY, bodyW, bodyH);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = ink;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Roof: darker shade of the body, overhanging the walls a little.
  const over = 10 * s;
  ctx.beginPath();
  ctx.moveTo(x - over, topY);
  ctx.lineTo(x + bodyW + over, topY);
  ctx.lineTo(x + bodyW * 0.5, apexY);
  ctx.closePath();
  ctx.fillStyle = mix(body, INK, 0.28);
  ctx.fill();
  ctx.lineWidth = ink;
  ctx.stroke();

  // Two windows on the upper wall.
  const winW = 0.22 * bodyW;
  const winH = 0.15 * bodyH;
  const winY = topY + 0.16 * bodyH;
  drawWindow(ctx, x + 0.14 * bodyW, winY, winW, winH, s);
  drawWindow(ctx, x + 0.64 * bodyW, winY, winW, winH, s);

  // Door: dark on the red house (like the reference), accent elsewhere.
  const doorW = 0.23 * bodyW;
  const doorH = 0.3 * bodyH;
  const doorX = x + (bodyW - doorW) / 2;
  const doorY = base - doorH;
  ctx.beginPath();
  ctx.rect(doorX, doorY, doorW, doorH);
  ctx.fillStyle = index === 0 || index === 4 ? "#3B2F2A" : "#E8654F";
  ctx.fill();
  ctx.lineWidth = ink;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(doorX + doorW - 0.03 * bodyW, doorY + doorH * 0.52, 0.014 * bodyW, 0, TAU);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 2 * s;
  ctx.stroke();

  // Step block: one pale slab in front of the door foot.
  const stepW = doorW + 18 * s;
  const stepH = 11 * s;
  ctx.beginPath();
  roundRectPath(ctx, x + (bodyW - stepW) / 2, base - stepH, stepW, stepH, 3 * s);
  ctx.fillStyle = "#EDEDEF";
  ctx.fill();
  ctx.lineWidth = 3 * s;
  ctx.strokeStyle = INK;
  ctx.stroke();
};

/**
 * A row of five houses per frame width, scrolling at 0.6x the camera and
 * tiled with a period of exactly one width. Heights come from
 * mulberry32(HOUSE_SEED + column), so the same column keeps its height forever.
 */
export function drawHouses(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  layout: Layout,
  _t: number,
): void {
  const s = layout.scale;
  const base = ROAD_TOP * layout.height;
  const period = layout.width;
  const cols = 5;
  const cell = period / cols;
  const bodyW = 232 * s;
  const scroll = offsetX * 0.6;

  drawHills(ctx, scroll * 0.35, layout);

  forTiles(period, scroll, (x0, k) => {
    for (let i = 0; i < cols; i++) {
      const column = k * cols + i;
      const x = x0 + i * cell + (cell - bodyW) / 2;
      drawHouse(ctx, layout, x, base, column);
    }
  });
}

// ---------------------------------------------------------------------------
// Road
// ---------------------------------------------------------------------------

/**
 * Grey road from the horizon (0.56 h) down to the safe bottom (y 1500), with a
 * darker kerb line and yellow dashes scrolling at 1.4x the camera. Nothing is
 * drawn below 1500: the strip is the page, and Instagram's UI covers it.
 */
export function drawRoad(ctx: CanvasRenderingContext2D, offsetX: number, layout: Layout): void {
  const s = layout.scale;
  const top = ROAD_TOP * layout.height;
  const bottom = layout.safe.bottom;
  if (!(bottom > top)) return;

  ctx.fillStyle = ROAD;
  ctx.fillRect(0, top, layout.width, bottom - top);

  ctx.fillStyle = ROAD_KERB;
  ctx.fillRect(0, top, layout.width, 6 * s);

  // Four dashes per width keeps the pattern seamless at the tile edge.
  const period = layout.width;
  const unit = period / 4;
  const dashW = 0.11 * layout.width;
  const dashH = 0.016 * layout.height;
  const dashY = 0.755 * layout.height;
  const scroll = offsetX * 1.4;
  ctx.fillStyle = DASH;
  forTiles(period, scroll, (x0) => {
    for (let i = 0; i < 4; i++) ctx.fillRect(x0 + i * unit, dashY, dashW, dashH);
  });
}
