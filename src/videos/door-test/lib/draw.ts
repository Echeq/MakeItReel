// drawFrame: the single orchestrator. Frame N is a pure function of
// (manifest, words, N): no clock, no randomness, no per-frame mutable state.

import { drawHalftone } from "./halftone";
import { PALETTE, assertBands, invertPalette, makeLayout } from "./layout";
import {
  decisionAt,
  derivePhases,
  findBeat,
  tallyAt,
  type DecisionPhases,
  type Manifest,
  type Word,
} from "./manifest";
import { chunkIndex } from "./words";
import { drawCaption } from "./text";
import { drawHook } from "../shots/Hook";
import { drawDecision } from "../shots/Decision";
import { drawResolve } from "../shots/Resolve";
import { drawScoreCard } from "../shots/ScoreCard";
import { drawEndcard } from "../shots/Endcard";

interface FrameWindow {
  f0: number;
  f1: number;
}

const overlaps = (a: FrameWindow, b: FrameWindow): boolean => a.f0 < b.f1 && a.f1 > b.f0;

const PHASES = new WeakMap<Manifest, DecisionPhases[]>();

const getPhases = (manifest: Manifest): DecisionPhases[] => {
  const hit = PHASES.get(manifest);
  if (hit) return hit;
  const phases = derivePhases(manifest);
  PHASES.set(manifest, phases);
  return phases;
};

/** ScoreCard: a scorecard beat wins; otherwise 1.0 s centred in the widest
 *  bridge between decision phases (never inside A..E, never on the endcard). */
const scorecardWindow = (manifest: Manifest, phases: readonly DecisionPhases[]): FrameWindow => {
  const fps = manifest.fps;
  const len = Math.max(1, Math.round(1.0 * fps));
  const beat = findBeat(manifest, "scorecard");
  if (beat) {
    const f0 = Math.round(beat.s * fps);
    return { f0, f1: Math.max(Math.round(beat.e * fps), f0 + len) };
  }
  const endBeat = findBeat(manifest, "endcard");
  const endStart = endBeat ? Math.round(endBeat.s * fps) : manifest.totalFrames;
  // No decisions: keep the old 55 % placement.
  if (phases.length === 0) {
    const start = Math.max(0, Math.min(Math.round(manifest.totalFrames * 0.55), manifest.totalFrames - len));
    return { f0: start, f1: start + len };
  }
  // Candidate gaps: the bridge after each decision's outcome phase, never inside A..E.
  const gaps: { f0: number; f1: number }[] = [];
  for (let i = 0; i < phases.length; i++) {
    const f0 = phases[i].E.f1;
    const f1 = i + 1 < phases.length ? phases[i + 1].A.f0 : endStart;
    if (f1 > f0) gaps.push({ f0, f1 });
  }
  if (gaps.length === 0) {
    const start = Math.max(0, Math.min(Math.round(manifest.totalFrames * 0.55), manifest.totalFrames - len));
    return { f0: start, f1: start + len };
  }
  const target = manifest.totalFrames * 0.55;
  let best: { f0: number; f1: number } | null = null;
  for (const g of gaps) {
    const fits = g.f1 - g.f0 >= len;
    if (!fits) continue;
    if (!best || Math.abs((g.f0 + g.f1) / 2 - target) < Math.abs((best.f0 + best.f1) / 2 - target)) best = g;
  }
  if (!best) best = gaps.reduce((a, b) => (b.f1 - b.f0 > a.f1 - a.f0 ? b : a), gaps[0]);
  const room = Math.max(1, best.f1 - best.f0);
  const cardLen = Math.min(len, room);
  const start = Math.max(0, Math.min(best.f0 + Math.floor((room - cardLen) / 2), best.f1 - cardLen));
  for (const p of phases) {
    if (start < p.E.f1 && start + cardLen > p.A.f0) {
      throw new Error(`scorecard window ${start}-${start + cardLen} overlaps decision phase ${p.A.f0}-${p.E.f1}`);
    }
  }
  if (start + cardLen > endStart) throw new Error("scorecard overlaps the endcard");
  return { f0: start, f1: start + cardLen };
};

/** One 0.4 s full-frame invert at ~8 s, never on a hesitation silence. */
const interruptWindow = (manifest: Manifest, phases: readonly DecisionPhases[]): FrameWindow => {
  const fps = manifest.fps;
  const len = Math.max(2, Math.round(0.4 * fps));
  let start = Math.min(Math.round(8 * fps), Math.max(0, manifest.totalFrames - len));
  for (const p of phases) {
    const silence = { f0: p.C.f0 - 1, f1: p.C.f1 + 1 };
    if (overlaps({ f0: start, f1: start + len }, silence)) start = silence.f1;
  }
  start = Math.max(0, Math.min(start, manifest.totalFrames - len));
  return { f0: start, f1: start + len };
};

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  manifest: Manifest,
  words: Word[],
  frame: number,
): void {
  const fps = manifest.fps;
  const layout = makeLayout();
  assertBands(layout);

  const phases = getPhases(manifest);
  const tally = tallyAt(phases, frame);

  // 2-frame commit invert + the single 0.4 s pattern interrupt.
  const atCommit = phases.some((p) => frame >= p.commitFrame && frame < p.commitFrame + 2);
  const interrupt = interruptWindow(manifest, phases);
  const inverted = atCommit || (frame >= interrupt.f0 && frame < interrupt.f1);
  const palette = inverted ? invertPalette(PALETTE) : PALETTE;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, layout.width, layout.height);
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, 0, layout.width, layout.height);
  if (inverted) {
    // Palette flash stays inside the safe band so the ink bbox never leaves y 220..1500.
    // layout.safe.top/bottom are exactly those 220/1500 gate bounds (scaled).
    ctx.fillStyle = palette.ground;
    ctx.fillRect(0, layout.safe.top, layout.width, layout.safe.bottom - layout.safe.top);
  }
  drawHalftone(ctx, 0, 0, layout.width, layout.height, {
    cell: 240 * layout.scale,
    alpha: 0.035,
  });

  const chunk = chunkIndex(manifest, words).at(frame / fps);
  const firstA = phases[0]?.A.f0 ?? 0;
  const lastEnd = phases[phases.length - 1]?.endFrame ?? manifest.totalFrames;
  const endBeat = findBeat(manifest, "endcard");
  const endStart = endBeat ? Math.round(endBeat.s * fps) : lastEnd;
  const card = scorecardWindow(manifest, phases);
  const total = manifest.decisions.length;

  let shot: "hook" | "decision" | "resolve" | "scorecard" | "endcard";
  let active: DecisionPhases | null = null;

  if (frame >= card.f0 && frame < card.f1) {
    shot = "scorecard";
  } else if (frame >= endStart) {
    shot = "endcard";
  } else if (frame < firstA) {
    shot = "hook";
  } else {
    active = decisionAt(phases, frame);
    if (!active) shot = "endcard";
    else shot = frame >= active.E.f0 ? "resolve" : "decision";
  }

  switch (shot) {
    case "scorecard":
      drawScoreCard(ctx, {
        frame,
        layout,
        palette,
        tally,
        total,
        nextIndex: Math.min(tally + 1, total),
      });
      break;
    case "endcard":
      drawEndcard(ctx, {
        frame,
        layout,
        palette,
        beat: endBeat,
        tally,
        total,
      });
      break;
    case "hook":
      drawHook(ctx, { frame, layout, palette, beat: findBeat(manifest, "hook"), chunk: null });
      break;
    case "decision":
      drawDecision(ctx, {
        frame,
        layout,
        palette,
        phase: active as DecisionPhases,
        total,
        tally,
        chunk: null,
      });
      break;
    case "resolve":
      drawResolve(ctx, {
        frame,
        layout,
        palette,
        phase: active as DecisionPhases,
        total,
        tally,
        chunk: null,
      });
      break;
  }

  // Karaoke captions, chunks precomputed once per manifest.
  if (chunk) drawCaption(ctx, layout, palette, chunk);
}
