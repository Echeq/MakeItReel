# PACING — the 6.4 s cycle and the timing contract

Every decision is one cycle. The cycle is authored on the frame grid at 30 fps
and all downstream timing (cuts, captions, SFX, QA) is derived from
`shotManifest.json`, never re-timed by hand.

## Timing budget

| Phase | Budget | What happens |
|---|---|---|
| A question | 1.6 s | doors snap in, VO 3-5 words |
| B window | 1.2 s | drain ring 100->15%, cursor drifts, <=2-word VO or none |
| C hesitate | 0.60 s | ring frozen, cursor jitter, REAL waveform silence |
| D commit | 0.20 s | cursor snap, 2-frame palette invert, commit_tick SFX |
| E resolve | 1.4 s | loser 50% opacity + desaturated, winner accent fill, outcome word slams, tally +1, lose_thud + tally_ping |
| F bridge | 1.2 s | VO 3-6 words, carries into next question |

**Target 6.4 s per cycle; hard allowed band 6.5-7.5 s.**

At 30 fps the phases are A 48 frames, B 36, C 18, D 6, E 42, F 36 = 186
frames (6.2 s); the 6.4 s target is 192 frames. The 6 frames between the
authored A-F sum and the target are cycle slack assigned by the manifest
(see Open items).

## Cumulative timeline inside one cycle

| Phase | Start (s) | End (s) | Frames |
|---|---|---|---|
| A question | 0.00 | 1.60 | 0-47 |
| B window | 1.60 | 2.80 | 48-83 |
| C hesitate | 2.80 | 3.40 | 84-101 |
| D commit | 3.40 | 3.60 | 102-107 |
| E resolve | 3.60 | 5.00 | 108-149 |
| F bridge | 5.00 | 6.20 | 150-185 |

`shotManifest.json` shifts this block by the cycle's absolute start frame and
adds the slack. A cycle never starts mid-word: the first word of a question
lands on the A start frame +/-1.

## Short structure (default, 6 decisions)

| Part | Duration | Frames | Runs |
|---|---|---|---|
| Hook | 1.2 s | 0-35 | cold open, no VO before 1.2 s |
| Decisions | 6 x 6.4 s = 38.4 s | 36-1187 | 6 cycles |
| End card | 2.2 s | 1188-1253 | callback or CTA |

Total 41.8 s (1254 frames). With 5 decisions the short is 35.4 s; with 7 it
is 48.2 s. Both stay inside the 30-60 s gate, so 4-7 decisions are legal and
6 is the default.

## Pattern interrupt

One 0.4 s full-frame palette invert (12 frames), starting at ~8 s
(frame 240), i.e. inside the second decision's B window. Exactly one in the
short, never on a word boundary, never on the hesitation silence. Its job is
to break the loop's rhythm before the viewer predicts the structure; it must
not touch the audio (no SFX, no gap change).

## Re-engage card

One 1.0 s ScoreCard (30 frames) at **55% +/- 5%** of runtime. At 41.8 s that
is 23.0 s, admissible range 20.9-25.1 s (frames 627-752). The card shows the
running tally and the number of the next decision. It contains no
percentage, no crowd figure and no tap affordance.

## Phase rules

- **A** — doors snap in on the first 2 frames; VO starts within 2 frames of
  the A start. Question is 3-5 words and ends before B.
- **B** — the drain ring goes 100->15% linearly over 1.2 s; the cursor drifts
  toward the winner but stays reversible. At most 2 words of VO, usually none.
- **C** — the ring freezes, the cursor jitters from the decision PRNG, and the
  waveform is **real silence**: no bed, no room tone, no gate tail. Exactly
  0.60 s authored.
- **D** — one 2-frame palette invert and the commit tick; no easing, no
  crossfade.
- **E** — loser drops to 50% opacity and desaturates, winner fills with
  accent, outcome word slams on frame 1 of E, tally +1, `lose_thud` and
  `tally_ping` land together.
- **F** — 3-6 words of bridge over the still-standing resolve frame; no new
  visual event, so the cut into A reads as a reset.

## Contract numbers (restated)

`references/QA.md` is the executable form of this table; these are the same
values, and a change here is a change there.

| Quantity | Value |
|---|---|
| Cycle target | 6.4 s |
| Cycle hard band | 6.5-7.5 s |
| Duration | 30-60 s |
| Resolution | 1080x1920 |
| Frame rate | 30 fps |
| Video | h264 yuv420p +faststart |
| Audio | AAC 48 kHz |
| Integrated loudness | -14 +/-0.5 LUFS |
| True peak | <= -1.5 dBTP |
| Speech rate | 2.4-3.4 words/s over spoken beat time |
| Silence share | planned silence + unplanned gaps <= 18% of duration; no unplanned gap > 0.35 s |
| Narration line | <= 7 words |
| Caption chunk | <= 14 chars, >= 2 frames |
| Shot length | <= 2.05 s |
| Decisions | 4-7 |
| Hesitation silence | exactly one 0.55-0.65 s window per decision |
| First word | <= 1.5 s |
| Interrupt | <= 9 s |
| Cut alignment | +/-1 frame of a word boundary |
| Content bbox | inside y 220-1500 |
| Determinism | same frame rendered twice -> identical PNG sha256 |

## Open items (resolve before episode 1)

- **Cycle arithmetic** — A-F sum to 6.2 s (186 frames) while the target is
  6.4 s (192 frames). Decide whether the 6 frame slack joins A or F and write
  it into `shotManifest.json`; do not leave it implicit.
- **Band vs target** — the 6.4 s target sits 0.1 s under the stated
  6.5-7.5 s allowed band. Confirm the band bounds (or the target) before the
  first QA run, so the gate cannot fail every cycle by construction.
