---
name: cheap-animation
description: Hub router for the CheapAnimation repo — pick the animation style and dispatch to the right style-pack skill. Use when the user wants to make any vertical animated short / reel / "animación" (9:16, 1080x1920@30) in this repo, asks which animation style to use, says "stickman short" or "2D+3D animation" (→ stickman-2d3d), says "this or that", "choose", "decision reel", "scripted choice" or "canvas choice short" (→ choice-cut), says "canvas 2D reel" (→ canvas-2d-reel stub, superseded), says "stickman 2D", "stickman 2D puro", "side-scroller" or "parallax stickman" (→ stickman-2d), "minimalistic graphics", "minimal line art" or "black and white motion graphics" (→ minimalistic-graphics), "graph", "chart reel", "count-up number" or "animated stat" (→ graph), "map route", "animated map", "from A to B" or "ETA reel" (→ map-route), "low-poly", "PS1-style" or "retro 3D" (→ low-poly), "Minecraft-style", "voxel" or "blocky animation" (→ minecraft), "3D cartoon explainer", "could X stop Y", "zach d films" or "zach 3D films" (→ zach-d-films / zach-3d-films), or mentions CheapAnimation broadly.
---

# cheap-animation — hub router

You are the entry point for making vertical shorts (1080x1920 @ 30 fps, h264
yuv420p, AAC 48 kHz) in this repo. Your job is to **route**: pick the style
pack, load the corresponding skill, and follow it. **Never inline style
content here** — the style skills own the look contracts, templates and
gotchas.

## Language rule (applies to every conversation you have here)

- Interact with the **user in SPANISH** — replies, questions, status updates.
- All skill content, code, comments, docs, captions' source scripts, and
  commit messages stay in **ENGLISH**. Rendered narration audio follows the
  story language, not this rule.

## Style decision tree

Ask: what does the user want to make?

1. **"stickman", "2D+3D", narrated stick-figure story, flat 2D characters in
   a cinematic 3D world** → load
   `.opencode/skills/stickman-2d3d/SKILL.md` and follow it. This is the
   **PRIMARY style: production-ready** — real renderer, templates, QA loop.
2. **Scripted choice / "this or that" reel** — flat canvas-2D, a binary choice
   every 6.4 s, 0.60 s of real silence, visible punishment, tally. Triggers:
   "this or that", "choose", "decision reel", "scripted choice", "canvas
   choice short" → load `.opencode/skills/choice-cut/SKILL.md` and follow it.
   **Primary: production-ready** — real deterministic renderer, templates,
   script/QA tooling.
3. **Canvas-2D flat reel style** (code-drawn shots, whip transitions, word
   captions on one canvas) → **superseded for new work by `choice-cut`**
   (branch 2). `.opencode/skills/canvas-2d-reel/SKILL.md` stays a
   **contract-only stub, NOT implemented** — historical documentation of the
   old Playwright renderer contract. Do not render from it and do not extend
   it; route the user to branch 2 instead.
4. **Flat 2D canvas family** — one deterministic canvas-2D engine in Remotion
   (`stickman-2d`), one `style.json` per look. Same pipeline, same manifest
   grammar, same QA: pick the pack by what the frame must show, then load its
   `SKILL.md`. The packs compose (a shared `style.json` swap); they do not
   stack in one short.
   - **Stickman story, flat side-scroller** — fixed side view, rig walks in
     place, four parallax bands, no 3D → `.opencode/skills/stickman-2d/SKILL.md`
     (**primary**: implemented engine, delivered short). Triggers: "stickman
     2D", "stickman 2D puro", "side-scroller", "parallax stickman".
   - **Quiet near-monochrome line art** — paper field, hairline geometry, one
     accent per beat, slow drift → `.opencode/skills/minimalistic-graphics/SKILL.md`
     (**experimental** look tier, but implemented and rendered: canvas 2D
     flat painter `templates/lib/draw.ts`; delivered `videos/bottle-pe-min.mp4`,
     QA gate 13/13). Triggers: "minimalistic graphics", "minimal line art",
     "black and white motion graphics", "quiet progress reel".
   - **One plotted statistic** — a line draws itself, one big number counts to
     its tip → `.opencode/skills/graph/SKILL.md` (**implemented**: `lib/plot.ts`
     — grid, axis, self-drawing line, count-up number; still proof in
     `work/graph-plot/`). Triggers:
     "graph", "chart reel", "count-up number", "animated stat", "0 to 100K".
   - **Map / route** — flat map plate, one route draws itself, pin drops, ETA
     card counts down → `.opencode/skills/map-route/SKILL.md`
     (**implemented**: `lib/map.ts` — plate, street grid, self-drawing L route,
     pin, ETA card; still proof in `work/map-route/`).
     Triggers: "map route", "animated map", "from A to B",
     "commute", "ETA reel".
   - **Warm flat-vector science explainer** — dark navy field in thick value
     bands, heavy round-headed diagram figure, one amber accent and pill labels
     naming the idea → `.opencode/skills/kurzgesagt/SKILL.md`
     (**implemented**: `lib/diagram.ts` — three value bands, ring/arc, arrows,
     sliding pill labels; still proof in `work/kurzgesagt/`; no delivered short
     yet). Triggers: "kurzgesagt", "science explainer", "why is the sky blue",
     "how does X work".
   - **Dark diagnostic teardown** — near-black plate, lean paper figure,
     numbered red callouts annotating one failure per beat →
     `.opencode/skills/breakdown/SKILL.md` (**implemented**: `lib/callouts.ts` —
     header strip, two-column panel, hatch, numbered callouts with leader lines;
     still proof in `work/breakdown/`; no delivered short yet).
     Triggers: "breakdown", "post-mortem",
     "teardown", "what went wrong", "annotated breakdown".
   - **Hand-drawn ink wash** — warm off-white page, dark 8 px strokes with one
     seeded wobble, soft wash bands, one earthy accent →
     `.opencode/skills/dan-koe/SKILL.md` (**implemented**: `lib/ink.ts` — wash
     bands, wobbly ink frame, self-drawing underline, hand-drawn figure; still
     proof in `work/dan-koe/`; no delivered short yet). Triggers: "dan-koe",
     "ink wash", "hand drawn", "soft line art", "quiet story".
   - Scripted choice loops are also canvas-2D but have their own branch (2).
5. **3D family** — one three.js engine in Remotion (`stickman-2d3d`) plus
   packs that only *look* 3D: canvas 2D painters (facets, voxel, perspective).
   Every pack in this family is implemented and renders today; only
   `stickman-2d3d` is a three.js engine — the rest project depth in canvas.
   - **Flat 2D stickman in a cinematic 3D world** → branch 1 above
     (`.opencode/skills/stickman-2d3d/SKILL.md`, **primary**; the only three.js
     engine here).
   - **PS1/N64 low-poly** — chunky pixels, faceted flat-shaded polygons, one
     fixed light, three quantised tones over the four-band scroll →
     `.opencode/skills/low-poly/SKILL.md` (**implemented**: canvas 2D facets
     painter `templates/lib/facets.ts` — 127 lines, `renderer: "facets"`;
     delivered `videos/bottle-pe-low.mp4`, QA gate 13/13). Not three.js.
     Triggers: "low-poly", "low poly shorts", "PS1-style", "retro 3D",
     "faceted".
   - **Minecraft-style voxel** — a build assembles block by block, cubes with
     three flat faces scrolling in whole-block steps →
     `.opencode/skills/minecraft/SKILL.md` (**implemented**: canvas 2D voxel
     painter `templates/lib/voxels.ts` — 166 lines, `renderer: "voxel"`;
     delivered `videos/bottle-pe-mc.mp4`, QA gate 13/13). Not three.js.
     Triggers: "Minecraft-style", "voxel", "blocky animation",
     "build-it-block-by-block".
   - **Zack D. Films-type "what if" explainer** — procedural 3D-looking people,
     props, slow-motion impact, red force ripple, 1-3 word captions →
     `.opencode/skills/zach-d-films/SKILL.md` (canonical,
     **`status: implemented — canvas perspective renderer (renderer:
     "perspective", lib/perspective.ts)`**) or
     `.opencode/skills/zach-3d-films/SKILL.md` (same renderer, reel name,
     **`status: implemented — canvas perspective renderer`**). Both share the
     pack's look, camera language and palette, rendered by the canvas
     perspective painter (`lib/perspective.ts`: pinhole camera, depth-scaled
     ground, per-beat dolly) — a canvas projection, not a three.js mesh engine.
     Delivered `videos/bottle-pe-zach.mp4` (QA gate 13/13). Triggers: "3D
     cartoon explainer", "could X stop Y", "what if short", "zach d films",
     "zach 3D films".
   - The `low-poly` and `minecraft` pack headers still describe their
     renderers as merely planned; that header is stale — `templates/lib/facets.ts`
     and `templates/lib/voxels.ts` exist, and `videos/bottle-pe-low.mp4` /
     `videos/bottle-pe-mc.mp4` are delivered. Trust the renderer path and the
     delivered file over a lagging header.
   - **No pack here is `replicating`.** If a pack's `SKILL.md` is missing or its
     status changed, read its `status:` line and follow that — do not improvise
     a renderer from the registry row or from this list.
6. **Unknown / other style** → check
   `.opencode/skills/shared/STYLE_MANIFEST.md` **REGISTRY**. If the style is
   registered there, use its pack. If absent:
   - Propose adding a **new style pack**. Add-module rule: a new style is a
     **new skill directory** under `.opencode/skills/<style-name>/` (with
     its own SKILL.md + references) **plus one REGISTRY entry** in
     `../shared/STYLE_MANIFEST.md` — **never a rewrite or edit of the
     existing style packs or the shared layer**.
   - Model the new pack's SKILL.md structure on `stickman-2d3d/SKILL.md`.

Never invent a style that no skill covers; route or propose the add-module
path.

## Shared layer (read on demand, by path — never inline)

All style packs consume these same conventions:

- `../shared/VOICE.md` — voice abstraction: `words.json` schema;
  **edge-tts primary** (sample-accurate word timings via `scripts/voice_tts.py`);
  **user audio** via faster-whisper (transcribe existing recordings to word
  timings); **Piper** offline fallback (no word timings — phoneme-only, so
  captions cannot be sample-accurate; avoid unless offline is required).
- `../shared/KENNEY.md` — CC0 3D/2D asset packs, licence note, download
  URLs, recolour workflow.
- `../shared/QA.md` — frame-level QA checklist, loudness targets
  (-14 LUFS / -1.5 dBTP), safe area, deliverable spec.
- `../shared/FFMPEG.md` — T480 render/mux recipes: `--gl=angle-egl`,
  temp-disk management, mux with `-map`, loudnorm two-pass.
- `../shared/STYLE_MANIFEST.md` — style manifest schema + the REGISTRY of
  registered styles. Read it whenever routing an unfamiliar style.

## Canonical workflow (all styles converge on this shape)

Per-video voice takes and audio mixes live in `extra/<name>/`; script, QA
reports, stills and renders live in `work/<name>/`; source under
`src/videos/<name>/`; renders land in `work/<name>/`; QA-passed finals are copied to the human-facing
delivery shelf `videos/<readable-name>.mp4` (canonical convention:
`../shared/QA.md`, Delivery shelf; index: `docs/VIDEOS.md`). Verify the exact
proven commands in `docs/PHASE0.md` ("Smoke render" section) before relying on
any invocation.

0. **Entity ledger** — before any script, extract items/people/places from the
   concept into `work/<name>/ENTITIES.md` (see
   `.opencode/skills/stickman-2d3d/references/NARRATION.md` § 0); the script,
   shot plan and QA consume it.
1. **Script** — original narrated story in `work/<name>/` (original IP only,
   no copied scripts/characters from the reference channels). Then the
   beat-staging audit: every narrated physical event must have a staged arc
   (approach → attempt → outcome → reaction; see
   `.opencode/skills/stickman-2d3d/references/NARRATION.md` § 3b).
2. **Voice** — `.venv/bin/python scripts/voice_tts.py` →
   `extra/<name>/voice/voice.wav` + `words.json` (edge-tts, word timings).
3. **Templates** — copy the style pack's templates into
   `src/videos/<name>/` and adapt there; never edit the pack in place.
   Before building the world, run
   `python3 .opencode/skills/stickman-2d3d/scripts/need_assets.py src/videos/<name>`;
   a missing asset follows the asset policy (browser MCP → Kenney CC0 →
   `extra/static/` + provenance) in
   `.opencode/skills/stickman-2d3d/SKILL.md` § Assets — never placeholders.
4. **Build + typecheck** — `npm install` (or `npm ci`) then
   `npx tsc --noEmit` must pass before any render.
5. **Stills look-check** — key frames with `--gl=angle-egl`, compare against
   style references, iterate before rendering video.
6. **Audio mix** — SFX/music/mix in `extra/<name>/audio/mix.wav` (recipe in
   `src/tools/<name>/audio/mix.py`), keyed off `words.json`.
7. **Render** — `npx remotion render src/index.ts <Comp> work/<name>/video.mp4
   --gl=angle-egl --codec=h264 --crf=18 --pixel-format=yuv420p
   --audio-codec=aac` (set `TEMP`/`TMP`/`REMOTION_TMP` to a big disk first;
   see FFMPEG.md).
8. **QA + mux** — `.venv/bin/python scripts/short_qa.py` on the muxed file,
   then `ffmpeg -map 0:v:0 -map 1:a:0` to take audio from the mix (Remotion
   ships a silent audio track — mux by stream index, never `-shortest`
   blind).

## Repo rules (hard)

- `extra/reference/` in the repo root is **READ-ONLY reference**: copy patterns,
  scripts and assets **from** it; never modify, execute or build inside it.
- Final deliverable, every time: **1080x1920, 30 fps, h264, yuv420p, AAC
  48 kHz** (`-movflags +faststart`), passing the `../shared/QA.md` gate
  before anything is called done.
- Every style pack must produce the unified caption contract (`words.json`)
  and pass QA before sign-off.
