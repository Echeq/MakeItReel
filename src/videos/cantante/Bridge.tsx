// Cantante: the shot list in `shots.ts`, timed by the voice manifest.
//
// The pack's shot engine is code, not data: a line's staging is a draw function
// that owns its set, camera and action. The timing stays in `manifest.json`
// (written by the voice stage) so the captions, the gate and the shots can never
// disagree about when a line happens.
import React from "react";
import { ShotStage, type Shot } from "../../../.opencode/skills/stickman-2d/templates/ShotStage";
import { SHOT_DRAWS, SHOT_TR } from "./shots";
import manifestJson from "./manifest.json";
import wordsJson from "./words.json";

type Beat = { i: number; s: number; e: number };

const manifest = manifestJson as unknown as { duration: number; fps: number; beats: Beat[] };
const beats = manifest.beats;

export const CANTANTE_TOTAL = Math.round(manifest.duration * manifest.fps);

/** shot i covers line i: from its first word to the next line's first word */
export const shots: Shot[] = beats.map((b, i) => ({
  start: i === 0 ? 0 : b.s,
  end: i === beats.length - 1 ? manifest.duration : beats[i + 1].s,
  tr: (SHOT_TR[i] ?? "whip") as Shot["tr"],
  draw: SHOT_DRAWS[i],
}));

export const Cantante: React.FC = () => (
  <ShotStage shots={shots} words={wordsJson as never} fps={manifest.fps} />
);
