---
name: dan-koe
description: Hand-drawn ink-wash shorts — a warm off-white page, dark 8 px ink strokes with one seeded wobble, soft wash bands and one earthy accent, at 1080x1920 @ 30 fps. Use when the user says "dan-koe", "ink wash", "hand drawn", "soft line art", "quiet story", or asks for a light page with dark hand-drawn lines.
---

# dan-koe

Ink on a warm page, drawn slowly. The field is off-white, the lines are dark and
slightly imperfect, the bands are soft washes instead of slabs, and one earthy
accent carries the only warmth in the frame. Same side-scroller engine and
manifest as `stickman-2d`; only `style.json` changes.

**Look contract**
- **Inverted palette, deliberately.** Ground `#F2EDE4` is the *light page*;
  paper `#2B2B2B` is the *dark ink*. A light background with dark lines is the
  whole identity — see `references/LOOK.md`.
- **Soft bands.** Multipliers 0.10 / 0.38 / 0.62 / 1.00 with the value ladder
  running **upward** (0 at the sky, 0.24 at the contact band): the field gets
  denser toward the ground, like a wash collecting at the bottom of the page.
- **Hand-drawn figure.** Head radius 0.07 of figure height, 8 px ink limbs,
  round caps, one seeded ±1 px wobble per stroke. Never pure black, never a
  clean vector edge.

**Not this pack.** `stickman-2d` is the same engine but a dark page with thin
6 px lines and full-bleed parallax; `minimalistic-graphics` is near-monochrome
hairline and huge negative space; `kurzgesagt` is a warm dark field with pill
labels; `breakdown` is a near-black diagnostic plate with red callouts. Choose
this pack when the beat is **a small story told quietly**, drawn rather than
plotted.

**Routing**
- "dan-koe", "ink wash", "hand drawn", "soft line art", quiet story → here.
- "stickman 2D puro", side-scroller story → `../stickman-2d/SKILL.md`.
- "science explainer", pill labels → `../kurzgesagt/SKILL.md`.
- post-mortem, callouts, teardown → `../breakdown/SKILL.md`.

**Manifest contract** — identical to `stickman-2d`
(`extra/<name>/shotManifest.json`, `beats` with `kind|shot|action|dir|subject|bg|prop`,
`decisions: []`), plus this pack's `style.json`. Read
`../stickman-2d/SKILL.md` § Manifest contract; nothing is redefined here.

**Style contract (`style.json`)** — palette (ground, paper, accent, far, mid,
ink — with ground light and paper dark), `bands` (`sky|far|mid|ground`; `mult` =
scroll speed × camera, `value` = lift toward paper, ground always 1.0), `figure`
(fractions of figure height, feet at y), and `props` — a short vocabulary:
`none`, `bottle`, `bench`, `door`, `gate`, `light`.
This pack is `style.json` + documentation; the renderer is the canonical engine
at `../stickman-2d/templates/`, loaded by `src/engine/composition/` with this
pack's `style.json`.

**Pipeline** — same as `stickman-2d` (script → voice+manifest → templates →
typecheck → stills → mix → render → mux → gate → deliver), same flags
(`--gl=angle-egl`, `TEMP`/`TMP`/`REMOTION_TMP` at `work/remotion-tmp`). Line
grammar: `../stickman-2d/references/NARRATION.md`.

**Gotchas**
- **The bbox gate does not know this page is light.** The shared QA mask is
  built from a hard-coded dark ground; without the per-pack override this pack
  fails by construction. Read the risk block in `references/LOOK.md` first.
- **The wobble is seeded, once per stroke.** `mulberry32(seed + strokeIndex)`,
  sampled per vertex — never per frame, never `Math.random`, or the ink boils.
- **Ink on ink is invisible.** Wash bands are pale by definition; a dark mass in
  the far band erases the rig's leg. Keep far/mid within 0.10–0.18 of the page.
- **One accent drop per beat.** A red pencil underline, one rain drop, one ring;
  two warm marks turn a page into a poster.
- **Lowercase, one line, one full stop.** No capitals for emphasis, no exclamation
  marks, no bold.
- Everything else (deterministic per-frame draw, `useLayoutEffect`, font gate,
  caption chunks authored not split) is inherited: `../stickman-2d/SKILL.md`.

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`.
Demo skeleton: `demo/script.json`.
