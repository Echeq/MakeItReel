// Manifest contract + phase derivation for the choice-cut reel.
//
// The manifest is written by scripts/voice.py in the same invocation that
// writes voice.wav/words.json (Kokoro's duration predictor is run-to-run
// nondeterministic, so the three artifacts must never be mixed across runs).
//
//   extra/<name>/shotManifest.json
//
// Frames below are derived only from the manifest text spans; nothing is
// hand-typed and nothing depends on wall time.

export type Winner = "left" | "right";

export type BeatKind =
  | "hook"
  | "question"
  | "window"
  | "outcome"
  | "bridge"
  | "scorecard"
  | "endcard";

export const BEAT_KINDS: readonly BeatKind[] = [
  "hook",
  "question",
  "window",
  "outcome",
  "bridge",
  "scorecard",
  "endcard",
];

export interface Beat {
  i: number;
  id: string;
  kind: BeatKind;
  /** absolute seconds from the start of voice.wav */
  s: number;
  e: number;
  text: string;
  /** per-word spans, absolute seconds: [[s, e], ...] */
  words: number[][];
}

export interface Decision {
  id: string;
  question: string;
  window: string | null;
  outcome: string;
  bridge?: string | null;
  /** the authored 0.60 s hesitation, digital silence in voice.wav */
  silence: { s: number; e: number };
  commitFrame: number;
  winner: Winner;
}

export interface TallyEntry {
  decision: string;
  winner: Winner;
  frame: number;
}

export interface Manifest {
  name: string;
  fps: number;
  duration: number;
  totalFrames: number;
  beats: Beat[];
  decisions: Decision[];
  tally: TallyEntry[];
}

export interface Word {
  w: string;
  s: number;
  e: number;
  /** beat index (the manifest's beat `i`), not a separate lines file */
  line: number;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function fail(msg: string): never {
  throw new Error(`choice-cut manifest: ${msg}`);
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const str = (v: unknown, where: string): string => {
  if (typeof v !== "string" || v.length === 0) fail(`${where} must be a non-empty string`);
  return v;
};

const num = (v: unknown, where: string): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) fail(`${where} must be a finite number`);
  return v;
};

const EPS = 1e-3;

/**
 * Runtime validation of shotManifest.json. Throws on missing fields, unknown
 * kinds, dangling decision references and non-monotonic beat/word spans.
 * Returns the same object typed as `Manifest`.
 */
export function validateManifest(value: unknown): Manifest {
  if (!isRecord(value)) fail("root must be an object");

  str(value.name, "name");
  const fps = num(value.fps, "fps");
  if (fps <= 0) fail("fps must be > 0");
  const duration = num(value.duration, "duration");
  if (duration <= 0) fail("duration must be > 0");
  const totalFrames = num(value.totalFrames, "totalFrames");
  if (!Number.isInteger(totalFrames) || totalFrames <= 0) {
    fail("totalFrames must be a positive integer");
  }
  if (Math.abs(duration * fps - totalFrames) > fps) {
    fail(`totalFrames ${totalFrames} disagrees with duration ${duration}s @ ${fps}fps`);
  }

  if (!Array.isArray(value.beats) || value.beats.length === 0) {
    fail("beats must be a non-empty array");
  }
  const beats: Beat[] = value.beats.map((raw, bi) => {
    if (!isRecord(raw)) fail(`beats[${bi}] must be an object`);
    const id = str(raw.id, `beats[${bi}].id`);
    const kind = str(raw.kind, `beats[${bi}].kind`) as BeatKind;
    if (!BEAT_KINDS.includes(kind)) fail(`beats[${bi}] (${id}): unknown kind ${kind}`);
    const s = num(raw.s, `beats[${bi}].s`);
    const e = num(raw.e, `beats[${bi}].e`);
    const text = typeof raw.text === "string" ? raw.text : fail(`beats[${bi}].text must be a string`);
    if (e < s) fail(`beats[${bi}] (${id}): e < s`);
    if (!Array.isArray(raw.words)) fail(`beats[${bi}] (${id}): words must be an array`);
    let prevEnd = s - EPS;
    const words: number[][] = raw.words.map((span, wi) => {
      if (!Array.isArray(span) || span.length !== 2) {
        fail(`beats[${bi}] (${id}) word ${wi}: span must be [start, end]`);
      }
      const ws = num(span[0], `beats[${bi}].words[${wi}][0]`);
      const we = num(span[1], `beats[${bi}].words[${wi}][1]`);
      if (we < ws) fail(`beats[${bi}] (${id}) word ${wi}: end < start`);
      if (ws < s - EPS || we > e + EPS) fail(`beats[${bi}] (${id}) word ${wi}: outside beat span`);
      if (ws < prevEnd - EPS) fail(`beats[${bi}] (${id}): word spans not monotonic`);
      prevEnd = we;
      return [ws, we];
    });
    const i = num(raw.i, `beats[${bi}].i`);
    if (!Number.isInteger(i)) fail(`beats[${bi}].i must be an integer`);
    return { i, id, kind, s, e, text, words };
  });

  for (let i = 1; i < beats.length; i++) {
    if (beats[i].s < beats[i - 1].e - EPS) {
      fail(
        `beat ${beats[i].id} starts at ${beats[i].s}s, before beat ${beats[i - 1].id} ends at ${beats[i - 1].e}s`,
      );
    }
  }
  const ids = new Set<string>();
  for (const b of beats) {
    if (ids.has(b.id)) fail(`duplicate beat id ${b.id}`);
    ids.add(b.id);
  }

  if (!Array.isArray(value.decisions)) fail("decisions must be an array");
  const decisions: Decision[] = value.decisions.map((raw, di) => {
    if (!isRecord(raw)) fail(`decisions[${di}] must be an object`);
    const id = str(raw.id, `decisions[${di}].id`);
    const question = str(raw.question, `decisions[${di}].question`);
    const outcome = str(raw.outcome, `decisions[${di}].outcome`);
    const windowId =
      raw.window === null || raw.window === undefined
        ? null
        : str(raw.window, `decisions[${di}].window`);
    const bridgeId =
      raw.bridge === null || raw.bridge === undefined
        ? null
        : str(raw.bridge, `decisions[${di}].bridge`);
    const byId = new Map(beats.map((b) => [b.id, b]));
    const q = byId.get(question);
    if (!q) fail(`decisions[${di}] (${id}): question ${question} is not a beat`);
    if (q.kind !== "question") fail(`decisions[${di}] (${id}): ${question} is not a question beat`);
    const o = byId.get(outcome);
    if (!o) fail(`decisions[${di}] (${id}): outcome ${outcome} is not a beat`);
    if (o.kind !== "outcome") fail(`decisions[${di}] (${id}): ${outcome} is not an outcome beat`);
    if (windowId !== null) {
      const w = byId.get(windowId);
      if (!w) fail(`decisions[${di}] (${id}): window ${windowId} is not a beat`);
      if (w.kind !== "window") fail(`decisions[${di}] (${id}): ${windowId} is not a window beat`);
    }
    if (bridgeId !== null && !byId.get(bridgeId)) {
      fail(`decisions[${di}] (${id}): bridge ${bridgeId} is not a beat`);
    }
    if (!isRecord(raw.silence)) fail(`decisions[${di}] (${id}): silence must be an object`);
    const ss = num(raw.silence.s, `decisions[${di}].silence.s`);
    const se = num(raw.silence.e, `decisions[${di}].silence.e`);
    if (!(ss < se)) fail(`decisions[${di}] (${id}): silence end must follow start`);
    const commitFrame = num(raw.commitFrame, `decisions[${di}].commitFrame`);
    if (!Number.isInteger(commitFrame) || commitFrame < 0) {
      fail(`decisions[${di}] (${id}): commitFrame must be a non-negative integer`);
    }
    if (Math.abs(se * fps - commitFrame) > 1) {
      fail(`decisions[${di}] (${id}): commitFrame ${commitFrame} is not round(silence.e * fps)`);
    }
    const winner = raw.winner;
    if (winner !== "left" && winner !== "right") {
      fail(`decisions[${di}] (${id}): winner must be "left" or "right"`);
    }
    return {
      id,
      question,
      window: windowId,
      outcome,
      bridge: bridgeId,
      silence: { s: ss, e: se },
      commitFrame,
      winner,
    };
  });

  if (!Array.isArray(value.tally)) fail("tally must be an array");
  value.tally.forEach((raw, ti) => {
    if (!isRecord(raw)) fail(`tally[${ti}] must be an object`);
    str(raw.decision, `tally[${ti}].decision`);
    if (raw.winner !== "left" && raw.winner !== "right") {
      fail(`tally[${ti}].winner must be "left" or "right"`);
    }
    const f = num(raw.frame, `tally[${ti}].frame`);
    if (!Number.isInteger(f) || f < 0) fail(`tally[${ti}].frame must be a non-negative integer`);
  });

  return value as unknown as Manifest;
}

// ---------------------------------------------------------------------------
// Phase derivation: A question / B window / C silence / D commit / E resolve / F bridge
// ---------------------------------------------------------------------------

export interface Phase {
  s: number;
  e: number;
  /** first frame of the phase (inclusive) */
  f0: number;
  /** first frame after the phase (exclusive) */
  f1: number;
}

export interface DecisionPhases {
  index: number;
  decision: Decision;
  question: Beat;
  window: Beat | null;
  outcome: Beat;
  bridge: Beat | null;
  A: Phase;
  B: Phase;
  C: Phase;
  D: Phase;
  E: Phase;
  F: Phase;
  commitFrame: number;
  endFrame: number;
}

/** Post-outcome hold that gives the loser time to settle (E). */
export const E_HOLD = 0.4;
/** D is a 0.20 s snap that overlaps the outcome onset. */
export const D_LENGTH = 0.2;

export const secToFrame = (t: number, fps: number): number => Math.round(t * fps);

export const inPhase = (p: Phase, frame: number): boolean => frame >= p.f0 && frame < p.f1;

export const phaseProgress = (p: Phase, frame: number): number => {
  const n = p.f1 - p.f0;
  if (n <= 0) return 1;
  return Math.min(1, Math.max(0, (frame - p.f0) / n));
};

const makePhase = (s: number, e: number, fps: number): Phase => {
  const start = Math.max(0, s);
  const end = Math.max(start, e);
  const f0 = Math.round(start * fps);
  return { s: start, e: end, f0, f1: Math.max(Math.round(end * fps), f0 + 1) };
};

const beatMap = (manifest: Manifest): Map<string, Beat> => {
  const map = new Map<string, Beat>();
  for (const b of manifest.beats) map.set(b.id, b);
  return map;
};

const nextCutStart = (manifest: Manifest, after: Beat): number => {
  for (const b of manifest.beats) {
    if (b.i <= after.i) continue;
    if (b.kind === "question" || b.kind === "hook" || b.kind === "scorecard" || b.kind === "endcard") {
      return b.s;
    }
  }
  return manifest.duration;
};

/**
 * One DecisionPhases per manifest decision, derived from beat spans.
 *
 *  A  question span
 *  B  the window beat span, or (no window beat) question end -> silence start
 *  C  the authored silence
 *  D  0.20 s starting at silence.e (overlaps the outcome onset)
 *  E  outcome span + E_HOLD
 *  F  outcome end -> the next question/hook (or the end of the short)
 */
export function derivePhases(manifest: Manifest): DecisionPhases[] {
  const byId = beatMap(manifest);
  const fps = manifest.fps;

  return manifest.decisions.map((decision, index) => {
    const question = byId.get(decision.question) ?? fail(`decision ${decision.id}: missing question beat`);
    const outcome = byId.get(decision.outcome) ?? fail(`decision ${decision.id}: missing outcome beat`);
    const windowBeat = decision.window
      ? byId.get(decision.window) ?? fail(`decision ${decision.id}: missing window beat`)
      : null;
    const bridgeBeat = decision.bridge
      ? byId.get(decision.bridge) ?? null
      : manifest.beats.find((b) => b.i === outcome.i + 1 && b.kind === "bridge") ?? null;

    const A = makePhase(question.s, question.e, fps);
    const B = windowBeat
      ? makePhase(windowBeat.s, windowBeat.e, fps)
      : makePhase(question.e, decision.silence.s, fps);
    const C = makePhase(decision.silence.s, decision.silence.e, fps);
    const D = makePhase(decision.silence.e, decision.silence.e + D_LENGTH, fps);
    const E = makePhase(outcome.s, outcome.e + E_HOLD, fps);
    const F = makePhase(outcome.e, Math.max(nextCutStart(manifest, outcome), outcome.e), fps);

    return {
      index,
      decision,
      question,
      window: windowBeat,
      outcome,
      bridge: bridgeBeat,
      A,
      B,
      C,
      D,
      E,
      F,
      commitFrame: decision.commitFrame,
      endFrame: F.f1,
    };
  });
}

/** The decision whose A..F window contains `frame`, if any. */
export function decisionAt(
  phases: readonly DecisionPhases[],
  frame: number,
): DecisionPhases | null {
  for (const p of phases) {
    if (frame >= p.A.f0 && frame < p.F.f1) return p;
  }
  return null;
}

/** Commits visible at `frame` (tally counts commits, never correct answers). */
export function tallyAt(phases: readonly DecisionPhases[], frame: number): number {
  let n = 0;
  for (const p of phases) if (p.commitFrame <= frame) n += 1;
  return n;
}

export function findBeat(manifest: Manifest, kind: BeatKind): Beat | null {
  return manifest.beats.find((b) => b.kind === kind) ?? null;
}

// ---------------------------------------------------------------------------
// Display strings derived from beat text (the schema has no label fields)
// ---------------------------------------------------------------------------

const LABEL_MAX = 14;

const cleanLabel = (s: string): string => {
  const t = s
    .replace(/[?!.,;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
  return t.length > LABEL_MAX ? t.slice(0, LABEL_MAX).trim() : t;
};

/**
 * Door labels come from the question grammar: "Umbrella or hood?" ->
 * LEFT "UMBRELLA", RIGHT "HOOD". A question without "or" is split in half.
 */
export function doorLabels(question: Beat): { left: string; right: string } {
  const text = question.text.replace(/[?!.]+$/g, "").trim();
  const parts = text.split(/\s+or\s+/i);
  if (parts.length >= 2) {
    return {
      left: cleanLabel(parts[0]) || "LEFT",
      right: cleanLabel(parts.slice(1).join(" or ")) || "RIGHT",
    };
  }
  const words = cleanLabel(text).split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const mid = Math.ceil(words.length / 2);
    return { left: words.slice(0, mid).join(" "), right: words.slice(mid).join(" ") };
  }
  return { left: "LEFT", right: "RIGHT" };
}

/** On-plate outcome word: the last word of the outcome beat, uppercased, <= 14 chars. */
export function outcomeWord(outcome: Beat): string {
  const words = outcome.text
    .replace(/[?!.,;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ");
  const last = words[words.length - 1] ?? "";
  const word = cleanLabel(last);
  return word.length > 0 ? word : "COST";
}
