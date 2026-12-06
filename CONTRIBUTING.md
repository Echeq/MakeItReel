# Contributing to MakeItReel

MakeItReel turns one sentence into a deterministic 9:16 vertical short
(1080x1920, 30 fps) rendered locally with Remotion. One canonical canvas 2D
engine and one three.js engine serve eleven style packs, and no short is
published until it passes an executable QA gate.

## Setup

```bash
git clone https://github.com/<owner>/MakeItReel.git
cd MakeItReel
npm ci

python3 -m venv .venv
.venv/bin/pip install edge-tts numpy scipy pillow

npx tsc --noEmit
```

`npm ci` installs from `package-lock.json`; never hand-run `npm install`.
Optional offline Kokoro voices use a separate interpreter:
`python3.12 -m venv .venv-kokoro && .venv-kokoro/bin/pip install kokoro-onnx==0.6.1`,
with the models in `extra/kokoro/` (ignored). `./install.sh` links the packs
into `~/.claude/skills` and/or `~/.config/opencode/skills`.

## The gate rule

A change that breaks template sync or the affected pack's QA gate is not
merged. The commands are executable and their exit code decides.

```bash
# template drift: 0 files changed, exit 0
python3 .opencode/skills/stickman-2d/scripts/sync_templates.py \
  --pack .opencode/skills/<pack> --check

# canvas packs: the 13-check gate on the muxed final.mp4
.venv/bin/python .opencode/skills/stickman-2d/scripts/qa.py work/<name>/final.mp4 \
  --words extra/<name>/voice/words.json \
  --manifest extra/<name>/shotManifest.json

# three.js engine: frame-level QA
.venv/bin/python .opencode/skills/stickman-2d3d/scripts/short_qa.py \
  work/<name>/final.mp4 work/<name>/qa
```

A failing render stays in `work/<name>/` next to the QA report that explains
why. It never reaches `videos/` and it is never committed.

## Adding a style pack

1. Create `.opencode/skills/<name>/` with a `SKILL.md` and a `style.json`
   (name, renderer, palette, bands, figure). Do not copy the engine.
2. Run `sync_templates.py --pack .opencode/skills/<name>` to generate the
   templates and `lib/style.ts` from `style.json`.
3. Render proof stills at `--gl=angle-egl`, compare them with the pack's
   `references/LOOK.md`, and attach them to the pull request.
4. Register the pack in `README.md` and `llms.txt`; add `docs/DEMOS.md` only
   when a proof is published. Status is "in development" by default.

Every pack owns its look, `style.json` and references. The shared engine, voice,
assets, QA and ffmpeg layers belong to `stickman-2d`/`shared`; fix them there,
never in a forked copy.

## Asset policy

- CC0 only. Kenney is the default source; keep
  `extra/static/<pack>/PROVENANCE.md` next to the files.
- `python3 .opencode/skills/stickman-2d3d/scripts/need_assets.py --audit` must
  be clean: no orphans, duplicates or oversized files.
- No third-party reference material. `extra/reference/` is read-only, ignored
  by git, and must not be copied from.
- No video files committed; published links go in `docs/DEMOS.md`.

## Language and commits

Every artifact is in English: code comments, docs, commits, issues and file
names. Commits are imperative and one concern each:

```text
fix(gate): reject yuvj420p pixel format
docs: explain the template drift check
```

## Questions

Open a GitHub Discussion or an issue. Report security problems privately as
described in [SECURITY.md](SECURITY.md); report conduct problems to the address
in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
