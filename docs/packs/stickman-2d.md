# /stickman2D — stick-figure shots, bright cartoon world

Our in-repo port of the stick-figure engine this pack is modelled on. The `/stickman2D` command loads this pack; the
external engine (third-party research under `src/inspiration/`, not shipped with this repo) is only an optional local
alternative, never required.

<p align="center">
  <img alt="status: complete" src="https://img.shields.io/badge/status-complete-brightgreen">
  <img alt="1080x1920 at 30 fps" src="https://img.shields.io/badge/1080x1920-@30-blue">
  <img alt="canvas 2D renderer" src="https://img.shields.io/badge/renderer-canvas_2D-black">
</p>

<p align="center">
  <img src="../images/stickman-2d/shot-night.jpg" width="46%" alt="A stick figure in a red bandana sings into a microphone by a night window">
  <img src="../images/stickman-2d/shot-stage.jpg" width="46%" alt="The same figure sings under two beams while a silhouetted crowd raises its arms">
</p>

<p align="center"><sub><i><code>vida-de-un-cantante</code>: the same rig in two shots — alone at a night window, then under the beams with the
hall singing back. Every set is drawn in code; the caption band never moves.</i></sub></p>

## What it makes

A short is a **shot list**. Every spoken line is one shot with its own set, camera and action, drawn in code: flat
cartoon interiors and streets, one stick figure with a big white head and a face, hands on real props (a microphone, a
bottle, a door, a gate), a slow push-in with handheld drift, whip cuts, 1–2 word lowercase captions and a light
vignette + grain. The narration decides what is on screen; the figure never just walks to fill a beat.

## How it works

- **The engine lives in the pack, once.** `templates/ShotStage.tsx` is the Remotion host (one 1080x1920 canvas, frame
  N → `renderFrame(N)`); `templates/shotkit/kit.js` is the drawing language (easing, primitives, the rig `drawStick`,
  props) ported verbatim from the engine the look is modelled on; `templates/shotkit/compositor.js` is the shot
  compositor (shot lookup, whip blur, vignette, grain, captions).
- **The short owns one file.** `src/videos/<name>/shots.ts` exports `SHOT_DRAWS`, one draw function per line, and the
  timings come from the voice manifest — so captions, shots and the gate can never disagree about when a line happens.
- **Deterministic.** Every frame is a pure function of its number: seeded noise only, no `Math.random`, no clock.

## Trigger

Fires on `"stickman 2D"`, `"stick figure reel"`, `"cartoon what-if"`. With no command the hub matches the same phrases
from [../TRIGGERS.md](../TRIGGERS.md) and loads this pack alone. Say:

> Make a stickman 2D short where a night-shift baker keeps missing the last bus.

## The gate

`.opencode/skills/stickman-2d/scripts/qa.py` runs its check table on the muxed final: 1080x1920 at 30 fps h264
`yuv420p` +faststart, AAC 48 kHz, −14 LUFS ±0.5 and true peak ≤ −1.5 dBTP, word pacing, line length ≤ 8 words,
caption chunks ≤ 14 chars and ≥ 6 frames, shot length 1–4 s, manifest sanity, a determinism hash and no static stretch
over 2 s. The shot renderer is full-bleed, so the two ink-mask checks (content bbox, caption band vs HUD) skip with
`--full-bleed`; the captions are fixed by the compositor. One failing row fails the short: the render stays in
`work/<name>/` beside the report that says why, and it never reaches `videos/`.

## Status

**Complete.** The pack is a settled shape: the engine lives once in
`templates/` (the shot kit + the compositor + the Remotion host) and every short
owns one `shots.ts` — the narration decides what is drawn, never a walk cycle.
The pipeline runs end to end (script → voice → shots → stills → mix → render →
gate → delivery) with two delivered shorts: `vida-de-un-cantante` and
`hablemos-del-pez-espada`, both gate-passed.

## Limits

- **One figure.** The rig is a single character; crowds are silhouettes only.
- **No seated rig.** Sitting is staged with folded legs and the feet at the floor, or by standing the figure beside the
  seat — there is no chair pose.
- **Full-bleed art.** A shot must fill the frame; a "card" floating in a void reads as a bug.

## Run it

```bash
.venv/bin/python .opencode/skills/stickman-2d/scripts/qa.py work/cantante/final.mp4 \
  --manifest extra/cantante/shotManifest.json --words extra/cantante/voice/words.json \
  --comp Cantante --determinism --full-bleed
```

The worked example is `src/videos/cantante/` (`shots.ts` + `Bridge.tsx`), delivered as
`videos/vida-de-un-cantante.mp4`.
