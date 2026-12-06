# kurzgesagt

<p align="center">
<img src="https://img.shields.io/badge/status-in_development-yellow" alt="status: in development">
<img src="https://img.shields.io/badge/1080x1920-30_fps-blue" alt="1080x1920 @ 30 fps">
<img src="https://img.shields.io/badge/renderer-canvas_2D-black" alt="renderer: canvas 2D">
</p>

<p align="center"><img src="../images/kurzgesagt/explainer.jpg" width="62%" alt="A dark navy frame with an amber orbit ring, cream pill labels naming the beat and a grey tap, captioned then stops"></p>

<p align="center"><sub><i>Proof still: an amber orbit ring over four navy bands, cream pills naming the beat, and the caption "then stops".</i></sub></p>

## What it makes

A warm flat-vector science explainer: a dark navy field cut into four thick value bands, a heavy
round-headed diagram figure and bright accent pills that name the idea. Each beat carries exactly one
explanation — a cause, a mechanism, or a number that surprises — and the accent fires once per beat as
a single moving event.

## Status

**In development.** It renders — `work/kurzgesagt/` holds two PASS look proofs (`k_60.png`, `k_300.png`)
against the pack's palette and band contract — but the bands, pills and pipeline may still change.
Not supported.

## How it works

- **Value bands.** `lib/diagram.ts` paints `drawValueBands`: four flat slabs at multipliers 0.12 / 0.40 /
  0.70 / 1.00, each at least 0.10 lighter than its neighbour. There is no gradient anywhere in the field.
- **Diagram ring.** `drawDiagram` draws the circle, its arc heads and the horizon rule as a pure function
  of `(t, seed)`, so a look-check still and the same frame inside a render agree exactly.
- **Pill labels.** `drawPills` places cream rounded pills on the beat cues and keeps the type on paper
  fills; a pill that sits still for a whole beat reads as a palette bug, so the accent is always moving.

## Trigger

Say "kurzgesagt", "science explainer", "why is the sky blue" or "how does X work".

> Make a kurzgesagt-style science explainer on why the sky is blue.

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
- **Every number must be true.** The look borrows authority, so a wrong fact is the one unforgivable
  error — cut the beat instead of hedging it, and never brighten a band to "show detail".
