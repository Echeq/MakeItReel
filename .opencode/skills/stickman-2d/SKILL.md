---
name: stickman-2d
description: Make flat 2D stickman shorts — fixed side-scroller, four parallax bands, 1080x1920 @ 30 fps, 30-60 s — with a deterministic canvas 2D renderer in Remotion. Use when the user says "stickman 2D", "stickman 2D puro", "side-scroller", "parallax stickman" or asks for a flat stick-figure story with no 3D.
---

# stickman-2d

Flat 2D stickman shorts in a **fixed side view**: the rig walks or runs in
place while the world scrolls past in four parallax bands. 1080x1920 @ 30 fps.

> **Look contract (one line):** flat side-scroller — fixed side view, rig walks
> in place, four bands scroll behind it, depth faked by **scroll speed, value
> and scale, never perspective**. Full look: `references/LOOK.md`.

**Not this pack:** `stickman-2d3d` puts flat stickman billboards inside a
three.js 3D world with a moving camera; `choice-cut` is a scripted binary-choice
loop. This pack is **one orthographic side view, no 3D, no Kenney 3D assets, no
Playwright** — deterministic canvas 2D inside Remotion (the proven
`choice-cut` stack).

## Routing

- "stickman 2D puro", "side-scroller", "parallax stickman", flat figure running
  past rooftops with no 3D → this pack.
- "stickman", "2D+3D", figures inside a 3D scene → `../stickman-2d3d/SKILL.md`.
- "this or that", "choose", decision reel → `../choice-cut/SKILL.md`.

## Manifest contract (`extra/<name>/shotManifest.json`)

Single source of truth for render and QA, written by `scripts/voice.py` in the
same invocation that writes `voice.wav` + `words.json` — never hand-edited.

```json
{
  "name": "<short>", "fps": 30, "duration": 36.0, "totalFrames": 1080,
  "cast": [{ "id": "you", "color": "#F4F1EA" }],
  "beats": [{
    "i": 0, "id": "b0", "kind": "hook|scene|beat|endcard", "s": 0.0, "e": 3.2,
    "text": "He runs.", "words": [[0.12,0.48]],
    "shot": "wide|medium|close|insert", "action": "idle|walk|run|jump|fall|point|swing",
    "dir": "l|r", "subject": "you", "bg": "street|room|void|rooftop"
  }],
  "decisions": []
}
```

Rules: `beats` strictly increasing and non-overlapping (each `s` >= the previous
`e`); every `words` span inside its own beat's `[s, e]`; valid only when
`abs(duration * fps - totalFrames) <= 1`; `decisions` is always present and
empty (`[]`); the shared QA/delivery tooling expects the key.

## Pipeline

1. **Script** — `work/<name>/script.json` + `work/<name>/ENTITIES.md` (entity
   ledger first). Grammar: `references/NARRATION.md`.
2. **Voice + manifest** — `.venv/bin/python .opencode/skills/stickman-2d/scripts/voice.py` writes `extra/<name>/voice/voice.wav`, `words.json` and `extra/<name>/shotManifest.json` in one run (edge-tts; `../shared/VOICE.md`).
3. **Templates** — copy the pack's `templates/` into `src/videos/<name>/`,
   adapt there (never edit the pack), register the composition in `src/Root.tsx`.
4. **Typecheck** — `npx tsc --noEmit` passes before any still.
5. **Stills** — `npx remotion still src/index.ts <Comp> <out>.png --frame=<f> --gl=angle-egl`; compare against `references/LOOK.md`, iterate first.
6. **SFX + mix** — `scripts/sfx.py` (steps, whoosh, impact), recipe at
   `src/tools/<name>/audio/mix.py` → `extra/<name>/audio/mix.wav`, keyed off
   `words.json`, loudnorm `-14 LUFS` / `-1.5 dBTP`.
7. **Render** — `npx remotion render src/index.ts <Comp> work/<name>/video.mp4 --gl=angle-egl --codec=h264 --crf=18 --pixel-format=yuv420p`, with `TEMP`/`TMP`/`REMOTION_TMP` at `work/remotion-tmp`.
8. **Mux** — audio from the mix by stream index, never `-shortest`:
   `-map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -movflags +faststart`
   → `work/<name>/final.mp4` (`../shared/FFMPEG.md`).
9. **Gate** — `.venv/bin/python .opencode/skills/stickman-2d/scripts/qa.py work/<name>/final.mp4 --manifest extra/<name>/shotManifest.json --words extra/<name>/voice/words.json [--determinism --comp <Comp>]` (checks: `references/QA.md`; the script lands with the first episode).
10. **Deliver** — copy to `videos/<readable-name>.mp4`, index `docs/VIDEOS.md`; `videos/` receives passes only.

## Repo conventions

- `work/<name>/` — `script.json`, `ENTITIES.md`, stills, QA reports,
  `video.mp4`, technical `final.mp4`.
- `extra/<name>/voice/` — `voice.wav`, `words.json`;
  `extra/<name>/shotManifest.json`; `extra/<name>/audio/` — `mix.wav` + stems.
- `src/videos/<name>/` — the adapted source, one folder per short.

## Gotchas

- **Draw in `useLayoutEffect`, keyed on the frame.** `useEffect` paints one
  frame late and every still shows the previous frame.
- **The gait is a pure function of frame.** `walkPhase = (frame * stride) % 1`;
  no accumulated velocity, no delta time, no state between frames.
- **No `Math.random`, `Date.now`, `requestAnimationFrame`, `devicePixelRatio`.**
  Parallel frame processes + hash QA; the canvas is authored 1080x1920 at dpr 1.
  Seeded jitter only (`mulberry32`).
- **Fonts gate the render.** `delayRender()` + `FontFace(...).load()` then
  `continueRender()` in a `finally`; otherwise captions break silently or hang.
- **Module-level offscreen canvases, lazily initialized.** Band tiles build once
  on first use; module scope can run before a DOM exists.
- **Scroll is camera-driven, not object-driven.** `bandOffset = -(cameraX *
  multiplier) % tileWidth`; a stopped beat freezes the world exactly.
- **`--gl=angle-egl` on every still and render** (software WebGL fails on the
  T480); **mux by stream index** (Remotion ships a silent track).
- **Caption chunks are cut at authoring time** (<= 14 chars, >= 6 frames); a
  render-time split produces one-frame flashes.

## Shared references (read on demand, by path — never inline)

- `../shared/VOICE.md` — voice artifacts + `words.json` contract.
- `../shared/QA.md` — frame QA, loudness, safe area, delivery shelf.
- `../shared/FFMPEG.md` — T480 render/mux recipes, temp-disk rules.
- `../shared/STYLE_MANIFEST.md` — registry (`status: primary`, renderer
  `canvas2d in Remotion`).
