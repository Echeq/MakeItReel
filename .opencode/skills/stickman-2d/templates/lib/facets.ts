// facets.ts — the "low-poly" world mode of the shared engine.
//
// This is not a fork of the renderer: `style.json` selects it through
// `renderer: "facets"` and draw.ts dispatches here instead of drawBand. The rig
// (poseAt + drawStickman), props, captions and transitions are untouched — the
// style changes the world, never the character.
//
// Look (references/LOOK.md of the low-poly pack): a terrain silhouette built
// from peaks, filled as flat triangles ("facets") with three quantised tones
// picked by comparing each facet's slope against one fixed light from the
// upper-left. No gradients, no per-pixel shading, no clock, no Math.random.
// Everything is a pure function of (band, offsetX, layout, seed).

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

/** Fixed surface geometry in design pixels, scaled by the layout. */
const PEAK = 128;
const QUANTUM = 32;

/**
 * Paint one horizontal strip as a faceted low-poly silhouette.
 *
 * `offsetX` is the raw camera position from cameraX(); this function applies
 * the band's own parallax multiplier, exactly like drawBand. `palette` is the
 * pack colour table (PALETTE); passed explicitly so the painter stays a pure
 * function of its inputs.
 */
export function drawFacetBand(
  ctx: CanvasRenderingContext2D,
  band: BandId,
  offsetX: number,
  layout: Layout,
  seed: number,
  palette: typeof PALETTE,
  bands: Style["bands"] = BANDS,
): void {
  const meta = bands.find((b) => b.id === band);
  if (!meta) throw new Error(`stickman-2d facets: unknown band ${band}`);
  const width = layout.width;
  const top = layout.safe.top;
  const bottom = layout.safe.bottom;
  if (!(width > 0) || !(bottom > top)) {
    throw new Error("stickman-2d facets: layout has no drawable safe area");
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
  const scroll = offsetX * meta.mult;

  // Exact tiling: the peak count is rounded so the tile period is `width`.
  // At 1080 x 1920 that is 8 peaks of 135 px instead of an untileable 8.44.
  const cells = Math.max(1, Math.round(width / (PEAK * scale)));
  const stepX = width / cells;
  const stepY = QUANTUM * scale;
  const maxH = Math.max(stepY, (base - clipTop) * 0.55);

  /** Quantised peak height (px above the contact line) for a tile boundary. */
  const heightAt = (boundary: number): number => {
    const raw = maxH * (0.25 + 0.75 * mulberry32(seed + boundary)());
    return Math.max(stepY, Math.round(raw / stepY) * stepY);
  };

  // Three tones only, all mixed from the band colour. `mid` sits a little off
  // the band colour so even the value-0 ground band keeps three distinct tones.
  const bandFill = mix(palette.ground, palette.paper, meta.value);
  const light = mix(bandFill, palette.paper, 0.55);
  const mid = mix(bandFill, palette.paper, 0.16);
  const dark = mix(bandFill, palette.ground, 0.4);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, clipTop, width, clipBottom - clipTop);
  ctx.clip();

  const first = Math.floor(scroll / width) - 1;
  const last = first + 3;
  for (let k = first; k <= last; k++) {
    const x0 = k * width - scroll;
    for (let i = 0; i < cells; i++) {
      const a = k * cells + i;
      const xA = x0 + i * stepX;
      const xB = xA + stepX;
      const yA = base - heightAt(a);
      const yB = base - heightAt(a + 1);
      const slope = (yB - yA) / stepX;
      // Light from the upper-left: a face rising to the right is lit, a face
      // falling to the right turns away, near-flat keeps the mid tone.
      const tone = slope < -0.4 ? light : Math.abs(slope) <= 0.4 ? mid : dark;

      // One triangle per segment, dropped to the baseline. Adjacent triangles
      // share the boundary vertex, so the silhouette stays watertight.
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.moveTo(xA, yA);
      ctx.lineTo(xB, yB);
      ctx.lineTo(xB, base);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}
