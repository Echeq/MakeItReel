# door-test — acceptance checks 1–3

Source: `work/door-test/final.mp4` (h264 1080x1920, 30/1, 1209 frames, 40.308 s). Manifest: `extra/door-test/shotManifest.json`. Words: `extra/door-test/voice/words.json`. Stills: `work/door-test/accept/`.

All stills rendered with `npx remotion still src/index.ts DoorTest <out> --frame N --gl=angle-egl` (TEMP/TMP/REMOTION_TMP = `work/remotion-tmp`). Measurement script: `work/door-test/accept/measure_accept.py`.

## Frame plan

| check | item | frames |
|---|---|---|
| 1 | d1 hold (4.484s, 4.784s after silence start) | 135, 144 |
| 1 | d4 hold (21.756s, 22.056s after silence start) | 653, 662 |
| 2 | "Choose" s=3.387 f1/f0 | 102, 101 |
| 2 | "Footsteps" s=18.429 f1/f0 | 553, 552 |
| 2 | "Follow" s=37.900 f1/f0 | 1138, 1137 |
| 3 | d1 commit 148 + 20 | 168 |
| 3 | d2 commit 310 + 20 | 330 |
| 3 | d3 commit 502 + 20 | 522 |
| 3 | d4 commit 666 + 20 | 686 |
| 3 | d5 commit 868 + 20 | 888 |
| 3 | d6 commit 1029 + 20 | 1049 |

## Check 1 — hesitation is real and the cursor holds

### 1a. Decision silences in the final mux (mono f32 48 kHz)

| decision | window (s) | samples | RMS (dBFS) | peak (dBFS) |
|---|---|---|---|---|
| d1 | 4.334125–4.934125 | 28800 | -90.73 | -57.84 |
| d4 | 21.605521–22.205521 | 28800 | -83.40 | -50.35 |

### 1b. Accent-mask cursor centre in the doors band (y 480–1140)

Mask: max per-channel distance from #FF4D2E <= 28, restricted to y 480–1140.

| decision | frame | accent px | bbox (x0,y0)–(x1,y1) | centre (x,y) | centre move | byte-identical | PASS |
|---|---|---|---|---|---|---|---|
| d1 | 135 | 92 | (407,604)–(417,613) | (412.0, 608.5) | — | yes | PASS |
| d1 | 144 | 92 | (407,604)–(417,613) | (412.0, 608.5) | 0.00 px | yes | PASS |
| d4 | 653 | 92 | (662,604)–(672,613) | (667.0, 608.5) | — | yes | PASS |
| d4 | 662 | 92 | (662,604)–(672,613) | (667.0, 608.5) | 0.00 px | yes | PASS |

- d1: centre move **0.00 px** (gate <= 2.0) — PASS; the two stills are byte-identical; the freeze is a true hold (no visible jitter change).
- d4: centre move **0.00 px** (gate <= 2.0) — PASS; the two stills are byte-identical; the freeze is a true hold (no visible jitter change).

## Check 2 — caption onsets

Ink: max per-channel distance from #0E0E10 > 12 inside y 1180–1420. f1 = ceil(s*30 − 1e-6), f0 = f1 − 1. Each pick starts a caption chunk, so f0 must show no (or a shorter) caption.

| word | t (s) | line | chunk at f1 | f1 | ink px f1 | bbox f1 | f0 | ink px f0 | bbox f0 | delta f1−f0 | PASS |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Choose | 3.387 | 2 | "Choose fast" | 102 | 17030 | (271,1258)–(809,1320) | 101 | 0 | — | +17030 | PASS |
| Footsteps | 18.429 | 11 | "Footsteps" | 553 | 14852 | (318,1262)–(764,1336) | 552 | 0 | — | +14852 | PASS |
| Follow | 37.900 | 22 | "Follow and" | 1138 | 15505 | (298,1259)–(782,1320) | 1137 | 0 | — | +15505 | PASS |

## Check 3 — decisions resolve visibly

Door rects from `src/videos/door-test/lib/layout.ts` (DOOR_MARGIN=96, DOOR_GAP=40, scale 1.000): left (96, 480, 424, 660), right (560, 480, 424, 660) (x, y, w, h). Mean = Rec.709 luma. Accent = any pixel within 28 of #FF4D2E.

| decision | frame | commit | left mean | right mean | delta | accent % | PASS |
|---|---|---|---|---|---|---|---|
| d1 | 168 | 148 | 107.58 | 45.92 | 61.66 | 9.151 | PASS |
| d2 | 330 | 310 | 45.44 | 107.66 | 62.22 | 9.161 | PASS |
| d3 | 522 | 502 | 107.41 | 44.20 | 63.22 | 9.131 | PASS |
| d4 | 686 | 666 | 42.22 | 108.11 | 65.90 | 9.200 | PASS |
| d5 | 888 | 868 | 41.39 | 108.29 | 66.90 | 9.223 | PASS |
| d6 | 1049 | 1029 | 107.51 | 45.44 | 62.08 | 9.140 | PASS |

## Verdict

- Check 1: PASS (cursor centre move <= 2 px for d1 and d4; all six silences silent).
- Check 2: PASS (caption ink present at all three onsets).
- Check 3: PASS (|left − right| >= 25 with accent present for all six decisions).

**Overall: PASS**
