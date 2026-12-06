# AGENTS.md — MakeItReel

MakeItReel is a code-driven factory for vertical shorts: one line of text becomes
a 1080x1920 @ 30 fps video through script → data → deterministic render →
executable gate → `videos/`. No timeline, no cloud, no API keys.

## Layout

- `src/` — Remotion source: `index.ts` (`registerRoot`), `Root.tsx` (composition
  registry), one folder per short in `src/videos/<name>/`, tooling in `src/tools/`.
- `.opencode/skills/` — 11 style packs + 2 engines + `shared/` (VOICE, KENNEY,
  QA, FFMPEG, STYLE_MANIFEST) + `makeitreel/` (hub router). `canvas-2d-reel/` is
  a superseded contract-only stub; do not render with it.
- `work/` — per-short intermediates (`work/<name>/`: script, stills, QA reports,
  contact sheets, pre-mux `video.mp4`, technical `final.mp4`), tracked proof
  folders (`work/graph-plot/`, `work/breakdown/`, …) and `work/remotion-tmp`.
- `extra/` — `extra/static/` (the Remotion publicDir: fonts, Kenney packs),
  `extra/<name>/{voice,audio}/` (takes + mixes), `extra/fonts-staging/`;
  `extra/reference/` is **READ-ONLY**.
- `videos/` — delivery shelf: gate-passed renders only, readable file names.
- `docs/` — `VIDEOS.md` (delivery index), `SKILL-REPLICATION.md` (pack analysis),
  `PHASE0.md` and `MIGRATION-PLAN.md` (historical records — do not "fix" history).

## The 11 style packs

| Pack | Renderer | Status |
|---|---|---|
| `stickman-2d` | canvas 2D, four painters (flat / facets / voxel / cartoon chibi) | delivered `videos/bottle-pe.mp4` |
| `minimalistic-graphics` | canvas 2D line art | delivered `videos/bottle-pe-min.mp4` |
| `graph` | canvas 2D plot (`lib/plot.ts`) | still proof `work/graph-plot/` |
| `map-route` | canvas 2D map (`lib/map.ts`) | still proof `work/map-route/` |
| `kurzgesagt` | canvas 2D diagram (`lib/diagram.ts`) | still proof `work/kurzgesagt/` |
| `breakdown` | canvas 2D callouts (`lib/callouts.ts`) | still proof `work/breakdown/` |
| `dan-koe` | canvas 2D ink (`lib/ink.ts`) | still proof `work/dan-koe/` |
| `low-poly` | canvas 2D facets (`lib/facets.ts`) | delivered `videos/bottle-pe-low.mp4` |
| `minecraft` | canvas 2D voxels (`lib/voxels.ts`) | delivered `videos/bottle-pe-mc.mp4` |
| `zach-3d-films` | canvas 2D perspective (`lib/perspective.ts`) | delivered `videos/bottle-pe-zach.mp4` |
| `zach-d-films` | same engine as `zach-3d-films`, reel name | delivered `videos/bottle-pe-zach.mp4` |

## The two engines

- **Canvas 2D engine — `stickman-2d`.** Shared painter/rig/parallax/manifest
  modules; every one of the 11 packs above draws through it in Remotion.
  `choice-cut` (this-or-that loop) is the native canvas pack built on it.
- **three.js engine — `stickman-2d3d`.** Flat stickman billboards inside a real
  3D world; manual composer (no `@react-three/postprocessing` `<EffectComposer>`).
  Delivered `videos/rome.mp4`; all Kenney 3D assets go through this pack.

Neither engine is one of the 11 replicated families; both are native packs.

## Build pipeline (`work/<name>/`)

1. Script in `work/<name>/` (grammar in the pack's `references/`).
2. Voice + manifest: the pack's `scripts/voice.py` writes `voice.wav`,
   `words.json` and `extra/<name>/shotManifest.json` in one run.
3. Copy the pack's `templates/` into `src/videos/<name>/`, register in `Root.tsx`,
   then `npx tsc --noEmit` before any still.
4. Stills at `--gl=angle-egl`; look-check against the pack's `references/LOOK.md`.
5. SFX + mix → `extra/<name>/audio/mix.wav` (`src/tools/<name>/audio/mix.py`);
   then render, mux by stream index, gate, and deliver to `videos/<readable-name>.mp4`
   with a row in `docs/VIDEOS.md`.

## Hard rules

- **1080x1920 @ 30 fps**; h264 `yuv420p` (`yuvj420p` is rejected), `+faststart`.
- **Audio** AAC 48 kHz; **-14 LUFS ±0.5 integrated, true peak ≤ -1.5 dBTP**.
- **`--gl=angle-egl` on every still and render** — software WebGL fails here.
- **`TEMP`, `TMP`, `REMOTION_TMP` → `work/remotion-tmp`**; purge stale
  `remotion-webpack-bundle-*` dirs when a project is done.
- **Mux by stream index**: `-map 0:v:0 -map 1:a:0`; Remotion ships a silent track,
  and `-shortest` never decides the cut.
- **The gate must pass before `videos/`.** A failing render stays in
  `work/<name>/` next to the QA report that says why. No exceptions, no eyeballing.
- **Deterministic render**: no `Math.random`, `Date.now`, `requestAnimationFrame`
  or `devicePixelRatio`; frame N is a pure function. Seeded jitter only.
- Every pixel value scales with `height / 1920`.
- Python deps in a repo-local `.venv` (system python is PEP 668 managed); Node
  deps via `npm ci` from the lockfile — never hand-run `npm install`.

## Assets

Policy and decision order: `.opencode/skills/stickman-2d3d/SKILL.md` § Assets.
Audit with `python3 .opencode/skills/stickman-2d3d/scripts/need_assets.py --audit`
(orphans, duplicates, oversized files). Quality over quantity: every asset must
earn its place in the current short and pass the 270x480 silhouette test.

## Public surface

`README.md` (what it is, packs, gate, install), `llms.txt` (machine-readable
entry points), `install.sh` (links skill packs into `~/.claude/skills` and/or
`~/.config/opencode/skills`). Keep those three in sync with the tree.

## Conventions

- Language rule: **chat in Spanish, every artifact in English** (files, commits,
  docs, code comments).
- `extra/reference/` is read-only; the MIT provenance note lives in
  `.opencode/skills/stickman-2d3d/TEMPLATES-PROVENANCE.md`.
