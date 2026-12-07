// drawFrame: the single orchestrator. Frame N is a pure function of
// (manifest, words, N): the only time source is `frame`, resolved to a beat and
// a beat-local `t`. No clock, no randomness, no per-frame mutable state.
//
// The style layer is a registry (lib/styles.ts): `STYLE.renderer` selects one
// hooks object, `hooks.world` paints the world behind the action, `hooks.steps`
// fixes the order of the shadow/prop/figure/underline slots and `hooks.figure`
// plans the figure. The shared shell (ground, world, transition, caption) is the
// same in every mode and only the declared steps differ, so a style can never
// change the pose — an action never looks different because of a style.

import { assertBands, makeLayout, stylePalette, type Layout } from "./layout";
import type { Beat, Manifest, Prop, Word } from "./manifest";
import { mix } from "./parallax";
import { STYLE, type Style } from "./style";
import { drawProp, isStyleProp, placementFor, type Placement } from "./props";
import { drawStickman, poseAt } from "./rig";
import { CUTE_LOOK, drawCuteFigure } from "./character";
import { chunkAt, chunkIndex } from "./words";
import { drawCaption, type CaptionMode } from "./text";
import {
  TRANSITION_FRAMES,
  drawTransition,
  slideOffset,
  transitionProgress,
  type TransitionId,
} from "./transitions";
import { framingFor, type Framing } from "../shots/framing";
import {
  makeStyleHooks,
  drawInkStroke,
  type PropPainter,
  type Scene,
} from "./styles";

/** Beat order decides the transition, so the sequence is fixed by the script. */
const TRANSITION_CYCLE: readonly TransitionId[] = ["wipe", "slide", "flash"];

const LINE_WIDTH = 6;

interface BeatAt {
  beat: Beat;
  index: number;
}

/**
 * The active beat: s*fps <= frame < e*fps. A frame before the first beat
 * (pre-roll, when the voice starts after frame 0) belongs to the opening beat,
 * and a frame after the last one clamps to the last beat — so frame 0 can never
 * land on the end card.
 */
const beatAt = (manifest: Manifest, frame: number): BeatAt => {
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

const isHex = (c: string): boolean => /^#?[0-9a-fA-F]{3}$|^#?[0-9a-fA-F]{6}$/.test(c);

/** Rig ink: the subject's cast colour when it is a flat hex, else paper. */
const rigColour = (manifest: Manifest, subject: string, palette: Style["palette"]): string => {
  const member = manifest.cast.find((c) => c.id === subject);
  return member && isHex(member.color) ? member.color : palette.paper;
};

/** A flat contact shadow: one ellipse, palette-derived, no blur. */
const drawContactShadow = (
  ctx: CanvasRenderingContext2D,
  framing: Framing,
  layout: Layout,
  figureHeight: number,
  palette: Style["palette"],
): void => {
  if (framing.scale <= 0) return;
  const rx = figureHeight * 0.32;
  const ry = Math.max(2, figureHeight * 0.045);
  ctx.save();
  ctx.fillStyle = mix(palette.ground, palette.paper, 0.14);
  ctx.beginPath();
  ctx.ellipse(framing.figureX, framing.groundY, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

/** The default prop slot: the flat silhouette, placed by the shot's framing. */
const flatPropPainter =
  (palette: Style["palette"]): PropPainter =>
  (ctx, layout, scene, prop, place) => {
    drawProp(ctx, prop, place, layout, scene.t, palette);
  };

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  manifest: Manifest,
  words: Word[],
  frame: number,
  style: Style = STYLE,
): void {
  const fps = manifest.fps;
  const layout: Layout = makeLayout();
  assertBands(layout);
  const palette = stylePalette(style);
  const figure = style.figure;

  const { beat, index } = beatAt(manifest, frame);
  const t = Math.max(0, frame / fps - beat.s);
  const framing = framingFor(beat.shot, layout);
  const scene: Scene = {
    manifest,
    words,
    frame,
    beat,
    t,
    beatDur: beat.e - beat.s,
    layout,
  };
  // The selected style: one hooks object per renderer id. Its `world` owns the
  // background and its `figure` plans the figure slot; everything between them
  // is shared, so an action never looks different because of a style.
  const hooksFor = makeStyleHooks(style);
  const hooks = hooksFor[style.renderer] ?? hooksFor.flat;

  // Transition state for this beat: the id cycles with beat order, `p` is 0 on
  // the beat's first frame and 1 once the cut has settled. Pre-roll counts as
  // settled, so the opening beat never opens mid-move.
  const startFrame = Math.round(beat.s * fps);
  const id = TRANSITION_CYCLE[index % TRANSITION_CYCLE.length];
  const len = TRANSITION_FRAMES[id];
  const local = frame - startFrame;
  const p = local < 0 ? 1 : Math.min(1, local / len);

  // The beat's prop, resolved before any paint: an insert with no prop would be
  // an empty frame, so it falls back to the bottle — but only when this style
  // actually declares the bottle. A pack whose vocabulary is narrower (for
  // example the diagram renderer) keeps its own world as the subject instead of
  // requesting a prop it cannot paint. The same manifest drives every style
  // proof, so a script may still name a prop this pack does not declare: draw
  // the frame without it rather than throwing inside the canvas layout effect.
  const insert = beat.shot === "insert";
  const requested: Prop =
    insert && beat.prop === "none"
      ? isStyleProp("bottle", style)
        ? "bottle"
        : "none"
      : beat.prop;
  const prop: Prop = isStyleProp(requested, style) ? requested : "none";
  // In cartoon mode the bottle and its label are a small accent at the right
  // edge, not a second figure beside the hero: the reference keeps them clear of
  // the centred caption band, so the footprint is halved (a layout at half scale
  // feeds placementFor) and the prop is parked at 0.80 w. An insert keeps the
  // prop as the frame's subject at its own size. "flat" / "facets" / "voxel"
  // keep the old sizing and placement exactly.
  const edgeProp =
    hooks.id === "cartoon" && !insert && (prop === "bottle" || prop === "label");
  const place: Placement = edgeProp
    ? {
        ...placementFor(prop, framing, { ...layout, scale: layout.scale * 0.5 }, t),
        x: 0.8 * layout.width,
      }
    : placementFor(prop, framing, layout, t);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, layout.width, layout.height);
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, layout.width, layout.height);

  // The slide cut moves the world, not a curtain: everything drawn from here to
  // the matching restore() is offset, and the uncovered strip keeps the ground
  // fill instead of a paper cover.
  const slide = id === "slide" ? slideOffset(p, layout) : 0;
  ctx.save();
  if (slide !== 0) ctx.translate(slide, 0);

  // The world, back to front. The style's hooks paint its whole background:
  // parallax bands, cartoon street, projected camera floor, chart, map plate,
  // value bands, callout plate or ink page. The rig, props, captions and
  // transitions below are identical in every mode.
  hooks.world(ctx, layout, scene);

  // The figure plan is pure, so it is resolved before the slots run: both the
  // shadow and figure steps read it. Each style declares its own `steps` array
  // — the exact order its old inline branch used — and the runner executes it
  // verbatim, so no renderer id is consulted for z-order.
  const plan = hooks.figure(layout, scene, framing);
  const paintProp = hooks.prop ?? flatPropPainter(palette);

  for (const step of hooks.steps) {
    if (step === "shadow") {
      if (plan.draw && plan.shadow) {
        drawContactShadow(ctx, framing, layout, plan.height, palette);
      }
    } else if (step === "prop") {
      paintProp(ctx, layout, scene, prop, place);
    } else if (step === "underline") {
      drawInkStroke(ctx, layout, scene, palette);
    } else {
      // Figure slot: the plan says whether this frame has a figure at all
      // (insert shots do not), whether it is the dressed chibi or the bare rig.
      if (!plan.draw) continue;
      const pose = poseAt(beat.action, t, beat.dir);
      if (plan.cute) {
        drawCuteFigure(
          ctx,
          pose,
          plan.x,
          plan.y,
          plan.height,
          CUTE_LOOK,
          LINE_WIDTH * layout.scale,
          beat.dir,
        );
      } else {
        drawStickman(
          ctx,
          pose,
          plan.x,
          plan.y,
          plan.height,
          rigColour(manifest, beat.subject, palette),
          LINE_WIDTH * layout.scale,
          figure,
        );
      }
    }
  }

  ctx.restore();

  // Shot transition: the last paint step before the caption, and never opaque.
  if (local >= 0 && local < len) {
    drawTransition(ctx, id, transitionProgress(frame, startFrame, len), layout, palette);
  }

  // Karaoke captions, chunks precomputed once per words array.
  const mode: CaptionMode = hooks.id === "cartoon" ? "cartoon" : "flat";
  const chunk = chunkAt(chunkIndex(manifest, words), frame / fps);
  if (chunk) drawCaption(ctx, layout, palette, chunk, mode);
}
