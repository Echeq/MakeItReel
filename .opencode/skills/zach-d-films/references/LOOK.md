# LOOK — zach-d-films

A street in daylight, shot like a film: real volumes, a long lens, one moving
camera. The blue sky is the constant; everything else is set dressing for one
question. **three.js pack** — the palette drives the 3D renderer, not a canvas
plate.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#0B1017` | dip-to-black, asphalt shadow, overlay ink |
| paper | `#F5F7FA` | caption type, concrete light, metal spec |
| accent | `#D7263D` | force ripple and impact flash; never a prop |
| far | `#1B3D5C` | sky zenith, distant block mass |
| mid | `#3A7CA5` | sky horizon, bounce on glass |
| ink | `#0B1017` | graphic overlay stroke |

Brick, steel, glass, skin: all lit, none added. Sky is `far` at the top, `mid` at
the horizon, one fog stop between them; no separate orange, no sunset variant in
this pack.

## Depth bands (fog weights, not parallax)

| Band | mult | value | What it does |
|---|---|---|---|
| sky | 0.04 | 0.18 | skydome, barely follows the camera |
| far | 0.18 | 0.12 | distant blocks, 40 % fog toward `paper` |
| mid | 0.45 | 0.06 | the block the shot lives in, 12 % fog |
| ground | 1.00 | 0.0 | the pavement plane, full contrast |

`mult` is how much a layer tracks the camera, `value` is fog mix. A camera move
that pushes a `far` layer faster than this turns a real block into a backdrop.

## Camera and lens

| Move | Use | Numbers |
|---|---|---|
| gimbal follow | the one-take walk | 24 mm, 1.2 m height, 1.5 m behind |
| slow push | the mechanism | 35 mm, 1.0 → 1.15 over 50 frames |
| lock-off | the caption beat | 50 mm, subject on the centre third |
| handheld drift | the "But" | 40 mm, 0.3° seeded sway, no zoom |

fov 34 at 9:16 is ~19° horizontal — a long lens. Keep the horizon at y ≈ 900 so
the sky band never eats the subject, and let foreground pass at 1/24 s blur when
the camera walks.

## One-take grammar (city block)

The walk enters left, passes four beats (gate, bus, light, bench) and exits
right; the camera never cuts, so each beat must hand over: a moving body, a
turning head, a door closing. No beat may end on an empty frame — the next one
starts inside it. Overlap 8 frames at each hand-over, seeded, and keep the
walk cycle in phase with the camera dolly.

## Impact and effect

Contact → 15× slow motion 6–10 frames → sparks, additive points → red ripple
0 → 1.8× frame width in 10 frames → 2 px shake for 4 frames. Glass needs its own
shard meshes; sparks alone read as dust. One effect per shot.

## Type

Archivo Black, `paper` white, 1–3 words, lower third, 0.35 alpha black drop.
Bold, no outline, one line only, never over a face. HUD 40 px uppercase; caption
84 px; endcard one word at 96 px on `ground` with the accent removed.

## Composition

- The subject owns the centre third; the street fills the sides as parallax.
- Keep faces and key props clear of y 1180–1420 and of the frame edges (60 px).
- The sky is always visible in the top 300 px — it is the format's signature.
- Endcard returns to the opening frame with the ripple gone and the answer in one
  word.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340, stage 340–1120, ground
1120–1500, captions 1180–1420.

## What is NOT implemented yet

No vendored `engine/`, no `human.js`, no props (bullet, sword, mace, arrow), no
ripple overlay, no bloom/DOF pass. The three.js + Remotion port lives in
`../stickman-2d3d/` and is not finished for this format; the zach packs do not
wait on it — they render the look today with the canvas perspective renderer
(`templates/lib/perspective.ts`).
