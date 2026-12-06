---
name: canvas-2d-reel
description: DOCUMENTED-ONLY stub for the flat canvas-2D vertical reel style (1080x1920, 30 fps, code-drawn shots with whip transitions and word captions). Declares the renderer contract observed in extra/reference/Animacion (Playwright + file:// + window API + ffmpeg image2pipe) but contains NO implementation. Read this when asked to build a canvas-2D reel: it tells you exactly what a future implementation must provide before it can render.
---

# canvas-2d-reel (contract-only stub — not implemented)

**Status: contract-only, not implemented.** This skill documents the renderer
contract for the flat canvas-2D reel style. There is no renderer script, no
scene code, and no pipeline here. Do not attempt to render with this skill
until it gains a real implementation and STYLE_MANIFEST.md registers it with
`status: primary`.

The source material this contract was extracted from lives at
`extra/reference/Animacion/` and is **read-only** — it is reference material only,
never to be modified or executed as-is from this repo.

## What the style is

A vertical short (1080x1920, 30 fps, 9:16) drawn entirely in code on one
`<canvas>` via a flat 2D context: a list of shots (`SHOTS`) each with its own
`draw(ctx, localT, t)`, whip/cross transitions between shots, karaoke word
captions driven by word timings, a per-frame function that the renderer calls
for each frame index, and an ffmpeg pipe to h264.

## The contract in one page

The renderer is a Node script run from a reel folder. It launches Playwright
Chromium with `--allow-file-access-from-files`, opens
`file://<cwd>/web/index.html` at viewport 1080x1920, waits for
`document.fonts.ready`, then drives the page. The page must expose:

| Window global | Type | Meaning |
|---|---|---|
| `renderFrame(f)` | `void`, f = frame index | Draws frame `f` (`t = f / 30` seconds) on the canvas. Purely synchronous. |
| `TOTAL_FRAMES` | `number` | Total frame count; `Math.round(duration * 30)`. |
| `grab(q?)` | `string` | JPEG data URL of the canvas at quality `q` (stills use 0.9, video 0.95). |
| `SHOT_SPANS` | `[[start,end], ...]` in seconds (optional) | Shot boundaries in the *render* timeline; falls back to `SHOTS.map(s => [s.start, s.end])`. |
| `SHOTS` | `[{start, end, tr, draw}, ...]` | Shot list; `tr` names the transition into the next shot. |

Three CLI modes: `stills <t1,t2,...>` (seconds, renders
`stills/s_<t>.jpg`), `segments <i,j,...>` (shot indices, renders
`seg/shot_XX.mp4` via ffmpeg), `video <out.mp4>` (all frames to one mp4).
Frames are piped as MJPEG into `ffmpeg -f image2pipe -framerate 30 ...
libx264 -crf 17 -pix_fmt yuv420p -r 30`. `CHROME` env overrides the browser
executable. Full details: [references/CONTRACT.md](references/CONTRACT.md).

## What a future implementation must provide

- `tools/`-equivalent renderer script (Playwright + the three modes above),
  self-contained in this repo (no external kit clone).
- A reel scaffold: `web/index.html` + scene scripts exposing the window API,
  consuming `words.json` for captions per the shared voice contract.
- Audio pipeline hookup: voice artifacts per `../shared/VOICE.md`
  (`voice/voice.wav` + `voice/words.json`), audio staging per
  `../shared/FFMPEG.md`, mux with loudnorm.
- QA via `../shared/QA.md`: run `scripts/short_qa.py` on the final render,
  plus safe-area (top 220 px / bottom 420 px) and contact-sheet sign-off.
- A STYLE_MANIFEST.md registry entry with a real `status` (currently
  registered as `contract-only stub`).

## Warnings for a future implementation

1. **The source project depends on an external kit clone.**
   `extra/reference/Animacion/` relies on an external skills clone (not shipped) for Playwright
   (`kit/node_modules` via `NODE_PATH`), a Python venv (`kit/.venv`), Kokoro
   TTS models, fonts, and even symlinked `.opencode/skills` in that repo. A
   future implementation **must be self-contained in this repo**: its own
   dependencies, scripts, and skill files — no references into the external
   clone.
2. **One source reel is not reproducible.** `extra/reference/Animacion/reels/panama-china/`
   lost its build/render scripts (only `audio.py`, `web/`, and the rendered
   mp4 remain), so its pipeline cannot be reconstructed from that repo. Do not
   treat it as a runnable reference; use `reels/AWorldWithoutNails/` and
   `reels/HSK4-TrueFriendship/` for the working patterns.
3. **`extra/reference/Animacion/` is read-only.** Copy patterns out; never edit,
   execute, or build inside it.
4. **Caption timing and shot boundaries are coupled.** In the source, shot
   starts/ends in `web/shots.js` and audio cue times in `audio.py` are
   duplicated by hand. A future implementation should generate both from one
   source of truth (`words.json` / a shot table) to avoid drift.
