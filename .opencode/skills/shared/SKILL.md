---
name: shared
description: Shared reference layer for CheapAnimation style packs: voice abstraction, Kenney CC0 assets, QA, ffmpeg/T480 recipes, style manifest schema. Load on demand, not automatically.
metadata:
  opencode:
    autoinvoke: false
---

# shared — reference layer for CheapAnimation style packs

This skill is NOT a style. It is a shared reference layer that style-pack skills
consume by path (`extra/reference/`, `VOICES.md`, etc. are read on demand). It holds the
conventions every style must honour: the caption contract, voice tooling, Kenney
asset usage, QA gates, and T480/ffmpeg recipes.

## Files

- **VOICE.md** — voice abstraction: `words.json` schema; edge-tts primary; user
  audio via faster-whisper; Piper offline fallback; caching rules for line audio.
- **KENNEY.md** — CC0 license note, pack list + download URLs, 3D vs 2D formats,
  three.js import workflow, recolour and silent-skip gotchas, starter set.
- **QA.md** — QA checklist for a finished short: black/white/frozen/pop checks,
  side-by-side sheets, loudness targets, safe area, deliverable spec.
- **FFMPEG.md** — T480 render/mux recipes: `--gl=angle-egl`, temp-disk
  management, mux with `-map`, loudnorm two-pass, 2K scale flag.
- **STYLE_MANIFEST.md** — manifest schema (~10 fields), filled example for
  `stickman-2d3d`, and the REGISTRY of registered styles.

## Rules

- `extra/reference/` in the repo root is READ-ONLY: never modify it; you may read from
  it (e.g. `extra/reference/Animation2D+3D/scripts/voice_tts.py` is the reference
  voice implementation).
- Every style pack must produce the unified caption contract (`words.json`) and
  pass the QA gate in QA.md before a short is called done.
- Reference these files by path from style packs; do not copy their content.
