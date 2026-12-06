# LOOK — graph

A data page, not a scene: pale plate, at most three hairline gridlines, one
green curve drawing itself left to right under a number that counts to its tip.
Same four-band engine as `stickman-2d`; the bands are flattened so the plot owns
all the contrast.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#0B0F14` | ink: axis, labels, rig, contact line |
| paper | `#E8F1F8` | plot plate, caption type, cut-out fills |
| accent | `#35D07F` | the curve, the tip dot, the number underline |
| far | `#101820` | B1 plate tone — barely off the field |
| mid | `#0E141B` | B2 plate tone — one step darker |
| ink | `#0B0F14` | stroke token |

Exactly two hues (ink + one green). A falling curve is still the same green: no
red "down" variant, no area fill, no gradient under the line, no shadow.

## Band treatment

`value` = lift toward paper (0 = full ink, 0.18 = almost paper).

| Band | mult | value | Content |
|---|---|---|---|
| sky | 0.10 | 0.18 | flat field, nothing drawn |
| far | 0.35 | 0.12 | 1 px horizon + one flat block row |
| mid | 0.60 | 0.06 | 3 px frame shapes, no fills |
| ground | 1.00 | 0.0 | 6 px baseline, tick marks under the plot |

Bands read as paper layers, not scenery: one silhouette row per band per tile.

## Plot area and axis

- **Bounds:** x 90 → 990, y 420 → 1100 (design px). Nothing of the plot enters
  y 220–420 (HUD zone) or y 1100–1500 (caption zone).
- **Axis:** one 3 px ink baseline, full plot width. No Y spine without a unit
  label; never a boxed frame.
- **Gridlines:** 0–3 horizontal hairlines (1 px, 12 % ink), including the top
  line the highest value touches. No vertical grid, no dashed grid.
- **Curve:** 8 px monotone cubic, round caps and joins, revealed by arc length;
  tip position is a pure function of beat-local progress.
- **Tip:** 12 px filled accent dot, no ring, no pulse.
- **Number:** 200 px tabular ink, top-left inside the plot, counting with the
  tip and landing on the final value on the line's last drawn frame.
- **Labels:** X max 12 (32 px, every other when crowded), Y max 3.

## Type and line weight

Archivo Black. Label = 56 px plain noun ("Followers", "Monthly sales"), never a
slogan, never a callout or a "83x growth" chip. Caption 84 px paper on ink slab.
All weights × `height / 1920`: curve 8 px, baseline/contact 6 px, rig limbs 4 px
(thin figure), gridline 1 px, joint dots r = 6 px.

## Composition

- **One plot, one number, one label.** A second curve is a different pack.
- The rig stands in the right margin (x 940–1020) at `wide`/`medium`; a `close`
  beat is head-and-shoulders with the plot cropped off frame.
- The rig never overlaps the curve — margin, or a cut on the beat edge.
- Endcard holds the finished curve and the final number; no new element.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340 (label + act counter, plot count
starts at 420 so it never crowds it). Stage 340–1120. Ground 1120–1500.
Captions 1180–1420.
