---
name: makeitreel
description: MakeItReel — pick a style pack and produce a vertical short (reel, 9:16, 1080x1920 @ 30 fps). Use when the user asks for a vertical short / reel, a cartoon, low-poly, voxel, graph, map, or explainer video, or names any MakeItReel style (stickman, choice, minimal, kurzgesagt, breakdown, dan-koe, zach).
---

# makeitreel — entry point

MakeItReel is a code-driven factory for vertical shorts: every frame is drawn
by a deterministic renderer inside Remotion, so a short is script → data →
render, not an editing timeline. It ships eleven style packs over one shared
pipeline, plus a three.js engine (`stickman-2d3d`) and a scripted-choice loop
(`choice-cut`), and every finished short is a 1080x1920 @ 30 fps file that must
pass an executable QA gate before delivery.

## Pick a pack

| Pack | Makes | Say something like |
| --- | --- | --- |
| [stickman-2d3d](../stickman-2d3d/SKILL.md) | Flat 2D stickmen inside a cinematic 3D world, karaoke captions | "stickman short", "2D+3D", narrated story |
| [choice-cut](../choice-cut/SKILL.md) | Scripted binary-choice loop, one choice every 6.4 s | "this or that", "choose", decision reel |
| [stickman-2d](../stickman-2d/SKILL.md) | Flat side-scroller stickman story, four parallax bands | "stickman 2D", "side-scroller", "parallax" |
| [minimalistic-graphics](../minimalistic-graphics/SKILL.md) | Near-monochrome hairline line art, one accent | "minimal line art", "black and white motion" |
| [graph](../graph/SKILL.md) | One statistic plots itself while a number counts up | "graph", "chart", "count-up", "animated stat" |
| [map-route](../map-route/SKILL.md) | Map plate, self-drawing route, pin drop, ETA countdown | "map route", "from A to B", "ETA reel" |
| [kurzgesagt](../kurzgesagt/SKILL.md) | Warm flat-vector science explainer with pill labels | "science explainer", "how does X work" |
| [breakdown](../breakdown/SKILL.md) | Dark diagnostic teardown with numbered callouts | "breakdown", "post-mortem", "what went wrong" |
| [dan-koe](../dan-koe/SKILL.md) | Hand-drawn ink wash on a warm page | "ink wash", "hand drawn", "quiet story" |
| [low-poly](../low-poly/SKILL.md) | Faceted PS1-style flat-shaded polygons | "low-poly", "PS1", "retro 3D" |
| [minecraft](../minecraft/SKILL.md) | Voxel cubes assembling block by block | "Minecraft-style", "voxel", "blocky" |
| [zach-d-films](../zach-d-films/SKILL.md) | 3D-looking "what if" explainer, slow-motion force ripple | "what if", "could X stop Y", "zach d films" |
| [zach-3d-films](../zach-3d-films/SKILL.md) | Same engine as `zach-d-films`, under the reel name | "3D cartoon explainer", "zach 3D films" |

Route by what the frame must show, then **load the pack's `SKILL.md` and follow
it**. This file never restates a look contract; each pack owns its own.

## Fixed pipeline

Every pack converges on this shape; the owning `SKILL.md` has the exact
commands:

1. **Script** — entity ledger, then the script — `<pack>/SKILL.md` § Pipeline.
2. **Voice** — `voice.wav` + `words.json` — `<pack>/SKILL.md` § Voice;
   contract in [`../shared/VOICE.md`](../shared/VOICE.md).
3. **Templates** — copy into `src/videos/<name>/`, never edit the pack —
   `<pack>/SKILL.md` § Templates.
4. **Typecheck** — `npx tsc --noEmit` must pass before any still.
5. **Stills** — key frames with `--gl=angle-egl`, iterate —
   `<pack>/SKILL.md` § Stills.
6. **Audio** — SFX/mix to `extra/<name>/audio/mix.wav` —
   `<pack>/SKILL.md` § Audio; recipes in
   [`../shared/FFMPEG.md`](../shared/FFMPEG.md).
7. **Render** — `npx remotion render … --gl=angle-egl` —
   `<pack>/SKILL.md` § Render.
8. **Gate** — `<pack>/SKILL.md` § Gate (e.g.
   [`../stickman-2d/scripts/qa.py`](../stickman-2d/scripts/qa.py),
   [`../choice-cut/scripts/qa.py`](../choice-cut/scripts/qa.py),
   [`../stickman-2d3d/scripts/short_qa.py`](../stickman-2d3d/scripts/short_qa.py)).
   No pass, no delivery.
9. **Mux** — audio by stream index — [`../shared/FFMPEG.md`](../shared/FFMPEG.md).
10. **Deliver** — copy to `videos/` only after the gate passes —
    [`../shared/QA.md`](../shared/QA.md).

## Hard rules

- **1080x1920 @ 30 fps**, h264 `yuv420p`, AAC 48 kHz, `+faststart`.
- Loudness **-14 LUFS integrated, true peak ≤ -1.5 dBTP**.
- `--gl=angle-egl` on every still and render; software WebGL fails here.
- Point `REMOTION_TMP` at a big disk **before** bundling (each bundle copies
  `extra/static/` and is never auto-deleted).
- Mux by stream index (`-map 0:v:0 -map 1:a:0`); Remotion ships a silent track,
  so never `-shortest` blind.
- **The gate must pass before anything lands in `videos/`.**

## Assets

A missing texture follows the policy in
[`../stickman-2d3d/SKILL.md`](../stickman-2d3d/SKILL.md) § Assets (browser MCP
→ Kenney CC0 → `extra/static/` + provenance; never a placeholder). Audit before
delivery:

    python3 .opencode/skills/stickman-2d3d/scripts/need_assets.py --audit

## If you are not Claude Code

This `SKILL.md` is a plain Markdown instruction file. Read it, open the chosen
pack's `SKILL.md`, and follow the relative paths with your own file and shell
tools — there are no slash commands to type and no Claude-only APIs. A skill is
just a directory whose `SKILL.md` is the contract; `.opencode/` is this repo's
config folder, not a dependency on one agent.
