---
description: Pure flat 2D stickman short — no 3D world, no 3D assets
agent: build
---

# /stickman2D

Load `.opencode/skills/stickman-2d/SKILL.md` and follow it end to end for
`$ARGUMENTS`: pure flat 2D stickman characters — no 3D world, no 3D assets.

Guard: if that SKILL.md does not exist yet, say clearly that the 2D pack is
still being built, show the planned shot grammar in 3 lines, and stop. Do not
fall back to the 2D+3D pack and do not invent a look.

When the pack does exist, follow its pipeline (script → voice → templates →
typecheck → stills → render → mix → QA → mux → deliver).

Hard repo rules: 1080x1920 @ 30 fps, h264 yuv420p +faststart, AAC 48 kHz at
-14 LUFS; render with `--gl=angle-egl`; set `TEMP`, `TMP` and `REMOTION_TMP`
to `work/remotion-tmp`; mux external audio by stream index
(`-map 0:v:0 -map 1:a:0`); deliver to `videos/<name>.mp4` plus a
`docs/VIDEOS.md` row. The QA gate in `.opencode/skills/shared/QA.md` must pass
before delivery.

Reply in Spanish to the user; keep artifacts, code and filenames in English.
