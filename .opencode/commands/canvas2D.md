---
description: Deprecated canvas 2D entry — routes to choice-cut, the supported style
agent: build
---

# /canvas2D

The `canvas-2d-reel` skill is a documentation-only stub and is superseded: say
so to the user in one sentence, then route `$ARGUMENTS` to
`.opencode/skills/choice-cut/SKILL.md` and follow that pipeline end to end
(script → scenes → typecheck → stills → render → mix → QA → mux → deliver).

Explain that choice-cut is the supported flat canvas 2D style: scripted
prediction loop, one binary choice every 6.4 s, a 0.600 s hold of real audio
silence at each commitment, never tap-interactive. Do not try to render with the
stub and do not mix the two contracts.

Hard repo rules: 1080x1920 @ 30 fps, h264 yuv420p +faststart, AAC 48 kHz at
-14 LUFS; render with `--gl=angle-egl`; set `TEMP`, `TMP` and `REMOTION_TMP`
to `work/remotion-tmp`; mux external audio by stream index
(`-map 0:v:0 -map 1:a:0`); deliver to `videos/<name>.mp4` plus a
`docs/VIDEOS.md` row. The QA gate in `.opencode/skills/shared/QA.md` must pass
before delivery.

Reply in Spanish to the user; keep artifacts, code and filenames in English.
