---
name: minecraft
description: Isometric voxel-block shorts — cubes with three flat faces, one fixed light and a scroll that moves in whole-block steps, at 1080x1920 @ 30 fps. Use when the user says "Minecraft-style", "voxel", "blocky animation", "build it block by block" or asks for a cubed shelter on a hill.
---

# minecraft

status: implemented — canvas 2D voxel renderer (canonical `stickman-2d/templates/lib/voxels.ts`)

An **isometric voxel plate**. Every solid is a cube showing exactly three faces
— top, left, right — each a flat tone from one light. A build is a list of
blocks with a drop time; a shot is that list sampled at frame `t`. Mirrors the
source project's `minecraft` skill (a cottage assembling itself block by block,
a chimney that lands last, lit windows, smoke, a pixel word) as a **canvas-2D
iso plate**: no three.js, no WebGL, no Playwright, no 16×16 textures.

**Honesty.** The voxel layer lives in the canonical engine at
`stickman-2d/templates/lib/voxels.ts`
(`renderer: "voxel"`); this pack renders and `videos/bottle-pe-mc.mp4` passes
the 13-check gate. Flat rectangles on a grid are not voxels; do not ship them
as one.

**Look contract**
- **Iso 2:1, one cell size.** Block edge 32 px at 1080 wide (33 columns); every
  cube uses the same projection constants — no per-block scale fudge.
- **Three faces, fixed order.** top = base + 0.30 toward paper, left = +0.10,
  right = −0.08 (× toward ink). No fourth face, no outline inside a block, no
  texture, no per-face noise.
- **The world steps.** Scroll is quantised to the block grid
  (`floor(cameraX * mult / 32) * 32`): a voxel world lurches block by block if it
  moves at all.
- **Blocky figure.** `headRadius 0.11` (a square head), `shoulderHalfWidth 0.14`;
  limbs are cuboids exactly one cell wide.

**Not this pack.** `low-poly` is faceted polygons with diagonal edges;
`stickman-2d3d` is a true three.js camera with perspective; this pack is axial,
orthographic and deliberately coarse.

**Routing**
- "Minecraft", "voxel", "blocky", "block by block", "shelter build" → here.
- "low-poly", "faceted", "PS1-ish" → `../low-poly/SKILL.md`.
- perspective camera, modelled world, filmic light → `../stickman-2d3d/SKILL.md`.

**Style contract (`style.json`)** — the only file that changes at render:
palette (`ground` page, `paper` grass/light, `accent` wood, `far`/`mid` stone
tones, `ink` edges), bands 0.10 / 0.35 / 0.60 / 1.00, the blocky figure block,
and props `none|door|bench|light|gate`. This pack is `style.json` +
documentation; the renderer is the canonical engine at
`stickman-2d/templates/`, loaded by `src/engine/composition/` with this
`style.json`.

**Manifest contract** — identical to `stickman-2d`
(`extra/<name>/shotManifest.json`, `beats` with `kind|shot|action|dir|subject|bg|prop`,
`decisions: []`). Read `../stickman-2d/SKILL.md` § Manifest contract; nothing is
redefined here. A build plan is an extra authored file,
`work/<name>/build.json`: `{cell: 32, blocks: [{x, y, z, kind, drop}]}`.

**Pipeline** — same as `stickman-2d`; there is no templates step (the voxel
layer is the canonical `stickman-2d/templates/lib/voxels.ts`). Script, voice,
manifest, audio and QA work today.

**Gotchas**
- **Face-tone order is law.** top > left > right, light never rotates between
  shots; swap two and the plate reads as inside-out.
- **Snap to the grid, never to pixels.** Blocks sit on integer cell coordinates;
  a 1 px seam reads as a texture that is not there.
- **Drop times are absolute, not accumulated.** A block's height is a function of
  `t - drop` only, so any frame can render alone.
- **Discrete scroll needs a hard stop.** Floored offsets plus a stopped beat
  freeze the world exactly; smooth drift between steps looks like a bug, not a
  style.
- **No textures, no characters, no logos.** Procedural 16×16 tiles are source
  scope; Mojang art, names and characters are off limits entirely.

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`,
demo beats: `demo/script.json`.
