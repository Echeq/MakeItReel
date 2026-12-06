# minecraft

<p align="center">
<img src="https://img.shields.io/badge/status-in_development-yellow" alt="status: in development">
<img src="https://img.shields.io/badge/1080x1920-30_fps-blue" alt="1080x1920 @ 30 fps">
<img src="https://img.shields.io/badge/renderer-canvas_2D-black" alt="renderer: canvas 2D">
</p>

<p align="center"><img src="../images/minecraft/voxels.jpg" width="62%" alt="A dark field of green isometric stone columns, a flat white stick figure and a dark monitor prop, captioned stays shut"></p>

<p align="center"><sub><i>Proof still: green cubes step into a skyline of stone columns behind a flat figure, with the pale caption "stays shut".</i></sub></p>

## What it makes

An isometric voxel plate: every solid is a cube showing exactly three faces — top, left, right — each a flat tone from one fixed light. A build is a list of blocks with a drop time, and the camera advances in whole-block steps rather than sliding by sub-pixel amounts.

## Status

**In development.** It renders and it is delivered — `videos/bottle-pe-mc.mp4`, 32.6 s, gate 13/13, with look stills in `work/bottle-pe-mc/stills/` — but the pack is not supported and its palette or block vocabulary may change.

## How it works

- **Voxels.** `lib/voxels.ts` draws `drawVoxelBand`: cubes are placed on one fixed 2:1 isometric grid with one cell size, so no block gets a per-block scale fudge and the projection constants never drift.
- **Three faces.** Top is base + 0.30 toward paper, left + 0.10, right −0.08 toward ink. There is no fourth face, no texture, no per-face noise and no outline inside a block; the only line is a 2 px edge where two cubes meet.
- **Stepped scroll.** The band offset is snapped to the block grid — `floor(cameraX * mult / 32) * 32` at design size — because a voxel world lurches block by block or not at all.
- **Build plan.** A build is a list of blocks with an integer cell coordinate and an absolute drop time, so a block's height is a function of `t - drop` only and any frame can render alone without accumulated state.

## Trigger

Say "Minecraft-style", "voxel", "blocky animation" or "build it block by block".

> Make a Minecraft-style voxel short where a shelter builds itself block by block.

## The gate

The shared canvas gate is `.opencode/skills/stickman-2d/scripts/qa.py`: thirteen measured checks on the muxed `final.mp4` — container and stream specs, faststart, EBU R128 loudness at -14 LUFS ±0.5 with true peak ≤ -1.5 dBTP, word pacing, silence share, caption chunks and line length, shot length, manifest sanity, content bbox, caption band vs HUD, determinism, and no static stretch. It exits non-zero on any failure and prints one `SUMMARY: … GATE PASS|FAIL` line; a look-check still is not a gate pass.

A failing render stays in `work/<name>/` next to the QA report that says why. It never reaches `videos/`.

## Limits

- **A test frame, not a build.** The still above is the bottle-pe look check; the pack already has a delivered example (`bottle-pe-mc` in [../DEMOS.md](../DEMOS.md)), but a real block-by-block build needs the authored `work/<name>/build.json` plan, which the proof does not exercise.
- **Coarse by contract.** Block edge is 32 px at 1080 wide (33 columns) and the figure's limbs are cuboids exactly one cell wide; smoothing a cube or rotating the light turns this into a different pack, not a better one.

## Run it

```bash
.venv/bin/python .opencode/skills/stickman-2d/scripts/qa.py work/bottle-pe-mc/final.mp4 \
  --words extra/bottle-pe/voice/words.json --manifest extra/bottle-pe/shotManifest.json
```
