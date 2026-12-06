# LOOK — breakdown

A dark diagnostic plate: near-black field, paper-white annotations, one red
accent used the way an engineer circles a failure. The **frame carries callout
boxes**, so the figure stays lean and the bands stay quiet — the annotation is
the subject. Same engine as `stickman-2d`; only `style.json` changes. Depth is
value and scroll speed, never perspective.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#0A0A0A` | page and caption slab; near-black |
| paper | `#EDEDED` | type, rig fill, callout box edge, keyline on dark |
| accent | `#E63946` | ONE annotation per beat: leader line, bracket, number |
| far | `#151515` | B1 silhouettes — barely off the page |
| mid | `#1F1F1F` | B2 props — the darkest readable step |
| ink | `#0A0A0A` | type inside paper callout boxes |

Red is a **marker**, never a fill: no red field, no red figure, no red band.
Cast `color` (`#EDEDED`) fills head and torso; the outline stays paper.

## Band treatment

`value` = lift toward paper (0 = page, 0.07 = barely lit); `mult` = scroll
speed × camera; `bandOffset = -(cameraX * mult) % tileWidth`.

| Band | mult | value | Content |
|---|---|---|---|
| sky | 0.08 | 0.07 | flat plate; one 1 px horizontal rule, nothing else |
| far | 0.30 | 0.04 | one horizon line, 2–4 flat masses per tile |
| mid | 0.55 | 0.02 | 3 px outlined bench, frame, post |
| ground | 1.00 | 0.0 | 4 px contact line, ticks every 120 px |

Tight bands: 0.08 / 0.30 / 0.55 / 1.00. The world barely moves — this look is a
still plate with an inspector in it. A scroll above 0.12 on the sky band turns
a post-mortem into a street shot; keep the read calm.

## Type and line weight

Bebas Neue for the uppercase header rule (`PHONE / POST-MORTEM`), Archivo Black
for callout numbers and caption type. A callout box is **either** paper-filled
with ink type **or** ink-filled with a paper edge — never both in one frame. All
weights × `height / 1920`:

| Stroke | At 1080x1920 |
|---|---|
| rig limbs, spine, contact line | 5 px |
| B2 prop outline | 3 px |
| callout leader line | 2 px, accent |
| callout box edge | 2 px paper |
| joint dots | r = 7 px |

The figure is **lean on purpose**: head radius 0.06 of figure height, 0.09 h
shoulders, 0.23 h arm and leg segments. It must never compete with a callout
box for weight.

## Callout grammar

- Numbered `01…04`, top to bottom, in screen order; never reused, never skipped.
- One box per beat, <= 18 characters of name and <= 22 of note.
- A leader line is a single 2 px accent stroke from box edge to the exact part,
  no elbow, no arrowhead, no dot at the end.
- Boxes live in the right third; the rig lives in the left half. They may
  overlap the mid band, never the face.

## Composition

- **One claim per beat**, and the callout states it. Two boxes is a diagram
  slide, not a shot.
- **Contrast is annotation, not light.** Between the page and the far band the
  step is intentionally tiny; do not "fix" it with a gradient or a glow.
- **Silhouette test:** the paper rig reads at 5 px on every band; underlay a
  2 px page keyline where it crosses a callout box.
- **Red never sits still for a full beat.** It draws, then it stays.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340, stage 340–1120, ground
1120–1500, captions 1180–1420. Callout boxes stay inside y 340–1120 and clear
of the caption band by 20 px. Every pixel value scales with `height / 1920`.
