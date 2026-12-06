// Map scene: a paper plate with streets, an accent route that draws itself,
// a dropping pin and a count-down ETA card. Deterministic: no Math.random,
// no Date.now — every pixel is a function of (t, beatDur, seed, layout).

import { type Layout, PALETTE } from "./layout";

/** Linear interpolation between two numbers. */
function mix(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

/** Mix two CSS colours treated as greyscale-ish ink/paper tones via alpha. */
function mixColor(a: string, b: string, k: number): string {
  // The palette stores plain CSS colours; blending by alpha over paper keeps
  // the result deterministic and browser-native without parsing hex.
  void b;
  return k <= 0 ? a : `color-mix(in srgb, ${a} ${(1 - k) * 100}%, ${b} ${k * 100}%)`;
}

/** Build a closed rounded-rectangle sub-path. */
function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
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
}

export type Pt = { x: number; y: number };

/** Point on a polyline at arc-length fraction p in [0, 1]. */
function pointAt(points: readonly Pt[], p: number): Pt {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0] as Pt;
  const clamped = Math.max(0, Math.min(1, p));
  let total = 0;
  const segs: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Pt;
    const b = points[i] as Pt;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push(d);
    total += d;
  }
  if (total <= 1e-6) return points[0] as Pt;
  let target = total * clamped;
  for (let i = 1; i < points.length; i++) {
    const d = segs[i - 1] ?? 0;
    if (target <= d || i === points.length - 1) {
      const a = points[i - 1] as Pt;
      const b = points[i] as Pt;
      const k = d <= 1e-6 ? 0 : Math.min(1, target / d);
      return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) };
    }
    target -= d;
  }
  return points[points.length - 1] as Pt;
}

/** Draw the partial polyline up to arc-length fraction p. */
function strokePartial(
  ctx: CanvasRenderingContext2D,
  points: readonly Pt[],
  p: number,
): void {
  if (points.length < 2 || p <= 0) return;
  let total = 0;
  const segs: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Pt;
    const b = points[i] as Pt;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    segs.push(d);
    total += d;
  }
  let target = total * Math.max(0, Math.min(1, p));
  ctx.beginPath();
  const first = points[0] as Pt;
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < points.length; i++) {
    const d = segs[i - 1] ?? 0;
    const a = points[i - 1] as Pt;
    const b = points[i] as Pt;
    if (target >= d) {
      ctx.lineTo(b.x, b.y);
      target -= d;
    } else {
      const k = d <= 1e-6 ? 0 : target / d;
      ctx.lineTo(mix(a.x, b.x, k), mix(a.y, b.y, k));
      break;
    }
  }
  ctx.stroke();
}

/**
 * Draw one map beat: plate, street grid, self-drawing route, moving tip,
 * destination pin and ETA card.
 */
export function drawMap(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  t: number,
  beatDur: number,
  seed: number,
  palette: typeof PALETTE,
): void {
  const w = layout.width;
  const h = layout.height;
  const s = layout.scale;
  // seed is reserved for future per-episode jitter; unused keeps output stable.
  void seed;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, layout.safe.top + 2, w, layout.safe.bottom - layout.safe.top - 2);
  ctx.clip();

  // Plate.
  const plateX = 60 * s;
  const plateW = 960 * s;
  const plateY = 260 * s;
  const plateH = 1140 * s;
  roundedRect(ctx, plateX, plateY, plateW, plateH, 28 * s);
  ctx.fillStyle = palette.paper;
  ctx.fill();
  ctx.lineWidth = 4 * s;
  ctx.strokeStyle = palette.ink;
  ctx.stroke();

  // Streets: 7 vertical and 9 horizontal hairlines inside the plate.
  ctx.lineWidth = 2 * s;
  ctx.strokeStyle = mixColor(palette.paper, palette.ink, 0.14);
  for (let i = 1; i <= 7; i++) {
    const x = plateX + (plateW * i) / 8;
    ctx.beginPath();
    ctx.moveTo(x, plateY);
    ctx.lineTo(x, plateY + plateH);
    ctx.stroke();
  }
  for (let i = 1; i <= 9; i++) {
    const y = plateY + (plateH * i) / 10;
    ctx.beginPath();
    ctx.moveTo(plateX, y);
    ctx.lineTo(plateX + plateW, y);
    ctx.stroke();
  }

  // Two corner-to-corner diagonals, slightly darker.
  ctx.strokeStyle = mixColor(palette.paper, palette.ink, 0.2);
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(plateX, plateY);
  ctx.lineTo(plateX + plateW, plateY + plateH);
  ctx.moveTo(plateX + plateW, plateY);
  ctx.lineTo(plateX, plateY + plateH);
  ctx.stroke();

  // Route waypoints.
  const A: Pt = { x: 0.18 * w, y: 0.62 * h };
  const B: Pt = { x: 0.52 * w, y: 0.62 * h };
  const C: Pt = { x: 0.52 * w, y: 0.38 * h };
  const D: Pt = { x: 0.8 * w, y: 0.3 * h };
  const route: readonly Pt[] = [A, B, C, D];

  const p = Math.max(0, Math.min(1, (t / Math.max(beatDur, 1e-6)) * 1.4));

  // Route stroke, revealed by arc length.
  ctx.lineWidth = 9 * s;
  ctx.strokeStyle = palette.accent;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  strokePartial(ctx, route, p);

  // Moving tip.
  const tip = pointAt(route, p);
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 14 * s, 0, Math.PI * 2);
  ctx.fillStyle = palette.accent;
  ctx.fill();

  // Destination pin, dropping with the route progress.
  const pinY = D.y - 34 * s * Math.abs(Math.sin(Math.PI * Math.min(1, p * 1.3)));
  const pinR = 18 * s;
  ctx.beginPath();
  ctx.arc(D.x, pinY, pinR, 0, Math.PI * 2);
  ctx.moveTo(D.x - 12 * s, pinY + pinR * 0.6);
  ctx.lineTo(D.x, pinY + pinR + 14 * s);
  ctx.lineTo(D.x + 12 * s, pinY + pinR * 0.6);
  ctx.closePath();
  ctx.fillStyle = palette.accent;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(D.x, pinY, 7 * s, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  // ETA card.
  roundedRect(ctx, 90 * s, 300 * s, 340 * s, 130 * s, 16 * s);
  ctx.fillStyle = palette.paper;
  ctx.fill();
  ctx.lineWidth = 3 * s;
  ctx.strokeStyle = palette.accent;
  ctx.stroke();

  ctx.fillStyle = palette.ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${44 * s}px "Archivo Black", sans-serif`;
  const eta = Math.max(0, Math.round((1 - p) * 12));
  ctx.fillText(`ETA ${eta} min`, 116 * s, 380 * s);

  ctx.restore();
}
