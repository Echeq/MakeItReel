// Deterministic PRNG for the choice-cut render path.
//
// Renderers run in parallel processes/tabs, so any jitter must be a pure
// function of (decision id, frame). No unseeded randomness and no wall clock.
// See references/DETERMINISTIC_CANVAS.md rules 1, 2 and 4.

/** Stable 32-bit FNV-1a string hash. */
export const hashString = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

/** Mulberry32: tiny, fast, identical across JS engines. */
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Seed for a decision's cursor jitter: id + frame, so parallel frames agree. */
export const jitterSeed = (decisionId: string, frame: number): number =>
  hashString(`${decisionId}:jitter:${frame}`);
