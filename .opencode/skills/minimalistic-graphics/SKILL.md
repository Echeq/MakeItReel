---
name: minimalistic-graphics
description: Near-monochrome minimal line-art shorts — huge value separation, one accent, hairline geometry, calm four-band parallax at 1080x1920 @ 30 fps. Use when the user says "minimalistic graphics", "minimal line art", "black and white motion graphics", "quiet progress reel", or asks for the cheapest flat look for a calm idea.
---

# minimalistic-graphics

The cheapest honest look in the repo: a paper field, ink lines, one accent and
a lot of empty page. Same side-scroller engine as `stickman-2d`; the palette is
pushed to near-monochrome and the parallax is slowed so the frame reads as a
printed sheet rather than a street. Replicates the source project's
`minimalistic-graphics` skill (hairline steps, one climbing dot, one quiet
lowercase line), re-hosted on the shared manifest-driven canvas engine.

**Look contract**
- **Near-monochrome.** Two tones — ink `#101014` and paper `#F7F7F5` — with the
  far and mid bands as value steps between them. Exactly **one** accent
  (`#2F6BFF`) event per beat, and none at all on still beats.
- **Hairline geometry.** One weight per element class: 6 px rig and contact
  line, 3 px props, 4 px slabs. No fills except paper-cut shapes; no gradient.
- **Calm parallax.** Band multipliers 0.06 / 0.20 / 0.45 / 1.00 — the world
  drifts. Depth is value and speed only, never perspective.

**Not this pack.** `stickman-2d` is the same engine with a warm paper tone, a
vermilion accent and full-speed parallax for story shorts; `stickman-2d3d` puts
the figure inside a three.js world. Choose this pack when the beat is a quiet
idea (progress, patience, one small habit), not an event.

**Routing**
- "minimalistic", "minimal graphics", "line art", "one accent", "quiet" → here.
- "stickman 2D puro", side-scroller story, rooftop chase → `../stickman-2d/SKILL.md`.
- "2D+3D", figures inside a 3D scene → `../stickman-2d3d/SKILL.md`.

**Manifest contract** — the same grammar as `stickman-2d` (`extra/<name>/shotManifest.json`,
`beats` with `kind|shot|action|dir|subject|bg|prop`, `decisions: []`), plus
`style.json` in this pack directory. Read `../stickman-2d/SKILL.md` § Manifest
contract; nothing is redefined here. `style.json` is the only file that changes
at render time.

**Pipeline** — same as `stickman-2d` (script → voice+manifest → typecheck →
stills → mix → render → mux → gate → deliver). This pack is `style.json` +
documentation; the renderer is the canonical engine at `stickman-2d/templates/`,
loaded by `src/engine/composition/` with this pack's `style.json`. Still loop and
render flags are identical (`--gl=angle-egl`, `TEMP`/`TMP`/`REMOTION_TMP` at
`work/remotion-tmp`).

**Gotchas**
- **One accent per beat, and it must move.** A blue that sits still for a full
  beat reads as a palette error; move it, then take it away.
- **Thin lines die on a light far band.** Keep every stroke >= 5 px on screen;
  underlay cream-on-cream contacts with 2 px of ink, never a glow.
- **Silence is content.** Empty paper is the style — do not fill it with props
  to "balance" the frame. One prop per shot maximum.
- **Value separation is the depth cue.** Flatten sky into far (same value step)
  and the drift disappears — the shot looks frozen even while it scrolls.
- Everything else (deterministic per-frame draw, `useLayoutEffect`, font gate,
  caption chunks authored not split) is inherited: `../stickman-2d/SKILL.md`.

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`.
