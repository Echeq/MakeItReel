// Caption chunks, cut at authoring time.
//
// Rules (references/LOOK.md / PACING.md): at most 2 words, at most 14
// characters, never across a line (beat) change, never fewer than 6 frames on
// screen. Splitting at render time produces one-frame flashes and breaks the
// 14-char rule, so the chunk index is built once per manifest and only looked
// up.
//
// A short chunk is never merged into its neighbour: merging appended its text
// (breaking the 14-char rule) and joined two beats. It is instead *extended*
// on screen to MIN_FRAMES, and the next chunk's start is pushed to that
// release, so the timeline stays contiguous and never overlaps. No word is
// ever split across two chunks.

import type { Manifest, Word } from "./manifest";

export interface Chunk {
  text: string;
  s: number;
  e: number;
  /** beat index the chunk belongs to */
  line: number;
}

export interface ChunkIndex {
  chunks: Chunk[];
  at(t: number): Chunk | null;
}

const MAX_WORDS = 2;
const MAX_CHARS = 14;
const SENTENCE_END = /[.!?]$/;
/** Minimum time a chunk stays on screen. */
const MIN_FRAMES = 6;

/** Word text, never undefined (words.json may omit `w` on silence markers). */
const textOf = (w: Word): string => w.w ?? "";

const chunkText = (words: readonly Word[]): string => words.map(textOf).join(" ");

/**
 * Break before `word` when adding it would exceed 2 words / 14 chars, when it
 * opens a new sentence mid-line (voice.py strips punctuation, so a capital at
 * mid-line is the only punctuation signal left), or when the beat changes.
 */
const startsNewChunk = (cur: readonly Word[], word: Word): boolean => {
  if (cur.length === 0) return false;
  const head = cur[0];
  if (head.line !== word.line) return true;
  if (cur.length >= MAX_WORDS) return true;
  if (chunkText(cur).length + 1 + textOf(word).length > MAX_CHARS) return true;
  if (SENTENCE_END.test(textOf(cur[cur.length - 1]))) return true;
  if (cur.length > 0 && /^[A-Z]/.test(textOf(word))) return true;
  return false;
};

export function buildChunks(words: readonly Word[], fps: number): Chunk[] {
  const raw: Chunk[] = [];
  let cur: Word[] = [];

  const flush = (): void => {
    if (cur.length === 0) return;
    raw.push({
      text: chunkText(cur),
      s: cur[0].s,
      e: cur[cur.length - 1].e,
      line: cur[0].line,
    });
    cur = [];
  };

  for (const word of words) {
    if (startsNewChunk(cur, word)) flush();
    cur.push(word);
  }
  flush();

  return extendShortChunks(raw, fps);
}

/**
 * Minimum 6 frames on screen, without touching the text: a short chunk keeps
 * its words and its span becomes `s + MIN_FRAMES / fps`, and the next chunk
 * starts at that release (or at its own start when the voice pauses longer),
 * so chunks stay contiguous and never overlap. Unlike the old merge rule this
 * can never push a chunk past MAX_CHARS and never splits a word.
 */
const extendShortChunks = (raw: readonly Chunk[], fps: number): Chunk[] => {
  if (!(fps > 0)) return raw.map((chunk) => ({ ...chunk }));
  const minSpan = MIN_FRAMES / fps;
  const out: Chunk[] = [];
  for (const chunk of raw) {
    const prev = out[out.length - 1];
    const s = prev ? Math.max(chunk.s, prev.e) : chunk.s;
    const e = Math.max(chunk.e, s + minSpan);
    out.push({ ...chunk, s, e });
  }
  return out;
};

const makeIndex = (chunks: Chunk[]): ChunkIndex => ({
  chunks,
  at(t: number): Chunk | null {
    let lo = 0;
    let hi = chunks.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const c = chunks[mid];
      if (t < c.s) hi = mid - 1;
      else if (t > c.e) lo = mid + 1;
      else return c;
    }
    return null;
  },
});

// The index is built once per words array (stable identity across frames).
const CACHE = new WeakMap<readonly Word[], { name: string; fps: number; index: ChunkIndex }>();

export function chunkIndex(manifest: Manifest, words: readonly Word[]): ChunkIndex {
  const hit = CACHE.get(words);
  if (hit && hit.name === manifest.name && hit.fps === manifest.fps) return hit.index;
  const index = makeIndex(buildChunks(words, manifest.fps));
  CACHE.set(words, { name: manifest.name, fps: manifest.fps, index });
  return index;
}

export const chunkAt = (index: ChunkIndex, t: number): Chunk | null => index.at(t);
