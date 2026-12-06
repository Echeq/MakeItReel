// Manifest contract for the stickman-2d renderer.
//
// The manifest is written by scripts/voice.py in the same invocation that writes
// voice.wav + words.json, so the three artifacts always describe one recording.
// Frames are derived from the beat spans alone: nothing here reads a clock and
// nothing here is random. See references/LOOK.md for the stage bands.

export type BeatKind = "hook" | "scene" | "beat" | "endcard";

export type Shot = "wide" | "medium" | "close" | "insert";

export type Action = "idle" | "walk" | "run" | "jump" | "fall" | "point" | "swing";

export type Dir = "l" | "r";

/**
 * The mid-ground object a beat stands next to. `none` draws nothing; every
 * other id is a flat silhouette with one small deterministic motion, painted
 * by lib/props.ts between the parallax bands and the figure.
 */
export type Prop =
  | "none"
  | "door"
  | "fountain"
  | "machine"
  | "bus"
  | "gate"
  | "bench"
  | "bottle"
  | "label"
  | "light";

export const BEAT_KINDS: readonly BeatKind[] = ["hook", "scene", "beat", "endcard"];
export const SHOTS: readonly Shot[] = ["wide", "medium", "close", "insert"];
export const ACTIONS: readonly Action[] = [
  "idle",
  "walk",
  "run",
  "jump",
  "fall",
  "point",
  "swing",
];
export const DIRS: readonly Dir[] = ["l", "r"];
export const PROPS: readonly Prop[] = [
  "none",
  "door",
  "fountain",
  "machine",
  "bus",
  "gate",
  "bench",
  "bottle",
  "label",
  "light",
];

/** One spoken word, as written to words.json. */
export interface Word {
  s: number;
  e: number;
  /** beat index (the manifest's beat `i`), not a separate lines file */
  line: number;
  w?: string;
}

export interface Beat {
  i: number;
  id: string;
  kind: BeatKind;
  /** absolute seconds from the start of voice.wav */
  s: number;
  e: number;
  text: string;
  /** per-word spans, absolute seconds: [[s, e], ...] */
  words: [number, number][];
  shot: Shot;
  action: Action;
  dir: Dir;
  /** cast id of the figure the beat follows */
  subject: string;
  /** mid-ground silhouette beside the figure (lib/props.ts) */
  prop: Prop;
  /** background vocabulary (street | room | void | rooftop), drawn by shots/ */
  bg: string;
  /**
   * Optional count-up target for the plot renderer. Absent on every manifest
   * written before that renderer existed; draw.ts then derives a value from
   * the beat index instead.
   */
  value?: number;
}

export interface CastMember {
  id: string;
  color: string;
}

export interface Manifest {
  name: string;
  fps: number;
  duration: number;
  totalFrames: number;
  cast: CastMember[];
  beats: Beat[];
  /** always present and always empty in this pack (shared QA keys off it) */
  decisions: [];
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function fail(msg: string): never {
  throw new Error(`stickman-2d manifest: ${msg}`);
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

const oneOf = <T extends string>(v: unknown, allowed: readonly T[], where: string): T => {
  const s = str(v, where) as T;
  if (!allowed.includes(s)) fail(`${where}: unknown value ${s}`);
  return s;
};

const EPS = 1e-3;

/**
 * Runtime validation of shotManifest.json. Throws on missing fields, unknown
 * kinds/shots/actions/directions, non-monotonic or overlapping beats, word
 * spans outside their beat or out of order, a non-empty `decisions` array and
 * a totalFrames that disagrees with duration * fps.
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

  if (!Array.isArray(value.cast)) fail("cast must be an array");
  const castIds = new Set<string>();
  const cast: CastMember[] = value.cast.map((raw, ci) => {
    if (!isRecord(raw)) fail(`cast[${ci}] must be an object`);
    const id = str(raw.id, `cast[${ci}].id`);
    const color = str(raw.color, `cast[${ci}].color`);
    if (castIds.has(id)) fail(`duplicate cast id ${id}`);
    castIds.add(id);
    return { id, color };
  });

  if (!Array.isArray(value.beats) || value.beats.length === 0) {
    fail("beats must be a non-empty array");
  }
  const beats: Beat[] = value.beats.map((raw, bi) => {
    if (!isRecord(raw)) fail(`beats[${bi}] must be an object`);
    const i = num(raw.i, `beats[${bi}].i`);
    if (!Number.isInteger(i)) fail(`beats[${bi}].i must be an integer`);
    const id = str(raw.id, `beats[${bi}].id`);
    const kind = oneOf(raw.kind, BEAT_KINDS, `beats[${bi}] (${id}).kind`);
    const s = num(raw.s, `beats[${bi}].s`);
    const e = num(raw.e, `beats[${bi}].e`);
    if (e < s) fail(`beats[${bi}] (${id}): e < s`);
    const text = typeof raw.text === "string" ? raw.text : fail(`beats[${bi}].text must be a string`);
    const shot = oneOf(raw.shot, SHOTS, `beats[${bi}] (${id}).shot`);
    const action = oneOf(raw.action, ACTIONS, `beats[${bi}] (${id}).action`);
    const dir = oneOf(raw.dir, DIRS, `beats[${bi}] (${id}).dir`);
    const subject = str(raw.subject, `beats[${bi}].subject`);
    const prop =
      raw.prop === undefined
        ? ("none" as Prop)
        : oneOf(raw.prop, PROPS, `beats[${bi}] (${id}).prop`);
    const bg = str(raw.bg, `beats[${bi}].bg`);
    // Optional: only validated when present, so existing manifests stay valid.
    const value = raw.value === undefined ? undefined : num(raw.value, `beats[${bi}].value`);

    if (!Array.isArray(raw.words)) fail(`beats[${bi}] (${id}): words must be an array`);
    let prevEnd = s - EPS;
    const words: [number, number][] = raw.words.map((span, wi) => {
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

    return {
      i,
      id,
      kind,
      s,
      e,
      text,
      words,
      shot,
      action,
      dir,
      subject,
      prop,
      bg,
      ...(value === undefined ? {} : { value }),
    };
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
  if (value.decisions.length !== 0) fail("decisions must be empty for a stickman-2d short");

  return value as unknown as Manifest;
}
