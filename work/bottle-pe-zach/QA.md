# bottle-pe-zach — QA report

Short: **"What if I forgot my bottle in PE class"** — style `zach-d-films`,
1080x1920 @ 30 fps, 13 beats, 88 words, 3.03 words/s. Same script / manifest /
words / audio as `bottle-pe`; only the renderer mode changes.

Final: `work/bottle-pe-zach/final.mp4` → delivered as `videos/bottle-pe-zach.mp4`
(4,665,346 B; 3,874,516 B silent video + AAC mux). Gate run:
`work/bottle-pe-zach/qa.log`.

## Renderer mode

`BottlePEZach` (composition `src/videos/bottle-pe-zach/`, renderer
`"perspective"`) renders the shared bottle-pe story through the zach style
pack's **perspective** painter (`lib/perspective.ts`): one pinhole camera,
`f = 1.25 × width`, lens at y 1.55, horizon at 0.44 of the frame, a dolly from
z 6.0 to 4.2 per beat, and a depth-scaled ground grid with lit boxes. Page
`#0B1017` (the gate reference is `#0A1016`, Δ1 per channel, inside the 12
tolerance), accent `#D7263D` for the force ripple. Six look-check stills
(`stills/`, frames 6/30/210/400/690/900) measure 8-11 floor tones, a horizon
step of 82-144 and a bbox of 235..1499 → PASS.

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
| 12 | No static stretch | longest static run 0.37 s (frames 965-976) | PASS |

Summary line: `SUMMARY: 13 PASS, 0 FAIL, 0 SKIP (of 13) -> GATE PASS` (exit 0).

## Style difference

The other four bottle-pe deliveries are flat plates: they fake depth with band
scroll speed, a scale factor or voxel steps, and have no camera at all. Here a
real pinhole camera projects every world point once per frame — the ground
lines spread and the figure grows as the lens dollies in, so two frames of the
same beat show different perspective with no jitter. Layout checks (bbox,
caption band, determinism) are unchanged because they measure geometry, not
style.

## Render budget & artefacts

Silent render: **46.60 s** wall clock, **2406.4 MiB** peak process-tree RSS
(46 samples at 1 s), 977/977 frames, `--gl=angle-egl --concurrency=2`, TEMP /
TMP / REMOTION_TMP in `work/remotion-tmp`. Mux is a video stream copy plus AAC
48 kHz 192k `+faststart` — no re-encode (`cmp` → identical, sha256
`6edadcc8…0e09e84`).

- `work/bottle-pe-zach/qa.log` — this gate run (13/13 PASS, exit 0).
- `work/bottle-pe-zach/qa/` — determinism / bbox stills dir.
- `work/bottle-pe-zach/render_metrics.txt` — wall clock / peak RSS telemetry.
- `work/bottle-pe-zach/video.mp4` — silent render, `final.mp4` — muxed final.
- `videos/bottle-pe-zach.mp4` — delivered copy (identical bytes, same sha256).
