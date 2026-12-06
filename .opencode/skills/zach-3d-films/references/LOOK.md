# LOOK — zach-3d-films

A dark studio, one object, one lens. Cartoon solidity in a real 3D space: soft
key from upper-left, a cool rim behind, a red ripple when something is struck.
This is a **three.js pack** — the palette below is read by the 3D renderer, not
by a canvas plate.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#0A1016` | dip-to-black, shadow core, floor falloff |
| paper | `#F2F6FA` | caption type, key highlights, metal spec |
| accent | `#E03A3E` | force ripple only; never a prop colour |
| far | `#173A57` | sky/fog zenith, back wall in shadow |
| mid | `#2E6F9E` | sky horizon, cyclorama bounce |
| ink | `#0A1016` | outline token for graphic overlays |

Exactly one warm-to-red mark in the frame, and it is the ripple. Studio grey,
steel, glass and skin come from lighting, not from new palette entries.

## Light

| Light | Setup | Reads as |
|---|---|---|
| key | 45° upper-left, soft box, 3:1 to fill | face and top plane of the object |
| rim | behind-right, 1–2° above the set | a single bright edge on metal |
| practical | one small warm source in shot | scale, and where the eye lands |
| fill | bounce only, never frontal | shadow detail, no flat lighting |

Keep one light doing the work. Two keys flatten the object and kill the reveal.

## Camera and lens (the format)

| Move | Use | Numbers |
|---|---|---|
| lock-off | the question, the payoff | 35 mm equivalent, dead centre |
| slow push-in | the reveal | 1.0 → 1.12 scale over the shot |
| ride-behind | a projectile or a falling object | 24 mm, object stays centre-third |
| tilt-up | object reveal from base to top | 8–12° over 40 frames |
| whip cut | the "But" | 2-frame pan blur out, hard in |

fov 34 at 9:16 gives about 19° horizontal — treat it as a long lens. Depth of
field is real: f/2.8 on the subject, background falling off by 1.5 stops.

## Impact grammar

Contact → 15× slow motion for 6–10 frames → sparks (points, additive) → a red
ripple ring expanding 0 → 1.8× frame width in 10 frames → 4 frames of 2 px
camera shake → back to 1×. The ripple sits on one invisible disc; it is a
graphic, so it draws over the object, not around it.

## Type

Archivo Black, white `paper`, 1–3 words, bold, lower third, black 0.35 alpha
drop for legibility. One line per beat, never two stacked. No outline on the
type, no caption over a face, no caption over the ripple's centre.

## Composition

- Subject fills 45–60 % of frame height; the studio is the negative space.
- The object's silhouette must read against the back wall at every camera move —
  if it does not, move the rim, not the palette.
- Endcard holds the object with the ripple gone and the caption replaced by one
  word.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340, stage 340–1120 (subject and
camera moves), ground 1120–1500, captions 1180–1420.

## What is NOT implemented yet

No `human.js`, no prop library (bullet, sword, mace, arrow, stand), no ripple
overlay, no DOF/bloom pipeline in this repo. The source `engine/` is Playwright +
WebGL and is not vendored; the target is a Remotion + three.js port inside
`../stickman-2d3d/`. Until then this pack describes a look, it does not render.
