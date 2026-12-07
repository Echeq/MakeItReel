// The pack registry: pack id → its CanvasStage component.
//
// A composition names a pack in video.config.json; this file is the only place
// that turns that name into code. Adding a pack is one import above and one row
// below — no per-video copy of CanvasStage or lib/.

import type React from "react";
import { CanvasStage as Stickman2dStage } from "../../../.opencode/skills/stickman-2d/templates/CanvasStage";
import { CanvasStage as MinimalisticGraphicsStage } from "../../../.opencode/skills/minimalistic-graphics/templates/CanvasStage";
import { CanvasStage as LowPolyStage } from "../../../.opencode/skills/low-poly/templates/CanvasStage";
import { CanvasStage as MinecraftStage } from "../../../.opencode/skills/minecraft/templates/CanvasStage";
import { CanvasStage as ZachDFilmsStage } from "../../../.opencode/skills/zach-d-films/templates/CanvasStage";
import type { Manifest, Word } from "../../../.opencode/skills/stickman-2d/templates/lib/manifest";

export interface PackStageProps {
  manifest: Manifest;
  words: Word[];
}

export const PACKS: Record<string, React.FC<PackStageProps>> = {
  "stickman-2d": Stickman2dStage,
  "minimalistic-graphics": MinimalisticGraphicsStage,
  "low-poly": LowPolyStage,
  minecraft: MinecraftStage,
  "zach-d-films": ZachDFilmsStage,
};
