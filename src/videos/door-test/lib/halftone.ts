// Halftone dot field: ONE 240x240 tile, built lazily, stamped with drawImage.
//
// A full 1080x1920 field is ~32k dots; plotting them per frame would cost more
// than the whole rest of the draw. The tile is 30x30 pitch-8 dots (900) and is
// drawn 5x8 for a full frame. The tile is seeded, so every parallel renderer
// stamps the identical pattern. See references/LOOK.md.

import { mulberry32 } from "./prng";

export const TILE_SIZE = 240;
const PITCH = 8;
const DOT_RADIUS = 2.4;
const SEED = 0x5eed;

let tile: HTMLCanvasElement | null = null;

const buildTile = (): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("choice-cut halftone: 2D context unavailable");
  g.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
  g.fillStyle = "#1D6BFF";
  const rnd = mulberry32(SEED);
  const n = Math.floor(TILE_SIZE / PITCH);
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      // Seeded radius wobble keeps the field from looking like a grid, but the
      // value is fixed for every render of the tile.
      const r = DOT_RADIUS * (0.72 + rnd() * 0.5);
      g.beginPath();
      g.arc(col * PITCH + PITCH / 2, row * PITCH + PITCH / 2, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  return canvas;
};

const getTile = (): HTMLCanvasElement => {
  if (tile === null) tile = buildTile();
  return tile;
};

export interface HalftoneOptions {
  /** destination cell size in px (240 * height/1920 at 1080x1920) */
  cell: number;
  alpha: number;
}

/**
 * Stamp the tile grid over the rect, clipped to it. A full frame is 5x8 cells;
 * a door plate is 2x3. Never loops the dots.
 */
export function drawHalftone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: HalftoneOptions,
): void {
  if (w <= 0 || h <= 0) return;
  const cell = Math.max(8, opts.cell);
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(h / cell);
  const source = getTile();
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = opts.alpha;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      ctx.drawImage(source, x + col * cell, y + row * cell, cell, cell);
    }
  }
  ctx.restore();
}
