// Perspective world painter: an honest pinhole camera for the fifth renderer.
//
// Unlike the flat / facets / voxel painters, this module does not fake depth
// with scroll speed or a scale factor. Every point is a world coordinate
// (x right, y up, z away from the camera) run through one projection:
//
//   dz = z + cam.z                       (distance in front of the lens)
//   s  = cam.f / dz                      (pixels per world unit)
//   sx = width/2 + (x - cam.x) * s
//   sy = horizonY - (y - cam.y) * s
//
// The camera sits at y = 1.55 and dollies from z 6.0 to 4.2 over one beat, so
// two frames of the same beat see different perspective (the ground lines
// spread, the figure grows) without any per-frame jitter. `f` is derived from
// the layout width, so a taller output keeps the same field of view.
//
// Time sources: `t` (seconds into the beat) and `beatDur` only. No clock, no
// Math.random: every pixel is a pure function of (layout, t, beatDur), so
// parallel frame workers agree bit for bit.
//
// Everything is clipped to [safe.top + 2, safe.bottom] by construction, so the
// QA content gate (no ink above 220 or below 1500 at design size) holds no
// matter where the camera looks.

import { PALETTE, type Layout } from "./layout";
import { BANDS, mix } from "./parallax";
import type { Style } from "./style";

/** Field-of-view scale: f = FOV_SCALE * layout.width (default crop). */
const FOV_SCALE = 1.25;
/** Lens height in world units. */
const CAMERA_Y = 1.55;
/** Dolly range over one beat, world units in front of the camera. */
const CAMERA_Z_NEAR = 6.0;
const CAMERA_Z_FAR = 4.2;
/** Horizon as a fraction of the frame height. */
const HORIZON_FRACTION = 0.44;
/** Never divide by less than this depth: a corner can cross the lens plane. */
const MIN_DEPTH = 0.6;

/** One camera pose. `z` is the lens distance to the world origin. */
export interface Camera {
  x: number;
  y: number;
  z: number;
  f: number;
  horizonY: number;
}

/** A projected world point: canvas position plus pixels-per-unit at that depth. */
export interface Projected {
  x: number;
  y: number;
  s: number;
}

/**
 * Camera for one beat: the lens dollies from 6.0 to 4.2 and sways a little in
 * x. `t` is seconds into the beat, `beatDur` the beat's length in seconds.
 */
export function makeCamera(layout: Layout, t: number, beatDur: number): Camera {
  const duration = beatDur > 0 ? beatDur : 1;
  const k = Math.min(1, Math.max(0, t / duration));
  return {
    x: 0.35 * Math.sin(0.35 * t),
    y: CAMERA_Y,
    z: CAMERA_Z_NEAR + (CAMERA_Z_FAR - CAMERA_Z_NEAR) * k,
    f: FOV_SCALE * layout.width,
    horizonY: HORIZON_FRACTION * layout.height,
  };
}

/**
 * Project one world point. `s` is the local pixels-per-unit scale, so callers
 * can size a screen-space sprite from the depth of its feet.
 */
export function project(cam: Camera, x: number, y: number, z: number): Projected {
  const width = cam.f / FOV_SCALE;
  const depth = Math.max(MIN_DEPTH, z + cam.z);
  const s = cam.f / depth;
  return {
    x: width / 2 + (x - cam.x) * s,
    y: cam.horizonY - (y - cam.y) * s,
    s,
  };
}

// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------

/** Sky: a vertical gradient, a warm glow hugging the horizon and a flat sun. */
export function drawSkyPersp(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  cam: Camera,
  palette: Style["palette"] = PALETTE,
): void {
  const width = cam.f / FOV_SCALE;
  const top = layout.safe.top + 2;
  const skyBottom = Math.max(top, cam.horizonY);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, layout.width, layout.safe.bottom - top);
  ctx.clip();

  const grad = ctx.createLinearGradient(0, top, 0, skyBottom);
  grad.addColorStop(0, mix(palette.ground, palette.paper, 0.04));
  grad.addColorStop(0.62, mix(palette.ground, palette.paper, 0.34));
  grad.addColorStop(1, mix(palette.paper, palette.accent, 0.06));
  ctx.fillStyle = grad;
  ctx.fillRect(0, top, layout.width, skyBottom - top);

  // Horizon glow: a wide, soft warm band just above the horizon line.
  const glowH = 0.18 * layout.height;
  const glow = ctx.createLinearGradient(0, skyBottom - glowH, 0, skyBottom);
  glow.addColorStop(0, "rgba(255, 255, 255, 0)");
  glow.addColorStop(1, "rgba(255, 248, 226, 0.6)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, skyBottom - glowH, layout.width, glowH);

  // Sun: two flat discs, warm rim and pale core, parked right of the vanishing
  // point so the dolly never hides it behind the figure.
  const sunX = width * 0.72;
  const sunY = skyBottom - 0.28 * layout.height;
  const sunR = 0.055 * layout.width;
  ctx.fillStyle = mix(palette.paper, palette.accent, 0.16);
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = mix(palette.paper, palette.accent, 0.02);
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 0.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Floor
// ---------------------------------------------------------------------------

export function drawFloor(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  cam: Camera,
  palette: Style["palette"] = PALETTE,
  // The band table is part of the style hook's signature; the perspective floor
  // takes every value from `palette`, so it does not read `bands` today.
  bands: Style["bands"] = BANDS,
): void {
  const width = cam.f / FOV_SCALE;
  const bottom = layout.safe.bottom;
  const horizon = cam.horizonY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, layout.safe.top + 2, layout.width, bottom - (layout.safe.top + 2));
  ctx.clip();

  // Base floor: a step brighter than the page right at the horizon, so the cut
  // reads as a real horizon line and not as a painted band edge.
  //
  // Contrast here is mixed toward PAPER, never toward INK. Every palette is
  // allowed to set ink == ground (the dark zach palettes do exactly that), and
  // a ground->ink mix collapses to the flat page colour in that case: the base,
  // the grid and the horizon all vanish. Mixing toward paper depends only on
  // ground vs paper, so the floor stays readable in any palette; the cartoon
  // pack (sky-blue ground, white paper) keeps the same look it had.
  ctx.fillStyle = mix(palette.ground, palette.paper, 0.1);
  ctx.fillRect(0, horizon, layout.width, bottom - horizon);

  // Road strip: the pavement recedes to the vanishing point at (width/2,
  // horizonY). Its near edge is put just in front of the lens so the quad
  // always reaches the bottom of the clip instead of ending mid-floor.
  const zNear = 0.7 - cam.z;
  const zFar = 60;
  const nearL = project(cam, -1.9, 0, zNear);
  const nearR = project(cam, 1.9, 0, zNear);
  const farR = project(cam, 1.9, 0, zFar);
  const farL = project(cam, -1.9, 0, zFar);
  ctx.fillStyle = mix(palette.ground, palette.paper, 0.2);
  ctx.beginPath();
  ctx.moveTo(nearL.x, nearL.y);
  ctx.lineTo(nearR.x, nearR.y);
  ctx.lineTo(farR.x, farR.y);
  ctx.lineTo(farL.x, farL.y);
  ctx.closePath();
  ctx.fill();
  // A slightly brighter rim on the same quad: the road reads as a paved strip
  // with a kerb instead of a soft band, again independent of ink.
  ctx.strokeStyle = mix(palette.ground, palette.paper, 0.34);
  ctx.lineWidth = Math.max(1, 2 * layout.scale);
  ctx.lineJoin = "round";
  ctx.stroke();

  // Grid: depth lines at constant z (0.5..13.5) and rails at constant x
  // (-6..6). Both are straight in screen space because sx and sy are affine in
  // s, so each line is one projected segment from z 0.5 to z 14. Same
  // paper-mix rule as the base: ink is not a dependable contrast source.
  ctx.strokeStyle = mix(palette.ground, palette.paper, 0.28);
  ctx.lineWidth = Math.max(1, 2 * layout.scale);
  ctx.lineCap = "round";

  const mayShow = (a: Projected, b: Projected): boolean =>
    Math.max(a.y, b.y) >= horizon &&
    Math.min(a.y, b.y) <= bottom &&
    Math.max(a.x, b.x) >= 0 &&
    Math.min(a.x, b.x) <= layout.width;

  for (let k = 0; k < 14; k++) {
    const z = 0.5 + k;
    const left = project(cam, -40, 0, z);
    const right = project(cam, 40, 0, z);
    if (left.y < horizon || left.y > bottom) continue;
    if (!mayShow(left, right)) continue;
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.stroke();
  }

  for (let x = -6; x <= 6; x++) {
    const a = project(cam, x, 0, 0.5);
    const b = project(cam, x, 0, 14);
    if (!mayShow(a, b)) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Box
// ---------------------------------------------------------------------------

/**
 * One axis-aligned box standing on the floor, drawn with a genuine projection:
 * the eight corners go through `project` and the three camera-facing faces are
 * filled in painter's order (right, front, top). The light is fixed from the
 * upper-left, so the caller passes top > front (`left`) > right in value.
 *
 * `x` is the box centre, `z` its near face, `w` its width, `d` its depth and
 * `h` its height in world units. Painter's order plus a per-face outline keeps
 * the three faces legible even at small projected sizes.
 */
export function drawBox(
  ctx: CanvasRenderingContext2D,
  layout: Layout,
  cam: Camera,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  top: string,
  left: string,
  right: string,
  outline: string,
  lw: number,
): void {
  const x0 = x - w / 2;
  const x1 = x + w / 2;
  const z0 = z;
  const z1 = z + d;

  const face = (
    points: readonly Projected[],
    fill: string,
  ): void => {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw;
    ctx.stroke();
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, layout.safe.top + 2, layout.width, layout.safe.bottom - (layout.safe.top + 2));
  ctx.clip();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Right face (+x): the darkest of the three.
  face(
    [
      project(cam, x1, 0, z0),
      project(cam, x1, 0, z1),
      project(cam, x1, h, z1),
      project(cam, x1, h, z0),
    ],
    right,
  );

  // Front face (the near z): the middle value.
  face(
    [
      project(cam, x0, 0, z0),
      project(cam, x1, 0, z0),
      project(cam, x1, h, z0),
      project(cam, x0, h, z0),
    ],
    left,
  );

  // Top face (y = h): the brightest.
  face(
    [
      project(cam, x0, h, z0),
      project(cam, x1, h, z0),
      project(cam, x1, h, z1),
      project(cam, x0, h, z1),
    ],
    top,
  );

  ctx.restore();
}
