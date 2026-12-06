// drawFrame: the single orchestrator. Frame N is a pure function of
// (manifest, words, N): the only time source is `frame`, resolved to a beat and
// a beat-local `t`. No clock, no randomness, no per-frame mutable state.
//
// `renderer` selects the world painter and the figure. "flat" / "facets" /
// "voxel" paint the four parallax bands and draw the bare stick rig; "cartoon"
// paints the street from lib/world.ts (sky, sun, cloud, houses, road) and draws
// the dressed figure from lib/character.ts; "perspective" paints a projected
// sky, floor grid and lit boxes from lib/perspective.ts and sizes the dressed
// figure from its depth. The pose is identical in every mode: only the drawing
// changes, so an action never looks different because of a style.

import { PALETTE, assertBands, makeLayout, type Layout } from "./layout";
import type { Beat, Manifest, Prop, Word } from "./manifest";
import { BANDS, cameraX, drawBand, mix, type BandId } from "./parallax";
import { drawFacetBand } from "./facets";
import { drawVoxelBand } from "./voxels";
import { STYLE } from "./style";
import { drawProp, isStyleProp, placementFor, type Placement } from "./props";
import { drawStickman, poseAt } from "./rig";
import { CUTE_LOOK, drawCuteFigure } from "./character";
import { drawCloud, drawHouses, drawRoad, drawSky, drawSun } from "./world";
import { drawPlot } from "./plot";
import { drawMap } from "./map";
import { drawDiagram, drawPills, drawValueBands, type PillSpec } from "./diagram";
import { drawCallouts, drawPlate, type Callout } from "./callouts";
import { drawInkFrame, drawInkUnderline, drawWash } from "./ink";
import {
  drawBox,
  drawFloor,
  drawSkyPersp,
  makeCamera,
  project,
  type Camera,
} from "./perspective";
import { chunkAt, chunkIndex } from "./words";
import { drawCaption, type CaptionMode } from "./text";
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
 * Perspective props: each vocabulary id as a real-world box (metres), so the
 * same prop reads at a believable size against the 1.72-unit figure. `none`
 * has no box.
 */
const PERSPECTIVE_BOX: Readonly<
  Record<Exclude<Prop, "none">, { w: number; h: number; d: number }>
> = {
  door: { w: 0.9, h: 1.9, d: 0.15 },
  fountain: { w: 0.7, h: 1.1, d: 0.7 },
  machine: { w: 0.8, h: 1.7, d: 0.6 },
  bus: { w: 2.6, h: 2.2, d: 5.0 },
  gate: { w: 1.8, h: 1.4, d: 0.15 },
  bench: { w: 1.6, h: 0.5, d: 0.6 },
  bottle: { w: 0.18, h: 0.5, d: 0.18 },
  label: { w: 0.18, h: 0.5, d: 0.18 },
  light: { w: 0.2, h: 3.0, d: 0.2 },
};

/** Base body colour per prop; the three faces are mixed from it below. */
const PERSPECTIVE_TONE: Readonly<Record<Exclude<Prop, "none">, string>> = {
  door: PALETTE.mid,
  fountain: PALETTE.far,
  machine: PALETTE.mid,
  bus: PALETTE.accent,
  gate: PALETTE.mid,
  bench: PALETTE.far,
  bottle: PALETTE.accent,
  label: PALETTE.accent,
  light: PALETTE.mid,
};

/**
 * The beat's prop as one lit box, parked at x = +1.3 / -1.3 on alternate beats
 * and set back 0.4 units so it never straddles the figure. The light is fixed
 * upper-left, so faces run top > front > right in value.
 */
const drawPerspectiveProp = (
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  cam: Camera,
  prop: Prop,
  index: number,
): void => {
  if (prop === "none") return;
  const size = PERSPECTIVE_BOX[prop];
  const base = PERSPECTIVE_TONE[prop];
  drawBox(
    ctx,
    layout,
    cam,
    index % 2 === 0 ? 1.3 : -1.3,
    0.4,
    size.w,
    size.h,
    size.d,
    mix(base, PALETTE.paper, 0.32),
    base,
    mix(base, PALETTE.ink, 0.22),
    PALETTE.ink,
    4 * layout.scale,
  );
};

/** One band painter: the shared shape of drawBand and the style-mode painters. */
type BandPainter = (
  ctx: CanvasRenderingContext2D,
  band: BandId,
  offsetX: number,
  layout: Layout,
  seed: number,
) => void;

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
  const cartoon = STYLE.renderer === "cartoon";
  const plot = STYLE.renderer === "plot";
  const map = STYLE.renderer === "map";
  const diagram = STYLE.renderer === "diagram";
  const callout = STYLE.renderer === "callout";
  const ink = STYLE.renderer === "ink";
  const perspective = STYLE.renderer === "perspective";
  const cam: Camera | null = perspective
    ? makeCamera(layout, t, Math.max(0.001, beat.e - beat.s))
    : null;
  const base = FIGURE_HEIGHT * layout.scale * framing.scale;
  // Cartoon mode draws the chibi figure at 1.55x the framing height so the big
  // head reads at the reference's size, clamped so the crown (which sits exactly
  // `h` above the feet, see character.ts) never crosses the QA gate. Perspective
  // mode sizes the same figure from its depth: 1.72 world units at the lens
  // scale of the feet point. "flat" / "facets" / "voxel" keep the old height.
  const cartoonHeight = Math.min(base * 1.55, framing.groundY - (layout.safe.top + 12));
  const figureHeight = cartoon
    ? cartoonHeight
    : perspective && cam
      ? 1.72 * project(cam, 0, 0, 0).s
      : base;
  // The plot's presenter is deliberately small: 0.55x the cartoon figure, so
  // the chart stays the subject and the rig only anchors the page.
  const plotFigureHeight = cartoonHeight * 0.55;
  // The map's guide is the same dressed figure at 0.62x the cartoon height,
  // parked at the plate's right edge so the route stays the subject.
  const mapFigureHeight = cartoonHeight * 0.62;
  // The diagram's presenter is smaller still: 0.60x the cartoon height, at the
  // left margin, so the ring and the pills stay the frame's subject.
  const diagramFigureHeight = cartoonHeight * 0.6;
  // The callout's subject stands at the right edge at 0.55x the cartoon height,
  // so the numbered labels stay the frame's subject.
  const calloutFigureHeight = cartoonHeight * 0.55;
  // The ink page's subject is 0.72x the cartoon height, centred on the page so
  // the wash bands, the wobbly border and the underline stay the subject.
  const inkFigureHeight = cartoonHeight * 0.72;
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

  // The world, back to front. `framing.scroll` scales the camera travel, and
  // each painter applies its band's own multiplier (BANDS[i].mult).
  //
  // The style pack's `renderer` selects the world painter only. The rig below
  // (poseAt + a figure painter), the props, the captions and the transitions
  // are identical in every mode — the style changes the world, not the action.
  const bandLayout: Layout = { ...layout, groundY: framing.groundY };
  const camera = cameraX(beat.action, t) * framing.scroll;
  // The cartoon world reads the global clock, not the beat-local one, so the
  // sun's 6 s breath and the cloud's drift never jump on a cut.
  const worldT = frame / fps;
  if (perspective && cam) {
    // A projected world: the sky, then the floor with its road and grid. Both
    // painters clip themselves to the QA band, so the horizon and the floor can
    // sit anywhere the camera puts them without leaking past 220/1500.
    drawSkyPersp(ctx, layout, cam);
    drawFloor(ctx, layout, cam);
  } else if (cartoon) {
    // One clip to the QA band: nothing the cartoon painter draws may ever put
    // a pixel above y 220 or below y 1500 (the sun's disc and rays cross the
    // top by design, exactly as the reference frame is cropped). A 2 px inset
    // absorbs canvas antialiasing so no pixel can land above the 220 gate
    // bound; the bottom stays exactly at safe.bottom.
    const clipTop = layout.safe.top + 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, clipTop, layout.width, layout.safe.bottom - clipTop);
    ctx.clip();
    drawSky(ctx, layout, worldT);
    drawSun(ctx, layout, worldT);
    drawCloud(ctx, layout, worldT);
    drawHouses(ctx, camera, bandLayout, worldT);
    drawRoad(ctx, camera, layout);
    ctx.restore();
  } else if (!plot && !map && !diagram && !callout && !ink) {
    // Only the band-based worlds paint the parallax terrain. The five chart /
    // page painters below own their background completely (chart plate, map
    // plate, value bands, callout plate, ink page), so drawing the four
    // building silhouettes underneath them only leaked dark shapes through
    // their translucent plate. "flat" keeps the bands; "facets" / "voxel" keep
    // their own band painters; "cartoon" / "perspective" never reach here.
    const paint: BandPainter =
      STYLE.renderer === "facets"
        ? (c, b, o, l, s) => drawFacetBand(c, b, o, l, s, PALETTE)
        : STYLE.renderer === "voxel"
          ? (c, b, o, l, s) => drawVoxelBand(c, b, o, l, s, PALETTE)
          : drawBand;
    for (let i = 0; i < BANDS.length; i++) {
      paint(ctx, BANDS[i].id, camera, bandLayout, seed + i);
    }
  }

  // Plot mode paints the graph pack's chart over the bands: the grid, accent
  // axis, self-drawing line and count-up number are the frame's subject. It is
  // still the world painter's job, so it runs before the figure and the prop.
  if (plot) {
    drawPlot(ctx, layout, t, beat.e - beat.s, beat.i * 977 + 13, PALETTE, {
      value: beat.value ?? (beat.i + 1) * 17,
    });
  }

  // Map mode paints the map pack's plate over the bands: the street grid, the
  // accent route, the pin and the ETA card are the frame's subject. Like the
  // plot, it is the world painter's job, so it runs before the figure and prop.
  if (map) {
    drawMap(ctx, layout, t, beat.e - beat.s, beat.i * 977 + 13, PALETTE);
  }

  // Diagram mode is the kurzgesagt pack's world: three flat value bands replace
  // the parallax terrain, the ring diagram is the beat's subject and the beat's
  // own text becomes the label pills. It still runs before the figure and prop.
  if (diagram) {
    drawValueBands(ctx, layout, PALETTE);
    drawDiagram(ctx, layout, t, beat.e - beat.s, beat.i * 977 + 13, PALETTE);
    // Two pills (first three words, last three words) when the line is long
    // enough to split; a single pill with the whole line otherwise.
    const tokens = beat.text.split(/\s+/).filter((word) => word.length > 0);
    const pills: PillSpec[] =
      tokens.length > 3
        ? [
            { text: tokens.slice(0, 3).join(" "), at: 0.05 },
            {
              text: tokens.slice(-3).join(" "),
              at: Math.max(0.55, (beat.e - beat.s) * 0.5),
            },
          ]
        : [{ text: beat.text, at: 0.05 }];
    drawPills(ctx, layout, t, PALETTE, pills);
  }

  // Callout mode is the breakdown pack's world: a near-black plate with a faint
  // grid, an accent rule and numbered callouts built from the beat's own text.
  // It still runs before the figure and prop.
  if (callout) {
    drawPlate(ctx, layout, PALETTE);
    // Up to three callouts of three words each; a short line still gets one.
    const tokens = beat.text.split(/\s+/).filter((word) => word.length > 0);
    const n = Math.min(3, Math.max(1, Math.ceil(tokens.length / 3)));
    const items: Callout[] = Array.from({ length: n }, (_, i) => ({
      n: i + 1,
      text: tokens.slice(i * 3, i * 3 + 3).join(" "),
    }));
    drawCallouts(ctx, layout, t, beat.e - beat.s, PALETTE, items);
  }

  // Ink mode is the dan-koe pack's page: warm wash bands over the light ground
  // and a hand-drawn border, both seeded from the beat so they never jump on a
  // cut. It still runs before the figure and prop.
  if (ink) {
    drawWash(ctx, layout, beat.i * 977 + 13, PALETTE);
    drawInkFrame(ctx, layout, t, beat.i * 977 + 13, PALETTE);
  }

  const insert = beat.shot === "insert";
  // An insert with no prop would be an empty frame, so it falls back to the
  // bottle: every insert shot keeps a subject — but only when this style
  // actually declares the bottle. A pack whose vocabulary is narrower (for
  // example the diagram renderer) keeps its own world as the subject instead
  // of requesting a prop it cannot paint.
  const requested: Prop =
    insert && beat.prop === "none" ? (isStyleProp("bottle") ? "bottle" : "none") : beat.prop;
  // The same manifest drives every style proof, so a script may still name a
  // prop this pack does not declare. Draw the frame without it rather than
  // throwing inside the canvas layout effect.
  const prop: Prop = isStyleProp(requested) ? requested : "none";
  // In cartoon mode the bottle and its label are a small accent at the right
  // edge, not a second figure beside the hero: the reference keeps them clear
  // of the centred caption band, so the footprint is halved (a layout at half
  // scale feeds placementFor) and the prop is parked at 0.80 w. An insert keeps
  // the prop as the frame's subject at its own size. "flat" / "facets" /
  // "voxel" keep the old sizing and placement exactly.
  const edgeProp = cartoon && !insert && (prop === "bottle" || prop === "label");
  const place: Placement = edgeProp
    ? {
        ...placementFor(prop, framing, { ...layout, scale: layout.scale * 0.5 }, t),
        x: 0.8 * layout.width,
      }
    : placementFor(prop, framing, layout, t);

  if (plot) {
    // Plot: a small presenter at the left margin, feet on the contact line and
    // no contact shadow (the chart already gives the page its ground). The
    // required order is figure then prop, unlike the flat world.
    if (framing.scale > 0) {
      const pose = poseAt(beat.action, t, beat.dir);
      drawCuteFigure(
        ctx,
        pose,
        0.2 * layout.width,
        framing.groundY,
        plotFigureHeight,
        CUTE_LOOK,
        LINE_WIDTH * layout.scale,
        beat.dir,
      );
    }
    drawProp(ctx, prop, place, layout, t);
  } else if (map) {
    // Map: the guide stands at 0.78 w with its feet inside the plate and no
    // contact shadow (the plate already grounds it). Figure then prop, like the
    // plot, so the prop never hides the action.
    if (framing.scale > 0) {
      const pose = poseAt(beat.action, t, beat.dir);
      drawCuteFigure(
        ctx,
        pose,
        0.78 * layout.width,
        1330 * layout.scale,
        mapFigureHeight,
        CUTE_LOOK,
        LINE_WIDTH * layout.scale,
        beat.dir,
      );
    }
    drawProp(ctx, prop, place, layout, t);
  } else if (diagram) {
    // Diagram: a small presenter at the left margin, feet on the contact line
    // and no contact shadow (the value bands already ground the page). Figure
    // then prop, like the plot and map, so the prop never hides the action.
    if (framing.scale > 0) {
      const pose = poseAt(beat.action, t, beat.dir);
      drawCuteFigure(
        ctx,
        pose,
        0.2 * layout.width,
        framing.groundY,
        diagramFigureHeight,
        CUTE_LOOK,
        LINE_WIDTH * layout.scale,
        beat.dir,
      );
    }
    drawProp(ctx, prop, place, layout, t);
  } else if (callout) {
    // Callout: the subject stands at 0.80 w with its feet on the contact line
    // and no contact shadow (the plate already grounds it). Figure then prop.
    if (framing.scale > 0) {
      const pose = poseAt(beat.action, t, beat.dir);
      drawCuteFigure(
        ctx,
        pose,
        0.8 * layout.width,
        framing.groundY,
        calloutFigureHeight,
        CUTE_LOOK,
        LINE_WIDTH * layout.scale,
        beat.dir,
      );
    }
    drawProp(ctx, prop, place, layout, t);
  } else if (ink) {
    // Ink: the subject stands centred on the page at 0.72x the cartoon height,
    // feet on the contact line and no contact shadow (the page grounds it). The
    // underline is drawn after the figure so it reads as a pen stroke over the
    // page; the prop then follows, as in every other mode.
    if (framing.scale > 0) {
      const pose = poseAt(beat.action, t, beat.dir);
      drawCuteFigure(
        ctx,
        pose,
        0.5 * layout.width,
        framing.groundY,
        inkFigureHeight,
        CUTE_LOOK,
        LINE_WIDTH * layout.scale,
        beat.dir,
      );
    }
    drawInkUnderline(ctx, layout, t, beat.e - beat.s, beat.i * 977 + 13, PALETTE);
    drawProp(ctx, prop, place, layout, t);
  } else if (perspective && cam) {
    // Perspective: the prop is a real box and the figure is projected at the
    // depth of the origin. An insert keeps the box alone (no figure), exactly
    // like the other modes' prop-only insert.
    drawPerspectiveProp(ctx, layout, cam, prop, index);
    if (!insert && framing.scale > 0) {
      const pose = poseAt(beat.action, t, beat.dir);
      const feet = project(cam, 0, 0, 0);
      drawCuteFigure(
        ctx,
        pose,
        feet.x,
        feet.y,
        figureHeight,
        CUTE_LOOK,
        LINE_WIDTH * layout.scale,
        beat.dir,
      );
    }
  } else if (insert) {
    // Insert: the prop alone, centred at 1.8x, no rig and no contact shadow.
    drawProp(ctx, prop, place, layout, t);
  } else {
    // The cartoon figure paints its own flat contact ellipse, so the frame's
    // palette-derived shadow is only drawn for the stick rig.
    if (!cartoon) drawContactShadow(ctx, framing, layout, figureHeight);
    drawProp(ctx, prop, place, layout, t);
    if (framing.scale > 0) {
      const pose = poseAt(beat.action, t, beat.dir);
      if (cartoon) {
        drawCuteFigure(
          ctx,
          pose,
          framing.figureX,
          framing.groundY,
          figureHeight,
          CUTE_LOOK,
          LINE_WIDTH * layout.scale,
          beat.dir,
        );
      } else {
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
  }

  ctx.restore();

  // Shot transition: the last paint step before the caption, and never opaque.
  if (local >= 0 && local < len) {
    drawTransition(ctx, id, transitionProgress(frame, startFrame, len), layout, PALETTE);
  }

  // Karaoke captions, chunks precomputed once per words array.
  const mode: CaptionMode = cartoon ? "cartoon" : "flat";
  const chunk = chunkAt(chunkIndex(manifest, words), frame / fps);
  if (chunk) drawCaption(ctx, layout, PALETTE, chunk, mode);
}
