// Plot: the graph pack's own visual system. A framed plot area with a flat
// grid, an accent axis, a polyline that draws itself left to right over the
// beat, and a count-up number that lands on the beat's value.
//
// Time sources: `t` (seconds into the beat) and the derived `progress`, plus
// `seed` for the series shape. No clock, no Math.random, no devicePixelRatio:
// frame N is a pure function of (layout, t, beatDur, seed, spec). The single
// gradient is the dot halo (a deterministic radial alpha); every other mark is
// a flat fill or a flat stroke.
//
// The plot area is authored at 1080x1920 and scaled by `layout.scale`:
// x 0.14w..0.88w, y 0.30h..0.62h (design: 151..950, 576..1190), so it always
// sits inside the 220..1500 QA gate.

import { PALETTE, type Layout } from "./layout";
import { mix } from "./parallax";
import { FONT_FAMILY } from "./text";

/** What the plot shows: the count-up target and an optional unit label. */
export interface PlotSpec {
  value: number;
  label?: string;
}

const TAU = Math.PI * 2;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Local mulberry32: identical across JS engines, no shared mutable state. */
const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** `#RRGGBB` (or `#RGB`) to a canvas rgba() string; used only by the halo. */
const rgba = (hex: string, alpha: number): string => {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : raw;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

interface Pt {
  x: number;
  y: number;
}

/**
 * The eased count-up at a given reveal progress. `shown` is the integer the
 * frame paints; at progress 1 `eased` is exactly 1, so an integer `value`
 * lands on itself with no residual rounding.
 */
export const countUp = (
  value: number,
  progress: number,
): { eased: number; shown: number } => {
  const eased = 1 - Math.pow(1 - Math.min(1, progress * 1.15), 3);
  return { eased, shown: Math.round(value * eased) };
};

/** Nine points across the plot, rising, quantised to the horizontal grid. */
const seriesFor = (seed: number, x0: number, x1: number, y0: number, y1: number): Pt[] => {
  const points: Pt[] = [];
  const count = 9;
  const ph = y1 - y0;
  for (let i = 0; i < count; i++) {
    const rnd = mulberry32(seed + i)();
    // A rising metric with a little seeded texture; the five grid levels keep
    // every point on a horizontal gridline (or the top frame edge).
    const trend = 0.2 + 0.8 * (i / (count - 1));
    const noise = (rnd - 0.5) * 0.34;
    const value = Math.max(0.2, Math.min(1, Math.round(clamp01(trend + noise) * 5) / 5));
    points.push({ x: lerp(x0, x1, i / (count - 1)), y: y1 - ph * value });
  }
  return points;
};

export function drawPlot(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  t: number,
  beatDur: number,
  seed: number,
  palette: typeof PALETTE,
  spec: PlotSpec,
): void {
  const x0 = 0.14 * layout.width;
  const x1 = 0.88 * layout.width;
  const y0 = 0.3 * layout.height;
  const y1 = 0.62 * layout.height;
  const pw = x1 - x0;
  const ph = y1 - y0;
  const scale = layout.scale;
  const dur = beatDur > 0 ? beatDur : 1;
  const progress = clamp01((t / dur) * 1.35);

  ctx.save();
  // Nothing this painter draws may leave the QA text band.
  ctx.beginPath();
  ctx.rect(0, layout.safe.top, layout.width, layout.safe.bottom - layout.safe.top);
  ctx.clip();

  // 1. Grid: four horizontal and five vertical hairlines inside the frame.
  const grid = mix(palette.ground, palette.paper, 0.16);
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1.5 * scale;
  ctx.lineCap = "butt";
  ctx.beginPath();
  for (let k = 1; k <= 4; k++) {
    const y = y1 - (ph * k) / 5;
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
  }
  for (let k = 1; k <= 5; k++) {
    const x = x0 + (pw * k) / 6;
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
  }
  ctx.stroke();

  // 2. Frame: 2 px ink, exactly the plot area. On a dark pack (ink ≈ ground)
  // the frame is invisible, so the accent axis below is what makes the bounds
  // read; the frame still carries the contract for light palettes.
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2 * scale;
  ctx.strokeRect(x0, y0, pw, ph);

  // 3. Axis: a flat accent L on the left and bottom edge, the chart's anchor.
  const axisW = 4 * scale;
  ctx.fillStyle = palette.accent;
  ctx.fillRect(x0, y0, axisW, ph);
  ctx.fillRect(x0, y1 - axisW, pw, axisW);

  // 4. Tick values along the bottom, one per vertical gridline: five labels
  // spanning the count-up's own range (0, v/4, v/2, 3v/4, v), so the axis
  // always matches the number above it — a hardcoded 17/34/51/68/85 only ever
  // agreed with a value of 102.
  const labelSize = 22 * scale;
  ctx.font = `${labelSize}px ${FONT_FAMILY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = mix(palette.paper, palette.ground, 0.25);
  for (let k = 1; k <= 5; k++) {
    const x = x0 + (pw * k) / 6;
    const tick = Math.round((spec.value * (k - 1)) / 4);
    ctx.fillText(String(tick), x, y1 + 12 * scale);
  }

  // 5. Polyline: reveal only the first `progress` fraction of the path.
  const points = seriesFor(seed, x0, x1, y0, y1);
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const len = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(len);
    total += len;
  }
  const target = progress * total;

  const drawn: Pt[] = [points[0]];
  let tip: Pt = points[0];
  let travelled = 0;
  for (let i = 1; i < points.length; i++) {
    const seg = lengths[i - 1];
    if (travelled + seg <= target) {
      travelled += seg;
      tip = points[i];
      drawn.push(tip);
      continue;
    }
    const f = seg > 0 ? (target - travelled) / seg : 0;
    tip = {
      x: lerp(points[i - 1].x, points[i].x, f),
      y: lerp(points[i - 1].y, points[i].y, f),
    };
    drawn.push(tip);
    break;
  }

  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 7 * scale;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (drawn.length > 1 && target > 0) {
    ctx.beginPath();
    ctx.moveTo(drawn[0].x, drawn[0].y);
    for (let i = 1; i < drawn.length; i++) ctx.lineTo(drawn[i].x, drawn[i].y);
    ctx.stroke();
  }

  // 6. Leading tip: soft 18 % radial halo behind a filled accent dot.
  const dotR = 9 * scale;
  const haloR = 3.3 * dotR;
  const halo = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, haloR);
  halo.addColorStop(0, rgba(palette.accent, 0.18));
  halo.addColorStop(1, rgba(palette.accent, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, haloR, 0, TAU);
  ctx.fill();

  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, dotR, 0, TAU);
  ctx.fill();

  // 7. Count-up number: a small accent tick, then the value at 0.14 w / 0.24 h.
  const numberSize = 150 * scale;
  const numberY = 0.24 * layout.height;
  const tickH = 110 * scale;
  ctx.fillStyle = palette.accent;
  ctx.fillRect(x0 - 18 * scale, numberY - tickH / 2, 5 * scale, tickH);

  const { eased } = countUp(spec.value, progress);
  // At progress 1 the eased curve is exactly 1, so the integer value lands on
  // itself; `String` keeps that explicit (a non-integer spec.value would still
  // print in full instead of a rounded stand-in).
  const shown = eased >= 1 ? spec.value : Math.round(spec.value * eased);

  ctx.font = `bold ${numberSize}px ${FONT_FAMILY}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = palette.paper;
  ctx.fillText(String(shown), x0, numberY, 0.7 * layout.width);

  if (spec.label) {
    ctx.font = `${30 * scale}px ${FONT_FAMILY}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = mix(palette.paper, palette.ground, 0.35);
    ctx.fillText(spec.label, x0, numberY + numberSize * 0.5 + 34 * scale, 0.7 * layout.width);
  }

  ctx.restore();
}
