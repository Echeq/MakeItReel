# SKILL-REPLICATION — inventory, defects, replication matrix

> **Published as MakeItReel.** This document is the research note behind the
> project's eleven style packs: how the MIT-licensed families of an external
> skills kit were measured, what was wrong with them, and how each capability was
> replicated and improved here (measured word timings instead of synthetic ones,
> a deterministic canvas instead of a Playwright page, staged action per shot,
> `yuv420p` enforced, the identity-map warp dropped). It is an audit written
> before publication, not a feature list; see `README.md` § Credits for the
> public provenance and `.opencode/skills/stickman-2d3d/TEMPLATES-PROVENANCE.md`
> for the licence note.
>
> Names and URLs of the upstream kit are intentionally omitted.

Research note on how the `src/inspiration/Animacion/` reel factory and the
external `stick-figure` engine map onto this repo's style packs. Findings in §C
are **measured** (quoted evidence, attributed `measured in t23`); the file
inventory in §A was re-verified on 2026-12-06. Nothing here authorises editing
`src/inspiration/` or the external clone.

**Verdict:** the engine's ideas are worth replicating; its artifacts are not.
Two defects (identity-map warp, grain alibi) are structural: dropped, not ported.

## A. WHAT THE SOURCE ACTUALLY IS

### A1. `src/inspiration/Animacion/` is a reel factory, not a skill pack

Measured 2026-12-06: `reels/` holds **17** reel directories — `AWorldWithoutHair`,
`AWorldWithoutNails`, `doors`, the four `gta6-*`, both `HSK4-*`, `MundoSin*`,
`panama-*`, `ps3-gta6`, `WorldWithoutGlasses`, `world-without-wheel` (the brief
said "6+"; all 17 exist). Top level is `AGENTS.md`, 5 loose `.mp4` files,
`reels/`, `tools/`. `tools/` holds exactly two files: `render.js` and
`tts_es.py`.

Every reel is self-contained: `web/{index.html,main.js,lib.js,chars.js,env.js,env2.js,env3.js,shots.js,warp.js,words.js}`
(confirmed for `reels/AWorldWithoutNails/web/`), plus `script.json`,
`captions.json`, `audio.py`, `audio/{lines,warp,words_ref,words_new}.json`,
`seg/`, `stills/`, `silent.mp4`, `<name>.mp4`, `README.md`, `sheet.jpg`.

No SKILL.md exists at the Animacion root. **Correction to the brief:** the
project does have a `.opencode/skills/` directory, but it is not a pack — it is
11 symlinks pointing outside the repo:

```
src/inspiration/Animacion/.opencode/skills/
  breakdown             -> ~/<external-kit>/skills/breakdown
  dan-koe               -> .../skills/dan-koe
  graph                 -> .../skills/graph
  kurzgesagt            -> .../skills/kurzgesagt
  low-poly              -> .../skills/low-poly
  map-route             -> .../skills/map-route
  minecraft             -> .../skills/minecraft
  minimalistic-graphics -> .../skills/minimalistic-graphics
  stick-figure          -> .../skills/stick-figure
  zach-3d-films         -> .../skills/zach-3d-films
  zach-d-films          -> .../skills/zach-d-films
```

(`...` = `~/<external-kit>`; all 11 targets are outside the
repository.) The "pack" the factory uses is neither vendored nor versioned with
the project — a fresh clone cannot reproduce any reel.

### A2. The reusable engine lives outside the repo

`~/<external-kit>/skills/stick-figure/` (readable) holds:

```
SKILL.md                          57 ln
engine/make.sh                    59 ln
engine/tools/render.js            51 ln
engine/tools/align.py             63 ln
engine/tools/tts_kokoro.py        41 ln
engine/tools/tts_elevenlabs.py    43 ln
engine/template/{script.json,captions.json,audio.py}
engine/template/audio/{vo_kokoro.wav,words_ref.json}
engine/template/web/index.html
engine/template/web/{main,lib,chars,env,shots,warp,words}.js
engine/template/web/fonts/{Lora-Variable.ttf,Poppins-Bold.ttf,OFL-*.txt}
```

The engine template has **one** `env.js` (no `env2`/`env3`); the extra
environment layers exist only inside the reels — the reel copies drifted past
the template.

### A3. Pipeline (`make.sh` → render → mux)

1. `make.sh` drives TTS (`tts_kokoro.py` or `tts_elevenlabs.py`) to `voice.wav`
   plus word artifacts.
2. `align.py` runs sherpa-onnx parakeet ASR, matches with `difflib`,
   interpolates unmatched words, and clamps `e = min(next_start, start + 1.2)`.
3. `audio.py` builds SFX + music with numpy/scipy.
4. `render.js` renders in **segments mode**, N parallel workers, one per shot.
5. ffmpeg concat `-c copy`, then mux `-c:v copy` + `loudnorm -14`.

The engine is ~300 lines of tools plus template data; the 17 reels are outputs.

## B. SKILL-BY-SKILL INVENTORY

| id | Capability | Source files | What it does | Generic or data |
|----|-----------|--------------|--------------|-----------------|
| S1 | Character system | `web/chars.js` | Stick-figure primitives: torso, head, limbs, per-character palette; a draw call, not a rig | **Generic** (duplicated, D2) |
| S2 | Environments | `web/env.js`, `env2.js`, `env3.js` | Layered far/mid/near/ground bands; each band is a parallax layer with its own scroll factor | **Generic**; three variants, not one module |
| S3 | Shot system | `web/shots.js` | Declarative shots: `start`/`end`, `tr` (transition), `draw` body; renderer iterates per segment | **Generic contract, per-reel data** |
| S4 | Warp transitions | `web/warp.js` + `audio/warp.json` | Stretches/offsets the canvas between two word-time anchors to mask a cut | **Generic machinery, data-driven** (identity in practice, D8) |
| S5 | Karaoke captions | `web/words.js`, `captions.json` | Word-chunk list with start/end; caption drawn with the active word highlighted | **Generic renderer, per-reel data** |
| S6 | TTS + word alignment | `tools/tts_kokoro.py`, `tts_elevenlabs.py`, `align.py` | Synthesises voice, then aligns words by ASR + difflib + interpolation | **Generic** (the only non-trivial tooling) |
| S7 | Audio mix / SFX | `audio.py` | numpy/scipy: generates SFX, places them on word anchors, mixes the music bed | **Generic recipe, per-reel cue data** |
| S8 | Segmented parallel render | `tools/render.js` + `engine/make.sh` | Splits shots into segments, N Playwright workers in parallel, writes segments | **Generic**, T480-fragile |
| S9 | Concat / mux / loudness | `make.sh` (ffmpeg tail) | `concat -c copy`, mux `-c:v copy`, `loudnorm -14` | **Generic shell recipe** |
| S10 | Script / data model | `script.json`, `captions.json`, `words_ref.json` | One script object drives shots, captions, audio cues and word timings | **Generic schema, per-reel data** |

S1–S4 and S6–S9 are machinery with a thin data seam; S5/S10 are schema+data.

## C. DEFECT LIST (measured; quoted evidence)

**D1 — Wrong pixel format.** All three final masters are `pix_fmt=yuvj420p`,
violating the stated `yuv420p` spec; bitrates 7.09 / 13.2 / 18.93 Mbps for
46.7 / 38.0 / 37.2 s. (`measured in t23`)

**D2 — Copy-paste instead of a shared module.** 10 reels share **byte-identical**
`chars.js`, `lib.js`, `env.js`: md5 `2307a54f…`, `c1bfb14d…`, `c1c7d816…`.
One fix means ten edits; the template lags (one `env.js` vs three). (`measured in t23`)

**D3 — Shots with no staged action.** In AWorldWithoutNails, 8 of 12 shots have
>2 s tails with nothing staged; shot 9 (31.04–37.69 s) finishes its reveal at
~1.55 s local and holds ~5.1 s; shot 7 (18.69–20.53 s) is a static macro.
(`measured in t23`)

**D4 — Motion alibi (false-negative machine).** `web/main.js:67` offsets grain
every frame with `out.translate((f * 37) % 256, (f * 91) % 256)`, so any
pixel-diff "is this frame static?" check passes while nothing is staged. A
pixel-diff QA gate is therefore worthless on this engine. (`measured in t23`)

**D5 — Non-determinism / crashes.** `seg/log1.txt` and `ps3-gta6/render.log`
both die with `Target page, context or browser has been closed`; ps3-gta6 runs
at 967 ms/frame before crashing — no reproducible master. (`measured in t23`)

**D6 — T480 cost.** `world-without-wheel/README.md`: "Con 6 workers el render
se quedó sin memoria; 3 va bien". Three workers at 967 ms/frame is the
practical ceiling. (`measured in t23`)

**D7 — Stale absolute paths.** Every `seg/list.txt` points at
`/home/echeq/Projects/Animacion/...`, which no longer resolves (now
`src/inspiration/Animacion`); the lists are not relocatable. (`measured in t23`)

**D8 — Identity-map warp.** `warp.json` maps every entry `[x,x]`, with old_end
46.121 vs new_end 46.120875: the warp machinery runs with zero effect — pure
cost plus a false sense of "transitions handled". (`measured in t23`)

**D9 — Synthetic word timing.** `tools/tts_es.py:38-84` derives timings from
syllable weighting plus a `+0.35` constant — not measured from the audio, so
captions drift from the voice by construction. (`measured in t23`)

**D10 — Loudness misses.** doors is -3.3 dBTP and AWorldWithoutHair -2.1 dBTP,
against the -1.5 dBTP spec: peak limiting is targeted, not enforced.
(`measured in t23`)

**D11 — Resolution shortcut.** `gta6-latam/README.md:84` upscales with
`-vf scale=1080:1920` — an SD/other-aspect source dressed as 1080x1920 rather
than authored at deliverable size. (`measured in t23`)

Pattern: D3+D4 are the expensive pair (QA cannot see the defect the shots have);
D2+D9 the maintenance pair (duplicated code feeding fake timing); D1/D10/D11
delivery-spec drift (nothing gates the master file).

## D. REPLICATION MATRIX

Status is the intended disposition; **Today** is the on-disk state at 2026-12-06
10:36, plus three modules a parallel task landed at 10:37 (marked *unverified*).

| id | Source | Target in this repo | Status | Today | Improvement (one sentence) |
|----|--------|---------------------|--------|-------|----------------------------|
| S1 | `chars.js` | `.opencode/skills/stickman-2d/templates/lib/rig.ts` | REWRITTEN | exists (331 ln) | Joint-angle pose function with 7 verbs (`idle/walk/run/jump/fall/point/swing`), pure in `(action, t, dir)` — no per-character draw copies. |
| S2 | `env.js`/`env2`/`env3` | `.../templates/lib/parallax.ts` | REWRITTEN | exists (258 ln) | One module, four bands, depth by scroll factor + value only — replaces three drifting env files. |
| S3 | `shots.js` | `.../templates/shots/framing.ts` | REWRITTEN | landed 10:37, unverified | Shot table becomes typed framing (wide/medium/close/insert) with a mandatory `action` verb, so D3 cannot recur. |
| S4 | `warp.js` + `warp.json` | `.../templates/lib/transitions.ts` | **DROPPED** as warp; replaced | landed 10:37, unverified | Identity-map warp deleted; deterministic 6–8 frame transitions (cut/whip/flash) replace it, with no data file to desync. |
| S5 | `words.js` + `captions.json` | `.../templates/lib/words.ts` | REWRITTEN | landed 10:37, unverified | Captions are authored chunks (≤14 chars, ≥6 frames) with measured spans from `words.json`, never render-time splits. |
| S6 | `tts_kokoro.py` + `align.py` | `.opencode/skills/stickman-2d/scripts/voice.py` | REWRITTEN | exists (687 ln) | Kokoro `create_timed` returns sample-accurate spans directly — no ASR pass, no difflib, no `+0.35` guess. |
| S7 | `audio.py` | `src/tools/<name>/audio/mix.py` | PORTED recipe | planned per short | SFX/music keyed off measured spans, loudnorm `-14 LUFS` / `-1.5 dBTP` enforced as a gate, not a suggestion. |
| S8 | `render.js` + `make.sh` | Remotion `npx remotion render --gl=angle-egl` | REWRITTEN | proven in `choice-cut` | One deterministic canvas instead of N Playwright pages; frame N is a pure function, so workers cannot crash or drift. |
| S9 | `make.sh` ffmpeg tail | single-pass mux | REWRITTEN | recipe in `shared/FFMPEG.md` | Mux once, by stream index, native `yuv420p`, `+faststart`, `-14 LUFS`, peak ≤ -1.5 dBTP. |
| S10 | `script.json` | `.../templates/script.schema.json` + `lib/manifest.ts` | REWRITTEN | `manifest.ts` exists (190 ln); schema **missing** | Script and manifest share one schema; `voice.py` writes manifest + words + wav in one call so they cannot disagree. |

S3, S4, S5 and the S10 schema landed during this task; S7's per-short recipe
remains. S1, S2, S6, S10-manifest are rewrites with different invariants.

## E. IMPROVEMENTS (top 6, each tied to a defect)

1. **Measured word spans, not synthetic timing** — fixes D9. Target: caption
   boundaries within ±33 ms of the Kokoro `create_timed` span; one `voice.py`
   call writes `words.json` + `shotManifest.json`.
2. **Deterministic canvas, not a Playwright page** — fixes D5. Target: two
   renders of one composition give identical frame hashes; zero crash retries.
3. **Staged action required per shot** — fixes D3. Target: no shot without an
   `action` verb (schema rejects it); max dead tail ≤ 0.5 s.
4. **Static check on staged motion, not pixel noise** — fixes D4. Target:
   per-shot bbox/pose delta between frames N and N+15 exceeds a threshold
   computed from the pose function, so grain cannot satisfy it.
5. **Native `yuv420p` + loudness gated** — fixes D1, D10, D11. Target: fail on
   any non-`yuv420p` master, loudness outside -14 ±0.5 LUFS, TP > -1.5 dBTP.
6. **One shared rig/parallax module, not 10 copies** — fixes D2. Target: exactly
   one `rig.ts` + one `parallax.ts`, zero duplicated md5s under `director/`.

D6/D7/D8 are handled structurally: Remotion + `--gl=angle-egl` is one process
per frame chunk, paths are repo-relative, D8 is dropped rather than fixed.

## F. STATUS OF THIS REPO

Measured 2026-12-06, after the five `bottle-pe` deliveries. The 11 replicated
style packs split **11 renderable / 0 scaffolds**; `stickman-2d3d` and
`choice-cut` are the native engine packs and are not counted among the 11.

### F1. Pack status

| Pack | Renderer | Can it render today? | Delivered video |
|---|---|---|---|
| `stickman-2d` | canvas 2D, four painters (flat, facets, voxel, cartoon); cartoon chibi is the default look | yes | `videos/bottle-pe.mp4` |
| `minimalistic-graphics` | canvas 2D | yes | `videos/bottle-pe-min.mp4` |
| `graph` | canvas 2D plot renderer (`lib/plot.ts`) | yes | — |
| `map-route` | canvas 2D map renderer (`lib/map.ts`) | yes | — |
| `kurzgesagt` | canvas 2D diagram renderer (`lib/diagram.ts`) | yes | — |
| `breakdown` | canvas 2D callout renderer (`lib/callouts.ts`) | yes | — |
| `dan-koe` | canvas 2D ink renderer (`lib/ink.ts`) | yes | — |
| `low-poly` | canvas 2D facet renderer (`lib/facets.ts`, 127 ln) | yes | `videos/bottle-pe-low.mp4` |
| `minecraft` | canvas 2D voxel renderer (`lib/voxels.ts`, 166 ln) | yes | `videos/bottle-pe-mc.mp4` |
| `zach-3d-films` | canvas 2D perspective renderer (`lib/perspective.ts`) | yes | `videos/bottle-pe-zach.mp4` |
| `zach-d-films` | canvas 2D perspective renderer (`lib/perspective.ts`) | yes | `videos/bottle-pe-zach.mp4` |

**Count: 11 yes / 0 no.** The `yes` for the five proof-only packs now rests on
their own canvas 2D systems, one per style: `graph` → `lib/plot.ts` (grid +
axis, self-drawing accent line, count-up number landing on the value) with
stills in `work/graph-plot/`; `map-route` → `lib/map.ts` (map plate, street
grid, L route drawing itself, pin, ETA card) with `work/map-route/`;
`kurzgesagt` → `lib/diagram.ts` (three value bands, ring/arc, arrows, sliding
pill labels) with `work/kurzgesagt/`; `breakdown` → `lib/callouts.ts` (header
strip, two-column panel, hatch, numbered callouts with leader lines) with
`work/breakdown/`; `dan-koe` → `lib/ink.ts` (wash bands, wobbly ink frame,
self-drawing underline, hand-drawn figure) with `work/dan-koe/`. Those five of
the eleven packs have no delivered
short yet. The five example videos tell the same "bottle in PE"
story through five different packs, and all five pass the 13-check gate
**13/13 PASS**:

| Video | Pack / look | Bytes | sha256 (prefix) | Gate |
|---|---|---|---|---|
| `videos/bottle-pe.mp4` | stickman-2d, cartoon chibi | 6,480,405 | `86cc8369…` | 13/13 |
| `videos/bottle-pe-min.mp4` | minimalistic-graphics | 2,348,553 | `7292314f…` | 13/13 |
| `videos/bottle-pe-low.mp4` | low-poly, facets | 4,712,970 | `3c154d62…` | 13/13 |
| `videos/bottle-pe-mc.mp4` | minecraft, voxel | 3,226,003 | `4d44af9c…` | 13/13 |
| `videos/bottle-pe-zach.mp4` | zach-d-films, perspective | 4,665,346 | `6edadcc8…` | 13/13 |

No pack is a scaffold any more: the perspective renderer
(`lib/perspective.ts`, shared by both zach packs) was the last piece. Its honest
limitation is scope, not status — it is a canvas projection with a pinhole
camera, depth-scaled ground and lit boxes, not a three.js mesh renderer, so it
cannot reproduce the source channel's raytraced-looking materials.

The engine's ideas survive as S1/S2/S6/S8/S10; its artifacts do not — ten
duplicated rigs, an identity warp, synthetic timings, masters off spec.
