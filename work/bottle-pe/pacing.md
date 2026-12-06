# bottle-pe — pacing arithmetic

Model (from `references/PACING.md`): speech **2.8 words/s**, inter-line gap
**0.18 s**, gap before the endcard **0.30 s**, 30 fps.

## Counts

| Quantity | Value |
|---|---|
| Beats | 13 (2 hook + 1 scene + 9 beat + 1 endcard) |
| Total words | **92** |
| Gaps | 11 × 0.18 + 1 × 0.30 = **2.28 s** |
| Speech time | 92 / 2.8 = **32.857 s** |
| Estimated duration | 32.857 + 2.28 = **35.137 s** |
| Target | **34–42 s** → inside, +1.14 s above the floor |

## Why 13 lines (calibration)

- A 11-line draft (2 hook + 1 scene + 7 beat + 1 endcard) at ~7 words/line is
  77 words → 27.5 s speech + 1.92 s gaps = **29.4 s**: under the 34 s floor.
- The hard cap is 8 words per line, so 11 lines cannot exceed 88 words →
  **33.3 s**: still short. The line count is what buys the duration, not longer
  sentences.
- 13 lines × 8 words = 96 words ceiling. Hook kept at 4 words (hook budget) and
  the endcard at 6 gives 92 words → **35.14 s**, in range with no line over 8
  words and no beat over 2.86 s.

## Timeline

| id | start (s) | end (s) | words | dur (s) |
|---|---|---|---|---|
| b0 | 0.000 | 1.429 | 4 | 1.43 |
| b1 | 1.609 | 3.037 | 4 | 1.43 |
| b2 | 3.217 | 6.074 | 8 | 2.86 |
| b3 | 6.254 | 9.111 | 8 | 2.86 |
| b4 | 9.291 | 11.434 | 6 | 2.14 |
| b5 | 11.614 | 14.471 | 8 | 2.86 |
| b6 | 14.651 | 17.509 | 8 | 2.86 |
| b7 | 17.689 | 20.546 | 8 | 2.86 |
| b8 | 20.726 | 23.583 | 8 | 2.86 |
| b9 | 23.763 | 26.620 | 8 | 2.86 |
| b10 | 26.800 | 29.657 | 8 | 2.86 |
| b11 | 29.837 | 32.694 | 8 | 2.86 |
| b12 | 32.994 | 35.137 | 6 | 2.14 |

Contiguous: each `start` = previous `end` + gap (0.30 s only before b12), so
beats never overlap and no unplanned gap is introduced.

## Gate checks (numbers only)

| Check | Limit | This script |
|---|---|---|
| Duration | 30–60 s (target 34–42) | **35.14 s** |
| Total frames | `dur × 30` integer ±1 | 35.137 × 30 = 1054.1 → **1054 frames = 35.133 s** |
| Hook length | ≤ 3.2 s | **3.04 s** (b1 ends at 3.037) |
| Shot / line length | ≤ 4.0 s | max **2.86 s** (b12 2.14) |
| Speech rate | 2.4–3.4 w/s | **2.8 w/s** by construction |
| Silence share | ≤ 18 % | 2.28 / 35.137 = **6.5 %** |
| Unplanned gap | ≤ 0.35 s | **0.18 s** (0.30 s before endcard) |
| Line length | ≤ 8 words | max **8** |
| Frames per line | ≥ 36 (1.2 s) | min **64** (b12 2.14 s) |

The manifest pass will set `duration` to **35.1333** and `totalFrames` to
**1054** (13 beats, spans above, last beat snapped to 35.1333); `words.json`
spans must land inside their own beat, which the 0.18/0.30 gaps already reserve.
