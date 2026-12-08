---
description: Build a labelled 3D exploded view — a layered object comes apart, every part gets a leader line and a label
agent: build
---

# /breakdown

Guard, do this first: check that `.opencode/skills/breakdown/SKILL.md` exists. If
it is missing, say so in one sentence, point at `docs/packs/breakdown.md`, and
stop. Never fall back silently and never invent a pipeline.

Then load `.opencode/skills/breakdown/SKILL.md` and follow it end to end for
`$ARGUMENTS`: **spec** (object, six labels, accent, duration) → composition in
`src/videos/<name>/` (spec.json + Bridge.tsx) → typecheck → stills at the exploded
pose (look at the dot on every part) → sound → render → mux → gate → deliver.

The pack owns the look: a near-black studio, one lit object, five layers lifting
apart top first, mono labels with a single accent hue and leader dots on the
parts. Never restate or shortcut it here.

Hard repo rules: 1080x1920 @ 30 fps, h264 yuv420p +faststart, AAC 48 kHz at
-14 LUFS; use `--gl=angle-egl` for every Remotion still or render; keep `TEMP`,
`TMP` and `REMOTION_TMP` in `work/remotion-tmp`; mux external audio by stream
index (`-map 0:v:0 -map 1:a:0`); gate before delivery to `videos/<name>.mp4`
(`.opencode/skills/breakdown/scripts/qa.py`). Deterministic: frame N is a pure
function.

Reply in Spanish to the user; keep artifacts, code and filenames in English.
