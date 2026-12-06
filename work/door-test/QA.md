# QA — door-test

File: `work/door-test/final.mp4` — 5,474,413 B, h264 1080x1920 yuv420p 30/1,
1209 frames, 40.308 s, AAC 48 kHz stereo, faststart (ftyp, moov, free, mdat).
Style: `choice-cut`. QA run: 2026-12-06.

## Gate — `.opencode/skills/choice-cut/scripts/qa.py`

Command: `.venv/bin/python .opencode/skills/choice-cut/scripts/qa.py
work/door-test/final.mp4 --words extra/door-test/voice/words.json
--manifest extra/door-test/shotManifest.json --comp DoorTest --determinism
--stills-dir work/door-test/qa`; exit 0 — log `work/door-test/qa_run2.log`.

| # | Check | Result | Measured |
| --- | --- | --- | --- |
| 1 | Container & stream specs | PASS | h264/yuv420p 1080x1920 30.000 fps 40.308 s; aac 48 kHz |
| 2 | Faststart atom order | PASS | ftyp, moov, free, mdat (moov@1, mdat@3) |
| 3 | Loudness | PASS | I = -14.15 LUFS, TP = -1.59 dBTP |
| 4a | Word pacing | PASS | 2.66 w/s overall; fastest beat 3.32 w/s |
| 4b | Silence share | PASS | 13.7 %; max unplanned gap 0.120 s |
| 5 | Narration lines & first word | PASS | longest line 6 words; first word 0.000 s |
| 6 | Caption chunks | PASS | 52 chunks, max 14 chars, min 6.8 frames |
| 7 | Phase length | PASS | max 1.938 s (d6 E), 39 spans |
| 8 | Decisions & hesitation | PASS | 6 decisions, silence 0.600 s, max commit delta 0 frames |
| 9 | Real silence in audio | PASS | worst RMS -169.0 dBFS across 6 silences |
| 10 | Cut alignment | PASS | max deviation 0.26 frames (29 anchors) |
| 11 | Content bbox | PASS | 129 frames sampled, no violation |
| 12 | Caption band vs HUD band | PASS | 52 caption frames, 0 failures |
| 13 | Determinism (gate) | PASS | frame 148 MATCH |
| 14 | Manifest sanity | PASS | 23 beats, 6 decisions, 91 words, 1209 frames |

**Summary: 15 PASS, 0 FAIL, 0 SKIP → GATE PASS.**

## Acceptance checks

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| AC-1 | Gate (15 lines) | PASS | 15 PASS, 0 FAIL, 0 SKIP, exit 0. `work/door-test/qa_run2.log` |
| AC-2 | Hesitation is real and the cursor holds | PASS | Silences: d1 -90.73/-57.84, d2 -86.32/-52.60, d3 -81.69/-48.69, d4 -83.40/-50.35, d5 -90.11/-51.86, d6 -83.05/-50.17 dBFS (RMS/peak, all six < -45/-35); accent-bbox centre move 0.00 px at d1 (f135 vs f144) and d4 (f653 vs f662), pairs byte-identical. `work/door-test/accept/accept.md` |
| AC-3 | Caption onsets | PASS | Choose f101 ink 0 → f102 17,030 px (y1258-1320); Footsteps f552 0 → f553 14,852 (y1262-1336); Follow f1137 0 → f1138 15,505 (y1259-1320). `work/door-test/accept/accept.md` |
| AC-4 | Decisions resolve visibly | PASS | Door luma deltas d1 61.66, d2 62.22, d3 63.22, d4 65.90, d5 66.90, d6 62.08; accent 9.13-9.22 % in all six. `work/door-test/accept/measure.json` |
| AC-5 | Determinism | PASS | Frame 148 `67622b0d81535812583004949ae1545ee99b3d1e78a1b396979d71a80b4ca1eb` twice. `work/door-test/det/`, `work/door-test/qa_run2.log` |
| AC-6 | Render budget | PASS | 79.6 s wall clock (limit 1200 s), peak RSS 2316 MiB (limit 4096 MiB). `work/door-test/stills/render_metrics.txt`; stills look-check `work/door-test/stills/report.txt` |
| AC-7 | Static run ≤ 2.0 s | PASS | Longest 0.833 s; top-3: 0.833 s (3.50-4.33), 0.833 s (7.00-7.83), 0.833 s (17.33-18.17). `work/door-test/static_run.py` |

## Static-run result

Final decoded to gray every 5th frame (242 samples, 241 steps, step = 5/30 s);
mean absolute difference between consecutive samples; static step = diff < 0.5.
Longest consecutive static run: **0.833 s** (5 steps) — gate ≤ 2.0 s: PASS.
Mux report: `work/door-test/mux_report.txt`.

## Known deviations

1. Beat/silence timing comes from `scripts/retime.py`, which trims each line's
   leading dither head: removed 0.00107 % of total energy; the full-length RMS
   shifts 0.189 dB purely because the file is 4.25 % shorter.
2. The 0.600 s hesitation is a complete frame freeze (cursor jitter amplitude 0
   in phase C), so the two hold pairs (f135/f144, f653/f662) are byte-identical.
3. Caption onset checks use the first frame at or after the word onset (ceil),
   since `round()` can land one frame early.
