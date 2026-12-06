---
description: Route a vertical-short idea to the right CheapAnimation style pack
agent: build
---

# /short — router entry

Read `.opencode/skills/cheap-animation/SKILL.md` first and follow its decision
tree with the user's idea: `$ARGUMENTS`.

- Do not assume a style: the hub picks it (choice-cut, stickman-2d3d, or the
  canvas-2d-reel stub) from the idea and the user's answers.
- If the idea is vague, ask the 3–4 questions the hub needs before writing
  anything: target duration, beats/story structure, style, and voice needs.
- Never inline style content here: the style skill owns look contracts and gotchas.
- Then follow the chosen pack's pipeline end to end: script → voice → templates
  → typecheck → stills → render → mix → QA → mux → deliver.

Hard repo rules for any short on this route: 1080x1920 @ 30 fps, h264 yuv420p
+faststart, AAC 48 kHz at -14 LUFS; render with `--gl=angle-egl`; set `TEMP`,
`TMP` and `REMOTION_TMP` to `work/remotion-tmp`; mux external audio by stream
index (`-map 0:v:0 -map 1:a:0`); deliver to `videos/<name>.mp4` plus a
`docs/VIDEOS.md` row. The pack's QA gate must pass before delivery.

Reply in Spanish to the user; keep artifacts, code and filenames in English.
