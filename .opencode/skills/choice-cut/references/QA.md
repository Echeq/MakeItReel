# QA — the executable gate

`.opencode/skills/choice-cut/scripts/qa.py` implements the gate. A single
failing line fails the episode: there are no warnings, no "close enough", no
manual overrides.

Run it on the MUXED `final.mp4` (audio from the mix, not the silent Remotion
render):

```bash
.venv/bin/python .opencode/skills/choice-cut/scripts/qa.py <video.mp4> \
  --words extra/<name>/voice/words.json \
  --manifest extra/<name>/shotManifest.json \
  [--comp <composition-id>] [--determinism] [--stills-dir work/<name>/qa]
```

It prints one `PASS`/`FAIL`/`SKIP` row per check with the measured value and
the threshold, then a summary. Exit codes: `0` all pass, `1` gate fail, `2`
bad input (missing file, unreadable `words.json` or `shotManifest.json`).

The contract thresholds below are the source numbers; the executable gate
groups them into 14 check groups (check 4 is split into 4a/4b):

1. Container & stream specs
2. Faststart atom order
3. Loudness
4. Word pacing (4a speech rate, 4b silence share)
5. Narration lines & first word
6. Caption chunks
7. Phase length
8. Decisions & hesitation
9. Real silence in audio
10. Cut alignment
11. Content bbox
12. Caption band vs HUD band
13. Determinism
14. Manifest sanity

`--determinism` adds the frame-hash check (two stills of the same frame must
have identical sha256); it requires `--comp <composition-id>`, otherwise the
check reports `SKIP`.

## Contract thresholds

| # | Check | Threshold | Measured on / with |
|---|---|---|---|
| 1 | Duration | 30-60 s | container `format.duration` |
| 2 | Resolution | 1080x1920 | first video stream `width` x `height` |
| 3 | Frame rate | 30 fps | `avg_frame_rate` == 30/1 |
| 4 | Codec | h264 yuv420p +faststart | `codec_name` = h264, `pix_fmt` = yuv420p, moov atom before mdat |
| 5 | Audio | AAC 48 kHz | `codec_name` = aac, `sample_rate` = 48000 |
| 6 | Integrated loudness | -14 +/-0.5 LUFS | `ebur128` integrated `I` |
| 7 | True peak | <= -1.5 dBTP | `ebur128=peak=true` |
| 8a | Speech rate | 2.4-3.4 words/s over spoken beat time; per-beat max <= 3.4 | `words.json` / sum of non-empty manifest beat spans |
| 8b | Silence share | planned silence + unplanned gaps <= 18% of duration; no unplanned gap > 0.35 s | decision silence spans + consecutive beat gaps |
| 9 | Narration line | no line > 7 words | `words.json`, grouped by `line` |
| 10 | Captions | <= 14 chars and >= 2 frames each | authoring chunker reimplemented from `words.json` |
| 11 | Shot length | no shot > 2.05 s | phase spans derived from `shotManifest.json` |
| 12 | Decisions | 4-7 | `shotManifest.json` decision count |
| 13 | Hesitation silence | exactly one 0.55-0.65 s window per decision | decoded waveform, RMS < -40 dBFS and peak < -30 dBFS |
| 14 | First word | <= 1.5 s | `words.json[0].s` |
| 15 | Interrupt | <= 9 s | manifest interrupt start frame / 30 |
| 16 | Cut alignment | within +/-1 frame of a word boundary | manifest cut frames vs `words.json` onsets |
| 17 | Content bbox | inside y 220-1500 | sampled frames every 0.5 s, ground `#0E0E10` |
| 18 | Caption / HUD overlap | intersection area == 0 | sampled caption frames, HUD 260-340 vs captions 1180-1420 |
| 19 | Determinism | same frame rendered twice -> identical PNG sha256 | two stills at a decision `commitFrame`, `--comp` + `--determinism` |

Notes on measurement:

- **#8a/#8b** replace the old wall-clock window rate: the 0.60 s hesitation is
  authored silence, not slow speech. #8a divides words by spoken beat time;
  #8b caps authored silence plus unplanned gaps at 18% of duration and rejects
  any unplanned inter-beat gap > 0.35 s.
- **#4** `+faststart` is checked structurally (moov before mdat), not by
  trusting the mux command.
- **#13** measures each decision's window after trimming one frame at each
  edge: RMS must stay below -40 dBFS and no sample may exceed -30 dBFS.
- **#17/#18** sample the final video every 0.5 s (plus caption midpoints):
  content ink is measured against the ground colour, so a render that moves
  outside the safe area fails even when the manifest says otherwise.
- **#19** samples one decision `commitFrame` and renders it twice with
  `--comp <composition-id> --determinism`; identical sha256 is required.
  `work/<name>/det_a.png` and `det_b.png` from
  `references/DETERMINISTIC_CANVAS.md` remain the manual form of the check.

## Acceptance checks for episode 1

Run these in order; each one is a go/no-go on the episode, not on a frame.

1. **Story** — `script.json` holds 6 decisions; every pair is defensible
   (55/45, not 90/10); both options carry a cost; zero digits, `%`, "most",
   "everyone" in the copy; the final beat is a callback or "follow for the
   next test".
2. **Silence** — all 6 hesitation windows measure 0.55-0.65 s in the decoded
   AAC, and each aligns to its authored gap within +/-1 frame (gate #13).
3. **Tally** — HUD starts at 0, increments exactly once at the first frame of
   each E, ends at 6; the interrupt and the ScoreCard do not tick it.
4. **Interrupt** — exactly one full-frame palette invert, 0.4 s long,
   starting at 8.0 s +/-0.1 s; no other invert anywhere in the short; no
   audio change across it.
5. **ScoreCard** — exactly one 1.0 s card whose midpoint sits at 55% +/- 5%
   of runtime; legible inside the safe area; no overlap with captions; no
   percentage or crowd figure on it.
6. **Determinism** — the `--determinism --comp <id>` gate renders one decision
   `commitFrame` twice and requires identical sha256; also spot-check frames 0,
   240, 690 and 1253 manually with the two stills (gate #19).
7. **Delivery** — `final.mp4` passes every gate line, its audio comes from
   `extra/<name>/audio/mix.wav` (not Remotion's silent track), it is copied
   to `videos/<readable-name>.mp4`, and the row exists in `docs/VIDEOS.md`.

## Failure protocol

- **Fix in place** when the fault is local and upstream does not move:
  a caption over 14 chars, a cut 2 frames off, a level, a shot 0.1 s over,
  a wrong tally digit. Edit the source, re-run the affected stage, re-run
  `qa.py`. Never edit the QA output, never hand-wave a threshold, never
  patch the mp4 to pass a check (no trimming, no re-encode to fake a spec).
- **Stop and report** when the fix needs a design change: the decision count,
  a re-recording (new or rewritten VO line), the cycle budget, a new phase,
  the palette or the typeface. Those are producer decisions — write the
  failing check, the cause and the proposed change into
  `work/<name>/qa/BLOCKED.md` and wait.
- **Never deliver** a file that fails the gate. A failed episode stays in
  `work/<name>/`; `videos/` only receives passes.
- **Log everything**: keep the `--stills-dir` frames and the contact sheet
  with the episode, so a later re-run can be compared check by check.

## Open item

- **Speech-rate target** — the gate now divides words by spoken beat time, so
  the authored 0.60 s hesitation does not count against the rate. Confirm the
  spoken-time target is the right pacing target for episode 1.
