# Architecture — hexagon inside a modular monolith

Target design for the refactor approved by the owner. Status: **approved and
implemented** — a map plus the measured outcome. Every phase was gated by the
same invariance test so the tree moved without changing a single rendered pixel.

## Why

Three duplications, measured before the refactor:

| Symptom | Measurement | Root cause |
| --- | --- | --- |
| Engine copied into every pack | 227 files under `.opencode/skills/*/templates/lib`, only 39 distinct hashes (≈82 % duplication); `draw.ts`, `text.ts`, `layout.ts`, `words.ts`, `manifest.ts` exist 12 times each | A pack is a copy of the engine plus a look |
| Pipeline re-documented | 1,496 lines across 16 `SKILL.md`; each one re-explains script → voice → stills → render → gate → mux | No single executable pipeline to point at |
| Voice and gate written twice | `voice.py` (stickman-2d), `voice.py` (choice-cut), `voice_tts.py` (stickman-2d3d); `shared/QA.md` plus two pack-level `QA.md` | Two engines, each carrying its own tooling |

An adapter alone does **not** remove copies: wrapping twelve identical `draw.ts`
files in twelve adapters leaves twelve copies plus twelve wrappers. Only one core
plus per-pack **configuration** collapses them — hence a hexagon in one package.

## Layer map

```
src/
  engine/
    core/            # scene types, painters, layout, text, words, manifest
      scene.ts       # Scene + Line + Word + ShortSpec
      pipeline.ts    # the facade: script → voice → render → gate → deliver
      registry.ts    # the one growing list: id → adapter
    ports/           # interfaces only, zero imports outside this folder
      renderer.ts  voice.ts  gate.ts  assets.ts
    adapters/
      renderer/canvas2d/   # flat, facets, voxel, cartoon, ink, plot, map…
      renderer/threejs/    # stickman-2d3d
      voice/kokoro/  voice/elevenlabs/  voice/recording/
      gate/ffprobe/  gate/loudness/  gate/silhouette/  assets/kenney/  assets/repo/
  videos/
    <short>/         # data only: story.ts, manifest.json, words.json, config.json
.opencode/skills/
  <pack>/            # SKILL.md + style.json + references/ only
```

Hard split: `core` knows the ports; `adapters` know one concrete tool each;
`videos` are data; skills are prose plus `style.json`.

## The ports

```ts
export interface Renderer {
  readonly id: string;
  draw(scene: Scene, ctx: CanvasRenderingContext2D): void;
}
export interface Voice {
  synthesize(lines: Line[]): Promise<{ wav: string; words: Word[] }>;
}
export interface Gate {
  check(final: FinalVideo): Promise<Report>; // Report: { ok, checks[], failures[] }
}
export interface Assets {
  resolve(name: string): string | Missing;   // Missing: { kind: "missing"; name; queried: string[] }
}
```

**The manifest is NOT a port.** `manifest.json` is a validated data contract
(`core/manifest.ts` owns the schema and `validateManifest`). It never gets an
interface, an adapter, or a per-style variant: a manifest that differs per style
is the duplication this refactor exists to delete.

## Dependency rules

Each line is checkable by a lint or a grep, and each is a merge blocker:

1. `core → ports` only. `core` imports no adapter and no third-party tool.
2. No `adapters/X → adapters/Y`. Adapters compose through `core` types or not at all.
3. `src/videos/*` imports only `core/pipeline` and `core/scene` — never an adapter, never `lib/`.
4. `.opencode/skills/**` imports **no code**. A skill declares `style.json` and prose; it never ships `.ts`.
5. One `package.json`, no workspaces, no `packages/*`. The hexagon is a folder boundary, not a deployment boundary.

## The registry

```ts
export const RENDERERS: Record<StyleId, Renderer> = { flat, facets, voxel, cartoon, ink, plot, map };
export const VOICES: Record<VoiceId, Voice> = { kokoro, elevenlabs, recording };
```

One plain object per port, one file, grown by adding a line. A registry beats an
abstract factory here: there is one axis of variation at a time (style or voice),
no product families and no per-consumer product choice — the call site always has
an id from data. A factory adds a class to name a decision the registry already
stores as data, and hides the list we want to see grow.

## The facade

`src/engine/core/pipeline.ts` is the one place that runs the whole track:

```ts
export async function produce(spec: ShortSpec): Promise<Delivered>;
// resolve style + voice + gate from the registry, synthesize, draw frames,
// render, gate, mux, deliver to videos/<name>.mp4 and append the VIDEOS row.
```

With a facade, a `SKILL.md` documents only what makes its pack different — the
look, the shot grammar, the trigger words — never the order of operations, the
ffmpeg flags or the loudness target. Those live in code, once.

## Migration phases

Every phase ends with the **invariance test**: `tsc --noEmit` reports 0, the
pilot still hash equals the phase-0 baseline, and the gate stays green.

| # | Move | Risk | Invariance test |
| --- | --- | --- | --- |
| 0 | Capture golden stills + SHA-256 for every delivered short; commit `work/architecture/baseline.json` | None (read-only) | Baseline file reproduces on a second run |
| 1 | Create `ports/` + `core/`, move `draw/text/layout/words/manifest` verbatim; one pack as pilot | Ambient relative imports break | tsc 0, pilot still hash identical |
| 2 | Wrap the canvas engine as one `Renderer` adapter (per painter family, not per style) | Adapter turns into a god object | Pilot hashes identical, gate green |
| 3 | Replace `templates/lib` with `style.json` painter selection; delete template copies pack by pack | A pack loses a bespoke drawing | Each pack's hash equals its own baseline before its folder is deleted |
| 4 | Port voice + gate into adapters; retire duplicate scripts | TTS timing drift changes captions | `words.json` word timings identical, gate report fields identical |
| 5 | **Done** — Registry, generated `Root.tsx`, single `ShortVideo` component (`61b59e5`, `e968fce`) | Registry drifts from folders | A test asserts every `src/videos/*` has exactly one entry; composition count and `durationInFrames` unchanged |
| 6 | **Done** — Retire `sync_templates.py`, shrink `SKILL.md` to differences, final full gate (`b621f16`, `4518c0b`, `42ae3ac`, `a9244e3`, `efd0bbc`) | Docs drift from reality | Full render, gate green; every removed doc line is pipeline boilerplate |

Phases 5 and 6 changed **244 files, 54,766 deletions, 5 insertions**.
`stickman-2d/templates/` is now the only renderer: each canvas pack is
`style.json` + documentation, and `src/engine/composition/` loads that style into
the canonical stage. `sync_templates.py` is gone because there is nothing left to
sync.

## Anti-patterns for this repo

- **Abstract factory per style.** One axis of variation, chosen from data. Registry.
- **Template-method class hierarchies.** `BaseStyle` with `renderHeader()` hooks recreates the copy problem in inheritance form.
- **Microservices or pnpm workspaces.** One package, one `tsc`, one lockfile; the boundary is folder discipline, not a build graph.
- **Adapting the manifest.** It is a data contract. An adapter that understands a style-specific manifest key has moved style knowledge into the wrong layer.

## Before vs target

| Before | Target |
| --- | --- |
| `.opencode/skills/<pack>/templates/lib/*` (227 files, 39 unique) | Deleted: `stickman-2d/templates/` is the one renderer; `style.json` selects the painter |
| Each pack ships its own `Video.tsx`, `Bridge.tsx` | Packs ship no code; `src/engine/composition/ShortVideo` is shared |
| `scripts/sync_templates.py` copies lib into packs | Retired; nothing to sync |
| `Root.tsx` hand-edited per short (≈40 import lines per short) | Generated from the registry at load time |
| `src/videos/<short>/` holds code + data | Data only (`story.ts`, `manifest.json`, `words.json`, `config.json`) |
| Voice/gate scripts duplicated per engine | One adapter per implementation, behind `ports/` |
| `SKILL.md` re-documents the pipeline (1,496 lines) | Prose covers differences; the facade covers the rest |
