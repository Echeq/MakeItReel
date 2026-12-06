# door-test — script note

Original micro escape-room episode for the scripted prediction loop. Six binary
decisions, one exit: boiler room → flooded corridor → fan room → guard room →
collapsed stairwell → exit door. Varied winners (L, R, L, R, R, L) so the
cursor never settles into a side. Every decision pays a visible cost.

## Beats and word counts

| # | id | kind | words | text |
|---|---|---|---|---|
| 0 | hook | hook | 4 | Six doors. One exit. |
| 1 | d1q | question | 4 | Steam vents or frost? |
| 2 | d1w | window | 2 | Choose fast. |
| 3 | d1o | outcome | 4 | Steam scalds your wrist. (stamp: WRIST) |
| 4 | d1b | bridge | 4 | The cold door seals. |
| 5 | d2q | question | 5 | Wade through or crawl under? |
| 6 | d2o | outcome | 5 | Sharp rust tears your sleeve. (stamp: SLEEVE) |
| 7 | d2b | bridge | 4 | Water rises behind you. |
| 8 | d3q | question | 4 | Ladder up or duct? |
| 9 | d3w | window | 2 | Go up. |
| 10 | d3o | outcome | 4 | The ladder groans loudly. (stamp: LOUDLY) |
| 11 | d3b | bridge | 3 | Footsteps answer below. |
| 12 | d4q | question | 5 | Hide or sprint past them? |
| 13 | d4o | outcome | 4 | The alarm starts screaming. (stamp: SCREAMING) |
| 14 | d4b | bridge | 4 | One last corridor left. |
| 15 | d5q | question | 4 | Elevator shaft or stairs? |
| 16 | d5w | window | 2 | Pick one. |
| 17 | d5o | outcome | 4 | The stairs start collapsing. (stamp: COLLAPSING) |
| 18 | d5b | bridge | 3 | Exit sign flickers. |
| 19 | d6q | question | 5 | Push inward or pull out? |
| 20 | d6o | outcome | 5 | The whole frame cracks inward. (stamp: INWARD) |
| 21 | d6b | bridge | 4 | Daylight floods the stairwell. |
| 22 | end | endcard | 6 | Follow and catch the next test. |

## Decision totals (words)

| decision | q | w | o | b | total |
|---|---|---|---|---|---|
| d1 | 4 | 2 | 4 | 4 | 14 |
| d2 | 5 | – | 5 | 4 | 14 |
| d3 | 4 | 2 | 4 | 3 | 13 |
| d4 | 5 | – | 4 | 4 | 13 |
| d5 | 4 | 2 | 4 | 3 | 13 |
| d6 | 5 | – | 5 | 4 | 14 |

Every decision is 13-16 words, so each can fill a 5.8-7.0 s cycle even at the
slower speech speed.

## Totals

- Spoken words: 91 (23 beats, longest beat 6 words, hard limit 7).
- Decisions: 6. Windows: 3 (d1w, d3w, d5w), each exactly 2 words.
- Questions: 4-5 words, each a clean "… or …" binary.
- Outcome stamps: WRIST 5, SLEEVE 6, LOUDLY 6, SCREAMING 9, COLLAPSING 10,
  INWARD 6 — all single words, all ≤ 14 characters.
- Endcard: "Follow and catch the next test." The earlier wording ("…for the
  next test.") tripped Kokoro's G2P, which fuses "for the" into one phoneme
  group (`fɚðə`) and forces the proportional-timing fallback. This wording
  aligns one span per word.

## Duration (measured, speed 1.20)

- Total: **42.098 s** (target 38-45 s, hard gate 30-60).
- Sum of beat durations: 35.978 s → **2.529 words/s** over speech time
  (target 2.5-2.7).
- Silence: 3.600 s decision silences + 1.920 s inter-beat gaps + 0.600 s tail
  = 6.120 s → **14.5%** of duration (planned ceiling 18%).
- Per-decision cycles: 6.506 / 6.152 / 6.432 / 5.981 / 6.720 / 5.981 s, all
  inside 5.8-7.0 s; every decision silence 0.600 s.
- Worst A-F phase: 2.011 s (d4 F), under the 2.05 s cap.

Speed 1.20 is the narrow fit: the speech-rate floor (2.5 w/s) needs speed
≥ ~1.19, while the cycle ceiling (7.0 s) and floor (5.8 s) stop working above
~1.21 once the 5-word outcomes are fixed. 1.20 lands at 2.529 w/s with cycles
at 5.98-6.72 s. Kokoro timing is run-to-run nondeterministic; the manifest is
the authority.

## Guardrails checked

- No digits, no percent signs, no "most"/"everyone", no crowd counts.
- No tap, swipe, vote, comment or "link in bio" prompts.
- Endcard is the honest CTA: "Follow and catch the next test."
- Original IP; nothing copied from `src/inspiration/`.
