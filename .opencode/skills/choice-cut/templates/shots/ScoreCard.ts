// ScoreCard: one 1.0 s re-engage card, ~55% of runtime. Running tally and the
// number of the next test. No percentage, no crowd figure, no tap affordance.

import { drawHalftone } from "../lib/halftone";
import type { Layout, Palette, Rect } from "../lib/layout";
import { drawText } from "../lib/text";

export interface ScoreCardState {
  frame: number;
  layout: Layout;
  palette: Palette;
  tally: number;
  total: number;
  nextIndex: number;
}

export function drawScoreCard(ctx: CanvasRenderingContext2D, s: ScoreCardState): void {
  const { layout, palette } = s;
  const margin = 96 * layout.scale;
  const card: Rect = {
    x: margin,
    y: 560 * layout.scale,
    w: layout.width - margin * 2,
    h: 540 * layout.scale,
  };

  ctx.fillStyle = palette.paper;
  ctx.fillRect(card.x, card.y, card.w, card.h);
  drawHalftone(ctx, card.x, card.y, card.w, card.h, {
    cell: 240 * layout.scale,
    alpha: 0.18,
  });
  ctx.lineWidth = 4 * layout.scale;
  ctx.strokeStyle = palette.ink;
  ctx.strokeRect(card.x, card.y, card.w, card.h);

  const cx = card.x + card.w / 2;
  drawText(ctx, {
    text: "TALLY",
    x: cx,
    y: card.y + 104 * layout.scale,
    size: 40 * layout.scale,
    fill: palette.ink,
  });
  drawText(ctx, {
    text: String(s.tally),
    x: cx,
    y: card.y + 300 * layout.scale,
    size: 220 * layout.scale,
    fill: palette.accent,
    stroke: palette.ink,
    strokeWidth: 4 * layout.scale,
  });
  drawText(ctx, {
    text: `${s.tally} OF ${s.total}`,
    x: cx,
    y: card.y + 384 * layout.scale,
    size: 48 * layout.scale,
    fill: palette.ink,
  });
  drawText(ctx, {
    text: `NEXT TEST ${String(s.nextIndex).padStart(2, "0")}`,
    x: cx,
    y: card.y + 480 * layout.scale,
    size: 36 * layout.scale,
    fill: palette.ink,
  });
}
