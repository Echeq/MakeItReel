# zach-d-films

<p align="center">
<img src="https://img.shields.io/badge/status-in_development-yellow" alt="status: in development">
<img src="https://img.shields.io/badge/1080x1920-30_fps-blue" alt="1080x1920 @ 30 fps">
<img src="https://img.shields.io/badge/renderer-canvas_2D-black" alt="renderer: canvas 2D">
</p>

<p align="center"><img src="../images/zach-d-films/perspective.jpg" width="62%" alt="A dark blue sky with a pale moon, a perspective ground grid, a blue box and a cartoon figure with a polka-dot headband, captioned at the"></p>

<p align="center"><sub><i>Proof still: a pinhole camera on a gridded pavement, a blue box at left, a cartoon figure in an orange shirt, and the caption "at the".</i></sub></p>

## What it makes

A 3D cartoon "what if" explainer: blue sky, procedural people and props, slow-motion impacts, a red force ripple and 1–3 word captions. The structure is a question, a misconception, a hard "But" twist, two or three examples that build, the mechanism, and a payoff that answers the hook.

## Status

**In development.** It renders and it is delivered — `videos/bottle-pe-zach.mp4`, 32.6 s, gate 13/13, with six passing stills in `work/bottle-pe-zach/stills/` — but the pack is not supported and its beat sheet or camera grammar may change.

## How it works

- **Camera.** `lib/perspective.ts` builds it with `makeCamera`: one pinhole lens at y 1.55 that dollies from z 6.0 to 4.2 across a beat, with `f` derived from the layout width so the field of view holds at any height.
- **Projection.** `project` runs every world point through `s = f / dz` and puts the horizon at 0.44 of the frame; `drawSkyPersp`, `drawFloor` and `drawBox` fill the gradient sky, the depth-scaled ground grid and the lit boxes.
- **Safe by construction.** Every painter clips to the safe band, so the content gate (no ink above y 220 or below 1500 at design size) holds wherever the camera looks and a per-frame dolly never breaks it.
- **Fixed beat sheet.** The 30 s arc — hook, misconception, a hard "But" twist, three examples, mechanism, payoff — is the format; every cut lands on a caption beat and never mid-word.

## Trigger

Say "zach d films", "3D cartoon explainer", "what if" or "could X stop Y".

> Make a zach d films 3D cartoon explainer: could a mattress stop a falling piano?

## The gate

The shared canvas gate is `.opencode/skills/stickman-2d/scripts/qa.py`: thirteen measured checks on the muxed `final.mp4` — container and stream specs, faststart, EBU R128 loudness at -14 LUFS ±0.5 with true peak ≤ -1.5 dBTP, word pacing, silence share, caption chunks and line length, shot length, manifest sanity, content bbox, caption band vs HUD, determinism, and no static stretch. It exits non-zero on any failure and prints one `SUMMARY: … GATE PASS|FAIL` line; a look-check still is not a gate pass.

A failing render stays in `work/<name>/` next to the QA report that says why. It never reaches `videos/`.

## Limits

- **One renderer, two names.** `zach-3d-films` is the same format and the same `lib/perspective.ts` painter under the spelling used in the reels; both spellings route here, so there is one look, not two.
- **A canvas projection, not meshes.** Depth, dolly and the horizon are real, but there are no shadow maps, no reflections and no WebGL, and the source repo's 29.5 s Playwright engine is not vendored here — the delivered `bottle-pe-zach` in [../DEMOS.md](../DEMOS.md) is the honest ceiling.

## Run it

```bash
.venv/bin/python .opencode/skills/stickman-2d/scripts/qa.py work/bottle-pe-zach/final.mp4 \
  --words extra/bottle-pe/voice/words.json --manifest extra/bottle-pe/shotManifest.json
```
