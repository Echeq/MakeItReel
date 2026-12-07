---
name: zach-d-films
description: 3D cartoon "what if" explainer shorts — blue sky, procedural people and props, tricky physics, slow-motion impacts, a red force ripple and 1–3 word captions, at 1080x1920 @ 30 fps. Use when the user says "zach d films", "3D cartoon explainer", "what if", "could X stop Y" or asks for a filmic 3D explainer that answers one question.
---

# zach-d-films

status: implemented — canvas perspective renderer (renderer: "perspective", lib/perspective.ts)

The format and its renderer: a question, a misconception, a hard "But" twist,
two or three examples that build, the mechanism, and a payoff that answers the
hook. Blue sky, procedural cartoon people, real props, slow-motion impacts and a
red force ripple. Every build runs on the canvas perspective renderer in
`stickman-2d/templates/lib/perspective.ts` — one honest pinhole camera (`s = f / dz`) with a
depth-scaled ground grid and lit boxes, a per-beat dolly and the horizon at 0.44
of the frame. The pack owns the beat sheet, the palette, the camera grammar and
that painter.

**Honesty.** The source repo ships a finished 29.5 s example engine
(Playwright + WebGL, 9 shots, no voiceover) that is **not vendored here**, and
this pack does not claim its fidelity. `lib/perspective.ts` is a canvas
projection, not a three.js mesh renderer: depth, dolly and the horizon are real,
but there are no meshes, no shadow maps, no environment reflections and no
WebGL. A flat canvas plate with a blue palette is still not a zach short — the
camera move and the ripple are what make it one.

**Look contract** — the palette is read by the canvas perspective painter:
- Bright blue studio sky (`far` zenith → `mid` horizon), soft daylight, real
  shadows, metal that reads as metal.
- People are simple volumes with big expressive faces; keep their scale honest
  against the props — a bullet is small, a plate is chest-wide.
- `accent` is the red force ripple and the impact flash; it is never a costume
  colour or a background.
- Captions 1–3 words, white bold, lower third, timed to `words.json`.

**Not this pack.** `zach-3d-films` is the same format under the spelling used in
the reels — both run the same perspective renderer; `stickman-2d3d` is a story
with flat stickman billboards, not an explainer; `stickman-2d`, `low-poly` and
`minecraft` are flat plates with no camera at all.

**Routing**
- "zach d films", "3D cartoon explainer", "what if", "could X stop Y" → here.
- the spelling "zach 3D films" → `../zach-3d-films/SKILL.md` (same format).
- figures in a modelled world without the explainer structure → `../stickman-2d3d/SKILL.md`.

**Style contract (`style.json`)** — palette, four depth bands, figure
proportions, prop vocabulary. `renderer: "perspective"`. Bands are
**depth/fog weights, not parallax**: `mult` = how much a layer follows the
camera, `value` = fog mix toward `paper`. The perspective painter reads them
that way.

**Pipeline** — the same shape as `stickman-2d3d`: script → entity ledger → voice
(`scripts/voice_tts.py` → `voice.wav` + `words.json`) → perspective scenes in
`src/videos/<name>/` → stills look-check → mix → render `--gl=angle-egl` → mux
by stream index → QA (`short_qa.py` + contact sheet) → deliver.

**Beat sheet (30 s)** — hook 0–3 s, misconception 3–7 s, "But" 7–8 s with the
only dip to black, examples 8–22 s (3–4 shots), mechanism 22–27 s, payoff
27–30 s. Cut on caption beats; never cut mid-word.

**Gotchas**
- **Every shot is a pure function of `t`.** A render may start mid-shot; no
  per-frame accumulation, no clock reads.
- **The ripple needs a surface.** One mesh, or an invisible disc for a target
  built from parts; otherwise the ring floats.
- **Narrow frame.** ~19° horizontal at fov 34: ride behind fast props, keep faces
  out of the caption band (1180–1420) and off the edges.
- **Facts are checkable.** This format is "what if" physics; cite the numbers in
  the script header or drop the claim.
- **IP:** study the channel's format from published videos only. Never copy its
  scripts, characters, names or thumbnails.

**Shared references:** `../shared/VOICE.md`, `../shared/QA.md`,
`../shared/FFMPEG.md`, `../shared/STYLE_MANIFEST.md`. Look: `references/LOOK.md`,
demo beats: `demo/script.json`.
