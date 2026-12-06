// drawFrame: the single orchestrator. Frame N is a pure function of
// (manifest, words, N): the only time source is `frame`, resolved to a beat and
// a beat-local `t`. No clock, no randomness, no per-frame mutable state.

import { PALETTE, assertBands, makeLayout, type Layout } from "./layout";
import type { Beat, Manifest, Prop, Word } from "./manifest";
import { BANDS, cameraX, drawBand, mix } from "./parallax";
import { drawProp, placementFor } from "./props";
import { drawStickman, poseAt } from "./rig";
import { chunkAt, chunkIndex } from "./words";
import { drawCaption } from "./text";
import {
  TRANSITION_FRAMES,
  drawTransition,
  slideOffset,
  transitionProgress,
  type TransitionId,
} from "./transitions";
import { FIGURE_HEIGHT, framingFor, type Framing } from "../shots/framing";

/** Beat order decides the transition, so the sequence is fixed by the script. */
const TRANSITION_CYCLE: readonly TransitionId[] = ["wipe", "slide", "flash"];

const LINE_WIDTH = 6;

/**
 * The active beat: s*fps <= frame < e*fps. A frame before the first beat
 * (pre-roll, when the voice starts after frame 0) belongs to the opening beat,
 * and a frame after the last one clamps to the last beat — so frame 0 can never
 * land on the end card.
 */
const beatAt = (manifest: Manifest, frame: number): { beat: Beat; index: number } => {
  const fps = manifest.fps;
  const beats = manifest.beats;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (b.s * fps <= frame && frame < b.e * fps) return { beat: b, index: i };
  }
  const last = beats[beats.length - 1];
  return frame < last.s * fps
    ? { beat: beats[0], index: 0 }
    : { beat: last, index: beats.length - 1 };
};

/** FNV-1a over the name, mixed with the beat index: stable band seeds. */
const seedFor = (name: string, index: number): number => {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
};

const isHex = (c: string): boolean => /^#?[0-9a-fA-F]{3}$|^#?[0-9a-fA-F]{6}$/.test(c);

/** Rig ink: the subject's cast colour when it is a flat hex, else paper. */
const rigColour = (manifest: Manifest, subject: string): string => {
  const member = manifest.cast.find((c) => c.id === subject);
  return member && isHex(member.color) ? member.color : PALETTE.paper;
};

/** A flat contact shadow: one ellipse, palette-derived, no blur. */
const drawContactShadow = (
  ctx: CanvasRenderingContext2D,
  framing: Framing,
  layout: Layout,
  figureHeight: number,
): void => {
  if (framing.scale <= 0) return;
  const rx = figureHeight * 0.32;
  const ry = Math.max(2, figureHeight * 0.045);
  ctx.save();
  ctx.fillStyle = mix(PALETTE.ground, PALETTE.paper, 0.14);
  ctx.beginPath();
  ctx.ellipse(framing.figureX, framing.groundY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  manifest: Manifest,
  words: Word[],
  frame: number,
): void {
  const fps = manifest.fps;
  const layout: Layout = makeLayout();
  assertBands(layout);

  const { beat, index } = beatAt(manifest, frame);
  const t = Math.max(0, frame / fps - beat.s);
  const framing = framingFor(beat.shot, layout);
  const figureHeight = FIGURE_HEIGHT * layout.scale * framing.scale;
  const seed = seedFor(manifest.name, index);

  // Transition state for this beat: the id cycles with beat order, `p` is 0 on
  // the beat's first frame and 1 once the cut has settled. Pre-roll counts as
  // settled, so the opening beat never opens mid-move.
  const startFrame = Math.round(beat.s * fps);
  const id = TRANSITION_CYCLE[index % TRANSITION_CYCLE.length];
  const len = TRANSITION_FRAMES[id];
  const local = frame - startFrame;
  const p = local < 0 ? 1 : Math.min(1, local / len);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, layout.width, layout.height);
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, 0, layout.width, layout.height);

  // The slide cut moves the world, not a curtain: everything drawn from here to
  // the matching restore() is offset, and the uncovered strip keeps the ground
  // fill instead of a paper cover.
  const slide = id === "slide" ? slideOffset(p, layout) : 0;
  ctx.save();
  if (slide !== 0) ctx.translate(slide, 0);

  // Four bands, back to front. `framing.scroll` scales the camera travel, and
  // drawBand applies each band's own multiplier (BANDS[i].mult).
  const bandLayout: Layout = { ...layout, groundY: framing.groundY };
  const camera = cameraX(beat.action, t) * framing.scroll;
  for (let i = 0; i < BANDS.length; i++) {
    drawBand(ctx, BANDS[i].id, camera, bandLayout, seed + i);
  }

  const insert = beat.shot === "insert";
  // An insert with no prop would be an empty frame, so it falls back to the
  // bottle: every insert shot keeps a subject.
  const prop: Prop = insert && beat.prop === "none" ? "bottle" : beat.prop;
  const place = placementFor(prop, framing, layout, t);

  if (insert) {
    // Insert: the prop alone, centred at 1.8x, no rig and no contact shadow.
    drawProp(ctx, prop, place, layout, t);
  } else {
    drawContactShadow(ctx, framing, layout, figureHeight);
    drawProp(ctx, prop, place, layout, t);
    if (framing.scale > 0) {
      const pose = poseAt(beat.action, t, beat.dir);
      drawStickman(
        ctx,
        pose,
        framing.figureX,
        framing.groundY,
        figureHeight,
        rigColour(manifest, beat.subject),
        LINE_WIDTH * layout.scale,
      );
    }
  }

  ctx.restore();

  // Shot transition: the last paint step before the caption, and never opaque.
  if (local >= 0 && local < len) {
    drawTransition(ctx, id, transitionProgress(frame, startFrame, len), layout, PALETTE);
  }

  // Karaoke captions, chunks precomputed once per words array.
  const chunk = chunkAt(chunkIndex(manifest, words), frame / fps);
  if (chunk) drawCaption(ctx, layout, PALETTE, chunk);
}
