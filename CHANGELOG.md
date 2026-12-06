# Changelog

All notable changes to MakeItReel are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-06

### Added

- Eleven style packs: `stickman-2d`, `minimalistic-graphics`, `graph`,
  `map-route`, `kurzgesagt`, `breakdown`, `dan-koe`, `low-poly`, `minecraft`,
  `zach-3d-films` and `zach-d-films`, each with a `SKILL.md`, a `style.json`,
  references, a demo and generated templates.
- Two engines: the canvas 2D engine shared by the canvas packs, and the three.js
  engine for flat stickmen inside a real 3D world.
- A 13-check executable QA gate on the muxed file: container and pixel format,
  `faststart`, loudness, word pacing, silence share, caption line length,
  caption chunking, shot length, manifest sanity, safe-area bounding box,
  captions vs HUD collisions, determinism and static-frame runs.
- Template sync and drift detection: `sync_templates.py --pack` generates a
  pack from its `style.json`, `--check` fails on drift.
- Offline voice: Kokoro (`kokoro-onnx`) or edge-tts, with word-level timings
  that drive karaoke captions.
- Asset policy and audit: CC0 Kenney assets with provenance, and
  `need_assets.py --audit` for orphans, duplicates and oversized files.

### Changed

- The repository is published as MakeItReel, with one canonical canvas engine
  and per-pack `style.json` files instead of forked renderers.
- Audio is muxed by stream index so Remotion's silent track never decides the
  cut; renders are delivered at 1080x1920, 30 fps, h264 `yuv420p`, AAC 48 kHz.

### Fixed

- The pixel format is forced to `yuv420p`; `yuvj420p` is rejected by the gate.
- Rendering is deterministic: no `Math.random`, `Date.now`,
  `requestAnimationFrame` or `devicePixelRatio` in frame code, and static tails
  are measured and capped.

### Known limitations

- Only `/stickman2D3D` is production-ready and supported.
- Every other pack is in development: it renders and is checked with stills or
  examples, but its look, pipeline and gate may change without notice.
- Renders are published externally; no video file is stored in this repository.
  Links and status live in [docs/DEMOS.md](docs/DEMOS.md).
