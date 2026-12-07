// The stickman rig: a pure pose function plus one draw routine.
//
// Time sources in this module: exactly two — `t` (seconds into the current
// beat) and, through it, nothing else. No clock, no Math.random, no
// performance.now, no devicePixelRatio. Same (action, t, dir) always returns
// the same Pose, so parallel frame workers agree bit for bit.
//
// Angle convention (all radians):
//   * root angles (`lean`, `shoulderL/R`, `hipL/R`) are measured from straight
//     down: 0 = the segment points down, positive = toward the facing direction.
//     `lean` is therefore a rotation of the whole torso around the pelvis.
//   * `elbowL/R` and `kneeL/R` are *relative* angles added to the parent limb.
//     An elbow bends toward the facing direction (positive); a knee only bends
//     backward, so its stored sign is <= 0 (the flexion magnitude is clamped
//     to >= 0 before signing).
//   * `head` is an extra tilt of the neck -> head axis, added to `lean`.
//   * `lift` is a vertical offset as a fraction of the figure height, positive
//     up (0 = feet on the contact line).
// `dir === "l"` negates every angle at the end of poseAt, which is exactly an
// x mirror of the whole figure; drawStickman therefore needs no direction.

import type { Action, Dir } from "./manifest";
import { STYLE, type Style } from "./style";

export interface Pose {
  lean: number;
  head: number;
  shoulderL: number;
  elbowL: number;
  shoulderR: number;
  elbowR: number;
  hipL: number;
  kneeL: number;
  hipR: number;
  kneeR: number;
  lift: number;
}

// Proportions are fractions of the figure height; feet at `y`. The style pack
// owns every number here, so `drawStickman` reads them from STYLE.figure and
// the rig keeps no design constants of its own.

const TAU = Math.PI * 2;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

const emptyPose = (): Pose => ({
  lean: 0,
  head: 0,
  shoulderL: 0,
  elbowL: 0,
  shoulderR: 0,
  elbowR: 0,
  hipL: 0,
  kneeL: 0,
  hipR: 0,
  kneeR: 0,
  lift: 0,
});

/** Thigh with a knee that can only bend backward (stored negative). */
const kneeFrom = (amp: number, phase: number): number => -Math.max(0, amp * Math.sin(phase));

/**
 * Pose at `t` seconds into a beat, in the right-facing frame before mirroring.
 * Deterministic: only `action`, `t` and `dir` are read.
 */
export function poseAt(action: Action, t: number, dir: Dir): Pose {
  const p = emptyPose();

  switch (action) {
    case "idle": {
      const breath = 0.03 * Math.sin(TAU * 0.5 * t);
      const sway = 0.06 * Math.sin(TAU * 0.4 * t);
      p.lean = breath;
      p.head = 0.4 * breath;
      p.shoulderL = sway;
      p.shoulderR = -sway;
      break;
    }

    case "walk": {
      const w = TAU * 1.6 * t;
      const hipAmp = 0.42;
      p.hipL = hipAmp * Math.sin(w);
      p.hipR = -p.hipL;
      // pi/2 lead: the knee flexes while the thigh passes under the body.
      p.kneeL = kneeFrom(0.55, w + Math.PI / 2);
      p.kneeR = kneeFrom(0.55, w + (3 * Math.PI) / 2);
      const armAmp = hipAmp * 0.8;
      p.shoulderL = -armAmp * Math.sin(w);
      p.shoulderR = -p.shoulderL;
      p.lean = 0.05;
      p.head = 0.02;
      break;
    }

    case "run": {
      const w = TAU * 2.5 * t;
      p.hipL = 0.62 * Math.sin(w);
      p.hipR = -p.hipL;
      p.kneeL = kneeFrom(0.9, w + Math.PI / 2);
      p.kneeR = kneeFrom(0.9, w + (3 * Math.PI) / 2);
      p.shoulderL = -0.55 * Math.sin(w);
      p.shoulderR = -p.shoulderL;
      p.elbowL = 1.2;
      p.elbowR = 1.2;
      p.lean = 0.18;
      p.head = 0.04;
      p.lift = 0.02 * Math.abs(Math.sin(w));
      break;
    }

    case "jump": {
      // u is clamped so a beat that overruns still lands on the last pose.
      const u = clamp(t, 0, 1);
      if (u < 0.2) {
        // crouch: sink, fold the knees, arms swing back
        const k = u / 0.2;
        p.lean = 0.22 * k;
        p.head = 0.1 * k;
        p.hipL = 0.35 * k;
        p.hipR = 0.35 * k;
        p.kneeL = -0.9 * k;
        p.kneeR = -0.9 * k;
        p.shoulderL = -0.6 * k;
        p.shoulderR = -0.6 * k;
        p.lift = -0.05 * k;
      } else if (u < 0.4) {
        // extend: straighten, throw the arms up, leave the ground
        const k = (u - 0.2) / 0.2;
        p.lean = 0.22 * (1 - k);
        p.head = 0.1 * (1 - k);
        p.hipL = 0.35 * (1 - k);
        p.hipR = 0.35 * (1 - k);
        p.kneeL = -0.9 * (1 - k);
        p.kneeR = -0.9 * (1 - k);
        p.shoulderL = -0.6 * (1 - k) + 1.4 * k;
        p.shoulderR = -0.6 * (1 - k) + 1.4 * k;
        p.lift = -0.05 * (1 - k);
      } else if (u < 0.75) {
        // airborne tuck; lift peaks at 0.18 and returns to 0 at both edges
        const k = (u - 0.4) / 0.35;
        p.lean = 0.06;
        p.head = 0.04;
        p.hipL = 0.9;
        p.hipR = 0.9;
        p.kneeL = -1.1;
        p.kneeR = -1.1;
        p.shoulderL = 1.4;
        p.shoulderR = 1.4;
        p.elbowL = 0.4;
        p.elbowR = 0.4;
        p.lift = 0.18 * Math.sin(Math.PI * k);
      } else {
        // land: absorb into a short crouch, then settle to rest
        const k = (u - 0.75) / 0.25;
        const absorb = Math.sin(Math.PI * k);
        p.lean = 0.06 * (1 - k) + 0.25 * absorb;
        p.head = 0.04 * (1 - k) + 0.1 * absorb;
        p.hipL = 0.9 * (1 - k) + 0.4 * absorb;
        p.hipR = 0.9 * (1 - k) + 0.4 * absorb;
        p.kneeL = -1.1 * (1 - k) - 0.8 * absorb;
        p.kneeR = -1.1 * (1 - k) - 0.8 * absorb;
        p.shoulderL = 1.4 * (1 - k) - 0.4 * absorb;
        p.shoulderR = 1.4 * (1 - k) - 0.4 * absorb;
      }
      break;
    }

    case "fall": {
      const w = TAU * 3 * t;
      p.lean = -0.25; // spine back
      p.head = -0.12;
      p.shoulderL = 0.9 * Math.sin(w);
      p.elbowL = 0.7 * Math.sin(w + 1.1);
      p.shoulderR = 0.9 * Math.sin(w + 2.4);
      p.elbowR = 0.7 * Math.sin(w + 3.6);
      p.hipL = 0.55 * Math.sin(w + 4.2);
      p.kneeL = -0.55 * Math.abs(Math.sin(w + 0.8));
      p.hipR = 0.55 * Math.sin(w + 5.4);
      p.kneeR = -0.55 * Math.abs(Math.sin(w + 2.0));
      break;
    }

    case "point": {
      const sway = 0.06 * Math.sin(TAU * 0.4 * t);
      p.lean = 0.08;
      p.head = 0.02;
      p.shoulderR = 1.35; // held forward
      p.elbowR = 0;
      p.shoulderL = sway * 0.5;
      break;
    }

    case "swing": {
      const w = TAU * 2 * t;
      p.shoulderR = clamp(1.2 * Math.sin(w), -0.4, 1.6);
      p.elbowR = 0;
      p.lean = -0.15 * Math.sin(w); // torso counter-rotation
      p.head = -0.5 * p.lean;
      p.shoulderL = 0.04 * Math.sin(TAU * 0.4 * t);
      break;
    }
  }

  if (dir === "l") {
    p.lean = -p.lean;
    p.head = -p.head;
    p.shoulderL = -p.shoulderL;
    p.elbowL = -p.elbowL;
    p.shoulderR = -p.shoulderR;
    p.elbowR = -p.elbowR;
    p.hipL = -p.hipL;
    p.kneeL = -p.kneeL;
    p.hipR = -p.hipR;
    p.kneeR = -p.kneeR;
  }

  return p;
}

interface Pt {
  x: number;
  y: number;
}

/** Segment end from a start point, length and absolute angle (0 = down, +x forward). */
const limbEnd = (from: Pt, len: number, angle: number): Pt => ({
  x: from.x + len * Math.sin(angle),
  y: from.y + len * Math.cos(angle),
});

/**
 * Draw the rig with its feet at (x, y). One continuous polyline per limb and
 * for the spine, round caps and joins, so every joint sits exactly on both
 * segment ends and no gap can open at the elbow or the knee.
 */
export function drawStickman(
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  x: number,
  y: number,
  height: number,
  color: string,
  lineWidth: number,
  figure: Style["figure"] = STYLE.figure,
): void {
  const fig = figure;
  const h = height;
  const r = fig.headRadius * h;

  const pelvis: Pt = { x, y: y - fig.pelvis * h };
  const upX = Math.sin(pose.lean);
  const upY = -Math.cos(pose.lean);
  const sideX = Math.cos(pose.lean);
  const sideY = Math.sin(pose.lean);
  const torso = (fig.neck - fig.pelvis) * h; // pelvis -> neck
  const shoulderRun = (fig.shoulder - fig.pelvis) * h;

  const neck: Pt = { x: pelvis.x + torso * upX, y: pelvis.y + torso * upY };
  const shoulderMid: Pt = {
    x: pelvis.x + shoulderRun * upX,
    y: pelvis.y + shoulderRun * upY,
  };
  const half = fig.shoulderHalfWidth * h;
  const shoulderL: Pt = {
    x: shoulderMid.x - half * sideX,
    y: shoulderMid.y - half * sideY,
  };
  const shoulderR: Pt = {
    x: shoulderMid.x + half * sideX,
    y: shoulderMid.y + half * sideY,
  };

  const headAngle = pose.lean + pose.head;
  const head: Pt = {
    x: neck.x + r * Math.sin(headAngle),
    y: neck.y - r * Math.cos(headAngle),
  };

  const arm = fig.upperArm * h;
  const foreArm = fig.lowerArm * h;
  const leg = fig.upperLeg * h;
  const shin = fig.lowerLeg * h;

  const elbowL = limbEnd(shoulderL, arm, pose.shoulderL);
  const handL = limbEnd(elbowL, foreArm, pose.shoulderL + pose.elbowL);
  const elbowR = limbEnd(shoulderR, arm, pose.shoulderR);
  const handR = limbEnd(elbowR, foreArm, pose.shoulderR + pose.elbowR);

  const kneeL = limbEnd(pelvis, leg, pose.hipL);
  const ankleL = limbEnd(kneeL, shin, pose.hipL + pose.kneeL);
  const kneeR = limbEnd(pelvis, leg, pose.hipR);
  const ankleR = limbEnd(kneeR, shin, pose.hipR + pose.kneeR);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  ctx.beginPath();
  // shoulder crossbar and spine
  ctx.moveTo(shoulderL.x, shoulderL.y);
  ctx.lineTo(shoulderR.x, shoulderR.y);
  ctx.moveTo(pelvis.x, pelvis.y);
  ctx.lineTo(neck.x, neck.y);
  // arms: shoulder -> elbow -> wrist
  ctx.moveTo(shoulderL.x, shoulderL.y);
  ctx.lineTo(elbowL.x, elbowL.y);
  ctx.lineTo(handL.x, handL.y);
  ctx.moveTo(shoulderR.x, shoulderR.y);
  ctx.lineTo(elbowR.x, elbowR.y);
  ctx.lineTo(handR.x, handR.y);
  // legs: hip -> knee -> ankle
  ctx.moveTo(pelvis.x, pelvis.y);
  ctx.lineTo(kneeL.x, kneeL.y);
  ctx.lineTo(ankleL.x, ankleL.y);
  ctx.moveTo(pelvis.x, pelvis.y);
  ctx.lineTo(kneeR.x, kneeR.y);
  ctx.lineTo(ankleR.x, ankleR.y);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(head.x, head.y, r, 0, TAU);
  ctx.fill();

  ctx.restore();
}
