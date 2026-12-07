# QA — the executable gate

`.opencode/skills/stickman-2d/scripts/qa.py` is the gate for this pack (it
lands with the first episode; until it exists, run the same checks by hand
against the tables below and record them in `work/<name>/qa/REPORT.md`).
Run it on the MUXED `final.mp4`:

```bash
.venv/bin/python .opencode/skills/stickman-2d/scripts/qa.py work/<name>/final.mp4 \
  --manifest extra/<name>/shotManifest.json \
  --words extra/<name>/voice/words.json \
  [--comp <composition-id>] [--determinism] [--stills-dir work/<name>/qa] \
  [--full-bleed]
```

`--full-bleed` is for the shot renderer (the shipped look): every frame is an
edge-to-edge illustration, so checks 9 (content bbox) and 10 (caption band vs
HUD) are SKIPped — their ink mask is defined against a flat ground colour and
cannot separate art from content. The captions are still guaranteed by the
compositor (fixed band, fixed style); the other twelve checks run unchanged.

One `PASS`/`FAIL`/`SKIP` row per check with measured value and threshold, then
a summary. Exit codes: `0` all pass, `1` gate fail, `2` bad input.

## Checks

| # | Check | Threshold | Measured on |
|---|---|---|---|
| 1 | Container | 1080x1920, 30 fps, h264, yuv420p, AAC 48 kHz | stream metadata |
| 2 | Faststart | moov atom before mdat (structural) | container atoms |
| 3 | Loudness | -14 +/-0.5 LUFS integrated | ebur128 |
| 4 | True peak | <= -1.5 dBTP | ebur128 `peak=true` |
| 5 | Pacing | speech rate 2.4–3.4 w/s; inter-line gap 0.18–0.30 s | words.json + manifest spans |
| 6 | Silence share | <= 18 % of duration; no unplanned gap > 0.35 s | waveform + beat gaps |
| 7 | Caption chunks | <= 14 chars and >= 6 frames each | words.json chunker |
| 8 | Shot length | no beat longer than 4.0 s, none shorter than 1.2 s | manifest beat spans |
| 9 | Caption vs HUD | intersection area 0 between 1180–1420 and 260–340 | sampled caption frames |
| 10 | Content bbox | all non-band ink/paper inside y 220–1500 | frames sampled every 0.5 s |
| 11 | Static stretch | no zero-change span > 2.0 s | consecutive-frame diff |
| 12 | Determinism | same frame rendered twice → identical PNG sha256 | two stills of a scene frame |
| 13 | Manifest sanity | monotonic non-overlapping beats, words inside spans, `duration*fps == totalFrames` +/-1, `decisions == []` | shotManifest.json |
| 14 | Beat coverage | first beat at 0.0, last ends at duration +/-1 frame, no gap > 0.30 s | manifest |

Notes:

- **#2** is checked structurally, not by trusting the mux command.
- **#5** divides words by spoken beat time, so intentional 0.18 s gaps do not
  lower the rate. Per-beat rate must stay <= 3.4 w/s.
- **#10** exempts the four band base values (`#F4F1EA`, `#DAD5C9`, `#B4ADA1`
  and the ink mass); it measures the rig, props, captions and HUD.
- **#11** counts scrolling as motion; a stopped `beat` passes only because the
  rig keeps its breath/blink. Two seconds of a truly frozen canvas fails.
- **#12** needs `--comp`, else `SKIP`. Manual form: `work/<name>/det_a.png` and
  `det_b.png` at the same frame, equal sha256.

## Acceptance (episode, not frame)

1. **Story** — hook <= 2 lines, 3–5 body beats, endcard callback.
2. **Look** — stills for every beat show the four bands at their multipliers
   and value targets; no perspective cue anywhere.
3. **Gait** — two stills one cycle apart differ only by limb phase (scroll is
   camera-driven, rig x is fixed).
4. **Captions** — chunks <= 14 chars, inside 1180–1420, never in the HUD layer.
5. **Determinism** — the `--determinism` run returns equal sha256.
6. **Delivery** — `final.mp4` passes every row, is copied to
   `videos/<readable-name>.mp4` and indexed in `docs/VIDEOS.md`.

## Failure protocol

- **Fix the smallest real defect** — a caption over 14 chars, a 4.1 s beat, a
  stuck gait, a level miss, an unmuted static hold. Edit the source, re-run the
  affected stage (voice/manifest, stills, mix, render, mux), re-run the gate.
- **Never move a threshold** to make a failing file pass, never re-encode or
  trim the mp4 to fake a check, never edit the QA output.
- **Stop and report** when the fix is a design change: beat count, a rewritten
  voice line, palette, rig proportions or the parallax multipliers. Write the
  failing row, cause and proposed change into `work/<name>/qa/BLOCKED.md` and
  wait for the producer.
- **Never deliver** a failing file; a failed cut stays in `work/<name>/`.
- Keep `--stills-dir` frames and the dense contact sheet
  (`src/tools/contact_sheet.py`, 1 frame/25) with the episode for re-runs.
