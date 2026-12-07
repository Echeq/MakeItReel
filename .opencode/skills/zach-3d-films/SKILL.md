---
name: zach-3d-films
description: 3D cartoon "what if" shorts — blue studio sky, procedural people and props, slow-motion impacts, a red force ripple and 1–3 word captions, at 1080x1920 @ 30 fps. Use when the user says "zach 3D films", "3D cartoon explainer", "could X stop Y", "what if short" or asks for a filmic 3D explainer with characters.
---

# zach-3d-films

status: implemented — canvas perspective renderer (renderer: "perspective", lib/perspective.ts)

The source repo ships this name as an alias of `zach-d-films`: same engine, same
worked example (an arrow hits a plate and the jaw drops). Here it is the same
pack under that spelling: it declares the look, the camera language and the
palette, and every build runs on the canvas perspective renderer in
`stickman-2d/templates/lib/perspective.ts` — a pinhole camera projection with a depth-scaled
ground grid, a per-beat dolly and the horizon at 0.44 of the frame. It is not a
three.js mesh renderer and does not pretend to be one: no meshes, no shadow
maps, no WebGL.

**What a zach short is.** A question ("Could X stop Y?"), a misconception, a
hard "But" twist, two or three examples that build, the mechanism, then a payoff
that answers the question. 30 s ≈ 70–90 words ≈ 8–10 shots of 2–4 s.

**Look contract** — the palette is read by the canvas perspective painter:
- `ground` is the dip-to-black and the shadow core; `paper` is caption type and
  metal highlight; `accent` is the red force ripple and nothing else.
- `far` / `mid` are sky gradient stops (deep zenith → bright horizon): a literal
  blue studio sky, soft daylight, no gradient banding.
- Cartoon people are simple shapes with big expressive faces; a metal prop is
  drawn with a light and a dark face plus one paper highlight — the painter has
  flat fills, so "metal" is value contrast, not a roughness value.
- Impact grammar: 15× slow motion at contact, 4 frames of 2 px shake, sparks,
  a red ripple expanding to 1.8× frame width in 10 frames.

**Not this pack.** `stickman-2d3d` is a three.js engine with flat stickman
billboards and a story, not an explainer; `stickman-2d` and `low-poly` are flat
canvas plates with no camera; `zach-d-films` is the same format under its
primary name (use it unless the user asked for this exact spelling).

**Routing**
- "zach 3D films", "3D cartoon explainer", "what if", "could X stop Y" → here.
- the same request under the usual spelling → `../zach-d-films/SKILL.md`.
- figures in a modelled world, no explainer structure → `../stickman-2d3d/SKILL.md`.
- flat plate, no camera → `../stickman-2d/SKILL.md`.

**Style contract (`style.json`)** — palette, four depth bands, figure
proportions and prop vocabulary. `renderer: "perspective"`. Bands are **not**
parallax multipliers here: `mult` is the camera-follow weight (how much a layer
tracks the camera) and `value` is the fog mix toward `paper`. The perspective
painter reads them that way.

**Pipeline** — the same shape as `stickman-2d3d`: script → entity ledger → voice
(`scripts/voice_tts.py` → `voice.wav` + `words.json`) → perspective scenes in
`src/videos/<name>/` → stills → mix → render (`--gl=angle-egl`) → mux
(`-map 0:v:0 -map 1:a:0`, `loudnorm -14 LUFS`) → QA. Captions are 1–3 words from
`words.json`, white bold, lower third.

**Gotchas**
- **A shot's state is a function of `t` only.** Shot 7 of the source example
  keeps state between frames and needs a workaround; do not copy that pattern.
- **9:16 is narrow** — about 19° wide at fov 34. Ride behind a projectile to keep
  it in frame; never park a face at the edge.
- **Keep faces and key props out of the caption band** (y 1180–1420) and clear of
  the HUD (260–340).
- **One dip to black**, on the "But" cut. Two dips make it a montage.
- **IP:** the reference is a YouTube channel studied from published videos. Never
  copy its scripts, characters, names or content; original explainers only.

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`,
demo beats: `demo/script.json`.
