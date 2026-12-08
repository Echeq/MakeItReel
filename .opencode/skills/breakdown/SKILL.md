---
name: breakdown
description: 3D exploded-view teardowns for a vertical reel — a layered object on a dark studio backdrop comes apart layer by layer, every part gets a leader line and a label, at 1080x1920 @ 30 fps. Use when the user says "breakdown", "exploded view", "teardown", "what's inside" or asks for a labelled 3D breakdown of a device.
---

# breakdown

A device opened up, labelled. One dark studio, one object, five layers lifting
apart along its axis while the camera orbits a few degrees; thin leader lines
draw out to a right-hand label column, numbered in screen order.

```
┌──────────────────────┐
│ PHONE / EXPLODED VIEW│  mono header
│   ▱▱▱▱▱▱ ──── 01 Cover glass
│   ▱ 9:41 ▱ ── 02 OLED display
│   ▱▱▱▱▱▱ ──── 03 Titanium frame
│   ▱▱▱▱▱▱ ──── 04 Logic board
│   ▱▱▱▱▱▱ ──── 05 Battery
│   ▱▱▱▱▱▱ ──── 06 Back glass
└──────────────────────┘
```

> **Look contract (one line):** near-black studio, one lit object, warm rim,
> mono labels with a single accent hue, leader dots on the parts, nothing else
> on screen. Full look: `references/LOOK.md`.

**Not this pack:** `stickman-2d` is the 2D stick-figure shot renderer;
`stickman-2d3d` is the narrated 3D story engine. This pack has no narration and
no cast: it explains an object with labels.

## The engine (`.opencode/skills/breakdown/templates/`)

```
BreakdownStage.tsx   Remotion host: WebGL canvas + 2D overlay canvas, fonts behind delayRender
scene.ts             the scene: geometry, materials, lights, explosion, camera, labels
spec.example.json    the default phone spec
```

The scene is deterministic: `render(t)` is a pure function of the time in
seconds, with no clock, no random and no DOM layout. The labels are painted on
the 2D overlay from the projected 3D anchors, so a still and a frame of the video
are the same pixels.

## The spec

A short owns one file: `src/videos/<name>/spec.json`.

```json
{
  "title": "Phone", "subtitle": "Exploded view", "object": "phone",
  "labels": [["Cover glass", "toughened · 0.6 mm"], ["OLED display", "6.3 in · 120 Hz"],
             ["Titanium frame", "grade 5 · 7.8 mm"], ["Logic board", "3 nm chip · 8 GB"],
             ["Battery", "3,582 mAh"], ["Back glass", "matte · magnet ring"]],
  "time": "9:41", "date": "Saturday 1 November", "accent": "#F08A5D",
  "duration": 6.0
}
```

- **`labels`** — exactly 6, top layer first, each `["Name", "short note"]`;
  `["", ""]` hides one and the numbering closes up. Names ≤ 16 characters, notes
  ≤ 22; the gate measures them.
- **`object`** — `phone` (default), `tablet`, `watch` or `console`. The first three
  share one builder and differ in outline, thickness and camera distance (the
  tablet and watch drop the camera module; the watch adds a crown). `console` is a
  console tower: the same five-slot stack, but the layers are the vented top
  shell, the fan shroud, the mid frame, the board + heatsink + fan + PSU and the
  bottom chassis.
- **`title` / `subtitle`** — the header, shown in capitals after the slash.
- **`time` / `date`** — what the lock screen shows.
- **`accent`** — label numbers, leader dots and the battery stripe. One hue.
- **`duration`** — seconds; 4.2 is the reference cut, 6.0 gives the labels room
  to be read. The explosion always starts at 0.45 s and the labels from 1.05 s.

## Conditions (generic model only)

The pack draws **generic** objects. It is for category-level teardowns, not for
brand products:

- the `title` names the **category** ("Phone", "Console"), never a trademark;
- no logos, no trade dress, no exact replicas: the shapes are generic layered
  slabs built from primitives, not a traced manufacturer design;
- labels describe **generic components** (top shell, fan, heatsink, board, power
  supply, chassis), not proprietary part numbers or marketing names;
- the pack ships no built-in device model, so a spec that pastes a brand is the
  author's choice, not something this pack provides.

Same rule for the audio and the header: no signature sounds, no brand wordmarks.

## Pipeline

1. **Spec** — `src/videos/<name>/spec.json` (copy `templates/spec.example.json`).
2. **Composition** — `src/videos/<name>/Bridge.tsx`:

   ```tsx
   import spec from "./spec.json";
   export const X: React.FC = () => <BreakdownStage spec={spec as BreakdownSpec} fps={30} />;
   ```
   Register it in `src/Root.tsx` with `durationInFrames = round(duration * 30)`.
3. **Typecheck** — `npx tsc --noEmit`.
4. **Stills** — `npx remotion still src/index.ts <Comp> <out.png> --frame=114
   --gl=angle-egl` (t = 3.8: exploded and fully labelled). Check that every dot
   lands on its part, every label sits right of the object, and the numbers run
   01..06 top to bottom.
5. **Sound** — `src/tools/<name>/audio/mix.py` (see `src/tools/breakdown-phone/`):
   a room tone bed, a low hit as the object parts, one tick per label, loudnorm
   -14 LUFS / -1.5 dBTP.
6. **Render** — 1080x1920 @ 30 fps h264 `yuv420p`, `--gl=angle-egl`,
   `TEMP`/`TMP`/`REMOTION_TMP` in `work/remotion-tmp`.
7. **Mux** — by stream index (`-map 0:v:0 -map 1:a:0`), never `-shortest`.
8. **Gate** — `python3 .opencode/skills/breakdown/scripts/qa.py
   work/<name>/final.mp4 --spec src/videos/<name>/spec.json --stills-dir work/<name>/qa`
   (specs, loudness, spec validation, label column, safe area, determinism).
9. **Deliver** — `videos/<readable-name>.mp4` + a row in `docs/VIDEOS.md`.

## Gotchas

- **Fonts gate the render.** Inter 500/600/700 and JetBrains Mono 500 load from
  `extra/static/fonts/` behind `delayRender`; the label overlay and the lock-screen
  texture both measure text, so a missing font changes the frame.
- **Anchors are per part and per size.** A case-sized anchor is a fraction of
  the preset width/length; an internals anchor is in phone units scaled by the
  preset's `k`. An anchor that lands on the wrong part is a one-line fix in
  `ANCHORS`.
- **Label collision is resolved at build time**, not per frame: the column is
  measured at the exploded pose and spaced top to bottom, so it never jitters.
- **`--gl=angle-egl`** on every still and render; software WebGL fails here.
- **No DOM text**: everything is canvas (WebGL + 2D), so the frame is identical
  in Remotion and in a headless sweep.

## References (read on demand, by path — never inline)

- `references/LOOK.md` — studio, materials, type, label anatomy.
- `references/SPEC.md` — the spec fields and the object presets.
- `../shared/QA.md` — the delivery gate and the shelf rules.
