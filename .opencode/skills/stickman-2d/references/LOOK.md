# LOOK — the shot renderer

The look is the external stick-figure engine this pack is modelled on: a bright
saturated cartoon world, flat shapes with ink outlines, one stick figure with a
big white head, hands on real props, and constant camera motion. Not a side
scroller, not a flat print poster.

## The frame

| Area | Pixel range | What lives there |
|---|---|---|
| app safe top | y 0–220 | covered by Instagram; nothing important |
| stage | y 220–1250 | sets, props, the figure's head and hands |
| caption band | y 1250–1420 | 1–2 word captions, drawn by the compositor at y 1345 |
| floor | y 1200–1920 | ground planes, the bottom of the set |
| horizontal safe | x 100–980 | faces and key props |

Nothing is drawn with CSS outside the canvas: the frame is one 1080x1920 canvas.

## Palette

| Token | Hex | Use |
|---|---|---|
| ink | `#221c22` | every outline, every rig limb |
| head | `#f6f2ea` | the big white head, paper, sheets |
| head shade | `#dcd5ca` | the head's cel-shadow crescent |
| cream | `#f8eedb` → `#e7d2ac` | warm interior walls |
| wood | `#cb8f52` → `#a4682f` | floors, benches, crates |
| night | `#2e3a60` → `#181e34` | night walls, exteriors |
| accent | `#d8312b` | one hot colour: the bandana, a door, a jacket |
| support | `#2f9ec4` `#f2b52a` `#3fa35b` `#7a4bc4` | props, bottles, posters |

Rules: flat fills only (gradients allowed for skies and floors), ink outlines on
every shape, one accent colour per shot, no textures, no photos, no emoji.

## The rig

Drawn by `drawStick` in a unit space where the feet are y 0 and the head centre
is y −0.765, then scaled by `s` (figure ≈ 0.96 · s tall).

- head radius 0.19 · s, big white circle with an ink ring;
- torso a rounded bean, striped (two-tone) by default;
- limbs are three-point polylines with round caps, ink colour;
- a contact shadow under the feet;
- hats: `bandana` (the house look), `sailor`, `captain`;
- faces: eyes `normal` `happy` `squint` `wide` `smug` `half` `x` `spiral`,
  mouths `smile` `flat` `frown` `smirk` `o` `grin` `teeth`, plus brows and a
  `look` offset. The mouth carries the acting: `o` for singing, `grin` for the
  peak, `frown` + `squint` for the silence.

## Camera

A camera is `{x, y, z, r}`; `applyCam(ctx, cam, depth)` re-applies it with the
parallax amount for that layer (0.15 for sky, 0.3–0.5 for sets, 1 for the rig).
The house move is a slow push-in with handheld drift:

```js
const cam = { x: 540 + handheld(t, 3)[0], y: 980, z: 1.02 + 0.04 * lt };
```

- **Push in** on emotion and on the first note; **crane up** on a reveal;
  **still** on the silence.
- A close-up is a bigger `z` and a larger `s`, not a separate rig — but keep the
  head inside y 220.
- Depth is a parallax transform, never a perspective projection.

## Sets

Every shot draws its own set from primitives (`wall`, `floor`, `frame`,
`nightWindow`, `poster`, `cone`, `crowd`, plus whatever the line needs). Rules:

- the set fills the frame edge to edge (a full-bleed illustration, not a card);
- three values per set: a light plane, a mid prop, an ink line;
- one light source implied: a lamp cone, a window glow, a floodlight beam;
- props are flat, ink-outlined and drawn in code — a door, a fountain, a bus
  window, a gate, a bench, a bottle, a microphone.

## Transitions and grade

- **Whip** (`tr: "whip"`): 0.2 s of horizontal motion blur, nine shifted copies,
  used between travelling shots.
- **Cut**: a hard cut, used inside a close pair.
- **Grade**: radial vignette (`rgba(10,5,20,.32)` at the corners) + animated
  grain at 7 % overlay. Applied by the compositor, never per set.

## Captions

Poppins Bold 70 px, white with a 13 px near-black outline and a soft shadow,
lowercase, no punctuation, 1–2 words, a 0.82→1 scale pop over 0.1 s. Digits and
`%` survive. They sit at (540, 1345) and are never covered by art.

## Forbidden

Perspective grids, vanishing points, 3D rotation of the rig, camera zoom blur
outside the whip, photos or textures, on-screen statistics, a caption over a
face, and a shot whose only action is "the figure walks".
