---
name: map-route
description: Cartographic shorts — a flat map plate, an accent route that draws itself from start to destination, a pin that drops with a bounce and an ETA card that counts down, at 1080x1920 @ 30 fps. Use when the user says "map route", "animated map", "from A to B", "commute" or "ETA reel".
---

# map-route

A **flat map plate** that pans under a drawing route. The rig is a small
walker on the route; the destination pin drops once, bounces once, and an ETA
card counts down over it. Replicates the source project's `map-route` skill
(white city, coloured route, red pin, ETA card, destination card) as a 2D
cartographic plate — the source's 3D city and its camera ride are replaced by
the four band scroll; the *graphics* travel intact.

**Look contract**
- **A map, not a scene.** Pale paper street grid with parks and a river drawn
  flat; band multipliers 0.04 / 0.15 / 0.40 / 1.00 keep the plate almost still
  so streets stay readable while the ground slides.
- **One orange route.** `#FF6B35` is the route, the moving dot and the ETA
  icon; the pin is the only other warm mark. Nothing else is coloured.
- **Type does the geography.** Five place labels maximum, destination card,
  ETA card — all ink on a paper plate, never on top of each other.

**Not this pack.** `stickman-2d` is a street-level story; `stickman-2d3d` puts
the camera in a 3D city (the source of this look, on a stack the T480 does not
want for every short); `graph` is data, not place.

**Routing**
- "map", "route", "A to B", "journey", "ETA", "how far" → here.
- "stickman 2D puro", side-scroller story → `../stickman-2d/SKILL.md`.
- "graph", "chart", "count-up" → `../graph/SKILL.md`.

**Manifest contract** — same grammar as `stickman-2d` (`kind|shot|action|dir|
subject|bg|prop`, `decisions: []`), plus `style.json` in this pack. The trip
facts (destination, minutes, distance, place labels) are authored in
`work/<name>/MAP.md`, per the source spec, and read by the composed source.
`bg` chooses the plate family: `street` = city grid, `rooftop` = built-up ridge,
`void` = blank paper with the route only.

**Pipeline** — same as `stickman-2d`. This pack is `style.json` + documentation;
the renderer is the canonical engine at `stickman-2d/templates/`, loaded by
`src/engine/composition/` with this pack's `style.json`. The camera's final
pull-back and the label spots are tuned constants — move them in the composition
when the route moves. Still/render flags unchanged (`--gl=angle-egl`).

**Gotchas**
- **Route corners are orthogonal.** Up/right/up/right, every corner on a street
  line; a diagonal or a corner in a block is a visual bug, not a shortcut.
- **The pin drops once.** Re-drop on every beat reads as a malfunction; hold it
  after the bounce.
- **The ETA card must not sit on a street label.** Check the last frame first
  (`--snap`), like the source does.
- **Route length is real but the timing is not.** Count down by beat, land on
  "arrived" at the endcard — never leave a card mid-count on the last frame.
- **Keep it calm.** One route, one pin, no arrows, no alternative paths.
- Inherited: deterministic per-frame draw, `useLayoutEffect`, font gate,
  authored caption chunks (`../stickman-2d/SKILL.md`).

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`.
