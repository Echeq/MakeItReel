// The pack registry: pack id → the one canonical stage plus its style.
//
// A composition names a pack in video.config.json; this file is the only place
// that turns that name into code. Every pack draws through the canonical
// `CanvasStage` imported once below — a pack never ships its own copy. What
// makes a pack look different is its `style.json`, normalized by ./style.
// Adding a pack is one row below once its style.json exists.

import type React from "react";
import { CanvasStage } from "../../../.opencode/skills/stickman-2d/templates/CanvasStage";
import type { Manifest, Word } from "../../../.opencode/skills/stickman-2d/templates/lib/manifest";
import type { Style } from "../../../.opencode/skills/stickman-2d/templates/lib/style";
import { loadStyle } from "./style";

export interface PackStageProps {
  manifest: Manifest;
  words: Word[];
  style?: Style;
}

export interface PackEntry {
  Stage: React.FC<PackStageProps>;
  style: Style;
}

// "cartoon" is the old four-band parallax renderer (the look bottle-pe shipped
// with). The stickman-2d pack no longer routes through this registry: it is a
// shot engine (templates/ShotStage + templates/shotkit/), and a short on it is a
// per-reel shot list, not a manifest of actions.
const CARTOON_STYLE = loadStyle("stickman-2d");

export const PACKS: Record<string, PackEntry> = {
  cartoon: { Stage: CanvasStage, style: CARTOON_STYLE },
  "minimalistic-graphics": {
    Stage: CanvasStage,
    style: loadStyle("minimalistic-graphics"),
  },
  "low-poly": { Stage: CanvasStage, style: loadStyle("low-poly") },
  minecraft: { Stage: CanvasStage, style: loadStyle("minecraft") },
  "zach-d-films": { Stage: CanvasStage, style: loadStyle("zach-d-films") },
  graph: { Stage: CanvasStage, style: loadStyle("graph") },
  "map-route": { Stage: CanvasStage, style: loadStyle("map-route") },
  kurzgesagt: { Stage: CanvasStage, style: loadStyle("kurzgesagt") },
  breakdown: { Stage: CanvasStage, style: loadStyle("breakdown") },
  "dan-koe": { Stage: CanvasStage, style: loadStyle("dan-koe") },
};
