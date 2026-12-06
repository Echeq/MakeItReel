// Shot transitions: three flat, deterministic cuts.
//
// No transition ever paints an opaque full-frame cover. At any progress `p` the
// painted area is one accent bar 60 px wide (wipe), one 25 % accent overlay
// (flash), or nothing at all (slide) — so a beat can never open on a blank
// paper frame.
//
// No state, no easing curves, no clock: `transitionProgress` maps a frame onto
// the beat-local window and the painters read that single number. Re-rendering
// frame N always produces the same pixels.

import { PALETTE, type Layout } from "./layout";

export type TransitionId = "wipe" | "slide" | "flash";

/** Hard lengths, in frames, at 30 fps. */
export const TRANSITION_FRAMES: Readonly<Record<TransitionId, number>> = {
  wipe: 6,
  slide: 8,
  flash: 3,
};

/** Accent bar width for `wipe`, design pixels (scaled by layout.scale). */
const BAR_WIDTH = 60;

/** Fraction of the frame width the scene travels for `slide`. */
const SLIDE_TRAVEL = 0.28;

/**
 * Air between a clipped transition shape and the safe band, design pixels
 * (scaled by `layout.scale`).
 *
 * The wipe bar and the flash overlay used to be clipped exactly at
 * `safe.top` / `safe.bottom` (y 220 / 1500). A hard accent edge sitting on the
 * gate line rings in h264: rendered frames 210 / 435 / 436 / 945 carried ink
 * two rows *above* y 220 (measured max channel distance from the ground
 * `#0E0E10` of 27 / 22, against a tolerance of 12) even though nothing is
 * drawn there. Insetting every clipped shape by 8 px moves the hard edge well
 * inside the band so the ringing dies before it reaches the gate.
 */
const SAFE_INSET = 8;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Progress 0..1 over `len` frames starting at `beatStartFrame`; 0 outside the
 * window (before it, or once the transition has finished).
 */
export function transitionProgress(frame: number, beatStartFrame: number, len: number): number {
  if (len <= 0) return 0;
  const local = frame - beatStartFrame;
  if (local < 0 || local >= len) return 0;
  return clamp01(local / len);
}

/**
 * `slide`: horizontal offset, in canvas px, applied by drawFrame to the whole
 * scene. The scene starts SLIDE_TRAVEL of the frame width to the right
 * (p = 0) and settles at 0 (p = 1). The transition paints nothing at all.
 */
export function slideOffset(p: number, layout: Layout): number {
  return (1 - clamp01(p)) * SLIDE_TRAVEL * layout.width;
}

/**
 * Paint transition `id` at progress `p` (0 = just started, 1 = settled).
 * Never opaque and never full-frame: the wipe is one ~60 px accent bar, the
 * flash is at most 25 % alpha, and the slide has no paint step.
 */
export function drawTransition(
  ctx: CanvasRenderingContext2D,
  id: TransitionId,
  p: number,
  layout: Layout,
  palette: typeof PALETTE,
): void {
  const u = clamp01(p);
  // Inset the clip by SAFE_INSET so no painted edge lands on the 220/1500 gate
  // (see SAFE_INSET: encoder ringing on a boundary edge leaked above it).
  const inset = SAFE_INSET * layout.scale;
  const top = layout.safe.top + inset;
  const bottom = layout.safe.bottom - inset;
  const h = bottom - top;
  if (h <= 0) return;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, layout.width, h);
  ctx.clip();

  switch (id) {
    case "wipe": {
      // One accent bar sweeping left -> right: x runs from -w to width + w, so
      // at any p at most ~60 px of the frame are accent.
      const w = BAR_WIDTH * layout.scale;
      if (w <= 0) break;
      const x = -w + u * (layout.width + 2 * w);
      ctx.fillStyle = palette.accent;
      ctx.fillRect(x, top, w, h);
      break;
    }
    case "slide":
      // Nothing to paint: the motion is the offset in drawFrame (slideOffset).
      break;
    case "flash": {
      // One accent overlay, fading from 25 % to nothing in three frames.
      const alpha = 0.25 * (1 - u);
      if (alpha <= 0) break;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(0, top, layout.width, h);
      break;
    }
  }

  ctx.restore();
}
