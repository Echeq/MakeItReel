# LOOK — kurzgesagt

A warm scientific diagram in motion: a dark navy field, thick bands of value
lifting toward the horizon, a round-headed figure, bright accent pills naming the
idea. Same engine as `stickman-2d`; only `style.json` changes. Depth is value and
scroll speed — never perspective, never a gradient.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#1B1B2F` | page: dark field, band base, caption slab |
| paper | `#FFF3E0` | rig fill, caption type, keyline on a dark band |
| accent | `#FF9F1C` | ONE event per beat: pill, light bundle, underline |
| far | `#23233F` | B1 silhouettes — one step up from the page |
| mid | `#2A2A4A` | B2 diagram props — the lightest band |
| ink | `#1B1B2F` | line inside paper fills and pill type |

No second hue, no gradient fill, no `shadowBlur`, no glow. Cast `color`
(`#FFF3E0`) fills head and torso; the ink line never becomes cream and the cream
line never becomes ink.

## Band treatment

`value` = lift toward paper (0 = full ground, 0.16 = almost cream); `mult` =
scroll speed × camera; `bandOffset = -(cameraX * mult) % tileWidth`.

| Band | mult | value | Content |
|---|---|---|---|
| sky | 0.12 | 0.16 | flat field; one accent disc or one orbit arc |
| far | 0.40 | 0.10 | one horizon line, 3–5 flat masses per tile |
| mid | 0.70 | 0.05 | 6 px outlined apparatus, frames, stems |
| ground | 1.00 | 0.00 | 6 px contact line, short ticks every 90 px |

Thick bands: 0.12 / 0.40 / 0.70 / 1.00. The sky still moves at 0.12 × camera —
never a locked backdrop. A value step under 0.10 between neighbours lets the
slabs melt; fix the step, not the scroll.

## Type and line weight (all × `height / 1920`)

Archivo Black, flat fill, no outline on static type. HUD 40 px uppercase
(+0.12 em); caption 84 px paper on a 4 px ground slab, one chunk at a time. Pill:
accent fill, ink type 40 px, radius 24 px, 6 px keyline, <= 18 characters, one
line, never over the face.

| Stroke | At 1080x1920 |
|---|---|
| rig limbs, spine, contact line | 13 px, round caps and joins |
| B2 prop outline | 6 px |
| caption slab outline | 4 px |
| joint dots | r = 12 px |

One continuous polyline per limb (shoulder → elbow → wrist, hip → knee → ankle).

## Composition

- **One idea per beat.** The label states it, the picture proves it. Two
  labelled objects in a frame is a diagram, not a shot.
- **Rig height 1/3 to 1/2 of the frame**, feet on the ground band; no band ever
  covers the face.
- **Accent is one moving event per beat**: pill enters, bundle travels,
  underline draws. Never a static amber object.
- **Silhouette test:** the cream rig reads at 13 px on every band; on the
  lightest mid band it keeps a 2 px ground keyline, never a glow.
- **Every number on screen is true** — this look borrows authority.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340, stage 340–1120, ground
1120–1500, captions 1180–1420 (never touching the HUD). Every pixel value scales
with `height / 1920`.
