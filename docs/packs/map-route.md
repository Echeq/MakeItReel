# map-route — the flat map plate

<p align="center">
  <img alt="status: in development" src="https://img.shields.io/badge/status-in_development-yellow">
  <img alt="1080x1920 at 30 fps" src="https://img.shields.io/badge/1080x1920-@30-blue">
  <img alt="canvas 2D renderer" src="https://img.shields.io/badge/renderer-canvas_2D-black">
</p>

<p align="center"><img src="../images/map-route/map.jpg" width="62%" alt="An orange route turns twice across a pale map plate under an ETA 7 min card"></p>

<p align="center"><sub><i>The <code>map-route</code> proof: an orange route turns twice across a pale street grid, the pin waits in the upper right and the card reads <code>ETA 7 min</code>.</i></sub></p>

## What it makes

A flat paper map plate pans under a route that draws itself from start to destination, a pin drops once with a bounce, and an ETA card counts down over it. Streets, parks and river stay flat and at most five place labels do the geography.

## Status

**In development.** It renders stills and has a proof — `work/map-route/map_210.png`, one of the 30 / 60 / 210 / 300 stills summarised in `work/map-route/report.txt` — but it has no delivered video and the look may change. It is not supported.

## How it works

- **Plate.** `lib/map.ts` draws the street grid, blocks, park outlines and river, then the 10 px accent route revealed by arc length, the dropping pin and the count-down ETA card.
- **Bands.** `lib/parallax.ts` runs at 0.04 / 0.15 / 0.40 / 1.00 so the sheet is almost still and streets stay readable while the ground slides.
- **Plate family.** `bg` in the manifest picks `street` (city grid), `rooftop` (built-up ridge) or `void` (blank paper, route only); `lib/draw.ts` composes it on the shared `drawFrame(manifest, words, N)`.

## Trigger

Fires on `"map route"`, `"animated map"`, `"from A to B"`, `"commute"`, `"ETA reel"`. Say:

> Make an animated map route of my commute from home to the night shift.

## The gate

Its only executable check today is the still verifier `work/map-route/verify.py`, which writes `work/map-route/report.txt`: paper plate at 40 % of the frame or more, at least six dominant tones, ink inside y 220–1500, and the accent peak recorded. A narrated render then goes through the shared `qa.py` table, and a failing render never leaves `work/<name>/` for `videos/`.

## Limits

- **Still-proof only.** There is no gate-passed video, no ETA timing proof and no delivered example yet.
- **Orthogonal only.** Segments follow street lines with every corner at 90° on an intersection; a diagonal shortcut or a block-crossing corner is a bug, not a style choice.

## Run it

```bash
.venv/bin/python work/map-route/verify.py
```
