// A/B/C/D: question, window, hesitation, commit. HUD, doors, cursor, captions.
//
// Pure draw functions: no React, no state, no randomness outside the seeded
// jitter. drawDoorPlate and drawHud are shared with Hook/Resolve/Endcard.

import { drawHalftone } from "../lib/halftone";
import {
  cursorCommit,
  cursorRadius,
  cursorRest,
  doorRect,
  hudCenterY,
  ringCenter,
  ringRadius,
  type Layout,
  type Palette,
} from "../lib/layout";
import type { DecisionPhases } from "../lib/manifest";
import { doorLabels, inPhase, outcomeWord, phaseProgress } from "../lib/manifest";
import { jitterSeed, mulberry32 } from "../lib/prng";
import { drawCaption, drawText } from "../lib/text";
import type { Chunk } from "../lib/words";

export interface DoorPlateState {
  label: string;
  scale: number;
  alpha: number;
  fill: string;
  outline: string;
  labelFill: string;
  halftoneAlpha: number;
}

export interface HudState {
  index: number;
  total: number;
  tally: number;
  /** 0..1, drain ring (100% -> 15% over B, frozen in C) */
  ring: number;
  /** 1.0, or the 6-frame tally punch */
  tallyScale: number;
}

export interface DecisionState {
  frame: number;
  layout: Layout;
  palette: Palette;
  phase: DecisionPhases;
  total: number;
  tally: number;
  chunk: Chunk | null;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export function drawDoorPlate(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  side: "left" | "right",
  state: DoorPlateState,
): void {
  const rect = doorRect(layout, side);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  ctx.save();
  ctx.globalAlpha = state.alpha;
  ctx.translate(cx, cy);
  ctx.scale(state.scale, state.scale);
  ctx.translate(-cx, -cy);

  ctx.fillStyle = state.fill;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  drawHalftone(
    ctx,
    rect.x,
    rect.y,
    rect.w,
    rect.h,
    { cell: 240 * layout.scale, alpha: state.halftoneAlpha },
  );
  ctx.lineWidth = 4 * layout.scale;
  ctx.strokeStyle = state.outline;
  ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

  drawText(ctx, {
    text: state.label,
    x: cx,
    y: cy + 8 * layout.scale,
    size: 56 * layout.scale,
    fill: state.labelFill,
    stroke: null,
    maxWidth: rect.w - 40 * layout.scale,
  });
  ctx.restore();
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  palette: Palette,
  state: HudState,
): void {
  const y = hudCenterY(layout) + 12 * layout.scale;
  drawText(ctx, {
    text: `TEST ${String(state.index + 1).padStart(2, "0")}/${String(state.total).padStart(2, "0")}`,
    x: 72 * layout.scale,
    y,
    size: 32 * layout.scale,
    fill: palette.paper,
    align: "left",
  });
  drawText(ctx, {
    text: `TALLY ${String(state.tally).padStart(2, "0")}`,
    x: layout.width / 2,
    y: hudCenterY(layout) + 16 * layout.scale * state.tallyScale,
    size: 44 * layout.scale * state.tallyScale,
    fill: palette.paper,
    align: "center",
  });

  const ring = ringCenter(layout);
  const radius = ringRadius(layout);
  ctx.save();
  ctx.lineWidth = 4 * layout.scale;
  ctx.strokeStyle = palette.paper;
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.ring);
  ctx.stroke();
  ctx.restore();
}

const ringFor = (phase: DecisionPhases, frame: number): number => {
  if (frame < phase.B.f0) return 1;
  if (frame < phase.C.f0) return lerp(1, 0.15, phaseProgress(phase.B, frame));
  if (frame < phase.D.f0) return 0.15;
  return 0.15;
};

const cursorPoint = (
  layout: Layout,
  phase: DecisionPhases,
  frame: number,
): { x: number; y: number } => {
  const rest = cursorRest(layout);
  const target = cursorCommit(layout, phase.decision.winner);
  if (frame < phase.B.f0) return rest;
  if (frame < phase.C.f0) {
    const p = phaseProgress(phase.B, frame) * 0.55;
    return { x: lerp(rest.x, target.x, p), y: lerp(rest.y, target.y, p) };
  }
  if (frame < phase.D.f0) {
    // C: reversible drift is frozen; only the seeded jitter moves.
    const base = { x: lerp(rest.x, target.x, 0.55), y: lerp(rest.y, target.y, 0.55) };
    const step = Math.floor(frame / 3);
    const rnd = mulberry32(jitterSeed(phase.decision.id, step));
    // Hold the centre still through the hesitation: jitter amplitude is gated
    // to 0 across C and ramps in/out over 3 frames so the freeze has no pop.
    const inC = frame >= phase.C.f0 && frame < phase.C.f1;
    const rampIn = Math.max(0, Math.min(1, (phase.C.f0 - frame) / 3));
    const rampOut = Math.max(0, Math.min(1, (frame - (phase.C.f1 - 1)) / 3));
    const hold = inC ? 0 : Math.min(1, Math.max(rampIn, rampOut));
    return {
      x: base.x + (rnd() - 0.5) * 12 * layout.scale * hold,
      y: base.y + (rnd() - 0.5) * 12 * layout.scale * hold,
    };
  }
  return target;
};

export function drawDecision(ctx: CanvasRenderingContext2D, s: DecisionState): void {
  const { layout, palette, phase, frame } = s;
  const labels = doorLabels(phase.question);

  drawHud(ctx, layout, palette, {
    index: phase.index,
    total: s.total,
    tally: s.tally,
    ring: ringFor(phase, frame),
    tallyScale: 1,
  });

  const commitOrLater = frame >= phase.D.f0;
  drawDoorPlate(ctx, layout, "left", {
    label: labels.left,
    scale: 1,
    alpha: 1,
    fill: palette.paper,
    outline: palette.ink,
    labelFill: palette.ink,
    halftoneAlpha: commitOrLater && phase.decision.winner === "left" ? 0.3 : 0.16,
  });
  drawDoorPlate(ctx, layout, "right", {
    label: labels.right,
    scale: 1,
    alpha: 1,
    fill: palette.paper,
    outline: palette.ink,
    labelFill: palette.ink,
    halftoneAlpha: commitOrLater && phase.decision.winner === "right" ? 0.3 : 0.16,
  });

  // Cursor: paper disc, 4 px ink outline, one accent pip.
  const p = cursorPoint(layout, phase, frame);
  const r = cursorRadius(layout);
  ctx.save();
  ctx.lineWidth = 4 * layout.scale;
  ctx.strokeStyle = palette.ink;
  ctx.fillStyle = palette.paper;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawCaption(ctx, layout, palette, s.chunk);
}

/** Exported for the Resolve shot: the on-plate outcome word. */
export const plateWord = outcomeWord;

/** Exported for the Resolve shot: phase test helper. */
export const phaseActive = inPhase;
