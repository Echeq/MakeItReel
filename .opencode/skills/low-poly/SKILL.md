---
name: low-poly
description: Faceted low-poly-looking shorts — flat-filled polygons, one fixed light and three quantised tones over the four-band scroll, at 1080x1920 @ 30 fps. Use when the user says "low-poly", "low poly shorts", "faceted", "flat-shaded polygons" or asks for a chunky retro-3D look drawn flat.
---

# low-poly

status: implemented — canvas 2D facet renderer (canonical `stickman-2d/templates/lib/facets.ts`)

A faceted world drawn flat. Every surface is a polygon filled with one tone, and
one fixed light direction decides which of three tones it gets. Depth is value,
face angle and scroll speed — never perspective. Mirrors the source project's
`low-poly` skill (a small dog on a snowy platform, a train that hides him, a
pixel sign, a yellow caption) as a **canvas-2D polygon plate**: no WebGL, no
three.js, no Playwright.

**Honesty.** The polygon layer lives in the canonical engine at
`stickman-2d/templates/lib/facets.ts`
(`renderer: "facets"`); this pack renders and `videos/bottle-pe-low.mp4` passes
the 13-check gate. A line rig on a warm palette is not low-poly; do not ship it
as one.

**Look contract**
- **Faceted, not smooth.** 5–9 sided caps, 4-sided limb prisms, 3–5 sided rocks
  and slabs. One face = one flat fill. A gradient inside a face is a bug.
- **One light.** Fixed upper-left, 35° above the horizon. Each material resolves
  to exactly three tones — lit, flat, shadow (mixes 0.35 / 0.12 / 0.0 toward
  paper). No fourth step, no ambient bounce, no rim.
- **Stocky figure.** `headRadius 0.09`, `upperLeg 0.25` in `style.json`: a carved
  object with weight, not a thin narrator.
- **Dusk is a ramp.** The far band is one value step from the sky; the accent
  only appears on faces turned toward the low sun.

**Not this pack.** `stickman-2d` is a line figure on paper; `stickman-2d3d` is a
true three.js world with a moving camera; `minecraft` is axial voxels, not
facets. This pack is one orthographic side view of flat polygons.

**Routing**
- "low-poly", "low poly shorts", "faceted", "flat-shaded", "retro 3D look" → here.
- "Minecraft", "voxel", "blocky", "build it block by block" → `../minecraft/SKILL.md`.
- a real 3D camera, figures inside a modelled world → `../stickman-2d3d/SKILL.md`.

**Style contract (`style.json`)** — the only file that changes at render:
palette (`ground` page, `paper` light, `accent` low-sun faces, `far`/`mid` band
tones, `ink` edge), bands 0.08 / 0.30 / 0.65 / 1.00, the stocky figure block, and
a trimmed prop list (`none|gate|bench|light|door`) because a faceted world has
few props. This pack is `style.json` + documentation; the renderer is the
canonical engine at `stickman-2d/templates/`, loaded by
`src/engine/composition/` with this `style.json`.

**Manifest contract** — identical to `stickman-2d`
(`extra/<name>/shotManifest.json`, `beats` with `kind|shot|action|dir|subject|bg|prop`,
`decisions: []`). Read `../stickman-2d/SKILL.md` § Manifest contract; nothing is
redefined here.

**Pipeline** — same as `stickman-2d` (script → voice+manifest → templates →
typecheck → stills → mix → render → mux → gate → deliver), with one blocked step:
**templates cannot be copied until the facet layer exists.** Script, voice,
manifest, audio and QA work today; the visual steps wait.

**Gotchas**
- **Facet budget 40–90 polygons on screen.** Past that it reads as a 3D render,
  and the per-frame fill cost stops being cheap on the T480.
- **Quantise tones in one place.** Per-shape mixing drifts and the plate reads as
  two lights; the light vector lives in one constant.
- **Overlap shared edges by 0.5 px.** Adjacent faces of one solid must not show a
  paper hairline through the seam.
- **No dithering, no pixelation, no vertex wobble.** Those are PS1 shader effects
  in the source, out of scope for a deterministic canvas, and they break the
  frame-hash QA.
- **The figure is filled, not stroked.** A 3 px ink keyline only where the rig
  crosses a lit band; a full outline collapses it back into stickman.

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`,
demo beats: `demo/script.json`.
