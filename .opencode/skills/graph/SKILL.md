---
name: graph
description: Data-plot shorts — one line draws itself across four flat parallax bands while one big number counts to its tip and lands on the final value, at 1080x1920 @ 30 fps. Use when the user says "graph", "chart reel", "count-up number", "animated stat" or "0 to 100K".
---

# graph

A frame dominated by **one plot**: a baseline, a smooth line that draws itself
left to right, and a big number that counts up with the line's tip and lands on
the final value. The rig is present but thin — it is a narrator standing at the
edge of the page, not the subject. Replicates the source project's `graph`
skill (values in, count-up out) on the shared manifest-driven canvas engine.

**Look contract**
- **The plot is the accent.** One green line (`#35D07F`) on a pale plate; axis,
  gridlines and type are ink. No second colour anywhere in the frame.
- **Flat data plate.** Bands 0.10 / 0.35 / 0.60 / 1.00 with values held close to
  paper keep the field quiet, so the curve carries all the contrast.
- **Thin figure.** `headRadius 0.065`, `upperArm 0.18` in `style.json`: the rig
  reads at 4 px and never competes with the stroke weight of the plot.

**Not this pack.** `stickman-2d` forbids on-screen statistics — this pack is the
one legal home for them, because the statistic *is* the image.
`stickman-2d3d` is a 3D scene; `map-route` is geography, not data.

**Routing**
- "graph", "chart", "growth", "count-up", "100K subscribers" → here.
- "stickman 2D puro", story, no data → `../stickman-2d/SKILL.md`.
- "route", "from A to B", "commute", "ETA" → `../map-route/SKILL.md`.

**Manifest contract** — same grammar as `stickman-2d` (`kind|shot|action|dir|
subject|bg|prop`, `decisions: []`), plus `style.json` in this pack. The plot's
values are *not* part of the beat grammar: they ride in `work/<name>/GRAPH.md`
(entity ledger, same as `../stickman-2d/references/NARRATION.md` § 0) and are
read by the composed source, not by the manifest. Nothing else is redefined.

**Pipeline** — same as `stickman-2d`. This pack is `style.json` + documentation;
the renderer is the canonical engine at `stickman-2d/templates/`, loaded by
`src/engine/composition/` with this pack's `style.json`. Adapt the composition in
`src/videos/<name>/`, never the engine. Stills and render need `--gl=angle-egl`.

**Gotchas**
- **Never invent data.** Take the real values oldest-first, or say in chat that
  the curve is illustrative and put that in `GRAPH.md`.
- **The counter must land exactly on the last frame of the line.** Conflict
  between the two is the one bug this look always ships if unguarded.
- **No callouts, chips, legends or marketing words.** "83x growth" is a banned
  element, not a style opinion.
- **The plot never enters the HUD or caption band.** Bounds are in
  `references/LOOK.md`; a curve crossing a caption chunk is a QA failure.
- **A figure walking through the plot is a cut, not an overlay** — step the rig
  to the margin on the beat edge.
- Inherited: deterministic per-frame draw, `useLayoutEffect`, font gate,
  authored caption chunks (`../stickman-2d/SKILL.md`).

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`.
