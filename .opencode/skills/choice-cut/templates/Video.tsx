// ChoiceReel: the composition entry point. Typed props only — no short name is
// hard-coded here. Register in src/Root.tsx with
//
//   import { ChoiceReel, durationInFrames } from "./videos/<name>/Video";
//   <Composition id="<Name>" component={ChoiceReel} defaultProps={{ manifest, words }}
//     durationInFrames={durationInFrames(manifest)} fps={manifest.fps}
//     width={1080} height={1920} />

import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import { CanvasStage } from "./CanvasStage";
import { validateManifest, type Manifest, type Word } from "./lib/manifest";

export type { Beat, BeatKind, Decision, Manifest, TallyEntry, Winner, Word } from "./lib/manifest";

export interface ChoiceReelProps {
  manifest: Manifest;
  words: Word[];
}

/** Composition duration comes from the manifest, never from a hand-typed total. */
export const durationInFrames = (manifest: Manifest): number => manifest.totalFrames;

export const ChoiceReel: React.FC<ChoiceReelProps> = ({ manifest, words }) => {
  const checked = useMemo(() => validateManifest(manifest), [manifest]);
  return (
    <AbsoluteFill style={{ backgroundColor: "#0E0E10" }}>
      <CanvasStage manifest={checked} words={words} />
    </AbsoluteFill>
  );
};
