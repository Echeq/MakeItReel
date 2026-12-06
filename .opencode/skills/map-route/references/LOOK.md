# LOOK — map-route

A cartographic plate: pale streets, parks and a river drawn flat, one orange
route that draws itself, one pin that drops, two cards of type. Same four-band
engine as `stickman-2d`; the plate reads almost flat, because a map only
parallaxes as much as a sheet of paper does.

## Palette

| Token | Hex | Role |
|---|---|---|
| ground | `#0D1B2A` | ink: streets, labels, contact line, card type |
| paper | `#E0E1DD` | map plate, blocks, parks, caption type |
| accent | `#FF6B35` | route, moving dot, ETA icon |
| far | `#14263A` | B1 outer blocks, river banks |
| mid | `#1B2A41` | B2 city blocks beside the route |
| ink | `#0D1B2A` | stroke token |

The pin is the second warm mark: red `#C0392B`, a different hue from the orange,
once per shot. Parks are paper with a hairline edge (no green fill); water is
one flat `far` shape (no gradient, no texture mask).

## Band treatment

`value` = lift toward paper (0 = full ink, 0.18 = almost paper).

| Band | mult | value | Content |
|---|---|---|---|
| sky | 0.04 | 0.18 | blank plate; optional one hairline grid line |
| far | 0.15 | 0.12 | river shape + outer block outlines, 2 px |
| mid | 0.40 | 0.06 | street grid, blocks, park outlines, 3 px |
| ground | 1.00 | 0.0 | route, pin, street labels, 6 px contact line |

Max 40 % differential: if the plate starts to read as depth, drop `mid` to 0.30
rather than adding perspective.

## Route, pin, camera

- **Orthogonal only.** Segments run on street lines; every corner is 90° and
  sits on an intersection. A diagonal or a block-crossing corner is a bug.
- **Stroke:** 10 px accent, round joins, butt caps, 2 px paper keyline where the
  route crosses a dark block.
- **Draw-on:** revealed by arc length, monotonic; no dashes, no arrowheads, no
  alternate routes, no traffic marks. The plate pans on the ground band.
- **Moving dot:** 16 px accent disc at the drawn tip, no ring.
- **Pin:** teardrop 28 px wide, ink outline, red fill, dropped once with a
  3-frame squash-and-recover, then still for the rest of the shot.

## Type and line weight

Archivo Black. Destination card 64 px ink on a paper slab with a 4 px ink edge,
max 26 characters. ETA card 48 px, counts down then reads "Arrived", icon in
accent. Place labels 30 px ink, five maximum, never over a route segment or a
card. Weights × `height / 1920`: route 10 px, contact 6 px, rig 6 px, block/park
outline 3 px, river bank 2 px, joint dots r = 8 px.

## Composition

- The plate is ~70 % paper: streets, blocks, one river, the route.
- The route enters at the left edge and exits at the pin — one screen-crossing
  path, never a loop.
- The rig is small at `wide`, larger when the route pauses (`medium`); `insert`
  shows the pin or the ETA card alone at 1.8x.
- Endcard holds the arrived pin and the destination card with the route visible.

## Safe area (1080x1920)

Excluded: y 0–220 and y 1500–1920. HUD 260–340 (act counter; the ETA card may
dock here). Stage 340–1120 (plate, route, pin, destination card). Ground
1120–1500. Captions 1180–1420 — the destination card stays above 1120, never in
the caption band.
