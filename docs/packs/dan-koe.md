# dan-koe

<p align="center">
<img src="https://img.shields.io/badge/status-in_development-yellow" alt="status: in development">
<img src="https://img.shields.io/badge/1080x1920-30_fps-blue" alt="1080x1920 @ 30 fps">
<img src="https://img.shields.io/badge/renderer-canvas_2D-black" alt="renderer: canvas 2D">
</p>

<p align="center"><img src="../images/dan-koe/ink.jpg" width="62%" alt="A warm off-white page with pale pink washes, a wobbly hand-drawn ink frame, one rust underline and the caption then stops"></p>

<p align="center"><sub><i>Proof still: an off-white page, soft pink washes, a hand-drawn ink frame with a seeded wobble, one rust underline and the caption "then stops".</i></sub></p>

## What it makes

Ink on a warm page, drawn slowly: an off-white field, dark 8 px strokes with one seeded wobble, soft
wash bands and a single earthy accent. The palette is inverted on purpose — ground `#F2EDE4` is the
light page and paper `#2B2B2B` is the dark ink — so the value ladder runs upward, densest at the contact
band.

## Status

**In development.** It renders — `work/dan-koe/` holds two PASS look proofs (`d_60.png`, `d_300.png`)
against the page, accent and ink-frame tones — but the washes, the wobble and the pipeline may still
change. Not supported.

## How it works

- **Wash.** `lib/ink.ts` draws `drawWash`: the page `#F2EDE4` plus the soft bands at 0.10 / 0.38 / 0.62 /
  1.00, with the value ladder running 0 at the sky to 0.24 at the contact band, like a wash collecting
  at the bottom of the page.
- **Frame.** `drawInkFrame` draws the border and every stroke with one ±1 px wobble from
  `mulberry32(seed + strokeIndex)`, sampled per vertex and never per frame, so the ink never boils
  between two renders.
- **Underline.** `drawInkUnderline` draws the single rust `#C8553D` mark, once per beat. No pure black,
  no pure white and no cool hue appear anywhere in the frame.

## Trigger

Say "dan-koe", "ink wash", "hand drawn", "soft line art" or "quiet story".

> Make a dan-koe ink wash short, a quiet story about a father's old bicycle.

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
- **The shared gate assumes a dark ground.** Its content mask is hard-coded for dark plates, so this
  light page fails by construction without the per-pack override — read the risk block in
  `references/LOOK.md` before running QA.
