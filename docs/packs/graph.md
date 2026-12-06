# graph — the count-up plot

<p align="center">
  <img alt="status: in development" src="https://img.shields.io/badge/status-in_development-yellow">
  <img alt="1080x1920 at 30 fps" src="https://img.shields.io/badge/1080x1920-@30-blue">
  <img alt="canvas 2D renderer" src="https://img.shields.io/badge/renderer-canvas_2D-black">
</p>

<p align="center"><img src="../images/graph/plot.jpg" width="62%" alt="A green curve steps upward across a dark plot while the number 102 sits above it"></p>

<p align="center"><sub><i>The <code>graph-plot</code> proof: one green curve across the plate, the number <code>102</code> above it, and a thin walker standing at the axis.</i></sub></p>

## What it makes

A frame dominated by one plot: a baseline, a smooth line that draws itself left to right, and a big number that counts
up with the line's tip and lands on the final value. The rig is only a narrator at the edge of the page — the
statistic is the image.

## Status

**In development.** It renders stills and has a proof — `work/graph-plot/plot_400.png`, one of the 30 / 210 / 400
stills verified in `work/graph-plot/report.txt` — but it has no delivered video and the look may change. It is not
supported.

## How it works

- **Plot.** `lib/plot.ts` owns the visual system: a framed area at x 0.14w–0.88w and y 0.30h–0.62h, 0–3 hairline
  gridlines, an 8 px monotone cubic revealed by arc length, a 12 px tip dot and the count-up number.
- **Flat plate.** `lib/parallax.ts` runs the bands at 0.10 / 0.35 / 0.60 / 1.00 with values held near paper, so the
  curve carries all the contrast.
- **Thin rig.** `style.json` sets `headRadius 0.065` and `upperArm 0.18`, and `lib/draw.ts` composes the rig with the
  plot on the shared `drawFrame(manifest, words, N)`.

## Trigger

Fires on `"graph"`, `"chart reel"`, `"count-up number"`, `"animated stat"`, `"0 to 100K"`. With no command the hub
matches the same phrases from [../TRIGGERS.md](../TRIGGERS.md) and loads this pack alone. Say:

> Make a chart reel where a count-up number lands on 100,000 steps walked this year.

## The gate

Its only executable check today is the still verifier `work/graph-plot/verify.py`, which writes
`work/graph-plot/report.txt`: accent at least 0.5 % of the plot area, at least five tones at 0.2 % or more, and all
ink inside y 220–1500 on every sampled frame. A narrated render then goes through the shared `qa.py` table before
delivery, and a failing render never leaves `work/<name>/` for `videos/`.

## Limits

- **Still-proof only.** There is no gate-passed video, no mix and no delivered example yet, so the count-up timing is
  unproven at 30 fps.
- **Real data.** Never invent the series: values ride in `work/<name>/GRAPH.md`, and the counter must land exactly on
  the last frame of the line — the one bug this look always ships if unguarded.

## Run it

```bash
.venv/bin/python work/graph-plot/verify.py
```
