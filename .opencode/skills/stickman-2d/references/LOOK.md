# LOOK — palette, parallax bands, rig, layout

Flat print language: paper field, ink lines, one accent. Fixed side view, one
orthographic plane; depth is a **scroll-speed + value + scale** illusion inside
that plane. Nothing is a photo, nothing is a gradient mesh, no perspective.

## Palette

| Token | Hex | Use |
|---|---|---|
| ground | `#0E0E10` | ink: rig, outlines, contact line, caption slab, HUD type |
| paper | `#F4F1EA` | sky field, caption type, endcard field, cut-out fills |
| accent | `#FF4D2E` | ONE event per shot: hit spark, action underline, endcard rule |
| haze | `#DAD5C9` | B1 far silhouettes — muted toward paper |
| stone | `#B4ADA1` | B2 mid props — muted, one step darker |

Rules: exactly one accent event per beat; no gradient fills, no `shadowBlur`,
no glows, no third hue; cast `color` tints fills (head/torso) only, never the
ink line.

## The four parallax bands (back → front)

| Band | Content | Scroll × camera | Value target | Line |
|---|---|---|---|---|
| B0 sky/void | flat field; optional accent disc or one cloud cut-out | 0.10 | paper `#F4F1EA`, L 0.94 | none |
| B1 far silhouettes | rooftops, hills, distant window rows | 0.35 | haze `#DAD5C9`, L 0.84 | none (silhouette only) |
| B2 mid props | poles, fence, crates, door frames, tree trunks | 0.60 | stone `#B4ADA1`, L 0.68 | 3 px ground |
| B3 ground | contact line at y 1120, full-ink detail marks | 1.00 | ink on paper, L 0.06 | 6 px ground |

`bandOffset = -(cameraX * multiplier) % tileWidth`, back to front, opaque.
The sky band still scrolls at 0.10 (parallax family rule) — never a locked
backdrop. Depth MUST come from these three cues only; a vanishing point, a
foreshortened prop or a scale change on the rig is a failure.

## Line weight (all values × `height / 1920`)

| Stroke | At 1080x1920 |
|---|---|
| rig limbs, spine | 6 px, round caps and joins |
| ground contact line, ground detail | 6 px |
| B2 prop outline | 3 px |
| caption slab outline | 4 px |
| joint dots (wrist, ankle) | r = 8 px |

One weight per element class; no variable-width "brush" strokes.

## Rig geometry (design height 624 px)

Soles y 1120, hip y 880, shoulder y 640, head centre y 558, **head r 62**.
Spine shoulder → hip, one stroke. Two arms: shoulder → elbow → wrist, 95 + 95
px, rest hands near y 830. Two legs: hip → knee → ankle, 120 + 120 px. Joint
order is fixed: shoulder → elbow → wrist, hip → knee → ankle, each limb one
continuous polyline.

Draw order: back arm, back leg, spine, front leg, front arm, head, face marks.
Head is a paper-filled circle with a 6 px ground outline; face is two ink
pupils + one brow stroke (and a mouth only on dialogue beats).

**Walking:** rig x is fixed (walks in place); the world moves. Stride cycle 16
frames walk / 10 frames run; contact, down, passing, up poses from
`sin(2π · walkPhase)`. **Front-on:** same rig, shoulders opened ±18 px, legs
±15 px symmetric, scroll frozen at 0; used by dialogue beats only.

## Layout bands

Excluded: top 220 px and bottom 420 px of 1920. Content lives in y 220–1500.

| Band | y range | Contents |
|---|---|---|
| HUD | 260–340 | episode mark, act counter |
| Stage | 340–1120 | rig, B1/B2 props, sky |
| Ground | 1120–1500 | contact line + scrolling detail |
| Captions | 1180–1420 | one spoken chunk, ground slab + paper type |

Captions never touch the HUD band; nothing critical below y 1500.

## Silhouette rules

- The rig must read against **every** band it crosses: ink on paper/haze/stone
  is safe; when an ink limb crosses the B3 ink mass or a dark prop, underlay it
  with a 2 px paper keyline, never a glow.
- Minimum on-screen limb width 5 px; no limb may vanish into B2 stone.
- The figure is never smaller than 1/4 of frame height and never larger than
  the stage band; one figure per frame unless the cast declares a crowd.
- Props belong to a band: a B2 prop never overlaps the rig's face, and a
  B3 prop is always paper-filled with an ink edge.

## Forbidden look moves

Perspective, vanishing points, 3D rotation of the rig, camera zoom, photos,
texture images, emoji, drop shadows, on-screen statistics.
