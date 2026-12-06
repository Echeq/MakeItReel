// Karaoke captions for the stickman-2d3d pack: one word on screen at a time, word-by-word pop on the voice beat.
// This style pack REQUIRES captions (the source cartoon-3d-short skill forbade them); this module is the only
// caption surface. It is a pure 2D Remotion overlay: an AbsoluteFill with pointerEvents "none" and a high zIndex,
// mounted as a sibling AFTER the 3D canvas layers so it draws on top. It never touches the three.js world.
//
// PROPS CONTRACT (all pixel values are specified at 1080x1920 and scaled by height/1920, like the other templates):
//   words?:     CaptionWord[]   — parsed words.json: [{ w: string, s: number, e: number }, ...], s/e in SECONDS.
//                                 Takes priority over wordsFile when both are given.
//   wordsFile?: string          — staticFile path to words.json (e.g. "bridge/voice/words.json"), fetched and
//                                 parsed under delayRender/continueRender so no frame renders before it loads.
//   shots?:     ShotDef[]       — the SHOTS array from ./story.ts. Only used to look up the current shot id for
//                                 the optional per-shot vertical offset table SHOT_OFFSETS below (empty by
//                                 default, so passing shots is optional and changes nothing until you fill it).
//   fps?:       number          — frame rate override; defaults to useVideoConfig().fps, then FPS from story.ts (30).
//
// RENDER RULE: the active word is the first whose [s, e) contains currentFrame/fps. Between words NOTHING is
// rendered (no cumulative lines, no previous word held over): a single word appears per beat, matching the
// reference style. Word text is rendered verbatim.
//
// POP ANIMATION: at the word's first frame the text starts at scale 1.15 / opacity 0 and settles to 1.0 over ~4
// frames with a Remotion spring (stiffness 240, damping 12, mass 0.45 — it overshoots just under 1.0 and settles,
// the subtle settle), opacity easing in over the first 2 frames. Everything is computed from the frame number
// only, so Remotion renders every frame deterministically.
//
// STYLE: bold white text (Archivo Black) with a black outline built from stacked text-shadow layers — chosen over
// -webkit-text-stroke because stroke centring eats into glyph counters at large sizes and text-shadow renders
// identically in Chrome headless. The shadow px values are in the element's own (pre-transform) space, so they
// scale with the pop transform and the global height/1920 factor automatically.
//
// FONTS: the repo's static root is extra/static/ — the TTFs live only in the source project (extra/reference/Animation2D+3D/
// public/fonts/ here). Copy ArchivoBlack-Regular.ttf (or BebasNeue-Regular.ttf, then set FONT_FAMILY/FONT_FILE below)
// into the TARGET project's extra/static/fonts/ before rendering; the loader then registers it via staticFile + FontFace
// under delayRender. If the file is missing, the loader falls back to a bold system sans and calls continueRender
// anyway, so a render never stalls — but copy the font for the look.
//
// POSITION: centered horizontally; the word baseline sits at y = 1400 (scaled) — inside the Instagram safe area
// (top 220 px and bottom 420 px of the 1920 px frame are excluded: usable band 220..1500). Per-shot vertical
// nudges go into SHOT_OFFSETS (px at 1080x1920, added to the baseline y, keyed by shot id).
//
// USAGE — mount inside the composition Bridge.tsx renders (zero edits to Bridge.tsx needed; add the line next to
// the flash overlay, after the ShotView layers so it overlays):
//
//   import { KaraokeCaptions } from "./captions";
//   ...
//   export const BridgeShort: React.FC = () => {
//     const f = useCurrentFrame();
//     const kit = useKit();
//     if (!kit) return null;
//     const flash = ...;
//     return (
//       <AbsoluteFill style={{ background: "#cfe3f2" }}>
//         {layersAt(f).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}
//         {flash > 0 && <AbsoluteFill style={{ background: "#ffffff", opacity: flash }} />}
//         <KaraokeCaptions wordsFile="bridge/voice/words.json" shots={SHOTS} fps={FPS} />
//       </AbsoluteFill>
//     );
//   };
//
// scripts/voice_tts.py produces the file it reads: run edge-tts with WordBoundary events and write one JSON array
// of {"w": word, "s": start_seconds, "e": end_seconds} to extra/static/<wordsFile> (the same contract VOICE.md defines,
// shared with faster-whisper alignment). Example:
//   [{"w": "The",   "s": 0.00, "e": 0.18},
//    {"w": "bridge", "s": 0.18, "e": 0.52},
//    ...]
// Import it here with words={JSON} (import ... with resolveJsonModule) or serve it via wordsFile (recommended:
// no rebuild, delayRender guarantees it is loaded before frame 0 renders).
import React, { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FPS, type ShotDef } from "./story";

/** one timed word from words.json: text w, visible for s <= t < e (seconds) */
export type CaptionWord = { w: string; s: number; e: number };

const isWord = (x: unknown): x is CaptionWord => {
  if (typeof x !== "object" || x === null) return false;
  const o = x as Record<string, unknown>;
  return typeof o.w === "string" && o.w.length > 0 && typeof o.s === "number" && Number.isFinite(o.s) &&
    typeof o.e === "number" && Number.isFinite(o.e) && o.e > o.s;
};

/** tolerate trailing junk in words.json: keep only valid timed words, in start order */
export const parseWords = (raw: unknown): CaptionWord[] => {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isWord).sort((a, b) => a.s - b.s);
};

// ---------------- fonts ----------------
const FONT_FAMILY = "Archivo Black";
const FONT_FILE = "fonts/ArchivoBlack-Regular.ttf"; // under extra/static/ (the publicDir root; see header note)

const fontLoaded = () => typeof document !== "undefined" && document.fonts.check(`16px "${FONT_FAMILY}"`);

/** register the caption font once; blocks rendering until the FontFace is ready (or falls back on failure) */
const useCaptionFont = () => {
  const [ready, setReady] = useState(fontLoaded);
  const handle = useMemo(() => (ready ? null : delayRender("caption font")), [ready]);
  useEffect(() => {
    if (ready || !handle) return;
    let alive = true;
    const face = new FontFace(FONT_FAMILY, `url(${staticFile(FONT_FILE)}) format("truetype")`);
    face.load()
      .then(() => { if (alive) { document.fonts.add(face); setReady(true); } })
      .catch(() => { if (alive) setReady(false); }) // missing/bad file: bold system fallback, keep rendering
      .finally(() => continueRender(handle));
    return () => { alive = false; };
  }, [ready, handle]);
};

// ---------------- words loading ----------------
const useWords = (words: CaptionWord[] | undefined, wordsFile: string | undefined): CaptionWord[] => {
  const [fileWords, setFileWords] = useState<CaptionWord[] | null>(null);
  const handle = useMemo(() => (wordsFile && !words ? delayRender("caption words.json") : null), [wordsFile, words]);
  useEffect(() => {
    if (!wordsFile || words || !handle) return;
    let alive = true;
    fetch(staticFile(wordsFile))
      .then((r) => r.json())
      .then((j) => { if (alive) setFileWords(parseWords(j)); })
      .catch(() => { if (alive) setFileWords([]); }) // bad file: no captions, keep rendering
      .finally(() => continueRender(handle));
    return () => { alive = false; };
  }, [wordsFile, words, handle]);
  return words && words.length ? parseWords(words) : fileWords ?? [];
};

// ---------------- layout (all values at 1080x1920) ----------------
const CANVAS_H = 1920;
const BASELINE_Y = 1400; // inside the safe band 220..1500 (top 220 px / bottom 420 px excluded)
const FONT_SIZE = 96;
/** per-shot vertical nudge of the baseline, px at 1080x1920; needs the `shots` prop; empty = no nudges */
const SHOT_OFFSETS: Record<number, number> = {};

/** black outline as stacked text-shadows (see header: chosen over -webkit-text-stroke for headless reliability) */
const outline = (px: number): string => {
  const dir = [[0, -1], [0, 1], [-1, 0], [1, 0], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]];
  const layers = dir.map(([dx, dy]) => `${(dx * px).toFixed(2)}px ${(dy * px).toFixed(2)}px 0 #000`);
  layers.push(`0 0 ${(px * 1.5).toFixed(2)}px #000`, `0 0 ${(px * 3).toFixed(2)}px rgba(0, 0, 0, 0.55)`);
  return layers.join(", ");
};

/** the active word, popped in from its own start frame (deterministic per frame) */
const CaptionWordView: React.FC<{ word: CaptionWord; startFrame: number; fps: number; s: number; shotId: number }> =
({ word, startFrame, fps, s, shotId }) => {
  const lf = Math.max(0, useCurrentFrame() - startFrame);
  const pop = spring({ frame: lf, fps, config: { damping: 12, stiffness: 240, mass: 0.45 } });
  const scale = 1.15 - 0.15 * pop; // 1.15 -> 1.0 with a settle just under 1 on the overshoot
  // The word is already active on its own first frame (lf 0), so the fade starts visible instead of at 0:
  // a ramp from 0 made every word's opening frame fully transparent (and short words, e.g. 25 ms hits,
  // never rendered at all). Starting at 0.6 keeps the fade feel and guarantees ink on the start frame.
  const opacity = interpolate(lf, [0, 2], [0.6, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const size = FONT_SIZE * s;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: (BASELINE_Y + (SHOT_OFFSETS[shotId] ?? 0) - size * 0.78) * s, // 0.78 ~ ascent: puts the baseline at BASELINE_Y
        textAlign: "center",
        fontSize: size,
        lineHeight: 1,
        fontFamily: `"${FONT_FAMILY}", "Arial Black", sans-serif`,
        fontWeight: 900,
        color: "#ffffff",
        textShadow: outline(6 * s),
        whiteSpace: "nowrap",
        WebkitFontSmoothing: "antialiased",
        transform: `scale(${scale})`,
        transformOrigin: "50% 78%",
        opacity,
      }}
    >
      {word.w}
    </div>
  );
};

export type CaptionsProps = {
  /** parsed words.json entries { w, s, e } (seconds); wins over wordsFile if both are given */
  words?: CaptionWord[];
  /** staticFile path to words.json under public/, loaded under delayRender/continueRender */
  wordsFile?: string;
  /** the SHOTS array from ./story.ts, used only to look up SHOT_OFFSETS for the current shot */
  shots?: ShotDef[];
  /** frame rate override; default: useVideoConfig().fps, then FPS (30) from story.ts */
  fps?: number;
};

/** Karaoke caption overlay: ONE word at a time, word-by-word pop, nothing between words. Mount AFTER the 3D layers. */
export const KaraokeCaptions: React.FC<CaptionsProps> = ({ words, wordsFile, shots, fps }) => {
  const f = useCurrentFrame();
  const cfg = useVideoConfig();
  useCaptionFont();
  const list = useWords(words, wordsFile);
  const rate = fps ?? cfg.fps ?? FPS;
  const s = cfg.height / CANVAS_H; // every pixel value is specified at 1080x1920 and scaled by height/1920
  const shot = shots?.find((sh) => f >= sh.a && f < sh.b);
  const active = list.find((w) => f / rate >= w.s && f / rate < w.e);
  if (!active) return null; // between words: nothing (single word per beat, no cumulative lines)
  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 10, overflow: "hidden" }}>
      <CaptionWordView word={active} startFrame={Math.round(active.s * rate)} fps={rate} s={s} shotId={shot?.id ?? 0} />
    </AbsoluteFill>
  );
};
