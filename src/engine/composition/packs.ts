// The pack registry: pack id → its CanvasStage component.
//
// A composition names a pack in video.config.json; this file is the only place
// that turns that name into code. Adding a pack is one import above and one row
// below — no per-video copy of CanvasStage or lib/.

import type React from "react";
import { CanvasStage } from "../../../.opencode/skills/stickman-2d/templates/CanvasStage";
import type { Manifest, Word } from "../../../.opencode/skills/stickman-2d/templates/lib/manifest";

export interface PackStageProps {
  manifest: Manifest;
  words: Word[];
}

export const PACKS: Record<string, React.FC<PackStageProps>> = {
  "stickman-2d": CanvasStage,
};
