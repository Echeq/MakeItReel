# LOOK — low-poly

A faceted plate at dusk: polygons filled flat, one light, three tones. Same
four-band scroll as `stickman-2d`; only the drawing vocabulary changes — solids
instead of strokes. Still one orthographic side view: no perspective, no camera
move, no three.js.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#0E1420` | night field behind the pass, contact line, caption slab |
| paper | `#F2C14E` | lit faces, caption type, the one warm highlight |
| accent | `#E4572E` | faces turned to the low sun; one moving event per beat |
| far | `#17233A` | B1 ridge silhouettes, 3–5 facets each |
| mid | `#101A2C` | B2 near rocks, gate, bench, cabin mass |
| ink | `#0E1420` | 2–3 px edge where two faces meet at > 30° |

Three tones plus the accent, and the accent is light, not paint: it appears on a
face only while that face turns toward the sun. No gradient fill, no `shadowBlur`,
no ambient occlusion, no glow. Paper is never a large field in this pack — the
pass is night.

## Facet shading (the whole look)

One light, fixed: from upper-left, 35° above the horizon. Every face tone is a
quantised mix of its material tone toward `paper`:

| Step | Mix | Which faces |
|---|---|---|
| lit | 0.35 | normal within 35° of the light |
| flat | 0.12 | normal 35–80° off the light |
| shadow | 0.00 | everything else, and every underside |

No fourth step and no smooth interpolation. Adjacent faces of one solid overlap
their shared edge by 0.5 px so the ground never shows through a seam. Draw order
is far → near, and a solid's faces are filled in one pass so the seam is closed.

## Band treatment

`value` = lift toward paper (0 = full ink, 0.18 = almost paper); `mult` = scroll
speed × camera.

| Band | mult | value | Content |
|---|---|---|---|
| sky | 0.08 | 0.18 | one flat dusk field + one accent-tinted cloud facet |
| far | 0.30 | 0.12 | two ridge folds, 3–5 facets each, no edge lines |
| mid | 0.65 | 0.06 | near rocks, gate posts, bench, cabin, 2 px edges |
| ground | 1.00 | 0.0 | 6 px contact line + the pass floor, 3–4 large facets |

Span 0.08 → 1.00: the ridge barely moves, the ground carries the walk. If the
plate starts to read as real depth, cut facet count; never add perspective.

## Figure

Stocky, carved, filled — `headRadius 0.09`, `shoulderHalfWidth 0.13`,
`upperLeg 0.25` of figure height. Head a 6-sided cap, torso a 5-sided slab,
each limb a 4-sided prism with a front face and a side face (two tones, never
three). Total figure 8–11 polygons. A 3 px ink keyline only where the body
crosses a lit band; no outline on the shadow side.

## Type and line weight

Archivo Black, flat, no outline on static type. Caption 84 px paper on an ink
slab, endcard 64 px ink on paper, HUD 40 px uppercase. All weights ×
`height / 1920`: contact 6 px, rig keyline 3 px, seam edge 2 px, caption slab
outline 4 px. No hairline strokes: this pack draws solids.

## Composition

- One solid mass per band, plus the figure. Empty sky is the dusk.
- The accent is a light, so it must travel: sun face → gate hinge → cabin
  window; a still accent face for a full beat reads as a bug.
- Props come from the pack list only (`none|gate|bench|light|door`); a faceted
  world has few objects and the caption names the one you drew.
- Endcard returns to the hook frame with the sun off it.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340, stage 340–1120, ground
1120–1500, captions 1180–1420. No facet edge enters the caption band.

## What is NOT implemented yet

No `templates/lib/facets.ts`, no polygon figure, no voxel-free facet props: the
canvas engine is still line-based. This file describes the target, not shipped
output.
