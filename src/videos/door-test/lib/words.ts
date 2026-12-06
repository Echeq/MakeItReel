// Caption chunks, cut at authoring time.
//
// Rules (references/LOOK.md / PACING.md): at most 2 words, at most 14
// characters, never across a line (beat) change, never a one-frame flash.
// Splitting at render time produces one-frame flashes and breaks the 14-char
// rule, so the chunk index is built once per manifest and only looked up.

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
const MIN_FRAMES = 2;

const chunkText = (words: readonly Word[]): string => words.map((w) => w.w).join(" ");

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
  if (chunkText(cur).length + 1 + word.w.length > MAX_CHARS) return true;
  if (SENTENCE_END.test(cur[cur.length - 1].w)) return true;
  if (cur.length > 0 && /^[A-Z]/.test(word.w)) return true;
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

  // Minimum 2 frames on screen: merge a short chunk into its line neighbour.
  const merged: Chunk[] = [];
  for (const chunk of raw) {
    const prev = merged[merged.length - 1];
    const short = (chunk.e - chunk.s) * fps < MIN_FRAMES;
    if (short && prev && prev.line === chunk.line) {
      prev.text = `${prev.text} ${chunk.text}`;
      prev.e = Math.max(prev.e, chunk.e);
    } else {
      merged.push({ ...chunk });
    }
  }
  return merged;
}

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
