# Phase 0

> Note (published as MakeItReel): the project in this file is now MakeItReel;
> `CheapAnimation` survives only in these historical absolute paths and in older
> commit history. Everything below is kept as the record of how the environment
> was proven — do not update its paths or counts.
>
> Note (2026-12-03): the repo was restructured per docs/MIGRATION-PLAN.md; paths below are as of Phase 0 (pre-restructure). `public/` is now `extra/static/`, `resources/` → `extra/reference/`, `scripts/` → `src/tools/`, `out/` was split into `work/` and deleted, per-video voice/audio takes moved to `extra/<name>/`.
>
> Paths from the setup phase reference an external kit that is not part of this repository.

## Skills path

Decision: project-local skills live in the **plural** directory
`.opencode/skills/<skill-id>/SKILL.md` (OpenCode V2 convention).

Source: https://opencode.ai/docs/skills — verbatim doc line:

> Put a `SKILL.md` file in `.opencode/skills/<skill-id>` and describe when to
> use it in `description`.

The docs' discovery table lists Project scope as `.opencode/skills`. This
matches the working source project
`resources/Animation2D+3D/.opencode/skills/cartoon-3d-short/SKILL.md`.

Expected layout:

```
.opencode/skills/<skill-id>/SKILL.md
```

Frontmatter fields in `SKILL.md`:

- `name` — display only; the skill ID comes from the directory name
  (kebab-case recommended).
- `description` — required for model discovery.
- optional `metadata.opencode.autoinvoke: false` — prevents auto-triggering.

Alternative convention to avoid: the singular form `.opencode/skill/` is NOT
a documented discovery location.

## Voice timing

Karaoke captions need per-word timings `{"w": word, "s": start_seconds, "e": end_seconds}`.

### Primary TTS: edge-tts (online)

edge-tts emits `WordBoundary` events during synthesis that give sample-accurate
per-word offsets into the returned audio. This is the mechanism already used by
`resources/Animation2D+3D/scripts/voice_tts.py` (see `boundary="WordBoundary"` on
the `edge_tts.Communicate(...)` call and the `chunk["type"] == "WordBoundary"`
branch in the stream loop). Requires internet access.

### Piper verdict: per-word timestamps NOT built-in (offline fallback is phoneme-only)

Source: https://github.com/OHF-Voice/piper1-gpl (active successor to the archived
rhasspy/piper; `pip install piper-tts`, MIT).

- The CLI (`docs/CLI.md`) produces audio only (WAV bytes / playback); no timing
  options at all.
- The Python API (`docs/API_PYTHON.md`) returns `AudioChunk` objects containing
  audio data; no word, token, or text timestamps in the documented interface.
- Piper *does* have experimental audio alignments (`docs/ALIGNMENTS.md`,
  "Experimental support for audio alignments"): after patching the voice ONNX
  model (`python3 -m piper.patch_voice_with_alignment model.onnx`, or
  `PiperVoice.load(..., include_alignments=True)` with the `onnx` package via
  `pip install piper-tts[alignment]`), `AudioChunk` exposes
  `phonemes` / `phoneme_ids` / `phoneme_id_samples` / `phoneme_alignments` —
  the number of audio samples per **phoneme id**, intended for viseme/mouth
  animation.

Verdict: **not built-in / unverified as a word-timing source.** Piper gives no
per-word timestamps; only experimental phoneme-level sample counts, which would
require a custom phoneme→word mapping layer (regrouping espeak-ng phonemes by
their source word) plus patched voice models. Treat Piper as a suitable offline
*audio* fallback, but not a ready source of `{"w","s","e"}` word timings.

### Fallback alignment for user-provided audio: faster-whisper

For audio the user supplies (unknown text, no TTS boundary events), align words
by transcribing with word timestamps:

Install:

```sh
pip install faster-whisper
```

Minimal recipe:

```python
from faster_whisper import WhisperModel

model = WhisperModel("base", device="cpu", compute_type="int8")  # good fit for a 4-core T480
segments, info = model.transcribe("audio.wav", word_timestamps=True)

words = []
for segment in segments:
    for w in segment.words:
        words.append({"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)})
```

Notes:

- `word_timestamps=True` makes faster-whisper align each recognized word to the
  audio, producing `start`/`end` (seconds) per word — exactly the karaoke
  `{"w","s","e"}` shape after the mapping above.
- Since it transcribes the text too, it works on user-provided audio whose
  script is unknown. If the expected script is known, compare/diff the
  transcribed words against it and fall back to even time distribution over the
  known words when recognition diverges badly.
- Model size for a 4-core ThinkPad T480 CPU: `base` (~140 MB) is the
  recommended default; `small` (~460 MB) is noticeably more accurate but slower;
  both run with `compute_type="int8"`. `tiny` is fastest but error-prone.

## Skeleton

The Remotion project skeleton was scaffolded at the repo root, mirroring
`resources/Animation2D+3D` (which remains read-only reference material; nothing under
`resources/` was created, modified or deleted).

### Created at repo root

- Directories: `src/`, `scripts/`, `public/`, `work/`, `out/`, `.opencode/skills/`
  (plural form, per the skills path decision recorded in this file: skills live in
  `.opencode/skills/<skill-id>/SKILL.md`).
- `tsconfig.json` — copied as-is from the source project.
- `package-lock.json` — copied as-is, so `npm install` reproduces the verified
  dependency set.
- `package.json` — copied and adapted: dependencies, devDependencies and the
  `studio`, `render`, `stills`, `typecheck` scripts are kept intact from the source.
  Only the `description` was adapted. The `name` stays `animation-2d-3d` on purpose:
  it must match the root name inside the copied `package-lock.json`, otherwise
  `npm ci` would reject the lockfile.
- `src/index.ts` — same boilerplate as the source (`registerRoot(Root)`).
- `src/Root.tsx` — adapted to a minimal valid state. The source file registers
  `BridgeShort` (`src/videos/bridge/`) and `GtaTrailer` (`src/videos/gta/`), whose
  template directories are NOT copied yet. This file instead registers a single
  placeholder composition:
  - id `PlaceholderShort`, a static `AbsoluteFill` div,
  - `durationInFrames={30}`, `fps={30}`, `width={1080}`, `height={1920}`,
  - no imports of missing template dirs (`src/videos/*`), so `tsc --noEmit` and
    `remotion stills` can run now without unresolved imports.

### Not copied (intentionally)

- `node_modules/`, the source's `.opencode/`, `work/`, `out/` contents,
  `public/bridge/kenney` assets, and the source's `README.md` / `AGENTS.md`.
- `src/videos/` — the bridge and gta template files arrive with later subtasks.

### Known dangling script references (left intact, to be satisfied later)

- `npm run render` targets composition `BridgeShort`, which does not exist yet
  (placeholder `PlaceholderShort` is registered instead). Render the placeholder via
  `npx remotion render src/index.ts PlaceholderShort out/x.png --frames=0-0
  --gl=angle-egl` if a still is needed before the real templates arrive.
- `npm run stills` runs `scripts/bridge-stills.mjs`, which is not copied yet — the
  `scripts/` directory is currently empty.
- `npm run studio` works as-is against `src/index.ts`.

### Pending commands for the next session

```bash
npm install          # from the copied package-lock.json (verified dependency set)
npx tsc --noEmit     # typecheck the minimal skeleton
```

## Smoke render

Attempted on this machine (ThinkPad T480, 4-core, Intel UHD 620, no dGPU) to
prove the scaffolded skeleton renders. Result: **rendering WORKS**. All steps
ran from the repo root. Nothing under `resources/` was touched.

### 1. Dependencies — SUCCESS

```bash
npm ci --no-audit --no-fund
```

Output: `added 266 packages in 5s` (warm npm cache). One warning, harmless here:

```
npm warn install-scripts 1 package has install scripts not yet covered by allowScripts:
npm warn install-scripts   esbuild@0.28.1 (postinstall: node install.js)
```

Verified the esbuild binary works anyway: `./node_modules/.bin/esbuild
--version` → `0.28.1` (the platform package ships the binary; the skipped
postinstall only re-checks it).

### 2. Typecheck — SUCCESS

```bash
npx tsc --noEmit
```

Exit 0, no output.

### 3. Single-frame still — SUCCESS on first attempt

Environment set first (Remotion bundles copy `public/` into TEMP and never
delete it; point all three at a big writable disk):

```bash
export TEMP=/home/echeq/Projects/CheapAnimation/work/remotion-tmp
export TMP=/home/echeq/Projects/CheapAnimation/work/remotion-tmp
export REMOTION_TMP=/home/echeq/Projects/CheapAnimation/work/remotion-tmp
npx remotion still src/index.ts PlaceholderShort out/smoke_still.png --gl=angle-egl
```

Exit 0. First run downloaded Remotion's `Headless Shell` (~102 MB), bundled,
then `Rendered 1/1` → `out/smoke_still.png`. `--gl=angle-egl` was accepted
as-is by remotion 4.0.544 (no flag-syntax adjustment needed); vulkan and the
default GL backend did NOT need to be tried.

### 4. Output verification — SUCCESS

```bash
ffprobe -v error -select_streams v:0 -show_entries stream=width,height,codec_name -of csv=p=0 out/smoke_still.png
# → png,1080,1920
```

`out/smoke_still.png` exists, is a PNG, 1080x1920, ~51 KB.

### Cleanup notes

- `work/remotion-tmp` only holds `node-compile-cache` (~2.6 MB); the bundle
  cache lives elsewhere and disk has ~130 GB free. No bundle dirs to purge.
- Chrome Headless Shell binary was cached by Remotion outside the repo
  (standard `~/.remotion`-style location) and is reused on later renders.

### Exact next-session command sequence

Nothing render-related is pending. For future renders (and to re-run this
smoke test) the proven invocation is:

```bash
cd /home/echeq/Projects/CheapAnimation
export TEMP=/home/echeq/Projects/CheapAnimation/work/remotion-tmp
export TMP=/home/echeq/Projects/CheapAnimation/work/remotion-tmp
export REMOTION_TMP=/home/echeq/Projects/CheapAnimation/work/remotion-tmp
npx remotion still src/index.ts PlaceholderShort out/smoke_still.png --gl=angle-egl
```

Note the npm `allowScripts` warning above: if a future dependency's postinstall
is actually needed (native builds), approve it explicitly via
`npm install-scripts approve <pkg>` rather than assuming it ran.

## Verification

Final structural verification pass over the deliverable set (2026-12-02,
read-only checks plus this append). Result: **ALL PASS**.

| # | Check | Result | Notes |
|---|---|---|---|
| 1 | File inventory | PASS | Repo root: AGENTS.md, package.json, package-lock.json, tsconfig.json, src/index.ts, src/Root.tsx (minimal `PlaceholderShort`), out/smoke_still.png, node_modules/, docs/PHASE0.md with all four sections (Skills path, Voice timing, Skeleton, Smoke render). Skills tree: cheap-animation/SKILL.md (102 lines, hub router, never inlines, Spanish-chat rule); stickman-2d3d/SKILL.md (119 lines), references/STYLE_BIBLE.md (153 lines), TEMPLATES-PROVENANCE.md, sandbox_index_example.tsx, SCRIPT_example.md, 13 template ts files (Bridge.tsx, world.ts, cast.ts, toon.ts, story.ts, build.ts, paint.ts, shade.ts, cardshade.ts, lights.ts, ink.ts, lensblur.ts, grade.ts) + captions.tsx + templates/audio/ (8 files incl. cues.md) + 6 scripts. canvas-2d-reel: SKILL.md (contract-only stub) + references/CONTRACT.md. shared: SKILL.md (`autoinvoke: false`), VOICE.md, KENNEY.md, QA.md, FFMPEG.md, STYLE_MANIFEST.md. No missing files. |
| 2 | Placeholder scan | PASS | `grep -rni "TODO\|TBD\|FIXME\|placeholder text"` over skills/docs/AGENTS.md: zero matches. src/Root.tsx `PlaceholderShort` is intentional and exempt. templates/captions.tsx contains no "placeholder" mention. |
| 3 | Language check | PASS | Skill/docs content is English. Spanish chat rule appears only in cheap-animation/SKILL.md (2 lines) and AGENTS.md. One benign hit: canvas-2d-reel/references/CONTRACT.md line 148 mentions the source project's "Kokoro Spanish TTS" — historical note, not the chat rule. |
| 4 | Typecheck | PASS | `npx tsc --noEmit` with TEMP/TMP/REMOTION_TMP set to work/remotion-tmp → exit 0. |
| 5 | resources/ integrity | PASS | Zero real files under resources/ modified today (`find -newermt "2026-12-02 00:00" -type f ! -type l` → 0 hits). 51 symlink/dir entries updated today are environment-created known artifacts (resources/Animacion/.opencode/skills/* symlinks to ~/.claude-animation-skills, .venv/bin python symlinks, node_modules/.bin links) — targets outside the repo, contents untouched. |
| 6 | Cross-references | PASS | stickman-2d3d/SKILL.md references resolve: templates/captions.tsx exists, all 5 ../shared/*.md exist, all scripts/templates it names exist. cheap-animation/SKILL.md routes to existing stickman-2d3d and canvas-2d-reel skills. STYLE_MANIFEST.md REGISTRY lists `stickman-2d3d` (primary) and `canvas-2d-reel` (contract-only stub). |

Failure items: none.
