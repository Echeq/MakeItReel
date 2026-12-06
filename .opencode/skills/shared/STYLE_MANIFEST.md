# STYLE_MANIFEST — schema and registry for CheapAnimation styles

Every style pack declares a manifest so renders, QA and audio tooling can be
driven generically. Keep it small; ~10 fields, all required unless noted.

## Schema

| Field | Type | Meaning |
|---|---|---|
| `name` | string | Style pack id, matches the skill directory name. |
| `status` | enum | `primary` \| `contract-only stub` \| `experimental` \| `retired`. |
| `renderer` | string | Rendering stack, e.g. `three.js in Remotion (composer: manual)` or `canvas2d in Remotion`. |
| `resolution` | string | Base render size, e.g. `1080x1920`. |
| `fps` | int | Frame rate, normally `30`. |
| `caption_mode` | string | Caption style and source, e.g. `karaoke words from words.json`. |
| `voice_default` | string | Default voice id for the style's language, from VOICE.md's table (e.g. `es-ES-AlvaroNeural`). |
| `env_kits` | list | Kenney packs (by slug) this style consumes, per KENNEY.md. |
| `camera_vocabulary` | list | Named camera moves the style's scenes may use (the shot language). |
| `audio_target` | string | Where the style writes its audio chain, e.g. `extra/<name>/audio/` (sfx synthesis + mix; recipes in `src/tools/<name>/audio/`), ending at the mux stage. |
| `qa_gate` | string | QA requirements this style must pass, per QA.md (normally: short_qa clean + loudness targets + safe area + sbs sheet sign-off). |

## Example — stickman-2d3d

```json
{
  "name": "stickman-2d3d",
  "status": "primary",
  "renderer": "three.js in Remotion (manual Composer, no <EffectComposer>)",
  "resolution": "1080x1920",
  "fps": 30,
  "caption_mode": "karaoke words from extra/<name>/voice/words.json",
  "voice_default": "es-ES-AlvaroNeural",
  "env_kits": ["train-kit", "nature-kit", "prototype-kit"],
  "camera_vocabulary": ["static", "slow-push-in", "pan-follow", "cut-on-word", "whip-pan"],
  "audio_target": "extra/<name>/audio/ (sfx synthesis + music bed + mix; recipes in src/tools/<name>/audio/) -> mux -map 0:v:0 -map 1:a:0 -> loudnorm -14 LUFS / -1.5 dBTP",
  "qa_gate": "short_qa.py clean (no unplanned black/white/frozen/pop) + -14 LUFS, -1.5 dBTP + safe area (top 220px / bottom 420px) + sbs_sheet.jpg signed off"
}
```

## Manifest — choice-cut

```json
{
  "name": "choice-cut",
  "status": "primary",
  "renderer": "canvas 2D in Remotion (React <canvas>, deterministic per-frame draw)",
  "resolution": "1080x1920",
  "fps": 30,
  "caption_mode": "karaoke word chunks from extra/<name>/voice/words.json (<=14 chars, 1-2 words)",
  "voice_default": "am_michael (Kokoro offline, .venv-kokoro, speed 0.95)",
  "env_kits": [],
  "camera_vocabulary": ["static", "2-frame-snap", "palette-invert", "scale-punch", "door-swipe"],
  "audio_target": "extra/<name>/audio/ (Kokoro voice + numpy SFX commit_tick/lose_thud/tally_ping -> mix -> loudnorm -14 LUFS / -1.5 dBTP)",
  "qa_gate": "scripts/qa.py clean (19 checks incl. 6.4 s cycle budget, 0.55-0.65 s silence per decision, determinism frame-hash) + contact sheet sign-off"
}
```

## REGISTRY

Registered styles (update this table when a new style pack is created or a
status changes):

Replicated from the `stick-figure` family in `src/inspiration/Animacion/.opencode/skills/` (symlinks to an external clone); these are native, versioned copies.

`status` repeats the owning pack's own declaration (a pack that declares no
`status:` line is registered `experimental` until it does, mirroring the
`minimalistic-graphics` row). `replicating` is a
transient registry-only state (pack directory mid-landing, no usable
`SKILL.md` yet): it is not a claim that the style can render — route to it only
after the pack writes its real status. No row currently carries `replicating`.

| Style | Local path | Renderer | Status | Look note |
|---|---|---|---|---|
| `stickman-2d3d` | `.opencode/skills/stickman-2d3d/` | `three.js in Remotion` | primary | 2D characters in a 3D world; three.js + Remotion; the reference implementation of the whole pipeline. |
| `choice-cut` | `.opencode/skills/choice-cut/` | `canvas2d in Remotion` | primary | Flat canvas-2D scripted prediction loop: a binary choice every 6.4 s, 0.60 s real silence, visible punishment, tally. Supersedes `canvas-2d-reel` for new work. |
| `canvas-2d-reel` | `.opencode/skills/canvas-2d-reel/` | `canvas2d in Remotion` (declared, unimplemented) | contract-only stub | Superseded by `choice-cut`; declared to exercise the manifest contract, no renderer implementation. Do not render with it until it has a real `status`. |
| `stickman-2d` (was `stick-figure`) | `.opencode/skills/stickman-2d/` | `canvas2d in Remotion` (painters: flat, facets, voxel, cartoon) | primary | Cartoon chibi world by default (`renderer: "cartoon"`, `lib/world.ts` + `lib/character.ts`): sky/sun/cloud/houses/road and a big-headed figure with face, bandana and shirt; canonical engine behind the 4 delivered shorts (`bottle-pe`, `-min`, `-low`, `-mc`). |
| `minimalistic-graphics` | `.opencode/skills/minimalistic-graphics/` | `canvas2d in Remotion` | experimental | Near-monochrome paper-and-ink hairline geometry, one accent event per beat, slow calm parallax; native pack, delivered `videos/bottle-pe-min.mp4` (gate 13/13). |
| `graph` | `.opencode/skills/graph/` | `canvas2d in Remotion` (plot) | implemented — canvas 2D plot renderer; still proof only (no delivered short yet) | Implemented `lib/plot.ts` (`renderer: "plot"`): a value grid + axis, one accent line that draws itself to its tip, and a big count-up number that lands on the final value; proof stills `work/graph-plot/plot_{30,210,400}.png` (12-17 tones, accent 1.3-1.7 % of frame). |
| `map-route` | `.opencode/skills/map-route/` | `canvas2d in Remotion` (map) | implemented — canvas 2D map renderer; still proof only (no delivered short yet) | Implemented `lib/map.ts` (`renderer: "map"`): pale map plate with a street grid, an accent L-shaped route that draws itself from start to destination, a pin drop and an ETA card; proof stills `work/map-route/map_{30,210}.png`. |
| `kurzgesagt` | `.opencode/skills/kurzgesagt/` | `canvas2d in Remotion` (diagram) | implemented — canvas 2D diagram renderer; still proof only (no delivered short yet) | Implemented `lib/diagram.ts` (`renderer: "diagram"`): three value bands over a dark navy field, a ring/arc diagram with arrows, and sliding pill labels naming the idea; proof stills `work/kurzgesagt/k_{60,300}.png` (5-7 tones, pills 2.3 % of frame, 0 % caption intrusion). |
| `breakdown` | `.opencode/skills/breakdown/` | `canvas2d in Remotion` (callout) | implemented — canvas 2D callout renderer; still proof only (no delivered short yet) | Implemented `lib/callouts.ts` (`renderer: "callout"`): header strip, two-column diagnostic panel with hatch fill, and numbered callouts with leader lines annotating one failure per beat; proof stills `work/breakdown/b_{60,300}.png` (8-9 tones, accent 1.13-1.18 %). |
| `dan-koe` | `.opencode/skills/dan-koe/` | `canvas2d in Remotion` (ink) | implemented — canvas 2D ink renderer; still proof only (no delivered short yet) | Implemented `lib/ink.ts` (`renderer: "ink"`): soft wash bands under a wobbly ink frame, a self-drawing underline and a hand-drawn figure on a warm off-white page; proof stills `work/dan-koe/d_{60,300}.png` (18-22 tones). |
| `low-poly` | `.opencode/skills/low-poly/` | `canvas2d in Remotion` (`renderer: "facets"`, `lib/facets.ts`) | implemented — canvas 2D facet renderer | PS1/N64 chunky pixels: flat-filled polygons, one fixed light and three quantised tones over the four-band scroll; delivered `videos/bottle-pe-low.mp4` (gate 13/13). |
| `minecraft` | `.opencode/skills/minecraft/` | `canvas2d in Remotion` (`renderer: "voxel"`, `lib/voxels.ts`) | implemented — canvas 2D voxel renderer | Blocky voxel build: cubes with three flat faces assemble block by block in whole-block scroll steps; delivered `videos/bottle-pe-mc.mp4` (gate 13/13). |
| `zach-d-films` | `.opencode/skills/zach-d-films/` | `canvas2d in Remotion (perspective)` | implemented — canvas perspective renderer (`renderer: "perspective"`, `lib/perspective.ts`) | 3D cartoon question-to-twist explainer on a real pinhole camera: blue studio sky, horizon at 0.44 of the frame, per-beat dolly, depth-scaled ground grid and lit boxes, red force ripple; delivered `videos/bottle-pe-zach.mp4` (gate 13/13). |
| `zach-3d-films` | `.opencode/skills/zach-3d-films/` | `canvas2d in Remotion (perspective)` | implemented — canvas perspective renderer (`renderer: "perspective"`, `lib/perspective.ts`) | Same engine and delivered short as `zach-d-films`, under the name used in the reel; not a separate look — delivered `videos/bottle-pe-zach.mp4` (gate 13/13). |
