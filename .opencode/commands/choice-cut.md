---
description: Choice-cut short — flat canvas 2D scripted prediction loop with 6.4 s cycles
agent: build
---

# /choice-cut

Load `.opencode/skills/choice-cut/SKILL.md` and follow its pipeline end to end
for `$ARGUMENTS`: script → scenes → typecheck → stills → render → mix → QA →
mux → deliver.

Style invariants owned by that skill — do not re-derive or relax them:
scripted prediction loop, flat canvas 2D, one binary choice every 6.4 s with a
visible punishment for the loser, a 0.600 s hold of real audio silence at each
commitment, and never tap-interactive (the viewer never clicks).

Hard repo rules: 1080x1920 @ 30 fps, h264 yuv420p +faststart, AAC 48 kHz at
-14 LUFS; render with `--gl=angle-egl`; set `TEMP`, `TMP` and `REMOTION_TMP`
to `work/remotion-tmp`; mux external audio by stream index
(`-map 0:v:0 -map 1:a:0`); deliver to `videos/<name>.mp4` plus a
`docs/VIDEOS.md` row. The QA gate in `.opencode/skills/shared/QA.md` must pass
before delivery.

Reply in Spanish to the user; keep artifacts, code and filenames in English.
