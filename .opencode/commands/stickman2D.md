---
description: Build a flat stickman short with the in-repo stickman-2d pack — one drawn set per line, camera moves, whip cuts, 1-2 word captions
agent: build
---

# /stickman2D

Guard, do this first: check that `.opencode/skills/stickman-2d/SKILL.md` exists. If
it is missing, say so in one sentence, point at `docs/packs/stickman-2d.md`, and
stop. Never fall back silently and never invent a pipeline.

Then load `.opencode/skills/stickman-2d/SKILL.md` and follow it end to end for
`$ARGUMENTS`: script → voice → word alignment → **one hand-drawn shot per line
in `shots.ts`** → stills (look at every one) → sound → build. The pack is a shot
renderer: a line staged as "the figure walks" is a bug, not a beat.

Optional: if the user explicitly asks for the external stick-figure engine and
`src/inspiration/Animacion/.opencode/skills/stick-figure/SKILL.md` happens to
exist on this machine, it may be used — but it is **not part of this repository**,
must never be required, and this command works without it.

Repo hard rules: 1080x1920 @ 30 fps, h264 yuv420p +faststart, AAC 48 kHz at
-14 LUFS; use `--gl=angle-egl` for every Remotion still or render; keep `TEMP`,
`TMP` and `REMOTION_TMP` in `work/remotion-tmp`; gate before delivery to
`videos/<name>.mp4`. Deterministic: frame N is a pure function.

Reply in Spanish to the user; keep artifacts, code and filenames in English.
