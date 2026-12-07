# /stickman2D — flat side-scroller stickman

Our own canvas implementation. The `/stickman2D` command loads this in-repo pack; the external stick-figure engine (third-party research under `src/inspiration/`, not shipped with this repo) is only an optional local alternative, never required.

<p align="center">
  <img alt="status: in development" src="https://img.shields.io/badge/status-in_development-yellow">
  <img alt="1080x1920 at 30 fps" src="https://img.shields.io/badge/1080x1920-@30-blue">
  <img alt="canvas 2D renderer" src="https://img.shields.io/badge/renderer-canvas_2D-black">
</p>

<p align="center"><img src="../images/stickman-2d/cartoon.jpg" width="62%" alt="A stickman in a blue bandana crosses a flat street of coloured houses"></p>

<p align="center"><sub><i>The <code>bottle-pe</code> short: the walker in a blue bandana crosses a street of flat coloured houses, the bottle left on the road behind, caption <code>stays behind</code>.</i></sub></p>

## What it makes

Flat 2D stickman shorts in a fixed side view: the rig walks or runs in place while the world scrolls past in four
parallax bands. Depth comes from scroll speed, value and scale only — one orthographic plane, no perspective and no
3D assets.

## Status

**In development.** It renders and has a proof — `work/bottle-pe/stills/fix_30.png` from the `bottle-pe` short, whose
gate-passed cut is `work/bottle-pe/final_v2.mp4` — but the look, the pipeline and the gate may still change. It is not
supported.

## How it works

- **Rig.** `lib/rig.ts` is one pure `poseAt(action, t, dir)` plus a draw routine: the same action, time and direction
  always return the same pose, so parallel frame workers agree bit for bit.
- **Bands.** `lib/parallax.ts` paints four flat bands (sky, far, mid, ground) offset by `-(cameraX * mult) % tileWidth`;
  depth is speed and value, never a gradient or a vanishing point.
- **Orchestrator.** `lib/draw.ts` resolves frame N to a beat and a beat-local `t`; renderer `"flat"` lays the bands and
  the bare rig, `"cartoon"` swaps in `lib/world.ts` (sky, sun, cloud, houses, road) and the dressed figure.

## Trigger

Fires on `"stickman 2D"`, `"stickman 2D puro"`, `"side-scroller"`, `"parallax stickman"`. With no command the hub
matches the same phrases from [../TRIGGERS.md](../TRIGGERS.md) and loads this pack alone. Say:

> Make a flat stickman 2D side-scroller where a courier runs past flooded rooftops.

## The gate

`.opencode/skills/stickman-2d/scripts/qa.py` runs its 14-check table on the muxed final: 1080x1920 at 30 fps h264
`yuv420p` +faststart, AAC 48 kHz, -14 LUFS ±0.5 and true peak ≤ -1.5 dBTP, caption chunks ≤ 14 chars, all ink inside
y 220–1500, no static stretch over 2 s, and a determinism hash. One failing row fails the short: the render stays in
`work/<name>/` beside the report that says why, and it never reaches `videos/`.

## Limits

- **One view.** Fixed side view only: no camera move, no diagonal, no depth shot — a story that needs a push-in or a
  turn is the wrong pack.
- **Thin rig.** At the 270x480 silhouette test the stick limbs merge into dark bands, so keep a paper band behind the
  legs or thicken the stroke.

## Run it

```bash
.venv/bin/python .opencode/skills/stickman-2d/scripts/qa.py work/bottle-pe/final_v2.mp4 \
  --manifest extra/bottle-pe/shotManifest.json --words extra/bottle-pe/voice/words.json
```
