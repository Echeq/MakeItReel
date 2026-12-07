// StickReel: the composition entry point. Typed props only — no short name is
// hard-coded here. Register in src/Root.tsx with
//
//   import { StickReel, durationInFrames } from "./videos/<name>/Video";
//   <Composition id="<Name>" component={StickReel} defaultProps={{ manifest, words }}
//     durationInFrames={durationInFrames(manifest)} fps={manifest.fps}
//     width={1080} height={1920} />

import React, { useMemo } from "react";
import { AbsoluteFill } from "remotion";
import { CanvasStage } from "./CanvasStage";
import { validateManifest, type Manifest, type Word } from "./lib/manifest";
import type { Style } from "./lib/style";

export type { Action, Beat, BeatKind, CastMember, Dir, Manifest, Shot, Word } from "./lib/manifest";

// A type alias, not an interface: remotion's `Composition` constrains its
// inferred props to `Record<string, unknown>`, which an interface does not
// satisfy implicitly (no index signature), so an interface would widen the
// component type to `FC<Record<string, unknown>>` and fail the typecheck.
export type StickReelProps = {
  manifest: Manifest;
  words: Word[];
  style?: Style;
};

/** Composition duration comes from the manifest, never from a hand-typed total. */
export const durationInFrames = (manifest: Manifest): number => manifest.totalFrames;

export const StickReel: React.FC<StickReelProps> = ({ manifest, words, style }) => {
  const checked = useMemo(() => validateManifest(manifest), [manifest]);
  return (
    <AbsoluteFill style={{ backgroundColor: "#0E0E10" }}>
      <CanvasStage manifest={checked} words={words} style={style} />
    </AbsoluteFill>
  );
};
