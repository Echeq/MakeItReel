// Layout bands and palette, scaled by height / 1920.
//
// Authored at 1080x1920 (Instagram/Reels safe area: no content above y 220 or
// below y 1500). Every pixel value below is a design value; the helpers
// multiply by `scale` so stills at --scale and a taller output stay identical.

import type { Winner } from "./manifest";

export const DESIGN_WIDTH = 1080;
export const DESIGN_HEIGHT = 1920;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Layout {
  width: number;
  height: number;
  scale: number;
  safe: { top: number; bottom: number };
  hud: { top: number; bottom: number };
  doors: { top: number; bottom: number };
  captions: { top: number; bottom: number };
}

export const makeLayout = (height: number = DESIGN_HEIGHT, width: number = DESIGN_WIDTH): Layout => {
  const scale = height / DESIGN_HEIGHT;
  return {
    width,
    height,
    scale,
    safe: { top: 220 * scale, bottom: 1500 * scale },
    hud: { top: 260 * scale, bottom: 340 * scale },
    doors: { top: 480 * scale, bottom: 1140 * scale },
    captions: { top: 1180 * scale, bottom: 1420 * scale },
  };
};

// ---------------------------------------------------------------------------
// Palette (references/LOOK.md)
// ---------------------------------------------------------------------------

export interface Palette {
  ground: string;
  ink: string;
  paper: string;
  accent: string;
  secondary: string;
}

export const PALETTE: Palette = {
  ground: "#0E0E10",
  ink: "#0E0E10",
  paper: "#F4F1EA",
  accent: "#FF4D2E",
  secondary: "#1D6BFF",
};

/** Full palette swap: ground <-> paper, accent becomes ink. */
export const invertPalette = (p: Palette): Palette => ({
  ground: p.paper,
  ink: p.paper,
  paper: p.ground,
  accent: p.ink,
  secondary: p.secondary,
});

// ---------------------------------------------------------------------------
// Doors
// ---------------------------------------------------------------------------

const DOOR_MARGIN = 96;
const DOOR_GAP = 40;

export const doorRect = (l: Layout, side: Winner): Rect => {
  const margin = DOOR_MARGIN * l.scale;
  const gap = DOOR_GAP * l.scale;
  const w = (l.width - margin * 2 - gap) / 2;
  const h = l.doors.bottom - l.doors.top;
  return {
    x: side === "left" ? margin : margin + w + gap,
    y: l.doors.top,
    w,
    h,
  };
};

export const doorCenter = (l: Layout, side: Winner): { x: number; y: number } => {
  const r = doorRect(l, side);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};

/** Cursor rest point: centre of the gap, near the bottom of the doors band. */
export const cursorRest = (l: Layout): { x: number; y: number } => ({
  x: l.width / 2,
  y: l.doors.bottom - 40 * l.scale,
});

/** Cursor commit point: in front of the winning plate, low in the doors band. */
export const cursorCommit = (l: Layout, side: Winner): { x: number; y: number } => {
  const c = doorCenter(l, side);
  return { x: c.x, y: l.doors.bottom - 60 * l.scale };
};

export const cursorRadius = (l: Layout): number => 18 * l.scale;

// ---------------------------------------------------------------------------
// HUD / captions
// ---------------------------------------------------------------------------

export const hudCenterY = (l: Layout): number => (l.hud.top + l.hud.bottom) / 2;

export const ringCenter = (l: Layout): { x: number; y: number } => ({
  x: l.width - 120 * l.scale,
  y: hudCenterY(l),
});

export const ringRadius = (l: Layout): number => 34 * l.scale;

/** One-line caption baseline inside the captions band. */
export const captionBaseline = (l: Layout): number => l.captions.top + 140 * l.scale;

export const captionCenterX = (l: Layout): number => l.width / 2;

export const captionSize = (l: Layout): number => 84 * l.scale;

// ---------------------------------------------------------------------------
// Safe-area assertions
// ---------------------------------------------------------------------------

export function assertInsideSafeArea(l: Layout, rect: Rect, label: string): void {
  const top = rect.y;
  const bottom = rect.y + rect.h;
  if (top < l.safe.top - 0.5) {
    throw new Error(`choice-cut layout: ${label} starts at y=${top.toFixed(1)}, above safe top ${l.safe.top}`);
  }
  if (bottom > l.safe.bottom + 0.5) {
    throw new Error(`choice-cut layout: ${label} ends at y=${bottom.toFixed(1)}, below safe bottom ${l.safe.bottom}`);
  }
  if (rect.x < 0 || rect.x + rect.w > l.width) {
    throw new Error(`choice-cut layout: ${label} leaves the frame horizontally`);
  }
}

/** Throws unless every band sits inside the safe area (checked once per draw). */
export function assertBands(l: Layout): void {
  if (l.hud.top < l.safe.top) throw new Error("choice-cut layout: HUD above safe area");
  if (l.hud.bottom > l.doors.top) throw new Error("choice-cut layout: HUD overlaps doors");
  if (l.doors.bottom > l.captions.top) throw new Error("choice-cut layout: doors overlap captions");
  if (l.captions.bottom > l.safe.bottom) throw new Error("choice-cut layout: captions below safe area");
}
