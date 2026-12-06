// Endcard: final tally plus one honest line of copy (a callback to an earlier
// cost, or "follow for the next test"). Never a tap prompt, never statistics.

import { drawHalftone } from "../lib/halftone";
import type { Layout, Palette } from "../lib/layout";
import type { Beat } from "../lib/manifest";
import { drawText } from "../lib/text";

export interface EndcardState {
  frame: number;
  layout: Layout;
  palette: Palette;
  beat: Beat | null;
  tally: number;
  total: number;
}

const DEFAULT_CTA = "Follow for the next test.";
const FPS = 30;
const SWEEP_FRAMES = 90;
const COUNT_FRAMES = 40;

const linesOf = (text: string): string[] => {
  const parts = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.slice(0, 3) : [text];
};

export function drawEndcard(ctx: CanvasRenderingContext2D, s: EndcardState): void {
  const { layout, palette } = s;
  const top = 480 * layout.scale;
  const height = 660 * layout.scale;

  // Frame-seeded endcard clock: local frames since the endcard beat starts.
  const beatStart = s.beat ? Math.round(s.beat.s * FPS) : 0;
  const beatFrames = s.beat
    ? Math.max(1, Math.round((s.beat.e - s.beat.s) * FPS))
    : SWEEP_FRAMES;
  const local = s.beat ? Math.max(0, s.frame - beatStart) : s.frame % SWEEP_FRAMES;
  const progress = s.beat ? Math.min(1, local / beatFrames) : local / SWEEP_FRAMES;

  // Tally count-up over the first 40 frames, landing exactly on the real tally.
  const counted =
    s.tally <= 0 ? 0 : Math.min(s.tally, 1 + Math.floor((local / COUNT_FRAMES) * s.tally));

  drawHalftone(ctx, 0, top, layout.width, height, {
    cell: 240 * layout.scale,
    alpha: 0.1,
  });

  drawText(ctx, {
    text: "FINAL TALLY",
    x: layout.width / 2,
    y: top + 96 * layout.scale,
    size: 36 * layout.scale,
    fill: palette.paper,
  });
  drawText(ctx, {
    text: `${counted}/${s.total}`,
    x: layout.width / 2,
    y: top + 280 * layout.scale,
    size: 190 * layout.scale,
    fill: palette.accent,
    stroke: palette.ink,
    strokeWidth: 4 * layout.scale,
  });

  const text = s.beat?.text ?? DEFAULT_CTA;
  const lines = linesOf(text);
  const size = lines.length > 1 ? 64 : 80;
  const drift = Math.sin(progress * Math.PI * 2) * 0.015 * size * layout.scale;
  lines.forEach((line, i) => {
    drawText(ctx, {
      text: line,
      x: layout.width / 2,
      y: top + 470 * layout.scale + i * size * layout.scale * 1.12 + drift,
      size: size * layout.scale,
      fill: palette.paper,
      stroke: palette.ink,
      strokeWidth: 4 * layout.scale,
      maxWidth: layout.width - 140 * layout.scale,
    });
  });

  // Accent underline sweeping under the CTA: x from -0.2w to 1.2w over the beat.
  const uy = top + 604 * layout.scale;
  const uw = 0.24 * layout.width;
  const ux = -0.2 * layout.width + 1.4 * layout.width * progress;
  ctx.save();
  ctx.fillStyle = palette.accent;
  ctx.fillRect(ux, uy, uw, 8 * layout.scale);
  ctx.restore();
}
