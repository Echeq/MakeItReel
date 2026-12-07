// ShortVideo: one composition component for every pack.
//
// A video folder is data — video.config.json names the pack, manifest.json and
// words.json are its payload. This component resolves the pack from the static
// registry and renders its CanvasStage; it never imports a per-video Stage.

import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import {
  validateManifest,
  type Manifest,
  type Word,
} from "../../../.opencode/skills/stickman-2d/templates/lib/manifest";
import { PACKS } from "./packs";

// A type alias, not an interface: remotion's `Composition` constrains its
// inferred props to `Record<string, unknown>`, which an interface does not
// satisfy implicitly (no index signature).
export type ShortVideoProps = {
  pack: string;
  manifest: Manifest;
  words: Word[];
  [key: string]: unknown;
};

/** Composition duration comes from the manifest, never from a hand-typed total. */
export const durationInFrames = (manifest: Manifest): number => manifest.totalFrames;

export const ShortVideo: React.FC<ShortVideoProps> = ({ pack, manifest, words }) => {
  const checked = useMemo(() => validateManifest(manifest), [manifest]);
  const entry = PACKS[pack];
  if (!entry) throw new Error(`ShortVideo: unknown pack "${pack}"`);
  const { Stage, style } = entry;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0E0E10" }}>
      <Stage manifest={checked} words={words} style={style} />
    </AbsoluteFill>
  );
};
