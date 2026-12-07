---
name: breakdown
description: Dark diagnostic shorts — a near-black plate, a lean paper figure and numbered red callouts that annotate one failure per beat, at 1080x1920 @ 30 fps. Use when the user says "breakdown", "post-mortem", "teardown", "what went wrong", "annotated breakdown", or asks for a forensic look at one event with callout boxes.
---

# breakdown

A post-mortem, drawn. The frame is a near-black plate with a thin horizon, a
lean paper figure, and numbered accent callouts that point at the precise part
that failed. Same side-scroller engine and manifest as `stickman-2d`; only
`style.json` changes.

**Look contract**
- **Near-black plate.** Ground `#0A0A0A`, paper `#EDEDED`, one red accent
  `#E63946` used only as a marker. No red fill, no red band, no second hue.
- **Tight bands.** Multipliers 0.08 / 0.30 / 0.55 / 1.00 with deliberately
  small value steps, so the world barely drifts: the picture is a still plate
  with an inspector in it.
- **Lean figure.** Head radius 0.06 of figure height, 5 px paper limbs, narrow
  shoulders (0.09 h). The **callout boxes carry the frame**; the figure must
  never out-weigh them.

**Not this pack.** `stickman-2d` is warm ink-on-paper with a 6 px rig and full
parallax; `kurzgesagt` is a warm dark field with thick bands and pill labels;
`dan-koe` is dark ink on off-white with no annotation at all. Choose this pack
when the beat is **a diagnosis** — what broke, where, and in what order.

**Routing**
- "breakdown", "post-mortem", "teardown", "what went wrong", annotated parts →
  here.
- "science explainer", pill labels, big colour field → `../kurzgesagt/SKILL.md`.
- "stickman 2D puro", side-scroller story → `../stickman-2d/SKILL.md`.
- hand-drawn, ink-wash, quiet story → `../dan-koe/SKILL.md`.

**Manifest contract** — identical to `stickman-2d`
(`extra/<name>/shotManifest.json`, `beats` with `kind|shot|action|dir|subject|bg|prop`,
`decisions: []`), plus this pack's `style.json`. Read
`../stickman-2d/SKILL.md` § Manifest contract; nothing is redefined here.

**Style contract (`style.json`)** — palette (ground, paper, accent, far, mid,
ink), `bands` (`sky|far|mid|ground`; `mult` = scroll speed × camera, `value` =
lift toward paper, ground always 1.0 / 0.0), `figure` (fractions of figure
height, feet at y), and `props` — here a short list because the look is about
annotation, not scenery: `none`, `label`, `light`, `bench`, `bottle`, `gate`,
`machine`. This pack is `style.json` + documentation; the renderer is the
canonical engine at `../stickman-2d/templates/`, loaded by
`src/engine/composition/` with this pack's `style.json`.

**Pipeline** — same as `stickman-2d` (script → voice+manifest → templates →
typecheck → stills → mix → render → mux → gate → deliver), same flags
(`--gl=angle-egl`, `TEMP`/`TMP`/`REMOTION_TMP` at `work/remotion-tmp`). Line
grammar: `../stickman-2d/references/NARRATION.md`.

**Gotchas**
- **One callout per beat, numbered in top-to-bottom order.** Renumbering across
  a cut turns the annotation into decoration.
- **Red is a stroke, not a fill.** Leader line, bracket, number — nothing else.
  A red object in the frame is a palette failure.
- **The plates are dark; do not brighten them to "show detail".** If a part
  disappears, move it into a callout box; never lift the band value.
- **Leader lines land once.** They draw inside the beat and then hold; a leader
  that keeps travelling reads as a glitch.
- **Every label is a fact or one dry joke**, never a slogan.
- Everything else (deterministic per-frame draw, `useLayoutEffect`, font gate,
  caption chunks authored not split) is inherited: `../stickman-2d/SKILL.md`.

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`.
Demo skeleton: `demo/script.json`.
