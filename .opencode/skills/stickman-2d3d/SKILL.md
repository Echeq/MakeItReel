---
name: stickman-2d3d
description: Make vertical shorts in the "flat 2D stickman characters in a cinematic 3D world" style with karaoke captions. Use when the user says "stickman short", "2D+3D animation", "in the stickman style", or asks for a narrated 9:16 story with stick figures inside a real 3D scene.
---

# stickman-2d3d

Flat 2D cartoon stickman figures composited into fully 3D rendered
environments (three.js in Remotion), karaoke captions, 1080x1920 @ 30 fps.
Look contract: `references/STYLE_BIBLE.md` — read it before any build or
look-matching work. Style registry: `../shared/STYLE_MANIFEST.md`.

**IP rule:** the style reference is a YouTube channel studied from its
published videos only. Never copy its scripts, characters, names or content in
any video or document. Original stories only.

## Pipeline

Entity ledger → script → voice → copy templates to `src/videos/<name>/` →
build world + characters → captions from words.json → stills look-check →
audio mix → render → QA → mux.

0. **Entity ledger** — extract items/people/places from the concept into
   `work/<name>/ENTITIES.md` (see `references/NARRATION.md` § 0); the script,
   shot plan and QA all consume it.
1. **Script** — original narrated story, ~3–4 words/s, punchy pacing.
   Script: follow `references/NARRATION.md` — the 8-beat route +
   sentence-integrity rules. Layout: `SCRIPT_example.md`. Facts must be
   checkable; cite sources in the script header.
   **Beat-staging audit** — go through SCRIPT.md line by line: every narrated
   physical event must have a staged arc (approach → attempt → outcome →
   reaction) with a shot assigned (see `references/NARRATION.md` § 3b).
2. **Voice** — `scripts/voice_tts.py` writes `extra/<name>/voice/voice.wav`
   (48 kHz mono) + `words.json` (sample-accurate word timings).
   Contract + default voices: `../shared/VOICE.md`.
   `.venv/bin/python scripts/voice_tts.py --text-file work/<name>/VOICE.txt --voice <voice> --out extra/<name>/voice`
3. **Templates** — copy the pack's flat `templates/` into
   `src/videos/<name>/` (MIT, see `TEMPLATES-PROVENANCE.md`) and adapt there.
   Isolated look passes use a sandbox entry like `sandbox_index_example.tsx`
   merged with `scripts/bridge_merge.py` (it makes backups).

## Assets: what to do when a texture is missing

`extra/static/` is the publicDir (`remotion.config.ts`), so assets resolve as
`extra/static/<path>`. Decision order when a short needs one that is not there:

a. `python3 scripts/need_assets.py src/videos/<name>` lists what is referenced
   but unresolved (`ok`/`missing`) and the next step; `--manifest <json>` adds
   assets listed outside the sources.
b. Already in `extra/static/` → use it (never copy a pack into a video folder).
c. Missing → browser MCP (`browse`) → `https://kenney.nl/assets/<pack>` → the
   CC0 download → unzip into `extra/static/<pack>/` → write
   `extra/static/<pack>/PROVENANCE.md` (source URL, licence, date, files used).
d. Browser MCP not connected → STOP and tell the user, verbatim: enable the
   browse MCP, or download the named pack from kenney.nl and drop it in
   `extra/static/<pack>/`.
e. Never generate a placeholder texture and never ship a pack with a missing
   asset — the loader fails silently and the prop simply vanishes.

### Quality bar (quality over quantity)

Quality beats quantity: every asset must earn its place in the current short.

- Fetch ONLY what the current short needs — no speculative or "just in case" packs.
- One canonical copy per asset under `extra/static/<pack>/`; never per-video duplicates.
- Never upscale a texture above its native resolution; never ship a placeholder.
- Every prop must pass the **silhouette test**: legible at 270x480 in a still, or it
  does not go in the shot.
- A texture that fights the flat-ink look loses to procedural geometry: a good flat
  prop beats a mediocre photo texture.
- When two sources are viable, take the higher-resolution, better-licensed one even
  if it is fewer assets.
- An asset that is not referenced by the current short is not added.

4. **World + characters** —
   - Story physics, shots, camera keys: `templates/story.ts`
     (`SHOTS`, per-shot `CAMS`, `KICKS`, `DOF/dofAt`, `XFADE`, `FLASH_AT`).
   - 3D world + Kenney props (recolour teal): `templates/world.ts`,
     `templates/build.ts`, `templates/paint.ts`. Packs + licence:
     `../shared/KENNEY.md`.
   - Stickman cast (billboards, crowds, blinks, walk cycles): `templates/cast.ts`
     drawing into `templates/toon.ts` (Canvas2D Pen, 600x1000 design canvas,
     soles y=975). Heads/face per STYLE_BIBLE.
   - Lighting: `templates/lights.ts` (`LIGHTS` + `LOOK`, day/golden/night).
   - Shading: `templates/shade.ts`, `templates/cardshade.ts`.
5. **Captions** (REQUIRED) — from `words.json`, karaoke word pop-in,
   white bold + black outline, low in frame, inside the safe area
   (top 220 px / bottom 420 px of 1920 excluded). Spec:
   `references/STYLE_BIBLE.md` § Captions. Module: `templates/captions.tsx`
   (write it in the video folder if not yet in the pack).
6. **Stills look-check loop** — render key frames and iterate BEFORE
   rendering video:
   ```bash
   BRIDGE_ENTRY=src/sandboxes/<name>/index.tsx node src/tools/bridge-stills.mjs work/<name>/still_ 100,400 0.5
   .venv/bin/python scripts/sbs_sheet.py work/<name>/sbs.jpg --ours a.jpg b.jpg --ref ref1.jpg ref2.jpg
   ```
   Stills default to `--gl=angle-egl`; compare against style-reference frames
   side by side; hand the sheet to a verifier subagent for sign-off. Expect a
   few rounds (lighting, ink, head size, caption placement).
7. **Audio** — SFX/music/mix in `templates/audio/` (`timeline.py`, `sfx.py`,
   `sfx_gen.py`, `music.py`, `instruments.py`, `dsp.py`, `mix.py`, cue
   language in `audio/cues.md`), keying cuts off `words.json`. Output:
   `extra/<name>/audio/mix.wav` (recipe: `src/tools/<name>/audio/mix.py`).
8. **Render** —
   ```bash
   export REMOTION_TMP=<big disk>/remotion-tmp
   npx remotion render src/index.ts <Comp> work/<name>/video.mp4 --gl=angle-egl --codec=h264 --crf=18 --pixel-format=yuv420p --audio-codec=aac
   ```
9. **QA** — on the muxed file:
   `.venv/bin/python scripts/short_qa.py work/<name>/final.mp4 work/<name>/qa work/<name>/shots.json`
   plus dense contact sheets (policy, 1 frame/25):
   `.venv/bin/python src/tools/contact_sheet.py work/<name>/final.mp4 work/<name>`.
   Checklist, loudness (-14 LUFS / -1.5 dBTP), safe area, occlusion and
   verifier sheets: `../shared/QA.md`.
10. **Mux** — Remotion ships a silent audio track; take audio from the mix by
    stream index (recipe: `../shared/FFMPEG.md`):
    ```bash
    ffmpeg -v error -y -i work/<name>/video.mp4 -i extra/<name>/audio/mix.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -movflags +faststart work/<name>/final.mp4
    ```
11. **Deliver** — run `python3 scripts/need_assets.py --audit` and remove the
    orphans it lists before copying to `videos/`; then copy `final.mp4` to
    `videos/<readable-name>.mp4` (canonical convention:
    `../shared/QA.md`, Delivery shelf; index: `docs/VIDEOS.md`).

## Workflow

Per-video QA state lives in `work/<name>/` (stills, notes, qa, sheets,
`video.mp4`, technical `final.mp4`); voice takes and audio mixes live in
`extra/<name>/{voice,voice2,voice_alt,audio}/`. Renders land in
`work/<name>/`. Source under `src/videos/<name>/`; sandbox entries under
`src/sandboxes/<name>/` for look passes. Copy templates, never edit the pack
in place.

## Gotchas (evergreen)

- **Manual composer only.** Build RenderPass → InkPass → lens pre + main →
  EffectPass(bloom + NEUTRAL tone map + grade) yourself, driven from a
  priority-1 `useFrame` (`templates/Bridge.tsx`). `@react-three/postprocessing`
  `<EffectComposer>` renders a blank frame here — this is also the classic
  white/black-frame QA failure.
- **`--gl=angle-egl`** on every render/still (or `BRIDGE_GL=vulkan` override);
  software WebGL fails on this machine.
- **`REMOTION_TMP`** must point at a big disk BEFORE rendering: each bundle
  copies `extra/static/` (~1.3 GB) and never deletes it.
- **Silent audio track** in the render — mux by stream index, never `-shortest`
  blind.
- **Kenney materials are teal** after `build.ts`'s recolour hook — set the
  palette per video, don't ship default teal.
- **Sight-line culling**: `build.ts` culls props the camera can't see; if a
  still looks empty, check the culling predicate, not the model.
- **NOINK layer** (`templates/ink.ts`): billboards, effect cards, sky, clouds,
  smoke go on `NOINK` so the world ink pass never outlines their quads.
- **Readability traps**: thin limbs disappear against busy backgrounds — keep
  the character card's painted crescent + contact blob on; white heads over
  bright skies need the ink outline intact; captions over fire/water shimmer
  need the black outline ≥ 4 px; never let a subject's face sit in the bottom
  420 px.
- **One narrator voice**, even tone; cuts, captions and music all key off
  `words.json` only.
- **Subject-first camera**: the camera focuses the narration line's named
  object, not the character by default — see `../shared/QA.md`.
- **Occlusion policy**: a character/billboard card must never visibly
  intersect solid geometry; held items sit ON or ABOVE surfaces. The
  still-check must include at least one frame per shot where the character
  is near furniture, checked for card-geometry intersection — see
  `../shared/QA.md` (Occlusion policy).

## Shared references (read on demand, by path — never inline)

- `../shared/VOICE.md` — voice artifacts + words.json contract.
- `../shared/QA.md` — frame-level QA checklist, loudness, safe area.
- `../shared/KENNEY.md` — CC0 3D/2D pack list and licence.
- `../shared/FFMPEG.md` — T480 render/mux recipes, temp-disk rules.
- `../shared/STYLE_MANIFEST.md` — this style's registry entry (name,
  renderer, caption_mode, camera_vocabulary, qa_gate…).
