// Value-band background, ring diagram and label pills for the stickman-2d pack.
//
// Every painter is a pure function of its arguments: the same (t, seed) always
// paints the same frame, so look-check stills and the rendered video agree.
// All design coordinates are multiplied by `layout.scale` (height / 1920) so a
// taller output reproduces the 1080x1920 layout proportionally. No gradients:
// the look relies on three flat value bands.

import { PALETTE } from "./layout";
import type { Layout } from "./layout";

type Palette = typeof PALETTE;

/** One label pill; `at` is the second inside the beat when it appears. */
export interface PillSpec {
  text: string;
  at: number;
}

/** Clamp a value into [lo, hi]. */
function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

/** Deterministic PRNG (Mulberry32): same seed always yields the same stream. */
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

/** Parse #rgb / #rrggbb into an [r, g, b] triple; null for anything else. */
function parseHex(color: string): [number, number, number] | null {
  const hex = color.trim();
  if (hex.charAt(0) !== "#") return null;
  if (hex.length === 4) {
    const r = parseInt(hex.charAt(1) + hex.charAt(1), 16);
    const g = parseInt(hex.charAt(2) + hex.charAt(2), 16);
    const b = parseInt(hex.charAt(3) + hex.charAt(3), 16);
    return Number.isNaN(r + g + b) ? null : [r, g, b];
  }
  if (hex.length === 7) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return Number.isNaN(r + g + b) ? null : [r, g, b];
  }
  return null;
}

/**
 * Linear mix from `from` toward `to` by `k` (0 = from, 1 = to).
 * Returns an rgb() string so it is a valid canvas fillStyle.
 */
function mix(from: string, to: string, k: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  if (a === null || b === null) return from;
  const t = clamp(k, 0, 1);
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** Rounded rectangle path (radius is clamped to half the smaller side). */
function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

/** Run `draw` clipped to the safe content window [safe.top + 2, safe.bottom]. */
function clipped(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  draw: () => void,
): void {
  const top = layout.safe.top + 2;
  const height = Math.max(0, layout.safe.bottom - top);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, layout.width, height);
  ctx.clip();
  draw();
  ctx.restore();
}

/**
 * Three flat horizontal value bands behind the action.
 *
 * Bands are design-space 260..650, 650..1040 and 1040..1500, filled with
 * ground/paper mixes at k = 0.06 / 0.11 / 0.04. The accent rule on the bottom
 * edge of the first band reads as a "value step" between the two upper tones.
 */
export function drawValueBands(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  palette: Palette,
): void {
  const s = layout.scale;
  clipped(ctx, layout, () => {
    const bands: readonly [number, number, number][] = [
      [260, 650, 0.06],
      [650, 1040, 0.11],
      [1040, 1500, 0.04],
    ];
    for (const [top, bottom, k] of bands) {
      ctx.fillStyle = mix(palette.ground, palette.paper, k);
      ctx.fillRect(0, top * s, layout.width, (bottom - top) * s);
    }
    // 3px accent step along the bottom edge of the first band.
    const rule = 3 * s;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(0, 650 * s - rule / 2, layout.width, rule);
  });
}

/**
 * The big ring: a paper ring at (0.5w, 0.40h), an accent sweep that closes over
 * the beat, three orbit dots that breathe on a 6 s sine, and two arrows leaving
 * the ring at 30deg and 150deg.
 */
export function drawDiagram(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  t: number,
  beatDur: number,
  seed: number,
  palette: Palette,
): void {
  const s = layout.scale;
  const cx = 0.5 * layout.width;
  const cy = 0.4 * layout.height;
  const radius = 210 * s;

  clipped(ctx, layout, () => {
    // Paper ring at 85 % alpha.
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = 14 * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Accent sweep from -PI/2, closing at 1.2x the beat duration.
    const progress =
      beatDur > 0 ? clamp((t / beatDur) * 1.2, 0, 1) : 0;
    ctx.save();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 16 * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.stroke();
    ctx.restore();

    // Three orbit dots: fixed 2PI/3 spacing plus a seeded phase, breathing on
    // a 6 s sine so the ring never looks frozen.
    const dotRadius = 12 * s;
    ctx.fillStyle = palette.paper;
    for (let i = 0; i < 3; i += 1) {
      const phase = mulberry32(seed + i)() * Math.PI * 2;
      const angle = (Math.PI * 2 * i) / 3 + phase;
      const breathe = Math.sin((Math.PI * 2 * t) / 6 + phase);
      const orbit = radius + 22 * s * breathe;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(angle) * orbit, cy + Math.sin(angle) * orbit, dotRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Two straight arrows leaving the ring outward.
    ctx.save();
    ctx.strokeStyle = palette.paper;
    ctx.fillStyle = palette.paper;
    ctx.lineWidth = 8 * s;
    ctx.lineCap = "round";
    for (const deg of [30, 150]) {
      const angle = (deg * Math.PI) / 180;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const start = radius;
      const tip = radius + 150 * s;
      ctx.beginPath();
      ctx.moveTo(cx + ux * start, cy + uy * start);
      ctx.lineTo(cx + ux * tip, cy + uy * tip);
      ctx.stroke();
      // Arrow head: two strokes back from the tip at +/- 30deg.
      const head = 34 * s;
      const spread = Math.PI / 6;
      for (const sign of [-1, 1]) {
        const hx = Math.cos(angle + Math.PI + sign * spread) * head;
        const hy = Math.sin(angle + Math.PI + sign * spread) * head;
        ctx.beginPath();
        ctx.moveTo(cx + ux * tip, cy + uy * tip);
        ctx.lineTo(cx + ux * tip + hx, cy + uy * tip + hy);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
}

/**
 * Stacked label pills. A pill appears at its `at` second and slides in from the
 * left over 0.25 s; later pills stack below in declaration order.
 */
export function drawPills(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  t: number,
  palette: Palette,
  pills: PillSpec[],
): void {
  const s = layout.scale;
  clipped(ctx, layout, () => {
    const height = 76 * s;
    const radius = 22 * s;
    const padX = 34 * s;
    const minWidth = 220 * s;
    const maxWidth = 900 * s;
    let index = 0;
    for (const pill of pills) {
      if (pill.at > t) continue;
      const entered = clamp((t - pill.at) / 0.25, 0, 1);
      const x = 90 * s + (1 - entered) * -60 * s;
      // 76px pills at 940 and 1044: the stack ends at 1120, clear of the
      // caption band that starts at 1180.
      const y = (940 + index * 104) * s;

      // Set the font first and measure the label: the capsule is exactly the
      // text width plus padding, never a per-character estimate. A label that
      // would exceed the 900px cap shrinks its font instead of overflowing.
      let fontSize = 40 * s;
      ctx.font = `700 ${fontSize}px "Archivo Black", sans-serif`;
      const tw = ctx.measureText(pill.text).width;
      let width = Math.min(maxWidth, Math.max(minWidth, tw + padX * 2));
      if (width === maxWidth) {
        fontSize = Math.max(26 * s, (40 * s * (maxWidth - padX * 2)) / tw);
        ctx.font = `700 ${fontSize}px "Archivo Black", sans-serif`;
        width = Math.min(
          maxWidth,
          Math.max(minWidth, ctx.measureText(pill.text).width + padX * 2),
        );
      }

      roundedRectPath(ctx, x, y, width, height, radius);
      ctx.fillStyle = palette.paper;
      ctx.fill();
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 3 * s;
      ctx.stroke();

      ctx.fillStyle = palette.ground;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pill.text, x + width / 2, y + height / 2);

      index += 1;
    }
  });
}
