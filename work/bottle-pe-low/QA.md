# bottle-pe-low — QA report

Short: **"What if I forgot my bottle in PE class"** — style `low-poly`,
1080x1920 @ 30 fps, 13 beats, 88 words, 3.03 words/s. Same script / manifest /
words as `bottle-pe`; only the renderer mode changes.

Final: `work/bottle-pe-low/final.mp4` → delivered as `videos/bottle-pe-low.mp4`
(4,712,970 B; 3,922,140 B silent video + AAC mux). Gate run:
`work/bottle-pe-low/qa.log`.

## Renderer mode

`BottlePELow` (composition `src/videos/bottle-pe-low/`) renders the shared
bottle-pe story through the **low-poly** style pack: flat-filled polygons, one
fixed light and three quantised tones over the four-band scroll, on a
`#0E1420` ground. Three look-check stills (`stills/`, frames 30/400/800) each
measured 13 dominant tones in y700-1200, luma std ≥ 34.8, bbox y0 ≥ 692 and
y1 ≤ 1491 → PASS.

## Gate — 13 rows, 13 PASS / 0 FAIL / 0 SKIP

| # | Check | Measured | Verdict |
| --- | --- | --- | --- |
| 1 | Container & stream specs | h264 1080x1920 yuv420p 30/1, 977 frames, 32.578 s; AAC 48 kHz stereo | PASS |
| 2 | Faststart atom order | ftyp, moov, free, mdat (moov before mdat) | PASS |
| 3 | Loudness | I = -14.20 LUFS, TP = -1.90 dBTP | PASS |
| 4a | Word pacing | 88 words / 29.017 s = 3.03 words/s over 13 spoken beats | PASS |
| 4b | Silence share | 6.47 s of gaps / 32.58 s = 19.9 %; 0 unplanned, 1 tight (0.180 s) | PASS |
| 5 | Line length | longest beat text = 8 words (b3) | PASS |
| 6 | Caption chunks | 44 chunks, max 13 chars, min 9 frames | PASS |
| 7 | Shot length | max 2.586 s (b9), within 1-4 s | PASS |
| 8 | Manifest sanity | 13 beats, 977 frames / 32.578 s, decisions = 0 | PASS |
| 9 | Content bbox | 106 frames sampled, no violation (y0 ≥ 220, y1 ≤ 1500) | PASS |
| 10 | Caption band vs HUD | 44 caption frames, 0 failures | PASS |
| 11 | Determinism | frame 190 (b3) sha256 MATCH | PASS |
| 12 | No static stretch | longest static run 0.83 s (frames 690-715) | PASS |

Summary line: `SUMMARY: 13 PASS, 0 FAIL, 0 SKIP (of 13) -> GATE PASS` (exit 0).

## Style difference

Same beats, captions, timing and audio as `bottle-pe`; the frame is drawn as
faceted flat polygons with three quantised tones and a stepped light, instead
of the 2D ink stickman look. The content bbox, caption band and determinism
checks are unchanged because they measure layout, not style.

## Render budget & artefacts

Silent render: **40.07 s** wall clock, **1720.6 MiB** peak process-tree RSS
(41 samples at 1 s), 977/977 frames, `--gl=angle-egl --concurrency=2`, TEMP /
TMP / REMOTION_TMP in `work/remotion-tmp`. Mux is a video stream copy plus AAC
48 kHz 192k `+faststart` — no re-encode (`cmp` → identical, sha256
`3c154d62…41cd15`).

- `work/bottle-pe-low/qa.log` — this gate run (13/13 PASS, exit 0).
- `work/bottle-pe-low/qa/` — determinism / bbox stills dir.
- `work/bottle-pe-low/render_metrics.txt` — wall clock / peak RSS telemetry.
- `work/bottle-pe-low/video.mp4` — silent render, `final.mp4` — muxed final.
- `videos/bottle-pe-low.mp4` — delivered copy (identical bytes, same sha256).
