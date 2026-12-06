// Plate and numbered callouts for the stickman-2d renderer.
//
// Everything here is deterministic: no Math.random, no Date.now and no state
// outside the arguments. All design values are multiplied by `layout.scale`
// (height / 1920) so a still at --scale and a full render agree exactly.
//
// The three callout rows sit at design y 420 / 680 / 940, well above the
// caption band (1180..1420) and the y 1500 gate, and every drawing call is
// clipped to the safe band [safe.top + 2, safe.bottom].

import { PALETTE, type Layout } from "./layout";

/** One numbered annotation: `n` is drawn inside the circle, `text` in the box. */
export interface Callout {
  n: number;
  text: string;
}

/** Font stack used for every callout glyph. */
const FONT_FAMILY = "sans-serif";

/** Clamp `v` into [lo, hi]; the single easing primitive used for fades. */
function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Linear blend of two palette colours, `k` in [0, 1] travelling a -> b.
 * Accepts #rgb / #rrggbb; if a colour cannot be parsed it falls back to a
 * hard switch at the midpoint so the renderer never throws mid-frame.
 */
function mix(a: string, b: string, k: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  if (pa === null || pb === null) return k < 0.5 ? a : b;
  const t = clamp(k, 0, 1);
  const channel = (i: number): number => Math.round(pa[i] + (pb[i] - pa[i]) * t);
  const r = channel(0);
  const g = channel(1);
  const bl = channel(2);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** #rgb or #rrggbb -> [r, g, b]; null when the string is not a hex colour. */
function parseHex(colour: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim());
  if (m === null) return null;
  let hex = m[1];
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  const value = parseInt(hex, 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** Clip the context to the safe band; the caller owns save/restore. */
function clipBand(ctx: CanvasRenderingContext2D, layout: Layout): void {
  const s = layout.scale;
  const top = layout.safe.top + 2 * s;
  const bottom = layout.safe.bottom;
  ctx.beginPath();
  ctx.rect(0, top, layout.width, bottom - top);
  ctx.clip();
}

/**
 * Flat backing plate for a callout scene: ground fill, a very faint 1 px grid
 * every 120 design px, an accent rule down the left edge and a thin frame.
 */
export function drawPlate(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  palette: typeof PALETTE,
): void {
  const s = layout.scale;
  const top = layout.safe.top + 2 * s;
  const bottom = layout.safe.bottom;
  const bandHeight = bottom - top;

  ctx.save();
  clipBand(ctx, layout);

  // Ground.
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, top, layout.width, bandHeight);

  // Faint grid.
  ctx.strokeStyle = mix(palette.ground, palette.paper, 0.05);
  ctx.lineWidth = 1 * s;
  const step = 120 * s;
  ctx.beginPath();
  for (let x = 0; x <= layout.width; x += step) {
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }
  for (let y = top; y <= bottom; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(layout.width, y);
  }
  ctx.stroke();

  // Header strip (design y 220..340) with an accent rule and telemetry ticks.
  ctx.fillStyle = mix(palette.ground, palette.paper, 0.14);
  ctx.fillRect(0, 220 * s, layout.width, 120 * s);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(0, 340 * s);
  ctx.lineTo(layout.width, 340 * s);
  ctx.stroke();
  ctx.strokeStyle = mix(palette.paper, palette.ground, 0.2);
  ctx.lineWidth = 6 * s;
  for (let i = 0; i < 4; i += 1) {
    const tickX = (1000 - i * 28) * s;
    ctx.beginPath();
    ctx.moveTo(tickX, 262 * s);
    ctx.lineTo(tickX, 298 * s);
    ctx.stroke();
  }

  // Diagnostic panel (design x 60..980, y 360..1080) split into two columns.
  const panelX = 60 * s;
  const panelY = 360 * s;
  const panelWidth = 920 * s;
  const panelHeight = 720 * s;
  ctx.fillStyle = mix(palette.ground, palette.paper, 0.09);
  ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
  ctx.strokeStyle = mix(palette.ground, palette.paper, 0.22);
  ctx.lineWidth = 2 * s;
  ctx.strokeRect(panelX, panelY, panelWidth, panelHeight);
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(620 * s, panelY);
  ctx.lineTo(620 * s, panelY + panelHeight);
  ctx.stroke();

  // Hatch zone in the panel's right column (design x 640..960).
  const hatchX = 640 * s;
  const hatchWidth = 320 * s;
  ctx.save();
  ctx.beginPath();
  ctx.rect(hatchX, panelY, hatchWidth, panelHeight);
  ctx.clip();
  ctx.strokeStyle = mix(palette.ground, palette.paper, 0.16);
  ctx.lineWidth = 2 * s;
  const hatchStep = 34 * s;
  const hatchStart = hatchX - 660 * s;
  for (let i = 0; i < 14; i += 1) {
    const x = hatchStart + i * hatchStep;
    ctx.beginPath();
    ctx.moveTo(x, panelY);
    ctx.lineTo(x + panelHeight, panelY + panelHeight);
    ctx.stroke();
  }
  ctx.restore();

  // Footer strip (design y 1090..1180) with an accent status chip.
  ctx.fillStyle = mix(palette.ground, palette.paper, 0.05);
  ctx.fillRect(0, 1090 * s, layout.width, 90 * s);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(60 * s, 1129 * s, 120 * s, 12 * s);

  // Accent rule on the left edge (design x 46..50).
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(48 * s, top);
  ctx.lineTo(48 * s, bottom);
  ctx.stroke();

  // Frame around the whole band.
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2 * s;
  ctx.strokeRect(1 * s, top + 1 * s, layout.width - 2 * s, bandHeight - 2 * s);

  ctx.restore();
}

/**
 * Up to three numbered callouts, each fading and scaling in on its own beat.
 * Item `i` appears at `i * 0.35 * beatDur` with a 0.2 s ease-in.
 */
export function drawCallouts(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  t: number,
  beatDur: number,
  palette: typeof PALETTE,
  items: Callout[],
): void {
  const s = layout.scale;
  const circleX = 150 * s;
  const circleRadius = 30 * s;
  const boxX = 230 * s;
  const boxHeight = 84 * s;
  const boxPadding = 56 * s;
  const boxMaxWidth = 780 * s;
  const textX = 258 * s;
  const labelSizeStart = 34 * s;
  const labelSizeMin = 14 * s;

  ctx.save();
  clipBand(ctx, layout);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";

  const visible = items.slice(0, 3);

  for (let i = 0; i < visible.length; i += 1) {
    const item = visible[i];
    const at = i * 0.35 * beatDur;
    const alpha = clamp((t - at) / 0.2, 0, 1);
    if (alpha <= 0) continue;

    const circleY = (420 + i * 260) * s;
    const radius = circleRadius * (0.6 + 0.4 * alpha);

    // Label font is measured BEFORE the box is sized, and shrunk until the
    // text plus padding fits the 780 px design cap.
    let labelSize = labelSizeStart;
    ctx.font = `600 ${labelSize}px ${FONT_FAMILY}`;
    while (
      labelSize > labelSizeMin &&
      ctx.measureText(item.text).width + boxPadding > boxMaxWidth
    ) {
      labelSize -= 1 * s;
      ctx.font = `600 ${labelSize}px ${FONT_FAMILY}`;
    }
    const textWidth = ctx.measureText(item.text).width;
    const boxWidth = Math.min(textWidth + boxPadding, boxMaxWidth);

    ctx.save();
    ctx.globalAlpha = alpha;

    // Leader line from the circle's right edge to the label box.
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(circleX + radius, circleY);
    ctx.lineTo(boxX, circleY);
    ctx.stroke();

    // Label box.
    const boxY = circleY - boxHeight / 2;
    ctx.fillStyle = mix(palette.ground, palette.paper, 0.1);
    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2 * s;
    ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);

    // Label text, left aligned and vertically centred in the box.
    ctx.fillStyle = palette.paper;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `600 ${labelSize}px ${FONT_FAMILY}`;
    ctx.fillText(item.text, textX, circleY);

    // Numbered circle, drawn last so its ring sits above the leader line.
    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(circleX, circleY, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = palette.paper;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.arc(circleX, circleY, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = palette.paper;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${30 * s}px ${FONT_FAMILY}`;
    ctx.fillText(String(item.n), circleX, circleY);

    ctx.restore();
  }

  ctx.restore();
}
