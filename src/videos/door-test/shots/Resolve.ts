// E/F: resolve. Winner fills accent, loser settles to 0.90 scale / 0.30 alpha
// toward secondary, the outcome word slams, the tally ticks once, the bridge
// caption carries into the next question.

import { doorCenter, doorRect, type Layout, type Palette } from "../lib/layout";
import type { DecisionPhases, Winner } from "../lib/manifest";
import { doorLabels, outcomeWord, phaseProgress } from "../lib/manifest";
import { drawCaption, drawText } from "../lib/text";
import type { Chunk } from "../lib/words";
import { drawDoorPlate, drawHud } from "./Decision";

export interface ResolveState {
  frame: number;
  layout: Layout;
  palette: Palette;
  phase: DecisionPhases;
  total: number;
  tally: number;
  chunk: Chunk | null;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 1.0 -> 1.06 -> 1.0 over 6 frames, flat after. */
const punch = (localFrame: number): number => {
  if (localFrame >= 6) return 1;
  const p = Math.min(1, Math.max(0, localFrame / 6));
  return 1 + 0.06 * Math.sin(Math.PI * p);
};

export function drawResolve(ctx: CanvasRenderingContext2D, s: ResolveState): void {
  const { layout, palette, phase, frame } = s;
  const labels = doorLabels(phase.question);

  // E starts at the outcome onset; F only holds the frame.
  const localE = Math.max(0, frame - phase.E.f0);
  const settle = frame >= phase.E.f1 ? 1 : Math.min(1, localE / 6);
  const winner: Winner = phase.decision.winner;
  const loser: Winner = winner === "left" ? "right" : "left";

  drawHud(ctx, layout, palette, {
    index: phase.index,
    total: s.total,
    tally: s.tally,
    ring: 0,
    tallyScale: frame >= phase.E.f1 ? 1 : punch(localE),
  });

  const drawPlate = (side: Winner): void => {
    const isWinner = side === winner;
    drawDoorPlate(ctx, layout, side, {
      label: side === "left" ? labels.left : labels.right,
      scale: isWinner ? 1 : lerp(1, 0.9, settle),
      alpha: isWinner ? 1 : lerp(1, 0.3, settle),
      fill: isWinner ? palette.accent : palette.secondary,
      outline: palette.ink,
      labelFill: isWinner ? palette.ink : palette.paper,
      halftoneAlpha: isWinner ? 0.28 : 0,
    });
  };
  drawPlate("left");
  drawPlate("right");

  // The outcome word lives over the loser plate, at the plate's own scale punch.
  const center = doorCenter(layout, loser);
  const word = outcomeWord(phase.outcome);
  if (word) {
    const scale = punch(localE);
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.scale(scale, scale);
    ctx.translate(-center.x, -center.y);
    drawText(ctx, {
      text: word.slice(0, 14),
      x: center.x,
      y: center.y + 16 * layout.scale,
      size: 96 * layout.scale,
      fill: palette.paper,
      stroke: palette.ink,
      strokeWidth: 4 * layout.scale,
      maxWidth: doorRect(layout, loser).w - 48 * layout.scale,
    });
    ctx.restore();
  }

  drawCaption(ctx, layout, palette, s.chunk);
}

/** Phase-relative progress in E, exposed for stills/debug tooling. */
export const resolveProgress = (phase: DecisionPhases, frame: number): number =>
  phaseProgress(phase.E, frame);
