# LOOK — minecraft

A blocky plate: cubes in a fixed 2:1 isometric projection, three flat faces
each, one light, a camera that steps instead of gliding. Same four-band scroll
as `stickman-2d`; the world is axial and orthographic — never perspective.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#1A1A1A` | cave dark, contact shadow, caption slab, HUD type |
| paper | `#B8D8A8` | grass top faces, caption type, the lit step |
| accent | `#8B5A2B` | planks, door, bench, torch post — one object per beat |
| far | `#2E2E2E` | B1 stone/cliff silhouettes |
| mid | `#242424` | B2 near stone, gate posts, shelter footing |
| ink | `#1A1A1A` | 2 px edge where two cubes meet |

Grass, stone, wood: three materials, each a single base tone plus the three face
steps below. Sky is `far` with a flat cloud row; no gradient, no sun disc, no
stars.

## Face tones (the whole look)

One light from upper-left, 45° down. Every visible cube resolves to three fills,
mixed from the material's base tone:

| Face | Mix | At 1080 wide |
|---|---|---|
| top | +0.30 toward paper | the lightest plane in frame |
| left | +0.10 toward paper | the mid plane |
| right | −0.08 toward ink | the dark plane |

Exactly three faces per cube — no bottom, no back, no outline inside the block.
The only line is a 2 px `ink` edge where one cube meets another, drawn on the
shared diagonal, plus a 3 px keyline around the figure. Fewer than three faces
visible means the iso maths is wrong, not that the block is hidden.

## Band treatment

| Band | mult | value | Content |
|---|---|---|---|
| sky | 0.10 | 0.18 | flat field + one row of flat blocky clouds |
| far | 0.35 | 0.12 | stepped cliff/silhouette rows, integer cells only |
| mid | 0.60 | 0.06 | near stone, trees, gate posts, shelter footing |
| ground | 1.00 | 0.0 | the build plate, grass row, 6 px contact line |

**Discrete scroll.** Offsets are floored to the 32 px cell:
`bandOffset = -floor(cameraX * mult / 32) * 32`. The world moves in whole blocks;
a stopped beat freezes on an exact cell boundary. Between steps there is no
interpolation — that hitching is the style.

## Figure

Blocky and square: head a cube of `headRadius 0.11` (so 0.22 wide),
`shoulderHalfWidth 0.14`, torso two cells tall, limbs one cell wide and two
cells long, all drawn in the same iso projection as the world. Five tones
maximum on the body: skin lit/flat/shade, shirt one tone, trousers one tone. The
figure stands on the build plate and casts one flat parallelogram shadow, no blur.

## Type and line weight

Archivo Black, flat, no outline on static type. A payoff word may slam in at
96 px; captions 84 px paper on an ink slab; HUD 40 px. Weights ×
`height / 1920`: contact 6 px, cube-to-cube edge 2 px, figure keyline 3 px,
caption slab outline 4 px. Nothing thinner than 2 px, nothing anti-aliased
beyond canvas default — a soft edge breaks the block read.

## Composition

- One build per shot: foundation, walls, roof, then one last block (door or
  chimney) that lands on the beat. 40–160 blocks total; more is a different pack.
- Every block's position and height is a function of `t` alone — a frame can be
  rendered in isolation.
- The accent is wood: door, bench, torch post. One accent object per beat, and it
  is the one the caption names.
- Clouds are the only thing in the sky band; no birds, no particles, no mobs.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340, stage 340–1120, build plate
1120–1500, captions 1180–1420. The shelter's roof stays under 1120.

## What is NOT implemented yet

No `templates/lib/voxels.ts`, no iso cube raster, no block list renderer, no
16×16 procedural textures. The canvas engine is still line-based, so this file
is the target, not shipped output.
