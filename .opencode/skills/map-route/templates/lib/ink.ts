// Hand-drawn ink layer for the stickman-2d renderer: a warm wash ground, a
// wobbly border and a self-drawing underline.
//
// Everything here is deterministic: no Math.random, no Date.now. Randomness
// comes from a local mulberry32(seed) so a still at frame N and the same frame
// inside a full render are pixel-identical.

import { PALETTE } from "./layout";
import type { Layout } from "./layout";

/* --------------------------------------------------------------- helpers -- */

/** Small, fast, seeded PRNG. Returns floats in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/** RGB triple, 0..255. */
type RGB = [number, number, number];

/**
 * Parse the palette's colour form (hex string, rgb()/rgba() string or a
 * numeric triple) into an RGB triple. Returns null when the value is unknown.
 */
function parseColor(color: unknown): RGB | null {
  if (Array.isArray(color) && color.length >= 3) {
    const r = Number(color[0]);
    const g = Number(color[1]);
    const b = Number(color[2]);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [r, g, b];
    }
    return null;
  }
  if (typeof color !== "string") return null;

  const value = color.trim();
  const hex = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(value);
  if (hex) {
    const digits = hex[1];
    const full = digits.length === 3 ? digits.replace(/./g, (d) => d + d) : digits;
    return [
      parseInt(full.slice(0, 2), 16),
      parseInt(full.slice(2, 4), 16),
      parseInt(full.slice(4, 6), 16),
    ];
  }

  const fn = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (fn) {
    const parts = fn[1]
      .split(/[,\s/]+/)
      .filter(Boolean)
      .map(Number);
    if (parts.length >= 3 && parts.every((n) => Number.isFinite(n))) {
      return [parts[0], parts[1], parts[2]];
    }
  }
  return null;
}

/** Palette colour -> CSS string, safe for any canvas paint slot. */
function paint(color: unknown): string {
  const rgb = parseColor(color);
  if (!rgb) return typeof color === "string" ? color : "#000000";
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

/**
 * Blend `from` toward `to` by `amount` (0 = from, 1 = to) and return a CSS
 * `rgb()` string. Used for the barely-there wash tints.
 */
function mix(from: unknown, to: unknown, amount: number): string {
  const k = clamp(amount, 0, 1);
  const a = parseColor(from);
  const b = parseColor(to);
  if (!a || !b) return paint(from);
  const channel = (i: 0 | 1 | 2): number => Math.round(a[i] + (b[i] - a[i]) * k);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

/** The design height every constant below is authored at. */
const DESIGN_HEIGHT = 1920;

/** Design-pixel -> output-pixel factor (1080x1920 output is exactly 1). */
function unit(layout: Layout): number {
  return layout.height / DESIGN_HEIGHT;
}

/**
 * Clip to [safe.top + 2, safe.bottom]. Leaves the context saved; the caller
 * must restore.
 */
function clipToSafe(ctx: CanvasRenderingContext2D, layout: Layout): void {
  const top = layout.safe.top + 2;
  const bottom = layout.safe.bottom;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, layout.width, Math.max(0, bottom - top));
  ctx.clip();
}

/* ------------------------------------------------------------------ wash -- */

/** Wash band edges, design pixels: [top of band 0, ..., bottom of band 2]. */
const WASH_EDGES = [300, 700, 1100, 1500] as const;

/** How far each band is tinted toward paper. */
const WASH_TINTS = [0.06, 0.1, 0.04] as const;

/**
 * Three soft horizontal wash bands plus five large translucent accent blobs
 * per band. The page looks hand-washed but is identical on every render.
 */
export function drawWash(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  seed: number,
  palette: typeof PALETTE,
): void {
  const s = unit(layout);
  clipToSafe(ctx, layout);

  const bands = WASH_EDGES.length - 1;
  for (let band = 0; band < bands; band++) {
    const top = WASH_EDGES[band] * s;
    const bottom = WASH_EDGES[band + 1] * s;
    const height = bottom - top;

    ctx.fillStyle = mix(palette.ground, palette.paper, WASH_TINTS[band]);
    ctx.fillRect(0, top, layout.width, height);

    // Five soft blobs per band so the flood reads as a wash, not a print.
    for (let i = 0; i < 5; i++) {
      const rnd = mulberry32(seed + i * 7 + band);
      const cx = (60 + rnd() * 960) * s;
      const cy = top + height * (0.15 + rnd() * 0.7);
      const radius = (120 + rnd() * 100) * s;
      const squash = 0.55 + rnd() * 0.35;

      ctx.globalAlpha = 0.04;
      ctx.fillStyle = paint(palette.accent);
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius, radius * squash, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  ctx.restore();
}

/* ----------------------------------------------------------------- frame -- */

/** Interior sample points generated per side of the border. */
const FRAME_SAMPLES = 12;

/**
 * Hand-drawn border inset 40 design px inside [safe.top + 4, safe.bottom - 4].
 * Each side is sampled 12 times and offset by ±3.5 design px; the whole path
 * also breathes on a slow 0.4 s sine by ±1 design px.
 */
export function drawInkFrame(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  t: number,
  seed: number,
  palette: typeof PALETTE,
): void {
  const s = unit(layout);
  clipToSafe(ctx, layout);

  const inset = 40 * s;
  const left = inset;
  const right = layout.width - inset;
  const top = layout.safe.top + 4 * s + inset;
  const bottom = layout.safe.bottom - 4 * s - inset;

  // Slow breathing of the whole path: sin(t / 0.4 s) * ±1 design px.
  const breath = Math.sin((t / 0.4) * Math.PI * 2) * s;

  const points: Array<{ x: number; y: number }> = [];
  let pointIndex = 0;

  const corner = (x: number, y: number): void => {
    points.push({ x, y });
  };

  // `nx`/`ny` is the outward normal of the side; wobble and breath ride it.
  const side = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    nx: number,
    ny: number,
  ): void => {
    for (let k = 1; k <= FRAME_SAMPLES; k++) {
      const f = k / (FRAME_SAMPLES + 1);
      const x = ax + (bx - ax) * f;
      const y = ay + (by - ay) * f;
      const rnd = mulberry32(seed + pointIndex);
      pointIndex += 1;
      const wobble = (rnd() - 0.5) * 3.5 * s + breath;
      points.push({ x: x + nx * wobble, y: y + ny * wobble });
    }
  };

  // Clockwise: top, right, bottom, left.
  corner(left, top);
  side(left, top, right, top, 0, 1);
  corner(right, top);
  side(right, top, right, bottom, 1, 0);
  corner(right, bottom);
  side(right, bottom, left, bottom, 0, 1);
  corner(left, bottom);
  side(left, bottom, left, top, 1, 0);

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();

  ctx.lineWidth = 6 * s;
  ctx.strokeStyle = paint(palette.paper);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------- underline -- */

/** Points used to wobble the underline. */
const UNDERLINE_SAMPLES = 24;

/**
 * A single accent stroke under the caption area at y = 1100 design px. It draws
 * itself left to right across one beat and stays well clear of the caption
 * band (1180..1420): its highest travel is ~1102 design px.
 */
export function drawInkUnderline(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  t: number,
  beatDur: number,
  seed: number,
  palette: typeof PALETTE,
): void {
  const s = unit(layout);
  clipToSafe(ctx, layout);

  const progress = clamp((t / Math.max(beatDur, 1e-6)) * 1.2, 0, 1);
  if (progress <= 0) {
    ctx.restore();
    return;
  }

  const startX = 140 * s;
  const endX = startX + (layout.width - 290 * s) * progress;
  const y = 1100 * s;
  // Hard ceiling so the stroke can never touch the caption band.
  const yLimit = 1180 * s - 4 * s;

  ctx.beginPath();
  for (let i = 0; i <= UNDERLINE_SAMPLES; i++) {
    const f = i / UNDERLINE_SAMPLES;
    const x = startX + (endX - startX) * f;
    const rnd = mulberry32(seed + i);
    const wobble = (rnd() - 0.5) * 4 * s; // ±2 design px
    const py = Math.min(y + wobble, yLimit);
    if (i === 0) ctx.moveTo(x, py);
    else ctx.lineTo(x, py);
  }

  ctx.lineWidth = 8 * s;
  ctx.strokeStyle = paint(palette.accent);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}
