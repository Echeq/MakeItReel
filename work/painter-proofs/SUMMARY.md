# Painter proofs — summary

Five style packs now paint their frames in `lib/` instead of scrolling a
pre-rendered parallax still. Each proof is a still set plus a numeric check.

| pack | renderer | painter | stills | metric result | what the still proves |
| --- | --- | --- | --- | --- | --- |
| `graph` | `plot` | `lib/plot.ts` | `work/graph-plot/plot_{30,210,400}.png` | RESULT: PASS — 13/14/17 tones, accent 1.68/1.31/1.71 %, number 12.0/13.9/18.2 % | grid + axis + a line that draws itself to its tip + a count-up number that lands on the value (ticks scale: 0/26/51/77/102 for value 102). |
| `map-route` | `map` | `lib/map.ts` | `work/map-route/map_{60,300}.png` | ALL PASS — plate paper 87.13/89.87 %, peak accent 1.287 %, tones 11/8 | pale plate + street grid + an L route that draws itself + pin + ETA card. |
| `kurzgesagt` | `diagram` | `lib/diagram.ts` | `work/kurzgesagt/k_{60,300}.png` | overall PASS — tones 5/7, accent 1.14/0.91 %, caption intrusion 0.000 % | three value bands + ring/arc + arrows + sliding pill labels. |
| `breakdown` | `callout` | `lib/callouts.ts` | `work/breakdown/b_{60,300}.png` | ALL PASS — tones 9/8, accent 1.18/1.13 %, panel fill 96.2/96.4 % | header strip + two-column diagnostic panel + hatch + numbered callouts with leader lines. |
| `dan-koe` | `ink` | `lib/ink.ts` | `work/dan-koe/d_{60,300}.png` | ALL PASS — tones 15/12, accent 0.313/0.206 %, frame 7.05/6.94 % | wash bands + wobbly ink frame + self-drawing underline + hand-drawn figure. |

## Notes on the numbers

1. `breakdown`'s `#1E1E1E` share (32-36 % of the lower third) is its diagnostic
   panel and hatch, added on purpose — not leaked parallax.
2. `kurzgesagt`'s `#242436`/`#29283A`/`#343342` are its three value bands
   (`mix(ground, paper, 0.04/0.06/0.11)`), i.e. the design — not leaked parallax.
3. The parallax bands are skipped entirely for `plot|map|diagram|callout|ink`
   (verified: the old band tones fell from 52.03 % to 0.000 % in the graph stills).

## How to reproduce

```sh
python3 .opencode/skills/stickman-2d/scripts/sync_templates.py --pack .opencode/skills/<name> --check
npx tsc --noEmit
npx remotion still src/index.ts <Comp> <out> --frame N --gl=angle-egl
.venv/bin/python work/<name>/verify.py   # rewrites work/<name>/report.txt
```

`<Comp>` is `ProofGraphPlot`, `ProofMapRoute2`, `ProofKurzgesagt2`,
`ProofBreakdown2` or `ProofDanKoe2`; `--frame N` matches the still set above.
