// Framing: where the rig stands in each shot size.
//
// The camera never zooms or moves in perspective (references/LOOK.md forbids
// both): a shot size is a flat scale on the rig plus a different contact line.
// Values are design pixels at 1080x1920 and are scaled by `layout.scale`.

import type { Layout } from "../lib/layout";
import type { Shot } from "../lib/manifest";

/** Rig height at scale 1, design pixels (references/LOOK.md: 624 px). */
export const FIGURE_HEIGHT = 624;

export interface Framing {
  /** 0 = no figure (insert); otherwise multiplies FIGURE_HEIGHT * layout.scale */
  scale: number;
  figureX: number;
  groundY: number;
  /** multiplier on the camera travel: a close shot barely scrolls */
  scroll: number;
}

const GROUND_LIFT: Readonly<Record<Shot, number>> = {
  wide: 0,
  medium: 40,
  close: 160,
  insert: 260,
};

const SCALE: Readonly<Record<Shot, number>> = {
  wide: 0.62,
  medium: 0.85,
  close: 1.25,
  insert: 0,
};

const FIGURE_X: Readonly<Record<Shot, number>> = {
  wide: 0.38,
  medium: 0.42,
  close: 0.5,
  insert: 0.5,
};

const SCROLL: Readonly<Record<Shot, number>> = {
  wide: 1,
  medium: 1,
  close: 0.4,
  insert: 0.2,
};

/**
 * Content gate from QA check 9: no ink above y 220 and none below y 1500
 * (design pixels, scaled by `layout.scale`). `GATE_PAD` keeps 8 px of air so
 * encoder ringing on a hard edge never lands outside the gate.
 */
const GATE_PAD = 8;
/** Crown of the head above the contact line, as a fraction of figure height. */
const TOP_FRACTION = 0.95;
/** Contact-shadow radius below the contact line (mirrors drawContactShadow). */
const BOTTOM_FRACTION = 0.045;

/**
 * Framing for one shot. The contact line is clamped so the whole drawn figure
 * fits the 220/1500 gate: the crown sits `TOP_FRACTION` of the figure height
 * above it and the contact shadow `BOTTOM_FRACTION` below, so a shot whose lift
 * would cross a bound is shifted back instead of being allowed to clip. The
 * ground band reads the same `groundY` (see draw.ts), so it moves with the
 * figure. Each shot keeps its own lift: only the shot that would overflow is
 * shifted, and only as far as the gate requires.
 */
export function framingFor(shot: Shot, layout: Layout): Framing {
  const lift = GROUND_LIFT[shot] * layout.scale;
  const figureHeight = FIGURE_HEIGHT * layout.scale * SCALE[shot];
  const pad = GATE_PAD * layout.scale;
  const lowestTop = layout.safe.top + pad + TOP_FRACTION * figureHeight;
  const highestBottom = layout.safe.bottom - pad - BOTTOM_FRACTION * figureHeight;
  const wanted = layout.groundY + lift;
  // A figure taller than the gate cannot satisfy both bounds; keep the crown
  // inside (the leg/shadow overflow is the smaller visual defect).
  const groundY = lowestTop <= highestBottom
    ? Math.min(Math.max(wanted, lowestTop), highestBottom)
    : lowestTop;
  return {
    scale: SCALE[shot],
    figureX: FIGURE_X[shot] * layout.width,
    groundY,
    scroll: SCROLL[shot],
  };
}
