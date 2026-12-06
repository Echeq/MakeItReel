---
description: Stickman 2D+3D short — flat 2D stickmen inside a cinematic 3D world
agent: build
---

# /stickman2D3D

Load `.opencode/skills/stickman-2d3d/SKILL.md` and follow it end to end for
`$ARGUMENTS`: write the script → voice + karaoke word timings → copy templates
into `src/videos/<name>/` and register the composition → typecheck → stills
look-check → render → audio mix → QA → mux → deliver.

That pack owns the look: flat 2D stickman characters composited into a fully
3D rendered world, using Kenney CC0 assets (recolour the teal material when the
palette requires it), with karaoke captions. Read its STYLE_BIBLE before any
build; do not restate or shortcut it here.

Hard repo rules: 1080x1920 @ 30 fps, h264 yuv420p +faststart, AAC 48 kHz at
-14 LUFS; render with `--gl=angle-egl`; set `TEMP`, `TMP` and `REMOTION_TMP`
to `work/remotion-tmp`; mux external audio by stream index
(`-map 0:v:0 -map 1:a:0`); deliver to `videos/<name>.mp4` plus a
`docs/VIDEOS.md` row. The QA gate in `.opencode/skills/shared/QA.md` must pass
before delivery.

Reply in Spanish to the user; keep artifacts, code and filenames in English.
