---
name: kurzgesagt
description: Warm flat-vector science explainer shorts — a dark navy field cut into thick value bands, a round-headed diagram figure, bright accent pill labels and one true fact per beat, at 1080x1920 @ 30 fps. Use when the user says "kurzgesagt", "science explainer", "why is the sky blue", "how does X work", or asks for a friendly illustrated explainer.
---

# kurzgesagt

A friendly diagram that moves. Where `stickman-2d` is thin ink on paper, this
pack is a **poster**: a warm dark field cut into thick bands, a heavy round-headed
figure in front of it, and short pill labels that name the idea. Same engine and
manifest; only `style.json` changes.

**Look contract**
- **Warm dark field.** Ground `#1B1B2F`, paper `#FFF3E0`, one amber accent
  `#FF9F1C`. The rig is cream on a dark band; ink only draws inside cream fills.
- **Thick bands.** Multipliers 0.12 / 0.40 / 0.70 / 1.00 with a >= 0.10 value
  step each, so every band is its own slab and the field drifts with weight.
  Depth is value and speed — never perspective.
- **Heavy diagram figure.** Head radius 0.085 of figure height, 13 px cream
  limbs, wide shoulders (0.18 h): a friendly diagram character, not a line drawing.

**Not this pack.** `stickman-2d` is thin ink on warm paper at full-speed
parallax; `breakdown` is a near-black diagnostic teardown carried by callouts;
`dan-koe` inverts to dark ink on off-white. Choose this pack when the beat is
**an explanation** — a cause, a mechanism, a number that surprises.

**Routing**
- "science explainer", "why is ...", "how does ...", friendly diagram → here.
- "stickman 2D puro", side-scroller story → `../stickman-2d/SKILL.md`.
- teardown, post-mortem, annotated parts → `../breakdown/SKILL.md`.
- hand-drawn, ink-wash, quiet story → `../dan-koe/SKILL.md`.

**Manifest contract** — identical to `stickman-2d`
(`extra/<name>/shotManifest.json`, `beats` with `kind|shot|action|dir|subject|bg|prop`,
`decisions: []`), plus this pack's `style.json`. Read
`../stickman-2d/SKILL.md` § Manifest contract; nothing is redefined here.

**Style contract (`style.json`)** — the only file that changes at render:
`palette` (ground, paper, accent, far, mid, ink); `bands` (four, back to front,
`sky|far|mid|ground`; `mult` = scroll speed × camera, `value` = lift toward
paper, ground always 1.0 / 0.0); `figure` (fractions of figure height, feet at
y — `neck` is the base of the head, `shoulder`/`pelvis` are joint heights,
limbs are segment lengths); `props` (shapes the renderer may draw, `none`
first). This pack is `style.json` + documentation; the renderer is the canonical engine
at `../stickman-2d/templates/`, loaded by `src/engine/composition/` with this
pack's `style.json`.

**Pipeline** — same as `stickman-2d` (script → voice+manifest → templates →
typecheck → stills → mix → render → mux → gate → deliver), same flags:
`--gl=angle-egl` everywhere, `TEMP`/`TMP`/`REMOTION_TMP` at `work/remotion-tmp`.
Line grammar: `../stickman-2d/references/NARRATION.md`.

**Gotchas**
- **The look borrows authority, so every number must be true.** A wrong fact is
  the one unforgivable error; cut the beat instead of hedging it.
- **One accent event per beat, and it moves.** A pill that sits still a whole
  beat reads as a palette bug.
- **Ink on a dark band is invisible.** The rig draws cream with a cream keyline;
  `ink` is only for type on accent/paper fills and detail inside cream.
- **Bands are not a gradient.** If neighbours blur, raise the value step; never
  add a gradient fill.
- **Props come from `props[]` only** (`light`, `label`, `machine`, `fountain`).
- Everything else (deterministic per-frame draw, `useLayoutEffect`, font gate,
  caption chunks authored not split) is inherited: `../stickman-2d/SKILL.md`.

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`.
Demo skeleton: `demo/script.json`.
