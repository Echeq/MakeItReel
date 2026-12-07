# Voice — one facade, three providers

A voice provider turns lines into exactly two artifacts:

- `voice.wav` — 48 kHz mono 16-bit PCM (`pcm_s16le`).
- `words.json` — `[{"w": str, "s": float, "e": float, "line": int}]`; `s`/`e`
  are absolute seconds from the start of the wav, `s < e`, times monotonic and
  non-overlapping, `line` an index into the script's lines.

The surface is `cli.py`:

```
python3 src/engine/voice/cli.py --provider {kokoro|edge|file} \
    (--script <script.json> | --text-file <VOICE.txt>) --out <dir> \
    [--voice ID] [--speed X] [--rate +16%] [--wav PATH --words PATH] [--dry-run]
```

The source is either `--script`, a script.json with `beats[].text` (pack
schema) or `lines[]`, or `--text-file`, the 2d3d convention of one beat per
line (`work/<name>/VOICE.txt`; blank lines are ignored). Either way the facade
keeps the line order and assigns `line` = line index when a provider omits it.
Under `--text-file` the kokoro provider gets a minimal `beats[]` script.json
written by the facade, since its adapter only reads that schema.
The facade always prints the exact command it will run; `--dry-run` stops
there and writes nothing. On a real run it executes the adapter and then
normalises: the wav must be 48 kHz mono 16-bit, the words must be the shape
above, and a provider that omits `line` gets it assigned from the source lines.
`edge` requires an explicit `--voice` (it is never inferred).

**The manifest is not a provider output.** `shotManifest.json` is a validated
data contract owned by the caller; kokoro writes one as a side effect and the
facade ignores it.

Providers: `kokoro` (offline, `.venv-kokoro`, reads script.json), `edge`
(network, `.venv`, text file + WordBoundary timings), `file` (a take plus its
words.json; transcription/alignment is a **TODO**). To add one, drop a module
in `providers/` exposing `NAME`, `PROVIDER_SCRIPT`, `VENV` and a pure
`plan(...)` returning `Plan`; register it in `PROVIDERS` in `cli.py`.
