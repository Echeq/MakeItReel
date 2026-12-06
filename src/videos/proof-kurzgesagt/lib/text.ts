// Text drawing helpers: Archivo Black only, flat fills, 4 px outlines on
// moving type (references/LOOK.md "Outline and surface"), 6 px in cartoon mode.
//
// The karaoke drawing below is copied verbatim from the proven choice-cut
// renderer; only the layout lookups are local, because the stickman-2d Layout
// exposes its caption band as `layout.caption` rather than `layout.captions`.

import type { Chunk } from "./words";
import { PALETTE, type Layout } from "./layout";

export const FONT_FAMILY = '"Archivo Black", "Arial Black", sans-serif';

export const fontString = (size: number): string => `${size}px ${FONT_FAMILY}`;

/** Palette shape used by the text helpers (stickman-2d: five flat tokens). */
export type Palette = typeof PALETTE;

/** One-line caption baseline inside the caption band. */
export const captionBaseline = (l: Layout): number => l.caption[0] + 140 * l.scale;

export const captionCenterX = (l: Layout): number => l.width / 2;

export const captionSize = (l: Layout): number => 84 * l.scale;

export interface TextSpec {
  text: string;
  x: number;
  y: number;
  size: number;
  fill: string;
  /** outline colour; pass null for static type with no outline */
  stroke?: string | null;
  strokeWidth?: number;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  /** horizontal squeeze is never used; instead the size shrinks to fit */
  maxWidth?: number;
}

/** Shrink the size until the string fits maxWidth (measureText is pure). */
export function fitSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  maxWidth: number,
): number {
  ctx.font = fontString(size);
  const width = ctx.measureText(text).width;
  if (width <= maxWidth) return size;
  return Math.max(12, Math.floor((size * maxWidth) / width));
}

export function drawText(ctx: CanvasRenderingContext2D, spec: TextSpec): void {
  const size = spec.maxWidth ? fitSize(ctx, spec.text, spec.size, spec.maxWidth) : spec.size;
  ctx.save();
  ctx.font = fontString(size);
  ctx.textAlign = spec.align ?? "center";
  ctx.textBaseline = spec.baseline ?? "alphabetic";
  if (spec.stroke && (spec.strokeWidth ?? 0) > 0) {
    ctx.lineWidth = spec.strokeWidth as number;
    ctx.lineJoin = "round";
    ctx.strokeStyle = spec.stroke;
    ctx.strokeText(spec.text, spec.x, spec.y);
  }
  ctx.fillStyle = spec.fill;
  ctx.fillText(spec.text, spec.x, spec.y);
  ctx.restore();
}

/**
 * Caption look: "flat" is the four-band style's 4 px ink outline, "cartoon" is
 * the reference's heavier 6 px outline in the same ink. The fill is the palette
 * paper in both modes — in the cartoon palette that resolves to #FFFFFF and the
 * outline to #141414.
 */
export type CaptionMode = "flat" | "cartoon";

/** One caption line, paper on ground, with a mode-dependent ink outline. */
export function drawCaption(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  palette: Palette,
  chunk: Chunk | null,
  mode: CaptionMode = "flat",
): void {
  if (!chunk || chunk.text.length === 0) return;
  const maxWidth = layout.width - 120 * layout.scale;
  drawText(ctx, {
    text: chunk.text,
    x: captionCenterX(layout),
    y: captionBaseline(layout),
    size: captionSize(layout),
    fill: palette.paper,
    stroke: palette.ink,
    strokeWidth: (mode === "cartoon" ? 6 : 4) * layout.scale,
    maxWidth,
  });
}
