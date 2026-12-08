# MakeItReel

**Turn one sentence into a finished 9:16 vertical video — free, offline, and reproducible.**

**No timeline. No subscriptions. No API keys.**

MakeItReel is a code-driven studio for vertical video: reels and shorts at 9:16
(1080x1920, 30 fps), rendered entirely on your own machine. It composes frames
in Remotion with a deterministic canvas 2D engine and a three.js engine, narrates
with offline Kokoro voices, and times every caption from real word boundaries.
There is no cloud render and no per-clip bill — a 40-second short is one local
command — and before any short is published it must pass an executable 13-check
gate.

## The packs

The canvas-2D style packs and the separate three.js engine share one manifest
grammar. A style pack ships a `SKILL.md`, a `style.json` and references; the
renderers live once in `stickman-2d/templates/` — the band engine the style packs
drive with their JSON, and the shot engine `stickman-2d` authors with a
per-short `shots.ts`. `breakdown` is its own three.js pack: a spec plus one
scene, no manifest.

### What works today

- **Supported today: [`/stickman2D3D`](docs/packs/stickman-2d3d.md)** — the three.js engine: full pipeline,
  gate, a delivered short, valid for real use.
- **Complete: [`/stickman2D`](docs/packs/stickman-2d.md)** — the canvas shot
  renderer: full pipeline, gate, two delivered shorts, and a settled shape (the
  engine in the pack + one `shots.ts` per short).
- **Usable, with conditions: [`/breakdown`](docs/packs/breakdown.md)** — the 3D
  exploded-view pack: full pipeline, gate and two demos, but it only draws
  **generic** objects (category titles, no brands, logos or trade dress).
- **In development: everything else** — every other canvas-2D pack (including
  `zach-d-films`) and the engines' shared tooling. They render and are tested
  with stills or examples, but their look, their pipeline and their gate are
  still moving; expect changes and no support.

Do not read a row below as a finished feature: [`/stickman2D3D`](docs/packs/stickman-2d3d.md) and
[`/stickman2D`](docs/packs/stickman-2d.md) are finished, [`/breakdown`](docs/packs/breakdown.md) is usable with
conditions (generic objects only), and the rest is still in development.

Slash commands are shortcuts; without one, say the trigger words and the agent loads that pack. Full list: [docs/TRIGGERS.md](docs/TRIGGERS.md).

| Pack | Status | What it makes | Trigger | Try it with |
| --- | --- | --- | --- | --- |
| [`/stickman2D3D`](docs/packs/stickman-2d3d.md) | ready | Three.js engine: flat stickman billboards in a real 3D world, narrated 9:16 short | "stickman short", "2D+3D animation", "in the stickman style" | `make a 3D stickman short about a courier crossing a flooded street` |
| [`/stickman2D`](docs/packs/stickman-2d.md) | complete | In-repo [`stickman-2d`](docs/packs/stickman-2d.md) canvas shot renderer: one drawn set per line, camera moves, whip cuts, 1-2 word captions. The external stick-figure engine is an optional local alternative, never required | "stickman 2D", "stick figure reel", "cartoon what-if" | `make a stickman 2D short where a night-shift baker keeps missing the last bus` |
| [`/choice-cut`](docs/packs/choice-cut.md) | in development | This-or-that loop that punishes the loser every 6.4 s | "this or that", "choose", "decision reel" | `make a this-or-that short: coffee or tea, and show what each choice costs` |
| [`minimalistic-graphics`](docs/packs/minimalistic-graphics.md) | in development | Near-monochrome line art with one accent per beat | "minimalistic graphics", "minimal line art", "quiet progress reel" | `make a minimal line-art short about a plant growing on a windowsill` |
| [`graph`](docs/packs/graph.md) | in development | One line draws itself; one number counts to its tip | "graph", "chart reel", "count-up number", "animated stat" | `make a graph short about my savings going from 0 to 100K` |
| [`map-route`](docs/packs/map-route.md) | in development | A route draws from A to B, a pin drops, an ETA counts down | "map route", "animated map", "from A to B", "ETA reel" | `make a map-route short from my flat to the office in 22 minutes` |
| [`kurzgesagt`](docs/packs/kurzgesagt.md) | in development | Warm flat-vector science explainer with pill labels | "kurzgesagt", "science explainer", "why is the sky blue" | `make a kurzgesagt-style short explaining why the sky is blue` |
| [`/breakdown`](docs/packs/breakdown.md) | usable · conditions | 3D exploded view of a **generic** object (category titles only, no brands or logos): a layered device comes apart, every part labelled with a leader line | "breakdown", "exploded view", "teardown", "what's inside" | `break down a pair of wireless earbuds, six layers, and label the battery` |
| [`dan-koe`](docs/packs/dan-koe.md) | in development | Ink-wash page, hand-drawn strokes, one earthy accent | "dan-koe", "ink wash", "hand drawn", "soft line art" | `make a dan-koe short about a fisherman who waits for the tide` |
| [`low-poly`](docs/packs/low-poly.md) | in development | Faceted flat polygons, one fixed light, three tones | "low-poly", "low poly shorts", "faceted", "flat-shaded polygons" | `make a low-poly short about a dog waiting for a train` |
| [`minecraft`](docs/packs/minecraft.md) | in development | Isometric voxel blocks, scrolls in whole-block steps | "Minecraft-style", "voxel", "blocky animation", "build it block by block" | `make a Minecraft-style short about building a shelter before night` |
| [`zach-d-films`](docs/packs/zach-d-films.md) | in development | 3D cartoon what-if with slow-motion impacts and a force ripple | "zach d films", "3D cartoon explainer", "what if", "could X stop Y" | `make a 3D cartoon short asking if a paper wall could stop a car` |

## Watch the demos

Renders are heavy, so no video file lives in the repository; the demo URLs —
including the five-look `bottle-pe` set kept as a development proof, not a
shipped feature — are in [docs/DEMOS.md](docs/DEMOS.md).

## Install

Two paths to the same result: five steps by hand, or one paste handed to your
agent. Linux/macOS below; on Windows run the same commands inside WSL2.

### Manual

1. Check ffmpeg, Node 18+ and Python 3.11+ (3.12 for the voice venv):

   ```bash
   ffmpeg -version | head -1 && node -v && npm -v && python3 --version
   ```

2. Clone and install the Node deps from the lockfile (never `npm install`):

   ```bash
   git clone https://github.com/Echeq/MakeItReel.git && cd MakeItReel && npm ci
   ```

3. Python has no `requirements.txt`: the scripts import four packages, and the
   offline voice needs its own 3.12 interpreter plus the Kokoro models:

   ```bash
   python3 -m venv .venv && .venv/bin/pip install edge-tts numpy scipy pillow
   python3.12 -m venv .venv-kokoro && .venv-kokoro/bin/pip install kokoro-onnx==0.6.1
   mkdir -p extra/kokoro
   base=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
   curl -L -o extra/kokoro/kokoro-v1.0.onnx "$base/kokoro-v1.0.onnx"
   curl -L -o extra/kokoro/voices-v1.0.bin "$base/voices-v1.0.bin"
   ```

4. Link the packs; `--dry-run` first, then auto mode into
   `~/.claude/skills` and/or `~/.config/opencode/skills` (create a missing
   target or force one with `--claude` / `--opencode`):

   ```bash
   ./install.sh --dry-run && ./install.sh
   ```

5. Verify: typecheck must exit 0, then render one frame of the 3D engine:

   ```bash
   export TEMP="$PWD/work/remotion-tmp" TMP="$PWD/work/remotion-tmp" REMOTION_TMP="$PWD/work/remotion-tmp"
   mkdir -p "$REMOTION_TMP" && npx tsc --noEmit
   npx remotion still src/index.ts Rome work/smoke.png --frame 30 --gl=angle-egl
   ```

   Open `work/smoke.png` (`xdg-open` on Linux, `open` on macOS). Captions stay
   empty until a voice run writes `rome/words.json`; the frame is the proof.

### One paste (let your AI do it)

Copy the block below into Claude Code, OpenCode or Cursor and send it as-is.

```text
Set up MakeItReel on this machine and verify it renders. Work in ~/Projects/MakeItReel.
Repository: https://github.com/Echeq/MakeItReel.git (clone it there if it is absent).
Install the Node dependencies with npm ci from the lockfile; never run npm install.
Create .venv and install edge-tts, numpy, scipy and pillow into it.
Create .venv-kokoro with Python 3.12 and install kokoro-onnx==0.6.1 into it.
Download kokoro-v1.0.onnx and voices-v1.0.bin from the model-files-v1.0 release of thewh1teagle/kokoro-onnx into extra/kokoro/.
Run ./install.sh --dry-run first, then ./install.sh.
Run npx tsc --noEmit and confirm the exit code is 0.
Set TEMP, TMP and REMOTION_TMP to work/remotion-tmp, then render a smoke frame:
npx remotion still src/index.ts Rome work/smoke.png --frame 30 --gl=angle-egl
If a step fails, stop and tell me the error — do not skip steps or invent fixes.
Then tell me which packs are linked and give me one example prompt to try.
```

### Requirements

**ffmpeg**, **Node 18+**, **Python 3.11+** (3.12 for the Kokoro venv), and a
Chrome/Chromium that Remotion can launch — on the reference ThinkPad T480 the
working flag is `--gl=angle-egl`. Setup downloads the offline Kokoro models
(about 340 MB into `extra/kokoro/`); CC0 Kenney packs are fetched later, only
when a short needs them. Nothing else: no API keys, no accounts, no cloud —
rendering and speech run on your machine. The packs are plain `SKILL.md` files
with no vendor lock-in: if you use another agent, point it at
`.opencode/skills/` and it can read every pack as-is.

## Use

Slash-command style, if your agent exposes commands:

```text
/make-reel low-poly "a dog waiting for a train"
/make-reel graph "my savings from 0 to 100K"
```

Plain language works the same way:

```text
make a minecraft short about building a shelter before night
make a this-or-that short about coffee or tea
```

The agent writes the script, generates the voice and word timings, builds the
scene, renders, runs the gate, and only then publishes the result outside the
repo. A render that fails stays in `work/<name>/` next to the QA report that
says why.

## The gate

This is the part that makes the output trustworthy. Every pack runs the same
executable QA gate on the final file — thirteen checks, no eyeballing:

1. Container and pixel format — 1080x1920, 30 fps, h264 `yuv420p` (`yuvj420p` is rejected)
2. `faststart` atom order
3. Loudness — −14 ±0.5 LUFS integrated, true peak ≤ −1.5 dBTP
4. Word pacing against real word timings
5. Silence share
6. Caption line length
7. Caption chunking
8. Shot length
9. Manifest sanity
10. Safe-area bounding box — content inside y 220–1500
11. Captions vs HUD collisions
12. Determinism — two renders, compared by sha256
13. Static-frame run ≤ 2 s

*a frame that fails the gate is never published.*

## How it is built

```text
src/                  Remotion source: compositions, six canvas painters, three.js engine
.opencode/skills/      eleven style packs: SKILL.md, style.json, references, demo
work/                  per-short workspace: scripts, stills, QA reports, contact sheets
extra/                 assets: fonts, voice takes, audio mixes, shot manifests, reference (read-only)
videos/                local staging only — published copies live outside the repo
```

### Where things go

- `src/` — the Remotion source: compositions, painters, both engines.
- `.opencode/skills/` — the style packs: `SKILL.md`, `style.json`, references, demo.
- `work/` — local scratch, git-ignored, safe to delete (see `work/README.md`).
- `videos/` — delivery: the MP4s are published externally, links in `docs/DEMOS.md`.

One canonical engine; the renderer lives in `stickman-2d/templates/`, and
`src/engine/composition/` loads each pack's `style.json` at build time. There is
no per-pack copy to generate or drift-check. The voice is offline Kokoro (or
edge-tts), with sample-accurate
word timings, so captions are karaoke-timed from real boundaries. Assets follow a
strict policy: local catalogue first, then browser fetch of CC0 Kenney packs,
otherwise stop and ask; `need_assets.py --audit` reports orphans, duplicates and
oversized files. On the reference machine a 40 s canvas short renders in about
60 s, a 41 s three.js short in about 200 s, with peak RSS around 2 GB.

## Credits

Built on [Remotion](https://www.remotion.dev/), [three.js](https://threejs.org/)
and [Kokoro](https://github.com/hexgrad/kokoro) for offline speech. CC0 assets
come from [Kenney](https://kenney.nl/). The eleven visual families were built in
this repository: measured word timings, a deterministic canvas, staged props per
line, `yuv420p` enforced, and static tails measured and capped.

## Licence

MIT.
