---
description: Build a flat stick-figure short with the external stick-figure engine — bright cartoon world, stick people, whip transitions, 1-2 word captions
agent: build
---

# /stickman2D

Guard, do this first: check that
`src/inspiration/Animacion/.opencode/skills/stick-figure/SKILL.md` exists, both the
path and its resolved symlink target (`readlink -f`). If either is missing, say so
in one sentence, point at `docs/packs/stickman-2d.md` as the in-repo alternative,
and stop. Never fall back silently and never invent a pipeline.

Then load `src/inspiration/Animacion/.opencode/skills/stick-figure/SKILL.md` and
follow it end to end for `$ARGUMENTS`: script → voice (Kokoro, ElevenLabs or a
recording) → word alignment → shots in `web/shots.js` → stills → sound → build.

Repo hard rules: 1080x1920 @ 30 fps, h264 yuv420p +faststart, AAC 48 kHz at
-14 LUFS; for any Remotion still or render use `--gl=angle-egl`; keep `TEMP`,
`TMP` and `REMOTION_TMP` in `work/remotion-tmp`; gate before delivery to
`videos/<name>.mp4`. This engine drives Chromium through Playwright instead of
Remotion and has its own stills-and-QA loop, which takes precedence here.

Reply in Spanish to the user; keep artifacts, code and filenames in English.
