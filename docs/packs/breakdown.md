# breakdown

<p align="center">
<img src="https://img.shields.io/badge/status-in_development-yellow" alt="status: in development">
<img src="https://img.shields.io/badge/1080x1920-30_fps-blue" alt="1080x1920 @ 30 fps">
<img src="https://img.shields.io/badge/renderer-canvas_2D-black" alt="renderer: canvas 2D">
</p>

<p align="center"><img src="../images/breakdown/callouts.jpg" width="62%" alt="A near-black plate framed in red, two numbered red callouts reading The tap coughs and dust, then stops., and the caption then stops"></p>

<p align="center"><sub><i>Proof still: a near-black plate with two numbered red callouts — "The tap coughs", "dust, then stops." — a hatched panel and the caption "then stops".</i></sub></p>

## What it makes

A post-mortem, drawn: a near-black plate with a thin horizon, a lean paper figure and numbered red
callouts that point at the precise part that failed. One failure is annotated per beat, numbered top to
bottom, and the callout boxes carry the frame while the world barely drifts.

## Status

**In development.** It renders — `work/breakdown/` holds two PASS look proofs (`b_60.png`, `b_300.png`)
against the ground, accent and callout-box tones — but the plate, the callout grammar and the pipeline
may still change. Not supported.

## How it works

- **Plate.** `lib/callouts.ts` draws `drawPlate`: ground `#0A0A0A`, one 1 px horizon rule, and the tight
  bands 0.08 / 0.30 / 0.55 / 1.00 whose value steps are only 0.07 / 0.04 / 0.02 / 0.0, so the picture
  stays a still plate with an inspector in it.
- **Callouts.** `drawCallouts` places the numbered circles, leader lines and paper-edged boxes at design
  y 420 / 680 / 940, in top-to-bottom order; each leader draws inside the beat and then holds, and the
  three rows never enter the caption band.
- **Red as marker.** Accent `#E63946` is a stroke only — circle, leader, bracket, number. No red fill, no
  red band, no second hue, and every drawing call is clipped to the safe band.

## Trigger

Say "breakdown", "post-mortem", "teardown", "what went wrong" or "annotated breakdown".

> Make an annotated breakdown of what went wrong when the van hit the underpass.

## The gate

The shared canvas gate is `.opencode/skills/stickman-2d/scripts/qa.py`: thirteen measured checks on the
muxed `final.mp4` — container and stream specs, faststart, EBU R128 loudness at -14 LUFS ±0.5 with true
peak ≤ -1.5 dBTP, word pacing, silence share, caption chunks and line length, shot length, manifest
sanity, content bbox, caption band vs HUD, determinism, and no static stretch. It exits non-zero on any
failure and prints one `SUMMARY: … GATE PASS|FAIL` line; a look-check still is not a gate pass.

A failing render stays in `work/<name>/` next to the QA report that says why. It never reaches `videos/`.

## Limits

- **Still proof only.** No short from this pack has been muxed and gated yet, so there is no `videos/`
  entry; of the canvas packs only `low-poly`, `minecraft` and `zach-d-films` have delivered examples in
  [../DEMOS.md](../DEMOS.md).
- **The plate is dark on purpose.** If a part disappears, move it into a callout box — never lift a band
  value — and renumbering callouts across a cut turns the annotation into decoration.
