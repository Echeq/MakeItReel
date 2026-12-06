# LOOK — palette, type, layout, motion

Flat print language: paper ground, heavy black outlines, one accent that
means "the choice". Everything is drawn, nothing is a photo, nothing is a
gradient mesh.

## Palette

| Token | Hex | Use |
|---|---|---|
| ground | `#0E0E10` | full-frame background, door plate negative space |
| paper | `#F4F1EA` | doors, HUD panels, captions, cursor |
| accent | `#FF4D2E` | winner fill, tally tick, outcome slam, interrupt flash |
| secondary | `#1D6BFF` | loser desaturation target, halftone shadow, drain ring |

Rules:

- Exactly one accent event per phase. A frame with two accent fills has no
  focal point.
- Loser plates desaturate toward secondary, never toward grey; the style
  stays two-colour even in defeat.
- No gradient fills. Flat values only; depth comes from outline weight and
  halftone density.

## Type

- Typeface: **Archivo Black**, single weight, everywhere.
- File: `extra/static/fonts/ArchivoBlack-Regular.ttf` (already in the repo).
  With the Remotion publicDir at `extra/static`, load it as
  `staticFile('fonts/ArchivoBlack-Regular.ttf')` and gate the render on
  `document.fonts.load('100px "Archivo Black"')`.
- Captions, door labels, outcome words and HUD all use it. No second
  typeface, no italics, no faux bold.
- Door labels and outcome words are uppercase. Captions keep sentence case.

## Outline and surface

- **4 px black outlines on every moving shape** (`#0E0E10`), including the
  cursor, the ring, the tally and the slamming outcome word. Static paper
  fields (door plate interiors) may use a 2 px rule; anything that moves gets
  4 px.
- Outlines are drawn as strokes on the path, not as `shadowBlur`, not as
  duplicated offset fills.
- Halftone dot field sits on the door plate and the end card: one
  **240x240 cachable tile**, built once into an offscreen canvas and drawn
  with `createPattern` + `drawImage`. Never plot the dots per frame (a full
  1080x1920 field is ~32k dots per frame).
- The tile's dot pitch and radius are constants in the tile module; the tile
  is seeded, so its pattern is identical on every render and in every
  parallel frame process.

## Layout bands (Instagram safe area)

Excluded: top 220 px and bottom 420 px of the 1920 px frame. Content lives in
y 220-1500.

| Band | y range | Height | Contents |
|---|---|---|---|
| HUD | 260-340 | 80 | tally, decision index, ring |
| Doors | 480-1140 | 660 | two plates, cursor, outcome word |
| Captions | 1180-1420 | 240 | spoken chunk, one line |

- Nothing critical outside 220-1500; the hook and end card obey the same
  bands.
- Captions never enter the doors band and never overlap the HUD rectangle.
  `scripts/qa.py` checks the rectangle intersection is empty.
- The outcome word lives inside the doors band, over the loser plate, at the
  plate's own scale punch.

## Motion grammar

| Move | Duration | Rule |
|---|---|---|
| Snap transition | 2 frames | doors, captions, tally digits: hard cut, no crossfade |
| Ease ceiling | 160 ms (5 frames) | no ease may run longer than this; anything slower reads as a dissolve |
| Scale punch | 6 frames | 1.0 -> 1.06 -> 1.0, used on outcome words and tally ticks |
| Loser settle | E | 0.90 scale + 0.30 alpha, desaturated toward secondary |
| Commit invert | 2 frames | full palette swap at D, accent becomes ground |
| Drain ring | 1.2 s | 100 -> 15%, linear, frozen for all of C |
| Cursor drift | B | small, seeded, reversible; must not read as a commitment before D |
| Cursor jitter | C | seeded from the decision PRNG, frozen ring, no drift |
| Tally tick | 1 frame + punch | counter changes exactly once, at the first frame of E |

Position and scale are always a pure function of the frame number. Easing
functions are evaluated on local frame time, never on elapsed wall time
(`references/DETERMINISTIC_CANVAS.md`).

## Readability

- **Caption chunk: <= 14 characters and <= 2 words.** Author the chunks in
  the manifest; never split a caption at render time.
- **Minimum 2 frames on screen** per chunk. A chunk that would live one frame
  is merged into its neighbour.
- Caption fill is paper on ground with a 4 px black outline; the outline is
  what survives a light background and compression.
- Outcome word: one line, <= 14 characters, at least 44 px tall at the plate
  scale so it reads at phone size.
- Door labels: one line, uppercased, centred in the plate, inside the 4 px
  outline with margin.
- Contrast floor: paper on ground and accent on ground are the only
  foreground pairs; secondary is never used for text.

## Forbidden look moves

- Gradients, drop shadows, glows, `shadowBlur`, CSS `filter` on the canvas.
- Photos, texture images other than the generated halftone tile, emoji.
- A third typeface or any faux styling.
- Percentages, crowd figures, "X% chose" labels, arrows or tap affordances.

## Open item

- **Loser alpha** — this file says 0.30 alpha; `references/PACING.md` phase E
  says 50% opacity. Settle one value (or define 50% at E start settling to
  0.30 in F) in `shotManifest.json` before the first still pass, so the still
  and the video cannot disagree.
