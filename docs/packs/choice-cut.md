# /choice-cut — the scripted choice loop

<p align="center">
  <img alt="status: in development" src="https://img.shields.io/badge/status-in_development-yellow">
  <img alt="1080x1920 at 30 fps" src="https://img.shields.io/badge/1080x1920-@30-blue">
  <img alt="canvas 2D renderer" src="https://img.shields.io/badge/renderer-canvas_2D-black">
</p>

<p align="center"><img src="../images/choice-cut/doors.jpg" width="62%" alt="An orange door plate reading STEAM VENTS beside a blue plate reading WRIST under a TALLY 01 header"></p>

<p align="center"><sub><i>TEST 01/06: the orange <code>STEAM VENTS</code> plate against the blue <code>WRIST</code> plate, the tally at 01, and the outcome line <code>Steam scalds</code>.</i></sub></p>

## What it makes

Every 6.4 s the frame poses a binary choice behind two doors; a cursor drifts toward one, freezes through 0.60 s of
real audio silence, commits, and the loser is visibly punished while a tally increments. The language is flat print —
near-black ground, paper doors, Archivo Black, one accent event per phase.

## Status

**In development.** It renders and has a proof — `work/door-test/stills/f_168.png` from the `door-test` short, whose
gate-passed cut is `work/door-test/final.mp4` — but the look, the pipeline and the gate may still change. It is not
supported.

## How it works

- **Doors.** `shots/Decision.ts` lays the two door plates, their labels and the drifting cursor; `shots/Resolve.ts`
  desaturates the loser toward secondary and slams the outcome word.
- **Halftone.** `lib/halftone.ts` builds one seeded 240x240 dot tile and stamps it, so a full-frame field costs one
  `drawImage` per frame instead of roughly 32k dots.
- **Determinism.** `lib/prng.ts` (`mulberry32`) is the only randomness and `lib/draw.ts` reads frame N only, so the
  silence windows and the commit stay on the frame grid.

## Trigger

Fires on `"this or that"`, `"choose"`, `"decision reel"`, `"canvas choice short"`. With no command the hub matches the
same phrases from [../TRIGGERS.md](../TRIGGERS.md) and loads this pack alone. Say:

> Make a this-or-that short: coffee or tea, and show what each choice costs.

## The gate

`.opencode/skills/choice-cut/scripts/qa.py` runs 14 check groups on the muxed final, several specific to this loop:
container specs and faststart, loudness, word pacing and silence share, caption chunks, phase length, 4–7 decisions,
exactly one 0.55–0.65 s real-silence window per decision, cut alignment, content bbox, caption band versus HUD, and a
determinism hash. One failing row fails the short: it stays in `work/<name>/` and never reaches `videos/`.

## Limits

- **Not interactive.** There are no taps, swipes or quiz UI, and no frame may imply one; the choice is a prediction the
  viewer makes during the silence, committed by the clock.
- **Fixed cycle.** The 6.4 s beat caps a 30–60 s short at 4–7 decisions, so a longer argument needs a second short, not
  a longer cut.

## Run it

```bash
.venv/bin/python .opencode/skills/choice-cut/scripts/qa.py work/door-test/final.mp4 \
  --words extra/door-test/voice/words.json --manifest extra/door-test/shotManifest.json \
  --comp DoorTest --determinism --stills-dir work/door-test/qa
```
