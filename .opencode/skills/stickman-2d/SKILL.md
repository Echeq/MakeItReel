---
name: stickman-2d
description: Make flat 2D stick-figure shorts as a shot list — bright cartoon sets drawn in code, big white heads, camera moves, whip transitions, 1–2 word captions, timed word by word — at 1080x1920 @ 30 fps. Use when the user says "stickman 2D", "stick figure reel", "cartoon what-if", or asks for the flat stick-figure look modelled on the stick-figure engine.
---

# stickman-2d

A short is **a shot list, not a walk cycle**. Each spoken line is one shot with
its own set, camera and action, drawn in code; the captions follow the voice word
by word. 1080x1920 @ 30 fps, deterministic: frame N is a pure function.

> **Look contract (one line):** bright saturated cartoon world, flat shapes with
> ink outlines (`#221c22`), one stick figure with a big white head and a face,
> hands-on props, a slow push-in with handheld drift, whip cuts, 1–2 word
> lowercase captions at y 1345, a light vignette and grain.

**Not this pack:** `stickman-2d3d` puts 2D billboards inside a three.js world
with a moving 3D camera; `choice-cut` is a scripted binary-choice loop.

## Why it looks like this

The engine is a faithful port of the external stick-figure engine this pack is
modelled on (`src/inspiration/…` locally, never shipped): the same rig
(`drawStick`), the same compositor (whip blur, vignette, grain, caption chunks)
and the same authoring model (`SHOTS.push({start, end, tr, draw})`). The port is
verbatim so the look cannot drift; only the host changed, from Playwright +
ffmpeg to one canvas inside Remotion.

## Engine (`.opencode/skills/stickman-2d/templates/`)

```
ShotStage.tsx            the Remotion host: one 1080x1920 canvas, frame -> renderFrame(frame)
shotkit/kit.js           lib (easing, keyframes, shapes, text) + chars (the rig) + env (props)
shotkit/compositor.js    shots + words -> renderFrame: shot lookup, whip, vignette, grain, captions
```

A short imports the stage and owns exactly one file: **`shots.ts`**.

## The shot contract

```ts
type Shot = {
  start: number; end: number;            // seconds of the voiceover
  tr?: "whip" | "cut";                   // transition OUT of this shot
  draw: (ctx, lt, t, shot) => void;      // lt = seconds inside the shot, t = whole take
};
```

Rules, all enforced by the stills:

- **One line, one shot.** Shot i starts where line i starts and ends where line
  i+1 starts; the last one ends at the manifest duration. Timing lives in
  `manifest.json` (written by the voice stage), never in `shots.ts`.
- **The action starts on frame 1 of the shot.** Animate on `lt`, not on `t`:
  `kf(lt, [[0, 0], [0.4, 1]], easeOut)`.
- **Every shot owns its set and camera.** Re-apply the camera before each depth
  layer (`applyCam(ctx, cam, depth)`), because transforms leak between shots.
- **The narration decides what is on screen.** If the line names a thing, that
  thing is drawn at its word frame — a shop sign, a fountain, a gate, a bottle.
  Never fall back to "the figure walks" as a way to fill a beat.
- **Faces and key props stay inside x 100..980 and above y 1250**; captions own
  y 1250–1420. The top 220 px are covered by the app.

## The rig

```js
drawStick(ctx, {
  x, y,            // the feet, in frame pixels
  s,               // figure height in pixels (~0.96 * s)
  cols, hat, hatCol, dotCol,      // PAL.red/blue/… ; hat: bandana | sailor | captain
  face: { mouth: "smile"|"flat"|"frown"|"smirk"|"o"|"grin"|"teeth",
          eyes: "normal"|"happy"|"squint"|"wide"|"smug"|"half"|"x"|"spiral",
          look: [dx, dy], browAng, browUp, blink },
  arms: { L: [a1, a2] | { ik: [x, y] }, R: … },   // angles in radians, 0 = down
  legs: { L: [a1, a2], R: [a1, a2] },
  bob,             // UNIT space! ±0.005 ≈ 3 px. `bob: 5` throws the figure off frame.
  lean, flip, alpha, sil, shadow, prop
});
```

- **`bob` is in the rig's unit space** (the scale is applied before the
  translate): use 0.004–0.008. A pixel value silently moves the figure
  thousands of pixels and it disappears.
- **`prop` is `(ctx, k, hand, angle, side)`** — `hand` is `[x, y]` in unit space,
  not two numbers. Draw the prop in unit space (~0.03–0.1). Return early on
  `side < 0` if only the right hand holds it.
- Seated/lying poses are not in the rig: stage them with the legs folded and the
  feet at the floor, or stand the figure beside the seat.
- `ik` works, but the target is in unit space too: the mouth is around
  `[0.03, -0.6]`. Plain angle pairs are easier to art-direct for gestures.

## Captions

The compositor chunks `words.json` into 1–2 words (≤ 13 chars), lowercases them
and strips punctuation, then draws them at (540, 1345) in Poppins Bold with a
dark outline and a 0.1 s pop. Nothing to author; keep the face out of that band.

## Pipeline

1. **Script** — `work/<name>/script.json` (the pack's schema: id/kind/text/shot/
   action/dir/subject/bg per line) + `work/<name>/ENTITIES.md` (entity ledger
   first; every named thing needs a prop or a line rewrite).
2. **Voice + manifest** — `.venv-kokoro/bin/python
   .opencode/skills/stickman-2d/scripts/voice.py --script work/<name>/script.json`
   → `extra/<name>/voice/{voice.wav,words.json}` + `extra/<name>/shotManifest.json`.
   Spanish needs the `LANG` override: see `src/tools/cantante/voice_es.py`
   (imports the pack module, sets `LANG="es"`, same artifacts).
3. **Composition** — `src/videos/<name>/` with `manifest.json` + `words.json`
   copied from `extra/`, a `Bridge.tsx` that zips `SHOT_DRAWS[i]` with
   `beats[i]` into `Shot[]`, and **`shots.ts`** (the work). Register in
   `src/Root.tsx` with `durationInFrames={round(duration*fps)}`.
4. **Typecheck** — `npx tsc --noEmit` before any still (`shots.ts` is
   `@ts-nocheck`: the kit is JS by design, the boundary is typed).
5. **Stills** — one per beat, `--gl=angle-egl`, look at every one of them. A
   still that shows an empty set, a cropped head or a prop at the feet is a bug,
   not a taste call.
6. **Sound** — `scripts/sfx.py` + the mix recipe (`src/tools/<name>/audio/mix.py`),
   keyed off `words.json`, loudnorm −14 LUFS / −1.5 dBTP.
7. **Render** — `npx remotion render src/index.ts <Comp> work/<name>/video.mp4
   --gl=angle-egl --codec=h264 --crf=18 --pixel-format=yuv420p`, with
   `TEMP`/`TMP`/`REMOTION_TMP` in `work/remotion-tmp`.
8. **Mux** — by stream index, never `-shortest`:
   `-map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -movflags +faststart`.
9. **Gate** — `scripts/qa.py work/<name>/final.mp4 --manifest
   extra/<name>/shotManifest.json --words extra/<name>/voice/words.json
   --comp <Comp> --determinism --full-bleed`. The shot renderer is full-bleed,
   so the two ink-mask checks (content bbox, caption vs HUD) skip by design;
   everything else (specs, loudness, pacing, line length, chunks, shot length,
   manifest, determinism, static runs) is measured on the muxed file.
10. **Deliver** — `videos/<readable-name>.mp4` + a row in `docs/VIDEOS.md`.

## Gotchas

- **Two extra frames of black** at the head of a shot means a `draw` threw: the
  compositor catches it and logs `shot N failed: …` as a browser error. Read it.
- **`ctx.save()`/`ctx.restore()` must balance** in every set helper: a leaked
  clip makes the rest of the shot invisible with no error.
- **Set helpers re-apply the camera**; a helper that forgets draws at the last
  depth (usually the floor's 0.45) and everything slides.
- **`--gl=angle-egl` on every still and render**; software WebGL fails here.
- **Fonts gate the render**: `ShotStage` loads `fonts/Poppins-Bold.ttf` from the
  public dir behind `delayRender`; a missing file falls through to the system
  stack instead of hanging.
- **The whip is 0.2 s** (6 frames) and only fires when the shot's `tr` is
  `"whip"`; a hard cut inside a close pair is usually better.

## References (read on demand, by path — never inline)

- `references/LOOK.md` — sets, palette, rig proportions, camera language.
- `references/NARRATION.md` — the line grammar and the entity ledger.
- `references/QA.md` — the executable gate and delivery shelf.
- `../shared/VOICE.md` — voice artifacts + `words.json` contract.
- `../shared/FFMPEG.md` — render/mux recipes, temp-disk rules.
