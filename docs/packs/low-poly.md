# low-poly

<p align="center">
<img src="https://img.shields.io/badge/status-in_development-yellow" alt="status: in development">
<img src="https://img.shields.io/badge/1080x1920-30_fps-blue" alt="1080x1920 @ 30 fps">
<img src="https://img.shields.io/badge/renderer-canvas_2D-black" alt="renderer: canvas 2D">
</p>

<p align="center"><img src="../images/low-poly/facets.jpg" width="62%" alt="A dark navy plate with gold faceted shards, a flat white stick figure, a dark monolith prop and the ochre caption stays shut"></p>

<p align="center"><sub><i>Proof still: gold facets catch the fixed light behind a flat white figure and a dark prop, captioned "stays shut".</i></sub></p>

## What it makes

A faceted world drawn flat: every surface is a polygon filled with one tone, and one fixed light from
the upper-left at 35° picks one of three quantised tones for it. It is a single orthographic side view
over the same four-band scroll — no perspective, no camera move, no WebGL.

## Status

**In development.** It renders and it is delivered — `videos/bottle-pe-low.mp4`, 32.6 s, gate 13/13,
with look stills in `work/bottle-pe-low/stills/` — but the pack is not supported and its palette or
facet vocabulary may change.

## How it works

- **Facets.** `lib/facets.ts` draws `drawFacetBand`: each band is built from peaks and filled as flat
  triangles, with 5–9 sided caps, 4-sided limb prisms and 3–5 sided rocks. One face gets one flat fill,
  and a gradient inside a face is a bug.
- **One light.** Each facet's slope is compared to the fixed upper-left light and mixed 0.35 / 0.12 / 0.0
  toward paper — lit, flat, shadow. There is no fourth step, no ambient bounce and no rim.
- **Dispatch.** `style.json` selects `renderer: "facets"` and `draw.ts` routes to this painter instead of
  the band renderer; the rig, props, captions and transitions stay untouched, so only the world changes.

## Trigger

Say "low-poly", "low poly shorts", "faceted" or "flat-shaded polygons".

> Make a low-poly short about a lighthouse keeper in a storm.

## The gate

The shared canvas gate is `.opencode/skills/stickman-2d/scripts/qa.py`: thirteen measured checks on the
muxed `final.mp4` — container and stream specs, faststart, EBU R128 loudness at -14 LUFS ±0.5 with true
peak ≤ -1.5 dBTP, word pacing, silence share, caption chunks and line length, shot length, manifest
sanity, content bbox, caption band vs HUD, determinism, and no static stretch. It exits non-zero on any
failure and prints one `SUMMARY: … GATE PASS|FAIL` line; a look-check still is not a gate pass.

A failing render stays in `work/<name>/` next to the QA report that says why. It never reaches `videos/`.

## Limits

- **A test frame, not the reference scene.** The still above is the bottle-pe look check with its own
  caption; the pack already has a delivered example (`bottle-pe-low` in [../DEMOS.md](../DEMOS.md)), but
  not the source project's snowy dog plate.
- **Facet budget is 40–90 polygons on screen.** Past that the plate reads as a 3D render, and a line rig
  on a warm palette is not low-poly at all — the flat fill is the whole look.
