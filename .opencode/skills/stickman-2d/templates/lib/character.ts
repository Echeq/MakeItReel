// Cute flat-cartoon character: same pose contract as the stickman rig, but a
// dressed, friendly figure instead of a bare stick.
//
// Reference: the "doors" style still (third-party research, not shipped with this repo) — a big
// white head with a 7 px black outline, a blue polka-dot bandana with two knot
// tails, oversized white eyes with black pupils, a small open mouth, a
// saturated mustard shirt with a darker hem and pocket, black stick limbs and
// tiny rounded shoes.
//
// This module only replaces the *drawing*. The pose (joint angles, lean, head
// tilt, lift) still comes from poseAt() in ./rig.ts, so a figure can be swapped
// between the stick rig and this look without touching the animation.
//
// Time sources: none. Everything is a pure function of (pose, x, y, height,
// look, lineWidth, dir). No clock, no Math.random: the bandana dots are a fixed
// table and the knot sway reads pose.lean. No gradients and no shadows except
// the single flat contact ellipse under the feet.
//
// All geometry is expressed as a fraction of `height` (or of the head radius,
// which is itself `look.headRadius * height`), and all ink widths scale with
// `lineWidth`, so the figure is resolution independent.

import type { Dir } from "./manifest";
import type { Pose } from "./rig";

/**
 * The palette and proportions of one cute figure. `headRadius` is a fraction of
 * the total height (0.17 is the reference's big cartoon head: the diameter is
 * ~0.34 of the figure, inside the reference's 0.35-0.40 window). `outlineWidth`
 * is the look's nominal ink width in design pixels: the passed `lineWidth`
 * carries the layout scale, and the two compose one-to-one at the canonical
 * 6 px / 1080-wide design. `outlineWidth` 7 therefore draws the default ink one
 * sixth bolder than the 6 px contract.
 */
export interface Look {
  skin: string;
  skinOutline: string;
  shirt: string;
  shirtTrim: string;
  bandana: string;
  bandanaDot: string;
  outline: string;
  outlineWidth: number;
  /** fraction of total height, default 0.17 */
  headRadius: number;
}

/** Reference palette: warm off-white skin, mustard shirt, blue bandana. */
export const CUTE_LOOK: Look = {
  skin: "#FBFAF3",
  skinOutline: "#D9533B",
  shirt: "#F2A93B",
  shirtTrim: "#8A4B1F",
  bandana: "#2F5FD0",
  bandanaDot: "#FFFFFF",
  outline: "#141414",
  outlineWidth: 7,
  headRadius: 0.17,
};

const TAU = Math.PI * 2;

/** Eye whites are fixed white in the reference; the Look carries the rest. */
const EYE_WHITE = "#FFFFFF";

/** Ground shadow alpha and the reference ink black for it. */
const SHADOW_ALPHA = 0.18;

interface Pt {
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Segment end from a start point, length and absolute angle (0 = down, +x forward). */
const limbEnd = (from: Pt, len: number, angle: number): Pt => ({
  x: from.x + len * Math.sin(angle),
  y: from.y + len * Math.cos(angle),
});

/** Rounded-rectangle path; the caller owns beginPath(). */
const roundRectPath = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void => {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
};

/** Shoe: a small rounded block in ink, at the ankle, toe toward `dirSign`. */
const drawShoe = (
  ctx: CanvasRenderingContext2D,
  ankle: Pt,
  height: number,
  dirSign: number,
  look: Look,
): void => {
  const w = 0.038 * height;
  const h = 0.021 * height;
  const cx = ankle.x + dirSign * 0.008 * height;
  const cy = ankle.y + 0.004 * height;
  ctx.beginPath();
  roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = look.outline;
  ctx.fill();
};

/**
 * Draw the cute figure with its feet at (x, y). `height` is the total height in
 * px; `lineWidth` is the pack's ink scale (6 at the 1080-wide design).
 *
 * `dir` only aims the pupils and the shoe toes and puts the bandana knot on the
 * trailing side; the pose itself is already mirrored by poseAt().
 */
export function drawCuteFigure(
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  x: number,
  y: number,
  height: number,
  look: Look,
  lineWidth: number,
  dir: Dir = "r",
): void {
  const h = height;
  const r = look.headRadius * h;
  const ink = Math.max(1, lineWidth) * (look.outlineWidth / 6);
  const limbW = ink * 1.8;
  const dirSign = dir === "r" ? 1 : -1;

  // Body landmarks. The torso rotates around the pelvis by pose.lean, exactly
  // like the rig: 0.74 = neck, 0.72 = shoulder line, 0.46 = pelvis.
  const pelvis: Pt = { x, y: y - 0.46 * h };
  const upX = Math.sin(pose.lean);
  const upY = -Math.cos(pose.lean);
  const sideX = Math.cos(pose.lean);
  const sideY = Math.sin(pose.lean);

  const neck: Pt = { x: pelvis.x + 0.28 * h * upX, y: pelvis.y + 0.28 * h * upY };
  const shoulderMid: Pt = { x: pelvis.x + 0.26 * h * upX, y: pelvis.y + 0.26 * h * upY };
  const shoulderHalf = 0.1 * h;
  const shoulderL: Pt = {
    x: shoulderMid.x - shoulderHalf * sideX,
    y: shoulderMid.y - shoulderHalf * sideY,
  };
  const shoulderR: Pt = {
    x: shoulderMid.x + shoulderHalf * sideX,
    y: shoulderMid.y + shoulderHalf * sideY,
  };

  const headAngle = pose.lean + pose.head;
  // Head centre: 0.09 h above the neck so that the bigger 0.17 h skull crowns
  // at exactly `height` (0.74 neck + 0.09 + 0.17 = 1.00). The face landmarks
  // below are fractions of the head radius, so they scale with it and stay
  // centred on the skull instead of sliding off it.
  const head: Pt = {
    x: neck.x + 0.09 * h * Math.sin(headAngle),
    y: neck.y - 0.09 * h * Math.cos(headAngle),
  };

  // Limbs keep the rig's lengths and joint angles.
  const upperArm = 0.2 * h;
  const foreArm = 0.2 * h;
  const upperLeg = 0.23 * h;
  const lowerLeg = 0.23 * h;

  const elbowL = limbEnd(shoulderL, upperArm, pose.shoulderL);
  const handL = limbEnd(elbowL, foreArm, pose.shoulderL + pose.elbowL);
  const elbowR = limbEnd(shoulderR, upperArm, pose.shoulderR);
  const handR = limbEnd(elbowR, foreArm, pose.shoulderR + pose.elbowR);

  const hipL: Pt = { x: pelvis.x - 0.045 * h * sideX, y: pelvis.y - 0.045 * h * sideY };
  const hipR: Pt = { x: pelvis.x + 0.045 * h * sideX, y: pelvis.y + 0.045 * h * sideY };
  const kneeL = limbEnd(hipL, upperLeg, pose.hipL);
  const ankleL = limbEnd(kneeL, lowerLeg, pose.hipL + pose.kneeL);
  const kneeR = limbEnd(hipR, upperLeg, pose.hipR);
  const ankleR = limbEnd(kneeR, lowerLeg, pose.hipR + pose.kneeR);

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // 1. One flat contact ellipse under the feet.
  ctx.save();
  ctx.globalAlpha = SHADOW_ALPHA;
  ctx.fillStyle = look.outline;
  ctx.beginPath();
  ctx.ellipse(x, y + 0.002 * h, 0.3 * h, 0.016 * h, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 2. Legs, behind the shirt.
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = limbW;
  ctx.beginPath();
  ctx.moveTo(hipL.x, hipL.y);
  ctx.lineTo(kneeL.x, kneeL.y);
  ctx.lineTo(ankleL.x, ankleL.y);
  ctx.moveTo(hipR.x, hipR.y);
  ctx.lineTo(kneeR.x, kneeR.y);
  ctx.lineTo(ankleR.x, ankleR.y);
  ctx.stroke();

  drawShoe(ctx, ankleL, h, dirSign, look);
  drawShoe(ctx, ankleR, h, dirSign, look);

  // 3. Torso: a rounded shirt from neck to pelvis, rotated around the pelvis.
  const halfW = 0.1 * h;
  const torsoTop = -0.28 * h;
  ctx.save();
  ctx.translate(pelvis.x, pelvis.y);
  ctx.rotate(pose.lean);

  const torso = (): void => {
    ctx.beginPath();
    roundRectPath(ctx, -halfW, torsoTop, 2 * halfW, -torsoTop, 0.035 * h);
  };

  torso();
  ctx.fillStyle = look.shirt;
  ctx.fill();

  // Hem and pocket are clipped to the shirt so the rounded corners stay clean.
  ctx.save();
  torso();
  ctx.clip();
  const hem = Math.max(1, ink / 3); // 2 px at the canonical ink width
  ctx.fillStyle = look.shirtTrim;
  ctx.fillRect(-halfW, -hem - ink * 0.5, 2 * halfW, hem);
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = ink * 0.55;
  ctx.beginPath();
  roundRectPath(ctx, 0.01 * h, torsoTop + 0.062 * h, 0.05 * h, 0.044 * h, 0.012 * h);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0.01 * h, torsoTop + 0.086 * h);
  ctx.lineTo(0.06 * h, torsoTop + 0.086 * h);
  ctx.stroke();
  ctx.restore();

  torso();
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = ink;
  ctx.stroke();
  ctx.restore();

  // 4. Arms, in front of the shirt. Hands are small ink blobs.
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = limbW;
  ctx.beginPath();
  ctx.moveTo(shoulderL.x, shoulderL.y);
  ctx.lineTo(elbowL.x, elbowL.y);
  ctx.lineTo(handL.x, handL.y);
  ctx.moveTo(shoulderR.x, shoulderR.y);
  ctx.lineTo(elbowR.x, elbowR.y);
  ctx.lineTo(handR.x, handR.y);
  ctx.stroke();

  ctx.fillStyle = look.outline;
  for (const hand of [handL, handR]) {
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 0.024 * h, 0, TAU);
    ctx.fill();
  }

  // 5. Bandana knot tails, behind the head so their bases tuck under it.
  const knotSign = -dirSign;
  const knot: Pt = { x: head.x + knotSign * 0.92 * r, y: head.y - 0.16 * r };
  const sway = clamp(pose.lean * 1.4, -0.7, 0.7);
  ctx.save();
  ctx.translate(knot.x, knot.y);
  ctx.rotate(knotSign * sway);
  ctx.fillStyle = look.bandana;
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = ink * 0.5;
  const tail = (cx: number, cy: number, mx: number, my: number): void => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(knotSign * mx * r, my * r, knotSign * cx * r, cy * r);
    ctx.quadraticCurveTo(knotSign * mx * 0.7 * r, my * 0.4 * r, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  tail(0.78, -0.2, 0.55, -0.6);
  tail(0.72, 0.3, 0.38, 0.5);
  ctx.restore();

  // 6. Head: skin disc, bandana cap clipped inside it, then a clean outline.
  ctx.beginPath();
  ctx.arc(head.x, head.y, r, 0, TAU);
  ctx.fillStyle = look.skin;
  ctx.fill();

  const bandBottom = -0.27 * r;
  const bandTop = -0.58 * r;
  ctx.save();
  ctx.beginPath();
  ctx.arc(head.x, head.y, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = look.bandana;
  ctx.fillRect(head.x - r, head.y - r, 2 * r, r + bandBottom);

  // Fixed dot table (fractions of r): deterministic and identical every frame.
  const dots: readonly [number, number][] = [
    [-0.55, -0.7],
    [-0.22, -0.92],
    [0.26, -0.86],
    [0.63, -0.62],
    [-0.8, -0.42],
    [-0.34, -0.52],
    [0.1, -0.56],
    [0.52, -0.34],
  ];
  ctx.fillStyle = look.bandanaDot;
  for (const [dx, dy] of dots) {
    ctx.beginPath();
    ctx.arc(head.x + dx * r, head.y + dy * r, 0.065 * r, 0, TAU);
    ctx.fill();
  }

  // Band seam, clipped to the cap so it never spills onto the face.
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = ink * 0.32;
  ctx.beginPath();
  ctx.moveTo(head.x - r, head.y + bandTop);
  ctx.lineTo(head.x + r, head.y + bandTop);
  ctx.stroke();
  ctx.restore();

  // Head outline last so the clipped bandana cannot eat the perimeter ink.
  ctx.beginPath();
  ctx.arc(head.x, head.y, r, 0, TAU);
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = ink;
  ctx.stroke();

  // Bandana lower edge across the forehead.
  const edgeX = Math.sqrt(Math.max(0, r * r - bandBottom * bandBottom));
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = ink * 0.55;
  ctx.beginPath();
  ctx.moveTo(head.x - edgeX, head.y + bandBottom);
  ctx.quadraticCurveTo(head.x, head.y + bandBottom + 0.12 * r, head.x + edgeX, head.y + bandBottom);
  ctx.stroke();

  // Knot knob on top of the head edge.
  ctx.beginPath();
  ctx.arc(knot.x, knot.y, 0.13 * r, 0, TAU);
  ctx.fillStyle = look.bandana;
  ctx.fill();
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = ink * 0.5;
  ctx.stroke();

  // 7. Face: two oversized eyes, brows, open mouth. No nose.
  const eyeDx = 0.285 * r;
  const eyeCy = 0.215 * r;
  const eyeRx = 0.2115 * r;
  const eyeRy = 0.231 * r;
  for (const sgn of [-1, 1]) {
    const ex = head.x + sgn * eyeDx;
    const ey = head.y + eyeCy;
    ctx.beginPath();
    ctx.ellipse(ex, ey, eyeRx, eyeRy, 0, 0, TAU);
    ctx.fillStyle = EYE_WHITE;
    ctx.fill();
    ctx.strokeStyle = look.outline;
    ctx.lineWidth = ink * 0.5;
    ctx.stroke();

    const px = ex + dirSign * 0.09 * r;
    const py = ey + 0.02 * r;
    ctx.beginPath();
    ctx.arc(px, py, 0.1 * r, 0, TAU);
    ctx.fillStyle = look.outline;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(px - dirSign * 0.03 * r, py - 0.03 * r, 0.035 * r, 0, TAU);
    ctx.fillStyle = EYE_WHITE;
    ctx.fill();
  }

  // Short curved brows under the bandana edge.
  ctx.strokeStyle = look.outline;
  ctx.lineWidth = ink * 0.55;
  for (const sgn of [-1, 1]) {
    const cx = head.x + sgn * eyeDx;
    ctx.beginPath();
    ctx.moveTo(cx - 0.16 * r, head.y - 0.12 * r);
    ctx.quadraticCurveTo(cx, head.y - 0.23 * r, cx + 0.16 * r, head.y - 0.13 * r);
    ctx.stroke();
  }

  // Small open mouth: dark oval with a warm inner.
  const mouthCy = head.y + 0.63 * r;
  ctx.beginPath();
  ctx.ellipse(head.x, mouthCy, 0.2 * r, 0.135 * r, 0, 0, TAU);
  ctx.fillStyle = look.outline;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(head.x, mouthCy + 0.025 * r, 0.125 * r, 0.065 * r, 0, 0, TAU);
  ctx.fillStyle = look.skinOutline;
  ctx.fill();

  ctx.restore();
}
