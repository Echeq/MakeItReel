# bottle-pe-min — QA report

Short: **"What if I forgot my bottle in PE class"** — style `minimalistic-graphics`,
1080x1920 @ 30 fps, 13 beats, 88 words, 977 frames / 32.578 s.

Final: `work/bottle-pe-min/final.mp4` → delivered as `videos/bottle-pe-min.mp4`
(2,348,553 B). Gate run: `work/bottle-pe-min/qa.log`.

## Gate — 13 rows, 13 PASS / 0 FAIL / 0 SKIP (exit 0)

| # | Check | Measured | Verdict |
| --- | --- | --- | --- |
| 1 | Container & stream specs | h264 1080x1920 yuv420p 30/1, 977 frames, 32.578 s; AAC 48 kHz stereo | PASS |
| 2 | Faststart atom order | ftyp, moov, free, mdat (moov before mdat) | PASS |
| 3 | Loudness | I = -14.20 LUFS, TP = -1.90 dBTP | PASS |
| 4a | Word pacing | 88 words / 29.017 s = 3.03 words/s over 13 spoken beats | PASS |
| 4b | Silence share | 6.47 s of gaps / 32.58 s = 19.9 %; 0 unplanned, 1 tight (0.180 s) | PASS |
| 5 | Line length | longest beat text = 8 words (b3) | PASS |
| 6 | Caption chunks | 44 chunks, max 13 chars, min 9 frames | PASS |
| 7 | Shot length | max 2.586 s (b9), within 1–4 s | PASS |
| 8 | Manifest sanity | 13 beats, 977 frames / 32.578 s, decisions = 0 | PASS |
| 9 | Content bbox | 106 frames sampled, no violation (y0 ≥ 220, y1 ≤ 1500, ground #101014) | PASS |
| 10 | Caption band vs HUD | 44 caption frames, 0 failures | PASS |
| 11 | Determinism | frame 190 (b3) sha256 MATCH | PASS |
| 12 | No static stretch | longest static run 0.83 s (frames 690–715) | PASS |

Summary line: `SUMMARY: 13 PASS, 0 FAIL, 0 SKIP (of 13) -> GATE PASS` (exit 0).

## Style difference from bottle-pe

Same story, same recording: `extra/bottle-pe/shotManifest.json` and
`extra/bottle-pe/voice/words.json` are byte-identical to the source of
`BottlePE`, and both compositions use the same `extra/bottle-pe/audio/mix_safe.wav`.
Only the style layer changes — the minimalistic-graphics pack palette
(ground `#101014`, accent `#2F6BFF`) replaces the stickman-2d palette. No
script, timing, caption or audio change.

## Render and mux

Silent render: 58.7 s wall clock, 5901.6 MiB peak tree RSS (peak at 20.2 s, 29
samples every 2 s), 977/977 frames, `--gl=angle-egl`, `--concurrency=2`,
TEMP/TMP/REMOTION_TMP in `work/remotion-tmp` (`work/bottle-pe-min/render_metrics.txt`).
Mux is a video stream copy (packet MD5 `b33c0227…` identical, no re-encode) plus
AAC 48 kHz 192k with `+faststart`; measured on final: I = -14.2 LUFS, TP = -1.9 dBTP.

## Delivery

`work/bottle-pe-min/final.mp4` → `videos/bottle-pe-min.mp4`, byte-identical
(`cmp` clean), sha256 `7292314f478d15f5a322394ec964c228bc3fc858a13b9089771c48fe772699b5`
on both. Artefacts: `work/bottle-pe-min/{video.mp4,final.mp4,render.log,render_metrics.txt,qa.log,qa/}`.
