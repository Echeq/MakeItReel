# CONTRACT — canvas-2d-reel renderer

The exact contract observed in `extra/reference/Animacion/tools/render.js`
(Playwright Chromium renderer) and `reels/AWorldWithoutNails/web/`. A future
self-contained implementation must satisfy it. This document contains no
implementation code.

## Environment and entry point

- Run from the reel folder. The renderer loads
  `file://<process.cwd()>/web/index.html` — absolute `file://` URLs only work
  when the current working directory is the reel root.
- Browser: Playwright `chromium.launch({ args: ['--allow-file-access-from-files'] })`.
  `CHROME` env var overrides `executablePath` (the local Playwright Chromium
  normally lives at `~/.cache/ms-playwright/chromium-...`). No GPU required —
  canvas-2D renders fine headless, no ANGLE/WebGL bridge needed (unlike the
  three.js styles).
- Viewport: `{ width: 1080, height: 1920 }` (9:16 vertical, 30 fps).
- Before rendering, the renderer evaluates in the page:
  `document.fonts.load('700 40px Poppins')`, `'700 40px Lora'`,
  `'600 40px Lora'`, optionally `'700 40px NotoSC'` (tolerated to fail), then
  awaits `document.fonts.ready`. A future implementation should make this
  font list part of the reel's own config rather than hard-coding it in the
  renderer.
- `page.on('console')` and `page.on('pageerror')` are forwarded to stdout as
  `[page]` / `[err]` lines for debugging.

## Window API the page must expose

### `window.renderFrame(f: number): void`

Draws frame `f` synchronously onto the main canvas (1080x1920). Frame index
maps to time as `t = f / FPS` with `FPS = 30`. In the source this function:

1. Converts the render timeline time to the shot-list time (identity unless a
   time-warp map is active).
2. Finds the active shot: `SHOTS.findIndex(s => t >= s.start && t < s.end)`,
   clamped to the last shot at the tail.
3. Draws the shot to an offscreen buffer canvas via its
   `draw(ctx, localT, t)`, then composites the buffer onto the main canvas
   with the transition state (e.g. `tr: 'whip'` adds an x-offset of up to
   -420 px and a motion-blur smear growing to ~260 px over the last
   transition window of the shot; cross-fades read the previous shot).
4. Draws karaoke captions for the words active at `t`.
5. Applies the final grade.

It must be idempotent per `f` and require no rAF/event loop — the renderer
calls it via `page.evaluate` once per frame, sequentially.

### `window.TOTAL_FRAMES: number`

Total frame count of the whole reel: `Math.round(duration * 30)`. In the
source `duration = WARP ? WARP.new_end + 0.6 : SHOTS[SHOTS.length - 1].end`
(0.6 s tail hold when a warp map is present). The `video` mode loops
`f = 0 .. TOTAL_FRAMES - 1`.

### `window.grab(q?: number): string`

Returns `canvas.toDataURL('image/jpeg', q)` — a JPEG data URL. The renderer
strips the `data:...;base64,` prefix and decodes the rest. Default quality
when omitted: `0.93` in the source; the renderer passes `0.9` for stills and
`0.95` for video/segments. `video` mode uses 0.95 because it is the archival
encode; stills only need quick review quality.

### `window.SHOT_SPANS?: Array<[number, number]>`

Optional. Shot boundaries as `[startSeconds, endSeconds]` pairs **in the
render timeline** (i.e. after any time-warp remap; the source builds it as
`SHOTS.map((s, i) => [warp(s.start), i === last ? duration : warp(s.end)])`).
`segments` mode reads it with a fallback:
`window.SHOT_SPANS || SHOTS.map(s => [s.start, s.end])`.

### `window.SHOTS: Array<Shot>`

The shot list, authored per reel (e.g. `web/shots.js`). Fields as observed:

| Field | Type | Meaning |
|---|---|---|
| `start`, `end` | number (s) | Shot window in the *shot-list* timeline; consecutive shots are contiguous (`end` of shot i == `start` of shot i+1). |
| `tr` | string | Transition **into the next shot** (e.g. `'whip'`, or none for a hard cut). |
| `draw(ctx, localT, t)` | function | Draws the shot content on a 2D context. `localT` is seconds into the shot, `t` is reel time; the shot decides which to use. |

Last shot's `end` is the natural duration when no warp map is loaded.
Auxiliary globals in the source that a future implementation may keep or
replace: `FPS` (30), `W`, `H` (1080, 1920), `DUR`, and an optional
`WARP = { anchors: [[old, new], ...], new_end }` piecewise-linear time map
used to retime the reel against measured word timings (both timelines stay
identical when anchors are `[[x, x], ...]`).

## CLI modes

Invocation shape: `node render.js <mode> <arg>` (run from the reel folder).

| Mode | Arg | Behavior | Output |
|---|---|---|---|
| `stills` | comma-separated seconds, e.g. `1.5,3.2` | For each `t`: calls `renderFrame(Math.round(t * 30))`, `grab(0.9)`, writes JPEG. | `stills/s_<t.toFixed(2)>.jpg` (dir created) |
| `segments` | comma-separated shot indices, e.g. `0,4,8` | For each index `id`: frame loop `f = round(SPANS[id][0]*30)` .. (`id === last ? TOTAL_FRAMES : round(SPANS[id][1]*30)`) exclusive, `grab(0.95)` per frame piped into ffmpeg; `.part.mp4` renamed to final only on ffmpeg exit 0. | `seg/shot_<id, zero-padded 2>.mp4` (dir created) |
| `video` | output path (default `out_silent.mp4`) | Full loop `f = 0 .. TOTAL_FRAMES-1`, `grab(0.95)` per frame piped into ffmpeg; progress line every 100 frames. | the given mp4 (silent — audio is muxed later) |

Frame-loop semantics (video/segments): frames are written sequentially to
ffmpeg stdin as raw JPEG bytes; when `ff.stdin.write` returns false the loop
awaits a `'drain'` event (backpressure handling). ffmpeg args (observed,
reuse as-is):

```
-f image2pipe -framerate 30 -c:v mjpeg -i - \
-c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p [-r 30] <out>
```

(`-r 30` is present in segments mode, absent in video mode; both effectively
deliver 30 fps CFR.) Stdout of ffmpeg is inherited, `-v error`. Browser is
closed after the mode completes. The output is always silent; muxing voice +
music + loudnorm is a separate post step (see `../shared/FFMPEG.md`).

## Where captions slot in

The unified caption contract is `../shared/VOICE.md`'s `words.json`:

```json
[{"w": "word", "s": 0.123, "e": 0.456, "line": 0}, ...]
```

Seconds, absolute from audio start. In the source it is loaded as
`web/words.js` (a `window`-shimmed copy of the TTS output) and consumed by
`web/main.js`, which:

- groups words into caption chunks (break on 2+ words, >13 chars, sentence
  punctuation `[.,?!]`, or a change of `line`);
- shows a chunk while `t` is inside `[s, e]` of any of its words;
- keeps text inside the Instagram safe area (top 220 px / bottom 420 px of
  1920 px are covered by UI).

A future implementation should feed this same `words.json` shape (from the
voice pipeline) into the page — e.g. generating a `web/words.js` shim or
serving the JSON to the page — instead of duplicating timings by hand.
Optional `captions.json` in the source maps spoken homophones to display
spellings (`{"twenty five": "25"}`); a future implementation may support the
same correction map. The optional `WARP` anchors in the source are literally
the word-timing grid, letting the shot timeline be retimed to match actual
voice audio; if a future implementation adopts warping, regenerate both
`SHOT_SPANS` and `TOTAL_FRAMES` from the same map.

## Use of the shared layer

- `../shared/VOICE.md` — produce `extra/<name>/voice/voice.wav` (48 kHz mono
  PCM) and `extra/<name>/voice/words.json` with the unified word-timing
  schema; those two artifacts are this style's only voice interface. (The
  source used Kokoro Spanish TTS (`tools/tts_es.py`, syllable-estimated
  timings) and edge-tts in other reels; the future implementation should go
  through VOICE.md's abstraction rather than copying a specific TTS.)
- `../shared/FFMPEG.md` — T480-safe encode/mux recipes; the image2pipe
  encode above plus the standard mux/loudnorm chain for the final deliverable
  (h264 yuv420p, AAC 48 kHz, -14 LUFS integrated, -1.5 dBTP, `+faststart`).
- `../shared/QA.md` — run the frame-level QA script (`scripts/short_qa.py`)
  on the FINAL muxed render with an optional `shots.json` declaring planned
  transitions/flash spans, plus safe-area check and contact-sheet sign-off.
- `../shared/STYLE_MANIFEST.md` — `canvas-2d-reel` is currently registered as
  `contract-only stub`; when an implementation lands, update its `status` to
  `primary` and fill the manifest fields (`renderer`, `caption_mode`,
  `voice_default`, `env_kits`, `camera_vocabulary`, `audio_target`,
  `qa_gate`) from the real implementation.

## Steps for a future implementation

1. Scaffold a new style pack directory with a manifest, and register it in
   `../shared/STYLE_MANIFEST.md` REGISTRY with `status: primary`.
2. Write the renderer (Node + Playwright, three modes `stills | segments |
   video`, ffmpeg image2pipe, `CHROME` override) with its dependencies
   declared in this repo — self-contained, no external kit clone, no
   `NODE_PATH` into an external skills clone (not shipped).
3. Build the reel scaffold: `web/index.html` (1080x1920 canvas, font
   preloading) plus scene modules exposing `renderFrame`, `TOTAL_FRAMES`,
   `grab`, `SHOTS`/`SHOT_SPANS` per the signatures above.
4. Wire the voice pipeline per `../shared/VOICE.md`; consume `words.json` for
   karaoke captions with the safe-area rule (top 220 px / bottom 420 px).
5. Wire audio staging + mux per `../shared/FFMPEG.md` (stems -> mix -> mux ->
   loudnorm targets).
6. Add QA per `../shared/QA.md`: `short_qa.py` on the final render, planned
   events in `shots.json`, contact-sheet sign-off.
7. Verify with `stills` spot frames first, then `segments`, then a full
   `video` render; only then mark the style ready for use.
