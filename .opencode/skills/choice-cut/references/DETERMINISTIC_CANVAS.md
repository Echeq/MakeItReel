# DETERMINISTIC_CANVAS — the canvas 2D determinism contract

The QA gate hashes frames (`references/QA.md`). That only means something if
the same frame number always produces the same pixels. Every rule below
exists to make frame `N` a pure function of `(manifest, N)`.

Remotion renders frames **in parallel, in separate processes and browser
tabs**, and stills are rendered by a different invocation than the video. Any
hidden variable — a random number, a clock, a device pixel ratio, a font that
loaded late — produces a different frame depending on which process drew it
and when.

## Rules

| # | Rule | Why |
|---|---|---|
| 1 | No `Math.random` anywhere in the render path. | Each parallel renderer would draw a different jitter, so frame 300 of the video would not match frame 300 of the still, and the hash gate fails. |
| 2 | No `Date.now`, `performance.now`, `new Date()`. | Wall time differs per process and per machine load; a frame must never depend on when it was drawn. |
| 3 | No `requestAnimationFrame`, no timers. | Remotion drives frames; rAF runs on wall clock, drops frames under load, and draws content that does not correspond to `useCurrentFrame()`. |
| 4 | Randomness comes from `mulberry32(hash(decisionId))`. | A seeded stream is identical across processes and re-renders; typing the seed to the decision means the same decision always jitters the same way. |
| 5 | Draw in `useLayoutEffect` keyed on `useCurrentFrame()`, and clear first. | It runs before paint, so stills and video show the same frame; `useEffect` paints one frame late. Clearing prevents the previous frame's ghost when the canvas element is reused. |
| 6 | Canvas attributes fixed at 1080x1920, `dpr` 1, no `devicePixelRatio`. | Parallel tabs can report different dpr; scaling by it silently changes geometry and stroke widths. |
| 7 | Fonts gate the render: `delayRender()` + `document.fonts.load()` then `continueRender()`. | A frame drawn before Archivo Black loads falls back to a system font with different metrics. `continueRender()` must fire on both paths, or Remotion hangs. |
| 8 | All static art is built once into **module-level** offscreen canvases (lazily). | The halftone tile and door plate are pure functions of constants; rebuilding them per frame wastes time and invites drift between draws. |
| 9 | `drawImage` the 240x240 halftone tile; never loop the dots. | A full-frame halftone is ~32k dots per frame per renderer; the tile is drawn once and stamped, so cost and pixels are constant. |
| 10 | No postprocessing: no `filter`, `shadowBlur`, `globalCompositeOperation` blur passes, no full-frame `getImageData`/`putImageData` round trips. | Canvas filters go through the GPU path and differ across ANGLE/software configurations; the flat style does not need them. |
| 11 | No async image loads or `await` inside the draw; preload and `decode()` with `delayRender`. | An image that resolves mid-draw draws on some frames and not others. |
| 12 | No per-frame mutable module state (counters, caches keyed by elapsed time). | Parallel frames share no memory, so any "previous frame" state is per-process and therefore wrong. |

## Reference skeleton

```ts
// stable 32-bit string hash (FNV-1a)
export const hash = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
```

```tsx
// Canvas.tsx — one canvas, one pure draw per frame
const HALFTONE: HTMLCanvasElement = makeHalftoneTile(); // module-level, built once

export const Canvas: React.FC<{ manifest: Manifest }> = ({ manifest }) => {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 1080, 1920);
    drawFrame(ctx, manifest, frame); // synchronous, pure
  }, [frame, manifest]);

  return <canvas ref={ref} width={1080} height={1920} />;
};
```

```tsx
// font gate, once per composition
const [handle] = useState(() => delayRender('Archivo Black'));
useEffect(() => {
  document.fonts
    .load('100px "Archivo Black"')
    .then(() => continueRender(handle))
    .catch((err) => {
      console.error('font load failed', err);
      continueRender(handle); // never leave Remotion hanging
    });
}, [handle]);
```

## Determinism check (run it manually too)

```bash
npx remotion still src/index.ts <Comp> work/<name>/det_a.png --frame=240 --gl=angle-egl
npx remotion still src/index.ts <Comp> work/<name>/det_b.png --frame=240 --gl=angle-egl
sha256sum work/<name>/det_a.png work/<name>/det_b.png
```

The two hashes must be identical. Repeat for one frame in each phase and for
the first and last frame of the short. `scripts/qa.py` performs the same check
on the sampled frames and fails the gate on a mismatch.

## Anti-patterns seen in canvas shorts

- `ctx.translate(0, Math.random() * 2)` for "hand-drawn" shake — replace with
  a PRNG step keyed on the frame.
- `const t = performance.now() / 1000` in the draw — replace with
  `frame / 30`.
- A halftone drawn with a nested `for` loop over the full frame — replace
  with the cached tile.
- `ctx.filter = 'blur(2px)'` for soft shadows — the style has no shadows;
  delete it.
- Fonts loaded in `index.html` without `delayRender` — the first frames of
  the video then differ from the still.
