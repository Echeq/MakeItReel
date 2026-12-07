# PUBLISHING — what MakeItReel tracks and what a clone rebuilds

> MakeItReel publishes the skills, the render sources and the documents: 875
> files, **7.6 MB**. The 12 GB working tree stays local because every ignored
> byte is either third-party reference material, a re-downloadable model, a
> render published elsewhere (`docs/DEMOS.md`), or generated state the pipeline
> reproduces (`work/`).

The ignore policy lives in the root `.gitignore`; every section below maps to a
section there. Nothing here changes the pipeline.

## What is tracked, and why

| Path | Why it is in the repo |
| --- | --- |
| `src/**` (minus `src/inspiration/`) | The Remotion compositions, the shared canvas-2D and three.js renderers, `Root.tsx`, `src/tools/`. The product. |
| `.opencode/**` | The 11 style packs, 2 engines and `shared/` — the skill system is the other half of the product. |
| `README.md`, `AGENTS.md`, `llms.txt`, `install.sh`, `LICENSE` | Public surface: what it is, how an agent works here, machine entry points, installer, MIT licence. |
| `docs/**` | Delivery index (`VIDEOS.md`), published links (`DEMOS.md`), phase records, this file. |
| `package.json`, `package-lock.json`, `tsconfig.json`, `remotion.config.ts` | `npm ci` must be able to rebuild `node_modules/` reproducibly. |
| `work/README.md` | The one tracked file under `work/`: it explains that the folder is local scratch, how to clean it and why deleting it is safe. |
| `videos/README.md` | The one tracked file on the delivery shelf: it explains the folder, so the directory survives a clone even though no render is committed. |
| `extra/static/fonts/`, `extra/fonts-staging/` | 91 KB and 62 KB of fonts. Cannot render captions without them. |
| `extra/<name>/shotManifest.json` | Small data manifests written by the voice step and consumed by the gate. |

`extra/static/<name>/words.json` is derived from the voice run and ignored with
the rest of the publicDir; regenerating the voice rewrites it.

## What is ignored, and how a clone restores it

| Ignored | Size | Restore |
| --- | --- | --- |
| `src/inspiration/` | 2.8 GB | Nothing — read-only third-party research (the Animacion reel factory), not ours to redistribute. |
| `extra/reference/` | 5.2 GB | Nothing — the MIT reference projects plus third-party footage. Read-only provenance: `.opencode/skills/stickman-2d3d/TEMPLATES-PROVENANCE.md`. |
| `node_modules/` | 1.8 GB | `npm ci` (lockfile name `animation-2d-3d`). Never `npm install`. |
| `.venv/`, `.venv-kokoro/`, `.uv-python/` | 559 MB | `python3 -m venv .venv && .venv/bin/pip install edge-tts numpy scipy pillow` (Python 3.14 here); `python3.12 -m venv .venv-kokoro && .venv-kokoro/bin/pip install kokoro-onnx==0.6.1`; `.uv-python/` is recreated by `uv` on first use. |
| `extra/kokoro/` | 338 MB | Download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the `model-files-v1.0` release of [thewh1teagle/kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx/releases) into `extra/kokoro/`, then run `sha256sum -c extra/kokoro/SHA256SUMS`. Expected: `beb0d184…f0df3a` (model, 325 MB) and `bca610b8…f1fbf7d` (voices, 27 MB). |
| `extra/*/{voice,voice2,voice_alt}/`, `extra/*/audio/`, `extra/**/*.wav` | ~120 MB | The pack's `scripts/voice.py` writes `voice.wav`, `words.json`, `shotManifest.json`; `src/tools/<name>/audio/mix.py` writes `mix.wav` (`-14 LUFS`, `-1.5 dBTP`). |
| `extra/static/**` minus `fonts/` | 124 KB | Kenney packs: browser MCP per `.opencode/skills/stickman-2d3d/SKILL.md` § Assets — `https://kenney.nl/assets/<pack>` → CC0 zip → unzip into `extra/static/<pack>/` → write `PROVENANCE.md`. No MCP: download manually. |
| `work/**` | 672 MB | Nothing — generated state, safe to delete, see `work/README.md`. Re-render to rebuild it: stills and `video.mp4`/`final.mp4` are frame-deterministic. `work/remotion-tmp/` is a cache and never needs restoring. |
| `videos/*.mp4`, `videos/*.{webm,mov,gif}` | 90 MB (94.2 MB of tracked weight) | Nothing — published externally, see `docs/DEMOS.md`. Re-render from `work/<name>/` and `src/videos/<name>/` if you need the bytes locally; the links belong in `docs/DEMOS.md`. |
| `.env*`, `*.pem`, `*.key`, `*.bak`, OS noise | — | Secrets never belong in the repo; `.bak` files are local hand-edit copies. |

## Measured sizes

`du -sh` on this checkout (ThinkPad T480, Dec 2026):

| Path | Size |
| --- | --- |
| whole tree | 12 GB |
| `extra/reference/` | 5.2 GB |
| `src/inspiration/` | 2.8 GB |
| `node_modules/` | 1.8 GB |
| `work/` | 672 MB |
| `extra/kokoro/` | 338 MB |
| `.venv*`, `.uv-python/` | 559 MB |
| `extra/*/{voice,audio}/` | ~120 MB |
| `videos/` | 90 MB |
| `.opencode/` | 4.3 MB |
| `docs/` | 76 KB |
| `extra/static/` | 124 KB |
| `extra/fonts-staging/` | 64 KB |

**Tracked: 875 files, 7,564,683 bytes (7.6 MB)** — 3.6 MB `src/`,
3.1 MB `.opencode/`, 0.8 MB everything else (including `work/README.md`).
Before `work/` was fully ignored the same tree tracked 909 files and
7,688,918 bytes; untracking its 35 documents (125,887 bytes), adding
`work/README.md` (1,020 bytes) and the doc edits in this commit give the 875
files above. The 94.2 MB of renders no longer counts: they are ignored and
linked from `docs/DEMOS.md`. A fresh `git init && git add . && git commit`
therefore lands under 10 MB.

## Verify the rules

The rules were checked without creating a `.git` in this tree: a throwaway
`git init` in `/tmp` was pointed at the checkout, and
`git check-ignore -v --no-index <path>` was run per category. Representative
results:

```
.gitignore:16:src/inspiration/   src/inspiration/Animacion/README.md
.gitignore:17:extra/reference/   extra/reference/Animation2D+3D/package.json
.gitignore:20:node_modules/      node_modules/react/index.js
.gitignore:28:extra/kokoro/     extra/kokoro/kokoro-v1.0.onnx
.gitignore:32:extra/*/voice*/   extra/rome/voice/words.json
.gitignore:38:extra/static/**   extra/static/rome/words.json
.gitignore:47:work/**           work/rome/qa/perframe.npz
.gitignore:47:work/**           work/rome/QA.md
.gitignore:47:work/**           work/rome/final.mp4
.gitignore:57:videos/*.mp4      videos/rome.mp4
.gitignore:58:videos/*.webm     videos/x.webm
.gitignore:62:videos/*.tmp*     videos/rome.tmp.mp4
```

`work/README.md`, `videos/README.md`, `docs/DEMOS.md`,
`extra/static/fonts/ArchivoBlack-Regular.ttf` and `src/Root.tsx` all come back
unignored, as intended — every other `work/` path is ignored, including the
Markdown documents that used to be tracked. `git ls-files` lists 875 files and
7,564,683 bytes; no PNG, MP4, WEBM, MOV, GIF, WAV, NPZ or `.pyc` survives.

## Before you publish

- [ ] `git status --ignored` shows `src/inspiration/`, `extra/reference/`, `extra/kokoro/`, all venvs and `node_modules/` fully ignored.
- [ ] No secrets: after `git add`, `git grep -InE '(api[_-]?key|secret|token)\s*='` is clean and no `.env*`, `*.pem`, `*.key` is staged.
- [ ] `python3 .opencode/skills/stickman-2d3d/scripts/need_assets.py --audit` clean: no missing asset, no orphan pack, no duplicate.
- [ ] `npx tsc --noEmit` exits 0.
- [ ] `./install.sh --dry-run` lists every pack once per target and touches nothing.
- [ ] `videos/` holds only ignored media plus the tracked `README.md`; every delivered short has a row in `docs/VIDEOS.md` and a link slot in `docs/DEMOS.md`.
- [ ] `sha256sum -c extra/kokoro/SHA256SUMS` passes locally (the hashes are quoted above, since the file itself is ignored).
- [ ] Fresh-clone smoke test: `npm ci && npx tsc --noEmit`, then one still with `--gl=angle-egl`.
- [ ] History size: `git count-objects -vH` stays near 10 MB; if it balloons, a large file bypassed these rules.
