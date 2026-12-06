# AUDIO — voice, the real silence, SFX, levels

The hesitation only works if the silence is **actually in the recording**.
The 0.60 s window is authored into `voice.wav` as digital silence; the mix
never inserts it and never fills it.

## Voice: offline Kokoro

- Engine: `kokoro-onnx`, offline, in `.venv-kokoro` with Python 3.12.
- `.venv-kokoro/bin/python scripts/voice.py --script work/<name>/script.json --out extra/<name>`
- Kokoro synthesizes at 24 kHz; `voice.py` resamples to 48 kHz on write so the
  rest of the chain matches the deliverable.
- One narrator voice for the whole short, steady tone. Voice id and speed are
  constants in `scripts/voice.py`.

### Per-beat chunked synthesis with exact timings

Synthesize **one chunk per beat** (a question, a window, an outcome, a bridge,
the hook, the end card), never per word. For each chunk call
`create_timed(text)` and keep its **sample-accurate phoneme timings**; word
timings are the phoneme spans grouped per word. Never run ASR on the result and
never estimate syllables from duration — the timings are what captions, cuts
and the QA word-boundary check key off.

Chunk pipeline:

1. Normalize the line (below) and record the expanded text.
2. `create_timed(expanded)` -> samples + phoneme spans.
3. Trim only true digital-silence edges of the chunk (do not trim breath or
   plosive tails); shift word timings by the trim.
4. Offset the chunk's word timings by the running timeline position, then
   append the chunk and the gap selected by the policy below.

Gap rules:

- **Default gap: 0.12 s** between beats.
- **Hesitation: exactly 0.60 s** after the `window` beat (or after `question`
  when there is no window beat), before the `outcome`. This is phase C.
- **Tail: 0.60 s** after the last beat.
- No fades into or out of a gap. A 5 ms fade would leave the hesitation window
  above the silence gate.
- `voice.py` asserts each hesitation gap is exactly 28,800 samples at 48 kHz
  and exits non-zero if not.
- Kokoro's duration predictor is run-to-run nondeterministic. `voice.wav`,
  `words.json` and `shotManifest.json` must come from **one** `voice.py`
  invocation; never regenerate one of the three alone.

### `words.json` contract

```json
[
  {"w": "umbrella", "s": 1.284, "e": 1.612, "line": 0},
  {"w": "or",       "s": 1.640, "e": 1.720, "line": 0},
  {"w": "hood",     "s": 1.748, "e": 2.010, "line": 0}
]
```

- `w` — the word as spoken (expanded form), no punctuation.
- `s` / `e` — seconds, absolute from the start of `voice.wav`, sample
  accurate.
- `line` — integer index of the beat in the `beats` list (the manifest beat
  `i`), in playback order. The manifest uses it to snap cuts to word
  boundaries.
- This extends `../shared/VOICE.md` with `line`; the shared fields are
  unchanged, so shared tooling can read the file as-is.

### Script normalization (mandatory, before synthesis)

Kokoro's G2P expands numbers, currency and abbreviations differently from
`str.split()`. Normalize first, then synthesize the normalized text, then
verify the counts match.

| Raw | Spoken form |
|---|---|
| `3` | `three` |
| `$5` | `five dollars` |
| `20 min` | `twenty minutes` |
| `7pm` | `seven p m` |
| `vs.` | `versus` |
| `OK` | `okay` |
| `&` | `and` |
| `%` | `percent` → **banned in copy**, see `references/STORY.md` |

Verification (fail loudly):

```python
g2p = tokenizer(expanded)          # words the G2P will actually say
assert len(g2p) == len(expanded.split()), (
    f"line {i}: G2P says {len(g2p)} words, text has {len(expanded.split())}: {expanded!r}"
)
```

A mismatch means a caption chunk, a cut or the word-count QA will drift from
the audio. `voice.py` raises and exits 2; do not "fix" it by ignoring the
assertion.

## SFX (synthesized, no downloads)

`scripts/sfx.py` writes 48 kHz mono WAVs with numpy only.

| Cue | Length | Character | Fires |
|---|---|---|---|
| `commit_tick` | < 80 ms | short high click, tight attack, no tail | first frame of D |
| `lose_thud` | < 400 ms | low sine drop plus a short noise body | first frame of E |
| `tally_ping` | < 300 ms | single high sine with a fast decay | first frame of E, with the thud |

Rules:

- No sample libraries and no network: every cue is a numpy function of a
  seeded generator, so re-running produces byte-identical WAVs.
- Cues never overlap the hesitation window. `mix.py` asserts no SFX sample
  lands inside a C span.
- No reverb tails longer than the cue; a tail in C breaks the silence.

## Levels

| Source | Level |
|---|---|
| Voice | peak -3 dBFS |
| SFX | peak -18 dBFS |
| Music bed (optional) | ducked under voice; **muted inside every C window** |

The style is sparse: a bed is optional and usually absent. If a bed exists it
is gated by the manifest's C spans, not by a sidechain.

Mix output: `extra/<name>/audio/mix.wav`, 48 kHz, 16-bit PCM, duration equal
to the video within one frame. `mix.py` refuses to write if the duration
drifts more than 1 frame.

## Loudness

Two-pass loudnorm to **-14 LUFS integrated / -1.5 dBTP**, per
`../shared/FFMPEG.md` (pass 1 measures, pass 2 applies with `linear=true`).
Loudnorm is a gain change, so it preserves the digital silence — verify
anyway on the muxed file with `ebur128=peak=true`.

Do not normalize the voice and the mix separately and hope: one loudnorm pass
on the finished mix, then verify.

## Mux

Remotion ships a silent audio track; take audio from the mix by stream index:

```bash
ffmpeg -v error -y -i work/<name>/video.mp4 -i extra/<name>/audio/mix.wav \
  -map 0:v:0 -map 1:a:0 \
  -c:v copy -c:a aac -b:a 192k -ar 48000 \
  -movflags +faststart work/<name>/final.mp4
```

## Silence measurement (shared with QA)

- Authoring: 28,800 zero samples = 0.60 s exactly.
- Gate: decode the delivered AAC and measure each decision's 0.55-0.65 s
  window after trimming one frame at each edge. RMS must stay below **-40
  dBFS** and no sample may exceed **-30 dBFS**. The tolerance absorbs AAC
  encoder smearing at the edges; it is not licence to author a different gap.
- If a run is short, the cause is a fade, a bed, room tone or an SFX tail —
  fix the source, never the measurement.
