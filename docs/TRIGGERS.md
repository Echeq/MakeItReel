# TRIGGERS — slash commands and trigger phrases

An agent fires a style pack when the user's wording matches the pack's
frontmatter `description`; the quoted phrases below are copied verbatim from
those descriptions, so matching is literal, not guessed. Slash commands are
shortcuts wherever one exists. The public hub is `makeitreel`; the in-repo
`/short` command routes through `cheap-animation`, whose decision tree mirrors
that table. Every pack's phrases are also mirrored in the hub description.

## Table 1 — slash commands

| Command | Loads | Description |
| --- | --- | --- |
| `/short` | `cheap-animation/SKILL.md`, then the chosen pack | Route a vertical-short idea to the right CheapAnimation style pack |
| `/choice-cut` | `choice-cut/SKILL.md` | Choice-cut short — flat canvas 2D scripted prediction loop with 6.4 s cycles |
| `/stickman2D3D` | `stickman-2d3d/SKILL.md` | Stickman 2D+3D short — flat 2D stickmen inside a cinematic 3D world |
| `/stickman2D` | `.opencode/skills/stickman-2d/SKILL.md` (in-repo; the external stick-figure engine is an optional local alternative) | Pure flat 2D stickman short — no 3D world, no 3D assets |
| `/breakdown` | `.opencode/skills/breakdown/SKILL.md` | 3D exploded view — a layered object comes apart, every part labelled with a leader line |
| `/canvas2D` | `choice-cut/SKILL.md` (the `canvas-2d-reel` stub is deprecated) | Deprecated canvas 2D entry — routes to choice-cut, the canvas 2D style |

## Table 2 — the style packs

| Pack | Slash command (or —) | Trigger words | Say this | Status |
| --- | --- | --- | --- | --- |
| `stickman-2d3d` | `/stickman2D3D` | "stickman short", "2D+3D animation", "in the stickman style" | Make a 3D stickman short about a courier crossing a flooded street. | ready |
| `stickman-2d` | `/stickman2D` | "stickman 2D", "stick figure reel", "cartoon what-if", "flat stickman shots" | Make a stickman 2D short where a night-shift baker keeps missing the last bus. | complete |
| `choice-cut` | `/choice-cut` | "this or that", "choose", "decision reel", "canvas choice short" | Make a this-or-that short: coffee or tea, and show what each choice costs. | in development |
| `minimalistic-graphics` | — | "minimalistic graphics", "minimal line art", "black and white motion graphics", "quiet progress reel" | Make a minimal line art short about someone learning to swim, one accent colour only. | in development |
| `graph` | — | "graph", "chart reel", "count-up number", "animated stat", "0 to 100K" | Make a chart reel where a count-up number lands on 100,000 steps walked this year. | in development |
| `map-route` | — | "map route", "animated map", "from A to B", "commute", "ETA reel" | Make an animated map route of my commute from home to the night shift. | in development |
| `kurzgesagt` | — | "kurzgesagt", "science explainer", "why is the sky blue", "how does X work" | Make a kurzgesagt-style science explainer on why the sky is blue. | in development |
| `breakdown` | `/breakdown` | "breakdown", "exploded view", "teardown", "what's inside", "annotated breakdown" | Break down a pair of wireless earbuds, six layers, and label the battery. | usable · conditions |
| `dan-koe` | — | "dan-koe", "ink wash", "hand drawn", "soft line art", "quiet story" | Make a dan-koe ink wash short, a quiet story about a father's old bicycle. | in development |
| `low-poly` | — | "low-poly", "low poly shorts", "faceted", "flat-shaded polygons" | Make a low-poly short about a lighthouse keeper in a storm. | in development |
| `minecraft` | — | "Minecraft-style", "voxel", "blocky animation", "build it block by block" | Make a Minecraft-style voxel short where a shelter builds itself block by block. | in development |
| `zach-d-films` | — | "zach d films", "3D cartoon explainer", "what if", "could X stop Y" | Make a zach d films 3D cartoon explainer: could a mattress stop a falling piano? | in development |
| `zach-3d-films` | — | "zach 3D films", "3D cartoon explainer", "could X stop Y", "what if short" | Make a zach 3D films what if short about a shopping trolley versus a speed bump. | in development |

The eleven replicated canvas-2D packs sit under the two native sibling packs at
the top: `stickman-2d3d` (the three.js engine) and `choice-cut` (the canvas
prediction loop). Both siblings have their own commands, `/stickman2D3D` and
`/choice-cut`.

**Status.** `stickman-2d3d` and `stickman-2d` are complete; `breakdown` is usable
with conditions (generic objects only, no brands or logos). Every other row is *in
development*: it may render — some have gate-passed examples, see
[docs/DEMOS.md](DEMOS.md) — but it is not supported, and its look, pipeline and
gate may change without notice. When you need one working example to copy,
start from `stickman-2d3d` and its row in the hub table.

## How it fires

1. **Exact command** — `/stickman2D`, `/choice-cut`, `/canvas2D` … and the agent
   loads that command's target `SKILL.md` and follows it end to end.
2. **Natural language** — no command: the agent matches the user's wording
   against these descriptions and reads `makeitreel/SKILL.md` first (or
   `cheap-animation/SKILL.md` under `/short`), then loads the one pack chosen.
3. Either way one pack only: packs compose through `style.json`, they never
   stack in the same short.
