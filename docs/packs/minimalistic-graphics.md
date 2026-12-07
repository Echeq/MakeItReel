# minimalistic-graphics — the near-monochrome page

<p align="center">
  <img alt="status: in development" src="https://img.shields.io/badge/status-in_development-yellow">
  <img alt="1080x1920 at 30 fps" src="https://img.shields.io/badge/1080x1920-@30-blue">
  <img alt="canvas 2D renderer" src="https://img.shields.io/badge/renderer-canvas_2D-black">
</p>

<p align="center"><img src="../images/minimalistic-graphics/minimal.jpg" width="62%" alt="A thin white stick figure walks past dark city silhouettes under the caption The queue"></p>

<p align="center"><sub><i>The <code>bottle-pe-min</code> short: one pale rig against near-black roof shapes, a single blue tap mark and the caption <code>The queue</code>.</i></sub></p>

## What it makes

Near-monochrome line-art shorts on a paper field: ink lines, a lot of empty page and exactly one accent event per
beat. It is the same side-scroller engine as `stickman-2d` with the bands slowed and the palette pushed to two tones,
so a frame reads as a printed sheet rather than a street.

## Status

**In development.** It renders and has a proof — `work/bottle-pe-min/stills/regress_190.png` from the `bottle-pe-min`
short, whose gate-passed cut is `work/bottle-pe-min/final.mp4` — but the look, the pipeline and the gate may still
change. It is not supported.

## How it works

- **Style only.** `style.json` is the only file that changes at render: ink `#101014`, paper `#F7F7F5`, one `#2F6BFF`
  accent, band multipliers 0.06 / 0.20 / 0.45 / 1.00 and the thin rig.
- **Bands.** `lib/parallax.ts` lifts each band toward paper with a `value` token (0.18 sky, 0.12 far, 0.06 mid), so the
  frame reads as printed layers, not scenery.
- **Shared draw.** `lib/draw.ts` is the same `drawFrame(manifest, words, N)` orchestrator as `stickman-2d`; the renderer
  is the canonical engine at `.opencode/skills/stickman-2d/templates/`, loaded with this pack's `style.json` — one engine
  and no per-pack copy to edit.

## Trigger

Fires on `"minimalistic graphics"`, `"minimal line art"`, `"black and white motion graphics"`, `"quiet progress reel"`.
With no command the hub matches the same phrases from [../TRIGGERS.md](../TRIGGERS.md) and loads this pack alone. Say:

> Make a minimal line art short about someone learning to swim, one accent colour only.

## The gate

The pack has no gate of its own: it runs the shared `stickman-2d` `scripts/qa.py` table — container specs and
faststart, loudness, caption chunks, content bbox inside y 220–1500, static stretch, determinism and manifest sanity.
`work/bottle-pe-min/qa.log` records a full PASS run on the final cut. One failing row leaves the render in `work/<name>/`
beside the report, and it never reaches `videos/`.

## Limits

- **Quiet material only.** A beat is a small idea — progress, patience, one habit; an event with action and props
  belongs in `stickman-2d`.
- **One accent.** A second hue or a decorative accent breaks the look, and the pack has no fallback palette to absorb it.

## Run it

```bash
npx remotion still src/index.ts BottlePEMin \
  work/bottle-pe-min/stills/check.png --gl=angle-egl
```
