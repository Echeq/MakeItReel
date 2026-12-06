# VOICE — voice abstraction for CheapAnimation

Every style pack produces the same voice artifacts, so captions and audio
post-work are style-agnostic:

- `extra/<name>/voice/voice.wav` — 48 kHz mono 16-bit PCM
- `extra/<name>/voice/words.json` — word timings

## Unified caption contract

```json
[{"w": "word", "s": 0.123, "e": 0.456}, ...]
```

Seconds, absolute from audio start. `words.json` is the single source of truth:
cuts, captions and music edits all key off it. After touching timings, re-render
and re-run the audio pass.

## Primary: edge-tts (online, no API key)

Reference implementation: `extra/reference/Animation2D+3D/scripts/voice_tts.py`
(read-only). Per-word timings come from edge-tts' own `WordBoundary` events, so
they are sample-accurate — no speech-to-text step needed.

```bash
.venv/bin/python scripts/voice_tts.py --list es            # or zh | en
.venv/bin/python scripts/voice_tts.py --text "..." --voice es-ES-AlvaroNeural --out extra/<n>/voice
.venv/bin/python scripts/voice_tts.py --text-file work/<n>/VOICE.txt --voice zh-CN-YunxiNeural --out extra/<n>/voice
```

Flags: `--list es|zh|en`, `--voice`, `--rate` (e.g. `"-5%"`), `--pitch`
(e.g. `"-2Hz"`), `--volume`, `--out`. Language auto-detects from the text;
override with `--lang`.

Default voices (one steady narrator per language, all male, even tone):

| Locale | Voice                |
|--------|----------------------|
| es     | `es-ES-AlvaroNeural` |
| zh     | `zh-CN-YunxiNeural`  |
| en     | `en-US-GuyNeural`    |

Needs network access. The endpoint drops connections occasionally; the script
retries 4x with backoff. If it returns no WordBoundary events, pick another
voice for that language.

## User-provided audio → faster-whisper

When the user supplies their own recording (or any audio that has no built-in
timings), extract the word timings with faster-whisper:

```bash
pip install faster-whisper
```

```python
from faster_whisper import WhisperModel

model = WhisperModel("base", device="cpu", compute_type="int8")
segments, info = model.transcribe("voice.wav", word_timestamps=True, language="es")
words = [{"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)}
         for seg in segments for w in seg.words]
```

Write that list to `words.json` unchanged — it satisfies the contract. Model
sizes: `base` (~140 MB) is the recommended default for the 4-core T480;
`small` (~460 MB) is the quality step up if `base` mishears the language.
`compute_type="int8"` keeps CPU cost low.

## Offline fallback: Piper (`pip install piper-tts`)

Offline TTS when there is no network. It generates audio only:

```bash
pip install piper-tts
echo "texto de la linea" | piper --model es_ES-carlfm-x_low -f voice.wav
```

Voices download on first use (`--data-dir`/`--download-dir` control where).
**Verdict: Piper has NO built-in per-word timestamps** — only experimental
phoneme alignments on patched voices. If offline captions are needed, generate
the WAV with Piper, then run the faster-whisper recipe above on that WAV to
produce `words.json`. The caption contract stays identical either way.

## Caching rules

- Cached line audio lives per script line; after ANY edit to script lines
  (`SCRIPT.md` / `VOICE.txt`), delete the cached line audio and re-synthesize.
- Stale audio is reused silently otherwise — a wrong-duration voice.wav breaks
  every downstream cut keyed off the old `words.json`.
- When timings change, re-run the full audio pass (cuts + music + mix) before
  rendering; everything downstream of `words.json` is timing-bound.
