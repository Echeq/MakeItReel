# LOOK — minimalistic-graphics

A printed sheet: near-monochrome, hairline geometry, empty page, one accent
mark that moves. Same four-band side-scroller engine as `stickman-2d`; only
`style.json` changes at render. Depth is value and speed — never perspective.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#101014` | ink: rig, outlines, contact line, caption slab, HUD type |
| paper | `#F7F7F5` | field, caption type, cut-out fills, endcard |
| accent | `#2F6BFF` | ONE moving event per beat; never a static decoration |
| far | `#1A1A20` | B1 silhouettes — one step off the field |
| mid | `#141418` | B2 props — one step closer to ink |
| ink | `#101014` | stroke token (equal to ground in this pack) |

Two tones plus one accent: no second hue, no gradient fill, no `shadowBlur`, no
glow. Cast `color` (`#F7F7F5`) tints head/torso fills only, never the ink line.

## Band treatment

`value` = lift toward paper (0 = full ink, 0.18 = almost paper); `mult` = scroll
speed × camera; `bandOffset = -(cameraX * mult) % tileWidth`.

| Band | mult | value | Content |
|---|---|---|---|
| sky | 0.06 | 0.18 | flat field; one accent disc or one hairline arc |
| far | 0.20 | 0.12 | one horizon line + 3–5 flat roof/shelf shapes per tile |
| mid | 0.45 | 0.06 | sparse 3 px outlined posts, frames, trunks |
| ground | 1.00 | 0.0 | 6 px contact line, short ticks every 90 px |

Span 0.06 → 1.00: a walk drifts, a run glides, nothing whips.

## Type and line weight

Archivo Black only, flat fills, no outlines on static type. HUD 40 px uppercase
(+0.12 em), caption 84 px paper on a 4 px ink slab, endcard 64 px ink on paper;
no italic, no bold-on-bold. All weights × `height / 1920`:

| Stroke | At 1080x1920 |
|---|---|
| rig limbs, spine, contact line | 6 px |
| B2 prop outline | 3 px |
| caption slab outline | 4 px |
| island / shelf hairlines | 2 px |
| joint dots | r = 8 px |

One weight per element class; no variable-width brush strokes.

## Composition

- **Negative space >= 55 % of the frame.** The page is the subject; a beat over
  45 % marks is over-designed.
- **One accent per beat:** enter, travel, exit. Two blue marks in one frame is
  the failure state, not a rich frame.
- **One prop per shot, in one band**, and it is the prop the line names.
- **Silhouette test:** the rig reads at 5 px against every band it crosses;
  cream-on-cream takes a 2 px ink keyline, never a glow.
- Endcard returns to the hook image with the accent removed.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920 (Reels chrome). HUD 260–340 (episode mark,
counter). Stage 340–1120 (rig, bands, props). Ground 1120–1500 (contact line,
ticks). Captions 1180–1420 (one spoken chunk, never touching the HUD band).
