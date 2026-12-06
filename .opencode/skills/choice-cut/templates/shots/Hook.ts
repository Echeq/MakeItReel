// Hook: 1.2 s cold open. Doors snap in with the first frames, the title lands
// inside the same bands as every other shot, no tap affordance.

import { drawHalftone } from "../lib/halftone";
import { doorRect, type Layout, type Palette } from "../lib/layout";
import type { Beat } from "../lib/manifest";
import { drawCaption, drawText } from "../lib/text";
import type { Chunk } from "../lib/words";

export interface HookState {
  frame: number;
  layout: Layout;
  palette: Palette;
  beat: Beat | null;
  chunk: Chunk | null;
}

const linesOf = (text: string): string[] => {
  const parts = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.slice(0, 3) : [text];
};

export function drawHook(ctx: CanvasRenderingContext2D, s: HookState): void {
  const { layout, palette } = s;
  const doors = doorRect(layout, "left");
  const bandTop = doors.y;
  const bandHeight = doors.h;

  drawHalftone(ctx, 0, bandTop, layout.width, bandHeight, {
    cell: 240 * layout.scale,
    alpha: 0.08,
  });

  const text = s.beat?.text ?? "Two doors. One choice.";
  const lines = linesOf(text);
  const size = lines.length > 1 ? 108 : 132;
  const startY = bandTop + bandHeight * 0.42 - ((lines.length - 1) * size * layout.scale * 0.5);

  lines.forEach((line, i) => {
    drawText(ctx, {
      text: line,
      x: layout.width / 2,
      y: startY + i * size * layout.scale * 1.02,
      size: size * layout.scale,
      fill: palette.paper,
      stroke: palette.ink,
      strokeWidth: 4 * layout.scale,
      maxWidth: layout.width - 120 * layout.scale,
    });
  });

  drawText(ctx, {
    text: "PICK ONE IN YOUR HEAD",
    x: layout.width / 2,
    y: bandTop + bandHeight * 0.86,
    size: 34 * layout.scale,
    fill: palette.accent,
    align: "center",
  });

  drawCaption(ctx, layout, palette, s.chunk);
}
