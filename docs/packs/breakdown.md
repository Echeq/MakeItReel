# breakdown

<p align="center">
<img src="https://img.shields.io/badge/status-usable_%C2%B7_conditions-yellow" alt="status: usable, with conditions">
<img src="https://img.shields.io/badge/1080x1920-30_fps-blue" alt="1080x1920 @ 30 fps">
<img src="https://img.shields.io/badge/renderer-three.js-black" alt="renderer: three.js">
</p>

<p align="center"><img src="../images/breakdown/exploded.jpg" width="62%" alt="A phone exploded into five layers on a dark studio, six mono labels with leader lines: cover glass, OLED display, titanium frame, logic board, battery, back glass"></p>

<p align="center"><sub><i><code>breakdown-phone</code>: a phone comes apart into five layers on a near-black studio; every part gets a leader dot and a numbered label in one accent hue. <a href="../images/breakdown/console.jpg">Console demo</a>.</i></sub></p>

## Conditions

The pack draws **generic objects**. It is built for category-level teardowns
(phone, tablet, watch, console), not for brand products:

- the title names the category — "Console", never a trademark;
- no logos, no trade dress, no exact replicas: the shapes are generic layered
  slabs built from primitives, not a traced manufacturer design;
- labels describe generic components (top shell, fan, heatsink, board, power
  supply, chassis), not proprietary part numbers or marketing names;
- the pack ships no built-in device model, so a spec that pastes a brand is the
  author's choice, not something this pack provides.

That is why the shipped demos are a generic phone and a generic console: same
look, no brand to infringe.

## What it makes

A 3D exploded view: a layered object (phone, tablet, watch or console) floats on a dark
studio and comes apart along its axis, top layer first, while the camera orbits a
few degrees. Thin leader lines draw out to a right-hand column of labels, numbered
in screen order — cover glass, display, frame, logic board, battery, back.

No narration and no cast: the words on screen are the labels. The spec is the
whole authoring surface (title, six labels, accent, lock-screen time/date,
object preset, duration).

## How it works

- **Scene.** `templates/scene.ts` — one builder for all three presets: slab
  geometry with a rounded-rect extrude, canvas textures for the battery, the
  logic board and the lock screen, a chrome/copper magnet ring, `RoomEnvironment`
  reflections and a three-light rig.
- **Motion.** Deterministic and time-driven: the object settles, explodes from
  0.45 s (0.07 s between layers, ease-in-out cubic), the leaders draw from 1.05 s
  and the camera drifts until `duration`. `render(t)` is a pure function of t.
- **Labels.** Painted on a 2D overlay canvas from the projected 3D anchors, so
  the frame never depends on DOM layout. The column is de-overlapped at build
  time, so it never jitters.
- **Host.** `templates/BreakdownStage.tsx` — a Remotion component with a WebGL
  canvas and an overlay canvas; Inter and JetBrains Mono load behind
  `delayRender`.

## Status

**Usable, with conditions.** The pipeline runs end to end (spec → stills → mix →
render → gate → delivery) and has two gate-passed demos (`breakdown-phone`,
`breakdown-console`, both generic). Conditions: generic objects only — category
titles, no brands, logos or trade dress (see above). Still in development: the
object library is four presets, so a laptop, a camera or a card wallet would need
new part builders; the console internals are one crowded slice, so its heatsink
and mainboard dots sit close together; the label layout assumes the object sits
on the left.

## Trigger

The `/breakdown` command loads this pack. Without a command it fires on `"breakdown"`, `"exploded view"`, `"teardown"`, `"what's inside"`. Say:

> Break down a pair of wireless earbuds, six layers, and label the battery.

## The gate

`.opencode/skills/breakdown/scripts/qa.py` checks the muxed final: container
(1080x1920, 30 fps, h264 `yuv420p` +faststart, AAC 48 kHz), loudness (−14 ±0.5
LUFS, true peak ≤ −1.5 dBTP), duration against the spec, the spec itself (six
labels, name ≤ 16 and note ≤ 22 characters, accent format), the label column
inside y 380–1500 with nothing below y 1500, the gutter between the object and the
column, a determinism hash of the exploded frame and no black frames.

## Run it

```bash
python3 .opencode/skills/breakdown/scripts/qa.py work/breakdown-phone/final.mp4 \
  --spec src/videos/breakdown-phone/spec.json --comp BreakdownPhone
```

The worked example is `src/videos/breakdown-phone/` (`spec.json` + `Bridge.tsx`),
delivered as `videos/breakdown-phone.mp4`.
