# PACING — the timing budget

All timing is authored on the frame grid at 30 fps and derived from
`extra/<name>/shotManifest.json`; nothing is re-timed by hand downstream.

## Budget

| Quantity | Value |
|---|---|
| Duration | 30–60 s |
| Beat count | 5–7 total (hook + 3–5 body + endcard) |
| Hook | <= 3.2 s, first word <= 0.8 s |
| Inter-line gap | 0.10 s authored (0.30 s before the endcard) |
| Speech rate | 2.4–3.4 words/s over spoken beat time |
| Silence share | <= 22 % of duration; no unplanned gap > 0.35 s |
| Shot length | <= 4.0 s (hard), 1.2 s minimum |
| Caption chunk | <= 14 chars, >= 6 frames on screen |
| Dialogue line | <= 8 words |
| Content bbox | y 220–1500 |
| Static stretch | <= 2.0 s without pixel change |

`duration * fps == totalFrames` within 1 frame; beat spans are contiguous —
the gap between two beats is exactly the 0.10 s (or 0.30 s) authored in
`voice.wav`, so audio and manifest cannot disagree. Measured word-to-word in
the manifest that reads as **0.22 s** (0.10 s authored + ~0.12 s Kokoro
lead-in) between beats, and **0.34 s** before the endcard.

The silence share is a soft budget; the two guards that actually bound dead air
are the max unplanned gap (0.35 s) and the static run (2.0 s).

## Reading the clock

- Beat `s`/`e` are absolute seconds in `voice.wav`; frame `f = round(t * 30)`.
- Captions and SFX key off `words.json` only; cuts key off beat edges.
- A `beat` kind (front-on dialogue) freezes scroll on its first frame and
  resumes on the next beat's first frame — never mid-beat.

## Gait and scroll (deterministic)

| Motion | Value |
|---|---|
| Walk camera speed | 260 px/s at ground band (×1.00) |
| Run camera speed | 560 px/s |
| Walk cycle | 16 frames (contact → down → passing → up) |
| Run cycle | 10 frames |
| Blink | 4 frames every 90–120 frames (frame-derived) |

`cameraX` is the integral of the beat's action speed over frames inside the
beat; `bandOffset` is computed from `cameraX`, never accumulated. Because the
scroll is frame-derived, a stopped `beat` is exactly static except the rig's
breath/blink — which is what keeps the static-stretch check green.

## Caption chunks

Chunks are cut at authoring time, from `words.json`, into <= 14-character
units of 1–2 words; each chunk gets >= 6 frames. A chunk that would live fewer
than 6 frames is merged into its neighbour. Author them in the manifest pass,
never split during render.

## What the gate enforces (numbers restated)

`references/QA.md` is the executable form of this table: duration, shot
length, speech rate, silence share, caption chunk size, caption band vs HUD,
content bbox, static stretch, determinism. A change here is a change there.
