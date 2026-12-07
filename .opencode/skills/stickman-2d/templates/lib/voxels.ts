// voxels.ts — the "minecraft" world mode of the shared engine.
//
// Selected by `renderer: "voxel"` in style.json; draw.ts dispatches here
// instead of drawBand. The rig (poseAt + drawStickman), props, captions and
// transitions are untouched — the style changes the world, never the character.
//
// Look (references/LOOK.md of the minecraft pack): isometric blocks, each with
// three flat faces (top rhombus, left, right) and three tones from one fixed
// light. The camera moves in whole-block steps: the scroll is snapped to a
// multiple of the block size, so the world advances in discrete blocks rather
// than sliding by sub-pixel amounts. Pure function of (band, offsetX, layout,
// seed): mulberry32 only, no clock, no Math.random.

import type { Layout } from "./layout";
import { PALETTE } from "./layout";
import { BANDS, mix, type BandId } from "./parallax";
import type { Style } from "./style";

/** mulberry32: identical stream to parallax.ts, so every module agrees. */
const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Nominal cube edge in design pixels; the layout scales it. */
const BLOCK = 64;

type Point = readonly [number, number];

const fillPoly = (ctx: CanvasRenderingContext2D, points: readonly Point[], tone: string): void => {
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
};

/**
 * Paint one horizontal strip as a field of isometric voxel columns.
 *
 * `offsetX` is the raw camera position from cameraX(); this function applies
 * the band's own parallax multiplier and then snaps it to whole blocks.
 */
export function drawVoxelBand(
  ctx: CanvasRenderingContext2D,
  band: BandId,
  offsetX: number,
  layout: Layout,
  seed: number,
  palette: typeof PALETTE,
  bands: Style["bands"] = BANDS,
): void {
  const meta = bands.find((b) => b.id === band);
  if (!meta) throw new Error(`stickman-2d voxels: unknown band ${band}`);
  const width = layout.width;
  const top = layout.safe.top;
  const bottom = layout.safe.bottom;
  if (!(width > 0) || !(bottom > top)) {
    throw new Error("stickman-2d voxels: layout has no drawable safe area");
  }

  // The sky never gets geometry: it stays the flat page fill in every mode.
  if (band === "sky") {
    ctx.save();
    ctx.fillStyle = palette.ground;
    ctx.fillRect(0, top, width, bottom - top);
    ctx.restore();
    return;
  }

  const scale = layout.scale;
  const px = 8 * scale; // keep 8 px of air inside the QA gate
  const clipTop = top + px;
  const clipBottom = bottom - px;
  const base = layout.groundY;
  const block = BLOCK * scale;

  // Discrete world: a whole number of blocks per frame. This is the declared
  // look — the camera clicks forward block by block instead of gliding.
  const scroll = offsetX * meta.mult;
  const snapped = Math.round(scroll / block) * block;

  // Columns tile exactly across `width`. spacing is the true footprint; the
  // cube's rhombus is widened to it so neighbouring columns meet with no gap.
  const cols = Math.max(1, Math.round(width / block));
  const spacing = width / cols;
  const hw = spacing / 2;
  const hh = block * 0.25;
  const faceH = block * 0.6;

  // Terrain reach per band: the two background bands stand as cliffs, the ground
  // band stays the low build plate. Heights are whole blocks, so every skyline
  // steps in cells instead of interpolating, and each band's faces stay exposed
  // above the band in front rather than hiding behind a single 150 px strip.
  const reach = base - clipTop;
  const reachFrac = band === "far" ? 0.62 : band === "mid" ? 0.4 : 0.26;

  // One fixed light: top faces catch the most paper, left faces some, right
  // faces turn away. Three tones per band, no gradient. The mixes are wide and
  // the dark side is mixed toward `mid`, not `ground`, so the value-0 ground
  // band still shows a right face instead of dissolving into the page.
  const bandFill = mix(palette.ground, palette.paper, meta.value);
  const topTone = mix(bandFill, palette.paper, 0.55);
  const leftTone = mix(bandFill, palette.paper, 0.24);
  const rightTone = mix(bandFill, palette.mid, 0.65);

  const maxBlocks = Math.max(1, Math.round((reach * reachFrac) / faceH));

  /**
   * Block-quantised height of column `n`, in whole cubes. Three neighbouring
   * mulberry32 samples are averaged so the skyline reads as stepped terrain
   * rather than independent pillars; the value is still a pure function of
   * (seed, n), so a column looks identical whenever it scrolls back in.
   */
  const heightAt = (n: number): number => {
    const a = mulberry32(seed + n - 1)();
    const b = mulberry32(seed + n)();
    const c = mulberry32(seed + n + 1)();
    const ridge = (a + 2 * b + c) / 4;
    return 1 + Math.floor((0.2 + 0.8 * ridge) * maxBlocks);
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, clipTop, width, clipBottom - clipTop);
  ctx.clip();

  const first = Math.floor(snapped / width) - 1;
  const last = first + 3;
  for (let k = first; k <= last; k++) {
    const x0 = k * width - snapped;
    for (let i = 0; i < cols; i++) {
      const column = k * cols + i;
      const blocks = heightAt(column);
      const cx = x0 + (i + 0.5) * spacing;

      for (let b = 0; b < blocks; b++) {
        // Lowest point of the bottom cube sits on the contact line; each cube
        // above is one face-height higher, so the stack interlocks.
        const cy = base - hh - faceH - b * faceH;
        const topPoint: Point = [cx, cy - hh];
        const rightPoint: Point = [cx + hw, cy];
        const bottomPoint: Point = [cx, cy + hh];
        const leftPoint: Point = [cx - hw, cy];

        fillPoly(ctx, [topPoint, rightPoint, bottomPoint, leftPoint], topTone);
        fillPoly(
          ctx,
          [leftPoint, bottomPoint, [cx, cy + hh + faceH], [cx - hw, cy + faceH]],
          leftTone,
        );
        fillPoly(
          ctx,
          [bottomPoint, rightPoint, [cx + hw, cy + faceH], [cx, cy + hh + faceH]],
          rightTone,
        );
      }
    }
  }

  ctx.restore();
}
