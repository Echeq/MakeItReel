# LOOK — dan-koe

Hand-drawn ink on a warm page: off-white field, soft ink-wash silhouettes, one
earthy accent, quiet lowercase type. Same engine as `stickman-2d`; only
`style.json` changes. Depth is value and scroll speed, never perspective.

## Palette — inverted on purpose

This pack **swaps the meaning of two tokens**: `ground` is the *light* page and
`paper` is the *dark* ink. A light background with dark lines is the whole look;
do not "correct" it back.

| Token | Hex | Role |
|---|---|---|
| ground | `#F2EDE4` | page: warm off-white field, caption slab |
| paper | `#2B2B2B` | ink: rig stroke, type, keyline (dark on a light page) |
| accent | `#C8553D` | ONE warm mark per beat: underline, single drop, ring |
| far | `#E4DCCF` | B1 wash silhouettes — a tint of the page |
| mid | `#D8CFBE` | B2 wash props — one step denser |
| ink | `#2B2B2B` | line token (equal to paper in this pack) |

No pure black, no pure white, no cool hue. Cast `color` (`#2B2B2B`) inks the
head and torso fill; the stroke stays the same ink.

## Band treatment

`value` = lift toward paper, i.e. **toward ink here**, so the ladder runs the
opposite way from every other pack: 0 at the sky, densest at the contact band.

| Band | mult | value | Content |
|---|---|---|---|
| sky | 0.10 | 0.00 | flat off-white page; one pale cloud or one accent ring |
| far | 0.38 | 0.10 | one rolled horizon, 2–4 wash masses per tile |
| mid | 0.62 | 0.18 | 4 px ink-outlined bench, post, gate bar |
| ground | 1.00 | 0.24 | 5 px ink contact line, a soft wet band behind it |

Soft bands: 0.10 / 0.38 / 0.62 / 1.00 — the world drifts like a page being
carried. Bands are **washes**, not slabs: no hard edge between far and mid, only
a value step and the ink line.

## Type and line weight

Archivo Black, lowercase body type at 72 px ink on the page; the caption sits on
a 5 px ink rule, never in a filled slab. No bold-on-bold, no exclamation marks,
no uppercase shouting. All weights × `height / 1920`:

| Stroke | At 1080x1920 |
|---|---|
| rig limbs, spine, contact line | 8 px |
| B2 prop outline | 4 px |
| caption rule | 5 px |
| wash mass edges | 0 (flat wash) |
| joint dots | r = 9 px |

Hand-drawn feel comes from **one seeded wobble per stroke** (mulberry32 offset
of ±1 px sampled per vertex) and from round caps — never from random noise per
frame.

## Ground-colour risk (read before running the gate)

`../stickman-2d/scripts/qa.py` takes its content mask from a module constant,
`GROUND_RGB = (0x0E, 0x0E, 0x10)`. That is stickman-2d's ground. **This pack's
ground is `#F2EDE4`**, so with the constant in place the mask would treat the
entire off-white page as content and the ink artwork as background: the bbox,
content-share and freeze checks would all fail on every frame, by construction
rather than by defect.

The gate constant must therefore be overridden per pack from `style.json`
(`palette.ground`, `#F2EDE4` here) through the same generated-style mechanism as
`templates/lib/style.ts` — the QA script must read the pack's style file or
accept a `--ground` argument. Until that lands, `dan-koe` **cannot pass the
shared bbox gate**; a dark-background workaround is not acceptable, because
inverting the page destroys the style. Track this as an open dependency, not as
a per-episode fix.

## Composition

- **One quiet line per beat**, lowercase, ending on a full stop. Two lines in a
  frame is a paragraph.
- **One accent drop per beat.** It appears in one place and stays; the story
  moves, not the colour.
- **Silhouette test:** the 8 px ink rig reads on every wash; nothing crosses the
  caption rule.
- **Empty page is content.** <= 45 % of the frame covered in marks; the space is
  the calm.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340, stage 340–1120, ground
1120–1500, captions 1180–1420. Nothing critical below y 1500; every pixel value
scales with `height / 1920`.
