// Mid-ground props: flat silhouettes standing next to the figure.
//
// Time sources in this module: exactly two — the `layout` (fixed per output
// size) and `t` (seconds into the current beat). No clock, no Math.random, no
// devicePixelRatio: a prop is a pure function of (prop, placement, t), so
// parallel frame workers agree bit for bit.
//
// Every prop carries ONE small deterministic motion (a closing leaf, a slow
// water line, a swaying chain, …) so a held beat never reads as a still, and
// every footprint is fitted to [safe.top, safe.bottom] before it is drawn.
// Fills only: no gradients, no blur (references/LOOK.md).

import { stylePalette, type Layout } from "./layout";
import type { Prop } from "./manifest";
import { mix } from "./parallax";
import { STYLE, type Style } from "./style";
import type { Framing } from "../shots/framing";

const TAU = Math.PI * 2;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Flat tone: a paper/ground mix, so every prop sits in its pack's palette. */
const tone = (palette: Style["palette"], v: number): string =>
  mix(palette.ground, palette.paper, v);

/**
 * Design-pixel footprint of each prop (1 unit = layout.scale). Footprints are
 * renderer geometry; which ids a pack may actually use is the style's call
 * (`STYLE.props`, resolved into PROP_IDS below).
 */
const SIZE: Readonly<Record<Exclude<Prop, "none">, { w: number; h: number }>> = {
  door: { w: 190, h: 430 },
  fountain: { w: 210, h: 250 },
  machine: { w: 190, h: 390 },
  bus: { w: 520, h: 250 },
  gate: { w: 360, h: 330 },
  bench: { w: 340, h: 150 },
  bottle: { w: 150, h: 470 },
  label: { w: 150, h: 470 },
  light: { w: 220, h: 430 },
};

export interface Placement {
  /** centre x of the footprint, canvas px */
  x: number;
  /** base y: where the prop meets the contact line, canvas px */
  y: number;
  /** design px -> canvas px */
  unit: number;
  /** footprint, canvas px */
  w: number;
  h: number;
}

/**
 * Where `prop` stands for this framing. An `insert` shot (framing.scale === 0)
 * puts the prop alone, centred, at 1.8x: the whole frame is the object. Every
 * other shot parks it beside the figure, on the shot's contact line. The fit is
 * capped so the footprint can never leave [safe.top, safe.bottom].
 */
export function placementFor(
  prop: Prop,
  framing: Framing,
  layout: Layout,
  t: number,
): Placement {
  if (prop === "none") return { x: 0, y: 0, unit: 0, w: 0, h: 0 };
  const size = SIZE[prop];
  const insert = framing.scale <= 0;

  const wanted = insert ? layout.scale * 1.8 : layout.scale * (0.72 + 0.28 * framing.scale);
  const base = Math.min(framing.groundY, layout.safe.bottom);
  const room = Math.max(0, base - layout.safe.top);
  const unit = Math.min(wanted, room / size.h);
  const w = size.w * unit;
  const h = size.h * unit;

  // The bus leaves: a real displacement over the beat, not per-frame jitter.
  const depart = prop === "bus" ? Math.min(t > 0 ? t : 0, 4) * 40 * layout.scale : 0;
  const edge = 24 * layout.scale;
  const wantX = insert
    ? layout.width / 2
    : framing.figureX + 0.26 * layout.width + depart;
  const x = Math.min(
    Math.max(wantX, w / 2 + edge),
    Math.max(w / 2 + edge, layout.width - w / 2 - edge),
  );

  return { x, y: base, unit, w, h };
}

// ---------------------------------------------------------------------------
// Shape helpers (design px, base y = 0, centred on x = 0)
// ---------------------------------------------------------------------------

const box = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void => {
  ctx.fillRect(x, y, w, h);
};

const poly = (ctx: CanvasRenderingContext2D, pts: readonly [number, number][]): void => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
};

const roundedBody = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
};

/** Dark, body and rim tones for one silhouette. */
const INK = (palette: Style["palette"]): string => tone(palette, 0.09);
const BODY = (palette: Style["palette"]): string => tone(palette, 0.17);
const RIM = (palette: Style["palette"]): string => tone(palette, 0.26);

// ---------------------------------------------------------------------------
// Prop painters
// ---------------------------------------------------------------------------

/** Door: two posts, a lintel, and one leaf that swings shut over 1.4 s. */
const drawDoor = (
  ctx: CanvasRenderingContext2D,
  t: number,
  palette: Style["palette"],
): void => {
  // Closing leaf: the free edge travels toward the hinge, then stays shut.
  const open = 1.05 * (1 - clamp01(t / 1.4));
  ctx.fillStyle = INK(palette);
  box(ctx, -95, -430, 22, 430);
  box(ctx, 73, -430, 22, 430);
  box(ctx, -95, -430, 190, 18);

  ctx.fillStyle = palette.ground; // the dark hall behind the leaf
  box(ctx, -73, -412, 146, 412);

  const leafW = 146 * Math.cos(open);
  ctx.fillStyle = BODY(palette);
  box(ctx, -73, -404, leafW, 404);
  ctx.fillStyle = RIM(palette);
  box(ctx, -73, -404, leafW, 14);
  box(ctx, -73 + leafW - 14, -404, 14, 404);
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(-73 + leafW - 24, -206, 7, 0, TAU);
  ctx.fill();
  // Shut line: the leaf edge, always visible.
  ctx.fillStyle = INK(palette);
  box(ctx, -73 + leafW - 6, -404, 6, 404);
};

/** Fountain: a dry basin; one drip falls every 0.9 s and never arrives. */
const drawFountain = (
  ctx: CanvasRenderingContext2D,
  t: number,
  palette: Style["palette"],
): void => {
  const ph = ((t > 0 ? t : 0) % 0.9) / 0.9;
  ctx.fillStyle = INK(palette);
  box(ctx, -16, -170, 32, 170); // pedestal
  ctx.fillStyle = BODY(palette);
  poly(ctx, [
    [-95, -170],
    [95, -170],
    [68, -128],
    [-68, -128],
  ]); // bowl
  ctx.fillStyle = RIM(palette);
  box(ctx, -104, -188, 208, 18); // rim
  ctx.fillStyle = INK(palette);
  box(ctx, -9, -250, 18, 66); // spout
  ctx.fillStyle = RIM(palette);
  box(ctx, -18, -250, 36, 12); // spout mouth
  // The drip: one accent bead, on a 0.9 s cycle, gone for the last quarter.
  if (ph < 0.74) {
    const k = ph / 0.74;
    ctx.fillStyle = palette.accent;
    box(ctx, -4, -238 + k * 48, 8, 8);
  }
  // Dry crack in the bowl, so the basin reads as broken, not just empty.
  ctx.fillStyle = tone(palette, 0.32);
  box(ctx, -46, -152, 92, 3);
};

/** Machine: a vending box whose coin slot blinks on a 1.4 s cycle. */
const drawMachine = (
  ctx: CanvasRenderingContext2D,
  t: number,
  palette: Style["palette"],
): void => {
  const blink = (t > 0 ? t : 0) % 1.4 < 0.18;
  ctx.fillStyle = BODY(palette);
  box(ctx, -95, -390, 190, 390);
  ctx.fillStyle = INK(palette);
  box(ctx, -92, -12, 26, 12);
  box(ctx, 66, -12, 26, 12);
  box(ctx, -66, -352, 132, 120); // display
  ctx.fillStyle = tone(palette, 0.3);
  box(ctx, -52, -334, 76, 10);
  box(ctx, -52, -310, 104, 8);
  ctx.fillStyle = blink ? palette.accent : RIM(palette);
  box(ctx, 22, -232, 62, 10); // coin slot
  ctx.fillStyle = RIM(palette);
  for (let i = 0; i < 3; i++) box(ctx, -62 + i * 42, -196, 26, 18);
  ctx.fillStyle = INK(palette);
  box(ctx, -70, -120, 140, 6); // dispenser flap
};

/** Bus: body, windows, two wheels; placement drifts it away over the beat. */
const drawBus = (
  ctx: CanvasRenderingContext2D,
  _t: number,
  palette: Style["palette"],
): void => {
  ctx.fillStyle = BODY(palette);
  box(ctx, -260, -200, 520, 160);
  ctx.fillStyle = INK(palette);
  box(ctx, -250, -40, 500, 20);
  ctx.fillStyle = tone(palette, 0.3);
  for (let i = 0; i < 5; i++) box(ctx, -226 + i * 92, -184, 66, 54);
  ctx.fillStyle = palette.accent;
  box(ctx, -120, -196, 130, 12); // destination strip
  ctx.fillStyle = INK(palette);
  box(ctx, 74, -140, 12, 120); // door seam
  for (const wx of [-150, 150]) {
    ctx.fillStyle = INK(palette);
    ctx.beginPath();
    ctx.arc(wx, -36, 34, 0, TAU);
    ctx.fill();
    ctx.fillStyle = tone(palette, 0.3);
    ctx.beginPath();
    ctx.arc(wx, -36, 12, 0, TAU);
    ctx.fill();
  }
};

/** Gate: rails, two posts, and a chain that sways 2 degrees. */
const drawGate = (
  ctx: CanvasRenderingContext2D,
  t: number,
  palette: Style["palette"],
): void => {
  ctx.fillStyle = INK(palette);
  box(ctx, -180, -330, 20, 330);
  box(ctx, 160, -330, 20, 330);
  box(ctx, -180, -300, 360, 14);
  box(ctx, -180, -178, 360, 12);
  ctx.fillStyle = BODY(palette);
  for (let i = 0; i < 7; i++) box(ctx, -146 + i * 46, -292, 9, 292);

  const sway = 0.035 * Math.sin((TAU * (t > 0 ? t : 0)) / 3); // ~2 degrees
  ctx.save();
  ctx.translate(0, -246);
  ctx.rotate(sway);
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 4;
  for (let k = 0; k < 9; k++) {
    const x = -56 + k * 14;
    const y = 30 * Math.sin((Math.PI * k) / 8) - 26;
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 5, k % 2 === 0 ? 0.6 : -0.6, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
};

/** Bench: two planks and legs with a 1 px dust sway. */
const drawBench = (
  ctx: CanvasRenderingContext2D,
  t: number,
  palette: Style["palette"],
): void => {
  const sway = Math.sin((TAU * (t > 0 ? t : 0)) / 2.6);
  ctx.save();
  ctx.translate(sway, 0);
  ctx.fillStyle = INK(palette);
  box(ctx, -150, -54, 16, 54);
  box(ctx, 134, -54, 16, 54);
  ctx.fillStyle = BODY(palette);
  box(ctx, -170, -70, 340, 16); // seat
  box(ctx, -166, -150, 332, 12); // backrest
  box(ctx, -166, -126, 332, 8);
  ctx.fillStyle = RIM(palette);
  box(ctx, -170, -70, 340, 4);
  // Dust puff: three 1 px squares riding the same sway.
  ctx.fillStyle = tone(palette, 0.3);
  box(ctx, -120, -190, 4, 4);
  box(ctx, -104, -198, 3, 3);
  box(ctx, -136, -196, 3, 3);
  ctx.restore();
};

/** Bottle body + neck + cap; the water line breathes on a 2.4 s sine. */
const bottleBody = (
  ctx: CanvasRenderingContext2D,
  t: number,
  water: boolean,
  palette: Style["palette"],
): void => {
  ctx.fillStyle = BODY(palette);
  roundedBody(ctx, -75, -380, 150, 380, 28);
  ctx.fill();
  if (water) {
    // Flat water block, clipped to the body, level on a 2.4 s sine.
    const level = -286 + 26 * Math.sin((TAU * (t > 0 ? t : 0)) / 2.4);
    ctx.save();
    roundedBody(ctx, -75, -380, 150, 380, 28);
    ctx.clip();
    ctx.fillStyle = mix(palette.accent, palette.ground, 0.45);
    ctx.fillRect(-75, level, 150, -level);
    ctx.restore();
    ctx.fillStyle = palette.accent;
    ctx.fillRect(-75, level, 150, 4);
  }
  ctx.fillStyle = BODY(palette);
  ctx.fillRect(-22, -452, 44, 74);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(-30, -470, 60, 22);
  ctx.fillStyle = RIM(palette);
  ctx.fillRect(-75, -380, 6, 380);
};

const drawBottle = (
  ctx: CanvasRenderingContext2D,
  t: number,
  palette: Style["palette"],
): void => bottleBody(ctx, t, true, palette);

/** Label: the bottle with its label turned toward camera, slow yaw. */
const drawLabel = (
  ctx: CanvasRenderingContext2D,
  t: number,
  palette: Style["palette"],
): void => {
  const yaw = 0.85 * Math.sin((TAU * (t > 0 ? t : 0)) / 6);
  bottleBody(ctx, t, false, palette);
  const w = Math.max(18, 112 * Math.abs(Math.cos(yaw)));
  ctx.fillStyle = palette.paper;
  ctx.fillRect(-w / 2, -300, w, 150);
  ctx.fillStyle = palette.accent;
  ctx.fillRect(-w / 2 + 6, -286, Math.max(6, w - 12), 10);
  ctx.fillStyle = tone(palette, 0.35);
  ctx.fillRect(-w / 2 + 6, -258, Math.max(6, w - 12), 6);
  ctx.fillRect(-w / 2 + 6, -240, Math.max(6, w * 0.6 - 6), 6);
};

/** Light: a lamp head and a cone with a 3 % flicker. */
const drawLight = (
  ctx: CanvasRenderingContext2D,
  t: number,
  palette: Style["palette"],
): void => {
  const flicker = 1 + 0.03 * Math.sin((TAU * 6.5 * (t > 0 ? t : 0)));
  ctx.fillStyle = tone(palette, 0.12);
  poly(ctx, [
    [-54, -392],
    [54, -392],
    [110, 0],
    [-110, 0],
  ]);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = tone(palette, 0.26);
  poly(ctx, [
    [-36, -392],
    [36, -392],
    [72, 0],
    [-72, 0],
  ]);
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK(palette);
  box(ctx, -6, -392, 12, 392); // pole
  box(ctx, -62, -430, 124, 20); // shade
  ctx.fillStyle = palette.paper;
  box(ctx, -42, -398, 84, 10); // lamp mouth, brightened by the flicker
  ctx.globalAlpha = 0.08 * flicker;
  ctx.fillStyle = palette.paper;
  poly(ctx, [
    [-42, -392],
    [42, -392],
    [104, 0],
    [-104, 0],
  ]);
  ctx.globalAlpha = 1;
};

const PAINTERS: Readonly<
  Record<
    Exclude<Prop, "none">,
    (ctx: CanvasRenderingContext2D, t: number, palette: Style["palette"]) => void
  >
> = {
  door: drawDoor,
  fountain: drawFountain,
  machine: drawMachine,
  bus: drawBus,
  gate: drawGate,
  bench: drawBench,
  bottle: drawBottle,
  label: drawLabel,
  light: drawLight,
};

/**
 * The prop vocabulary, in the order the style pack declares it. The style owns
 * the list (`STYLE.props`); this module only maps each id to its footprint and
 * painter, and a declared id with no painter fails at load instead of drawing
 * nothing. "none" is the absence of a prop, not a painter.
 */
export const PROP_IDS: readonly Exclude<Prop, "none">[] = STYLE.props
  .filter((id) => id !== "none")
  .map((id) => {
    if (!(id in PAINTERS)) {
      throw new Error(`stickman-2d props: style declares prop "${id}", which has no painter`);
    }
    return id as Exclude<Prop, "none">;
  });

const VOCABULARY: ReadonlySet<string> = new Set(PROP_IDS);

/**
 * The prop vocabulary declared by `style`, validated against the painter table
 * the same way the canonical style is at load time.
 */
const vocabularyFor = (style: Style): ReadonlySet<string> => {
  const ids = style.props.filter((id) => id !== "none");
  for (const id of ids) {
    if (!(id in PAINTERS)) {
      throw new Error(`stickman-2d props: style declares prop "${id}", which has no painter`);
    }
  }
  return new Set(ids);
};

/** True when the style pack declares `id` (or it is "none"). */
export function isStyleProp(id: string, style: Style = STYLE): id is Prop {
  const vocabulary = style === STYLE ? VOCABULARY : vocabularyFor(style);
  return id === "none" || vocabulary.has(id);
}

/**
 * Paint `prop` at `p`. Design pixels are laid out with the base on (0, 0) and
 * the footprint centred on x = 0, then scaled by `p.unit`; a clip to the safe
 * band keeps every prop inside [safe.top, safe.bottom] by construction.
 *
 * The caller resolves the style's vocabulary (`isStyleProp`) and passes the
 * palette explicitly; no painter reads the module defaults, so a pack's tones
 * reach every prop. The trailing palette default exists only for a direct
 * caller that has no style (a still harness) and reproduces the canonical look.
 */
export function drawProp(
  ctx: CanvasRenderingContext2D,
  prop: Prop,
  p: Placement,
  layout: Layout,
  t: number,
  palette: Style["palette"] = stylePalette(),
): void {
  if (prop === "none" || p.unit <= 0) return;
  if (!(prop in PAINTERS)) {
    throw new Error(`stickman-2d props: "${prop}" has no painter`);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, layout.safe.top, layout.width, layout.safe.bottom - layout.safe.top);
  ctx.clip();
  ctx.translate(p.x, p.y);
  ctx.scale(p.unit, p.unit);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  PAINTERS[prop](ctx, t, palette);
  ctx.restore();
}
