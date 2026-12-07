// Layout bands, palette and safe area for the stickman-2d renderer.
//
// Authored at 1080x1920 (Reels safe area: nothing above y 220 or below y 1500).
// Every constant below is a design value; makeLayout multiplies it by
// `height / 1920` so stills at --scale and a taller output agree exactly.

import { STYLE, type Style } from "./style";

export const DESIGN = { width: 1080, height: 1920 } as const;

/** The style pack's colour table, unchanged in shape for every consumer. */
export const PALETTE = STYLE.palette;

/**
 * The palette for `style`. The trailing parameter defaults to the canonical
 * `STYLE`, so every existing call site keeps today's behaviour byte for byte;
 * a pack can opt in by passing its own style through the engine.
 */
export function stylePalette(style: Style = STYLE): Style["palette"] {
  return style.palette;
}

/** Content gates, design pixels: gate bounds in references/LOOK.md. */
export const SAFE = { top: 220, bottom: 1500 } as const;

/** Episode mark / act counter band. */
export const HUD_BAND = [260, 340] as const;

/** One spoken caption chunk band. */
export const CAPTION_BAND = [1180, 1420] as const;

export interface Layout {
  width: number;
  height: number;
  scale: number;
  safe: { top: number; bottom: number };
  hud: readonly [number, number];
  caption: readonly [number, number];
  /** y of the contact line; feet of the rig sit here */
  groundY: number;
}

/**
 * Scaled layout for an output height. Width follows the 9:16 design ratio, so
 * a 1080x1920 output is reproduced exactly at scale 1.
 */
export function makeLayout(height: number = DESIGN.height): Layout {
  const scale = height / DESIGN.height;
  return {
    width: DESIGN.width * scale,
    height,
    scale,
    safe: { top: SAFE.top * scale, bottom: SAFE.bottom * scale },
    hud: [HUD_BAND[0] * scale, HUD_BAND[1] * scale] as const,
    caption: [CAPTION_BAND[0] * scale, CAPTION_BAND[1] * scale] as const,
    groundY: 0.7 * height,
  };
}

/**
 * Throws unless every band sits inside [safe.top, safe.bottom]. Called once per
 * frame before drawing, so a bad scale can never ship a clipped caption.
 */
export function assertBands(layout: Layout): void {
  const pairs: readonly { name: string; band: readonly [number, number] }[] = [
    { name: "HUD", band: layout.hud },
    { name: "caption", band: layout.caption },
  ];
  for (const { name, band } of pairs) {
    if (!Number.isFinite(band[0]) || !Number.isFinite(band[1]) || band[1] < band[0]) {
      throw new Error(`stickman-2d layout: ${name} band is not a valid [top, bottom] pair`);
    }
    if (band[0] < layout.safe.top - 0.5) {
      throw new Error(
        `stickman-2d layout: ${name} band starts at y=${band[0].toFixed(1)}, above safe top ${layout.safe.top.toFixed(1)}`,
      );
    }
    if (band[1] > layout.safe.bottom + 0.5) {
      throw new Error(
        `stickman-2d layout: ${name} band ends at y=${band[1].toFixed(1)}, below safe bottom ${layout.safe.bottom.toFixed(1)}`,
      );
    }
  }
}
