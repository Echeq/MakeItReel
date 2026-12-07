// Style registry: the renderer seam (phase 2).
//
// One hooks object per renderer id. `drawFrame` in draw.ts owns the shared
// frame shell (ground, world, transition, caption) and executes, in order, the
// `steps` array each style declares for the slots between the world and the
// transition: shadow, prop, figure and (for ink) the underline. The registry is
// the only place a style's paint order lives, so the runner carries no
// per-renderer order checks.
//
// Every hook below reproduces exactly the painter calls, the figure-height
// multipliers, the x/y placements, the shadow rule and the insert rule that used
// to live inline in draw.ts. Nothing here adds, drops or reorders a paint: the
// pose is identical in every mode, only the drawing changes.
//
// Determinism is unchanged: a hook is a pure function of (layout, scene,
// framing). No clock, no Math.random, no per-frame mutable state.

import { PALETTE, stylePalette, type Layout } from "./layout";
import { STYLE, type Style } from "./style";
import type { Beat, Manifest, Prop, Word } from "./manifest";
import type { Placement } from "./props";
import { cameraX, drawBand, mix, styleBands, type BandId } from "./parallax";
import { drawFacetBand } from "./facets";
import { drawVoxelBand } from "./voxels";
import { drawCloud, drawHouses, drawRoad, drawSky, drawSun } from "./world";
import { drawPlot } from "./plot";
import { drawMap } from "./map";
import { drawDiagram, drawPills, drawValueBands, type PillSpec } from "./diagram";
import { drawCallouts, drawPlate, type Callout } from "./callouts";
import { drawInkFrame, drawInkUnderline, drawWash } from "./ink";
import { drawBox, drawFloor, drawSkyPersp, makeCamera, project } from "./perspective";
import { FIGURE_HEIGHT, framingFor, type Framing } from "../shots/framing";

/** Everything one frame knows, resolved by drawFrame before any paint. */
export interface Scene {
  manifest: Manifest;
  words: Word[];
  frame: number;
  beat: Beat;
  t: number;
  beatDur: number;
  layout: Layout;
}

/**
 * The figure slot. `draw:false` means "no figure this frame" (insert shots and
 * any shot whose framing scale is 0); `cute` selects the dressed chibi painter
 * over the bare stick rig; `shadow` is the flat contact ellipse, drawn before
 * the figure (the cartoon figure paints its own).
 */
export interface FigurePlan {
  draw: boolean;
  height: number;
  x: number;
  y: number;
  shadow: boolean;
  cute: boolean;
}

/**
 * One paint step after the world. `shadow` is the flat contact ellipse (only
 * painted when the figure plan asks and the figure is drawn), `prop` is the
 * beat's prop, `figure` is the rig/chibi and `underline` is the ink page's pen
 * stroke. A style declares the exact array its old inline branch used, so the
 * runner never guesses a z-order.
 */
export type PaintStep = "shadow" | "prop" | "figure" | "underline";

/** How a style paints its prop slot; defaults to the flat silhouette. */
export type PropPainter = (
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  scene: Scene,
  prop: Prop,
  place: Placement,
) => void;

/**
 * One renderer's hooks. `world` paints behind the action, `steps` fixes the
 * back-to-front order of the shared slots, `figure` plans the figure and the
 * optional `prop` overrides the prop painter (the projected box needs one).
 */
export interface StyleHooks {
  id: string;
  steps: readonly PaintStep[];
  world(ctx: CanvasRenderingContext2D, layout: Layout, scene: Scene): void;
  figure(layout: Layout, scene: Scene, framing: Framing): FigurePlan;
  prop?: PropPainter;
}

/* --------------------------------------------------------------- helpers -- */

/** One band painter: the shared shape of drawBand and the style-mode painters. */
type BandPainter = (
  ctx: CanvasRenderingContext2D,
  band: BandId,
  offsetX: number,
  layout: Layout,
  seed: number,
) => void;

/** FNV-1a over the name, mixed with the beat index: stable band seeds. */
const seedFor = (name: string, index: number): number => {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0;
};

/** The frame's camera travel, scaled by the shot's scroll multiplier. */
const cameraTravel = (scene: Scene, framing: Framing): number =>
  cameraX(scene.beat.action, scene.t) * framing.scroll;

/**
 * The style's parallax bands, back to front: `framing.scroll` scales the camera
 * travel and each painter applies its band's own multiplier (`bands[i].mult`).
 * `bands` is the pack's table, in the order `style.json` declares.
 */
const paintBands = (
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  scene: Scene,
  paint: BandPainter,
  bands: Style["bands"],
): void => {
  const framing = framingFor(scene.beat.shot, layout);
  const bandLayout: Layout = { ...layout, groundY: framing.groundY };
  const camera = cameraTravel(scene, framing);
  const seed = seedFor(scene.manifest.name, scene.beat.i);
  for (let i = 0; i < bands.length; i++) {
    paint(ctx, bands[i].id, camera, bandLayout, seed + i);
  }
};

/** The dressed figure at 1.55x the framing height, clamped under the crown gate. */
const dressedHeight = (layout: Layout, framing: Framing): number => {
  const base = FIGURE_HEIGHT * layout.scale * framing.scale;
  return Math.min(base * 1.55, framing.groundY - (layout.safe.top + 12));
};

/** The perspective camera for this beat: one pinhole, panning over the beat. */
const beatCamera = (layout: Layout, scene: Scene) =>
  makeCamera(layout, scene.t, Math.max(0.001, scene.beatDur));

/** Beat seed used by every self-drawing painter (plot, map, diagram, ink). */
const beatSeed = (scene: Scene): number => scene.beat.i * 977 + 13;

/* -------------------------------------------------------- projected prop -- */

/**
 * Perspective props: each vocabulary id as a real-world box (metres), so the
 * same prop reads at a believable size against the 1.72-unit figure. `none`
 * has no box.
 */
const PERSPECTIVE_BOX: Readonly<Record<Exclude<Prop, "none">, { w: number; h: number; d: number }>> = {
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

/** Base body colour per prop, mixed from the style's table below. */
const perspectiveTone = (
  palette: Style["palette"],
): Readonly<Record<Exclude<Prop, "none">, string>> => ({
  door: palette.mid,
  fountain: palette.far,
  machine: palette.mid,
  bus: palette.accent,
  gate: palette.mid,
  bench: palette.far,
  bottle: palette.accent,
  label: palette.accent,
  light: palette.mid,
});

/**
 * The beat's prop as one lit box, parked at x = +1.3 / -1.3 on alternate beats
 * and set back 0.4 units so it never straddles the figure. The light is fixed
 * upper-left, so faces run top > front > right in value.
 *
 * The box belongs to the camera's world, so drawFrame paints it before the
 * figure, exactly as it did inline. `palette` is the style's colour table; it
 * defaults to the canonical one so an omitted argument keeps today's bytes.
 */
export function drawPerspectiveProp(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  scene: Scene,
  prop: Prop,
  palette: Style["palette"] = PALETTE,
): void {
  if (prop === "none") return;
  const size = PERSPECTIVE_BOX[prop];
  const base = perspectiveTone(palette)[prop];
  drawBox(
    ctx,
    layout,
    beatCamera(layout, scene),
    scene.beat.i % 2 === 0 ? 1.3 : -1.3,
    0.4,
    size.w,
    size.h,
    size.d,
    mix(base, palette.paper, 0.32),
    base,
    mix(base, palette.ink, 0.22),
    palette.ink,
    4 * layout.scale,
  );
}

/**
 * The ink page's underline: a pen stroke over the page, painted after the
 * figure so it reads as ink laid on top, and before the prop. `palette` is the
 * style's colour table; it defaults to the canonical one.
 */
export function drawInkStroke(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  scene: Scene,
  palette: Style["palette"] = PALETTE,
): void {
  drawInkUnderline(ctx, layout, scene.t, scene.beatDur, beatSeed(scene), palette);
}

/* --------------------------------------------------------------- registry -- */

/**
 * The per-renderer hooks table for `style`. Pure: one fresh object per call,
 * every painter closed over that style's palette and bands — nothing below
 * reads the module-level default. An omitted argument yields the canonical
 * `STYLE`, so `STYLE_HOOKS` reproduces today's bytes exactly.
 */
export function makeStyleHooks(style: Style = STYLE): Record<string, StyleHooks> {
  const palette = stylePalette(style);
  const bands = styleBands(style);

  // One painter per renderer's band mode: each closes over this style's table,
  // so the same band id paints the pack's colours instead of the default's.
  const flatBand: BandPainter = (c, b, o, l, s) => drawBand(c, b, o, l, s, palette, bands);
  const facetBand: BandPainter = (c, b, o, l, s) =>
    drawFacetBand(c, b, o, l, s, palette, bands);
  const voxelBand: BandPainter = (c, b, o, l, s) =>
    drawVoxelBand(c, b, o, l, s, palette, bands);

  return {
    // Canonical four-band world; the bare stick rig inked with the subject's
    // cast colour and no contact-shadow exclusion.
    flat: {
      id: "flat",
      // Old flat branch: contact shadow, prop, figure. The prop goes behind the
      // figure so a large silhouette never hides the action.
      steps: ["shadow", "prop", "figure"],
      world: (ctx, layout, scene) => paintBands(ctx, layout, scene, flatBand, bands),
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: FIGURE_HEIGHT * layout.scale * framing.scale,
        x: framing.figureX,
        y: framing.groundY,
        shadow: true,
        cute: false,
      }),
    },

    // Cheerful street: sky, sun, cloud, houses and road, clipped to the QA band.
    // The dressed chibi figure paints its own contact ellipse, so no shadow here.
    cartoon: {
      id: "cartoon",
      // Old cartoon branch: the chibi paints its own ellipse, so prop then figure.
      steps: ["prop", "figure"],
      world: (ctx, layout, scene) => {
        const framing = framingFor(scene.beat.shot, layout);
        const bandLayout: Layout = { ...layout, groundY: framing.groundY };
        const camera = cameraTravel(scene, framing);
        // The cartoon world reads the global clock, not the beat-local one, so the
        // sun's 6 s breath and the cloud's drift never jump on a cut.
        const worldT = scene.frame / scene.manifest.fps;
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
      },
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: dressedHeight(layout, framing),
        x: framing.figureX,
        y: framing.groundY,
        shadow: false,
        cute: true,
      }),
    },

    // Flat-shaded low-poly terrain on the same four bands.
    facets: {
      id: "facets",
      steps: ["shadow", "prop", "figure"],
      world: (ctx, layout, scene) => paintBands(ctx, layout, scene, facetBand, bands),
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: FIGURE_HEIGHT * layout.scale * framing.scale,
        x: framing.figureX,
        y: framing.groundY,
        shadow: true,
        cute: false,
      }),
    },

    // Isometric voxel blocks on the same four bands.
    voxel: {
      id: "voxel",
      steps: ["shadow", "prop", "figure"],
      world: (ctx, layout, scene) => paintBands(ctx, layout, scene, voxelBand, bands),
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: FIGURE_HEIGHT * layout.scale * framing.scale,
        x: framing.figureX,
        y: framing.groundY,
        shadow: true,
        cute: false,
      }),
    },

    // Projected world: sky, then the floor with its road and grid. Both painters
    // clip themselves to the QA band. The figure is sized by its depth: 1.72
    // world units at the lens scale of the feet point. The prop box is painted by
    // drawFrame before this figure (the prop painter below).
    perspective: {
      id: "perspective",
      // Old perspective branch: the projected box belongs to the camera's world,
      // so it paints before the figure; the box painter replaces the flat prop.
      steps: ["prop", "figure"],
      prop: (ctx, layout, scene, prop) => drawPerspectiveProp(ctx, layout, scene, prop, palette),
      world: (ctx, layout, scene) => {
        const cam = beatCamera(layout, scene);
        drawSkyPersp(ctx, layout, cam, palette);
        drawFloor(ctx, layout, cam, palette);
      },
      figure: (layout, scene, framing) => {
        if (framing.scale <= 0 || scene.beat.shot === "insert") {
          return { draw: false, height: 0, x: 0, y: 0, shadow: false, cute: true };
        }
        const cam = beatCamera(layout, scene);
        const feet = project(cam, 0, 0, 0);
        return {
          draw: true,
          height: 1.72 * feet.s,
          x: feet.x,
          y: feet.y,
          shadow: false,
          cute: true,
        };
      },
    },

    // The graph pack's chart: grid, accent axis, self-drawing line and count-up
    // number over the bands. A small presenter at the left margin, no shadow.
    plot: {
      id: "plot",
      // The chart is the subject: figure then prop, so the prop never hides it.
      steps: ["figure", "prop"],
      world: (ctx, layout, scene) => {
        paintBands(ctx, layout, scene, flatBand, bands);
        drawPlot(ctx, layout, scene.t, scene.beatDur, beatSeed(scene), palette, {
          value: scene.beat.value ?? (scene.beat.i + 1) * 17,
        });
      },
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: dressedHeight(layout, framing) * 0.55,
        x: 0.2 * layout.width,
        y: framing.groundY,
        shadow: false,
        cute: true,
      }),
    },

    // The map pack's plate: street grid, self-drawing route, pin and ETA card. The
    // guide stands at 0.78 w with its feet inside the plate and no shadow.
    map: {
      id: "map",
      steps: ["figure", "prop"],
      world: (ctx, layout, scene) => {
        paintBands(ctx, layout, scene, flatBand, bands);
        drawMap(ctx, layout, scene.t, scene.beatDur, beatSeed(scene), palette);
      },
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: dressedHeight(layout, framing) * 0.62,
        x: 0.78 * layout.width,
        y: 1330 * layout.scale,
        shadow: false,
        cute: true,
      }),
    },

    // The kurzgesagt pack's world: three flat value bands, the ring diagram and
    // the beat's own text as label pills. A small presenter at the left margin.
    diagram: {
      id: "diagram",
      steps: ["figure", "prop"],
      world: (ctx, layout, scene) => {
        drawValueBands(ctx, layout, palette);
        drawDiagram(ctx, layout, scene.t, scene.beatDur, beatSeed(scene), palette);
        // Two pills (first three words, last three words) when the line is long
        // enough to split; a single pill with the whole line otherwise.
        const tokens = scene.beat.text.split(/\s+/).filter((word) => word.length > 0);
        const pills: PillSpec[] =
          tokens.length > 3
            ? [
                { text: tokens.slice(0, 3).join(" "), at: 0.05 },
                {
                  text: tokens.slice(-3).join(" "),
                  at: Math.max(0.55, scene.beatDur * 0.5),
                },
              ]
            : [{ text: scene.beat.text, at: 0.05 }];
        drawPills(ctx, layout, scene.t, palette, pills);
      },
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: dressedHeight(layout, framing) * 0.6,
        x: 0.2 * layout.width,
        y: framing.groundY,
        shadow: false,
        cute: true,
      }),
    },

    // The breakdown pack's plate: near-black ground, faint grid, accent rule and
    // numbered callouts built from the beat's own text. The subject stands at
    // 0.80 w, no shadow.
    callout: {
      id: "callout",
      steps: ["figure", "prop"],
      world: (ctx, layout, scene) => {
        drawPlate(ctx, layout, palette);
        // Up to three callouts of three words each; a short line still gets one.
        const tokens = scene.beat.text.split(/\s+/).filter((word) => word.length > 0);
        const n = Math.min(3, Math.max(1, Math.ceil(tokens.length / 3)));
        const items: Callout[] = Array.from({ length: n }, (_, i) => ({
          n: i + 1,
          text: tokens.slice(i * 3, i * 3 + 3).join(" "),
        }));
        drawCallouts(ctx, layout, scene.t, scene.beatDur, palette, items);
      },
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: dressedHeight(layout, framing) * 0.55,
        x: 0.8 * layout.width,
        y: framing.groundY,
        shadow: false,
        cute: true,
      }),
    },

    // The dan-koe pack's page: warm wash bands over the light ground and a
    // hand-drawn border, both seeded from the beat so they never jump on a cut.
    // The subject is centred at 0.72x and its underline is drawn after it
    // (drawInkStroke, which drawFrame hands this style's palette).
    ink: {
      id: "ink",
      // Old ink branch: figure, then the pen underline, then the prop.
      steps: ["figure", "underline", "prop"],
      world: (ctx, layout, scene) => {
        drawWash(ctx, layout, beatSeed(scene), palette);
        drawInkFrame(ctx, layout, scene.t, beatSeed(scene), palette);
      },
      figure: (layout, scene, framing) => ({
        draw: framing.scale > 0,
        height: dressedHeight(layout, framing) * 0.72,
        x: 0.5 * layout.width,
        y: framing.groundY,
        shadow: false,
        cute: true,
      }),
    },
  };
}

/** The canonical registry: exactly the object `makeStyleHooks(STYLE)` returns. */
export const STYLE_HOOKS: Record<string, StyleHooks> = makeStyleHooks(STYLE);
