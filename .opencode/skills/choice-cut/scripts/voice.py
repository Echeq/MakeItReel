#!/usr/bin/env python3
"""Voice stage for the choice-cut reel: offline Kokoro -> 48 kHz voice.wav.

This script is the single audio source of truth for a choice-cut short.  It
reads ``work/<name>/script.json``, synthesizes every beat with Kokoro's
sample-accurate ``create_timed`` (no ASR, no syllable estimation), concatenates
the beats on a 48 kHz timeline with the pack's exact silence policy, and
writes the three artifacts every downstream stage keys off:

    extra/<name>/voice/voice.wav          48 kHz mono 16-bit PCM
    extra/<name>/voice/words.json         absolute word spans
    extra/<name>/shotManifest.json        beats, decisions, tally

Script schema (single source of truth)
--------------------------------------
```json
{
  "name": "door-test",
  "voice": "am_michael",
  "speed": 0.95,
  "beats": [
    {"id": "hook",  "kind": "hook",     "text": "Two doors. One choice."},
    {"id": "d1q",   "kind": "question", "text": "Left is louder. Right is faster.", "winner": "left"},
    {"id": "d1w",   "kind": "window",   "text": "Pick one.", "winner": "left"},
    {"id": "d1o",   "kind": "outcome",  "text": "Left costs you time.", "winner": "left"},
    {"id": "d1b",   "kind": "bridge",   "text": "Here is the next test.", "winner": "left"},
    {"id": "end",   "kind": "endcard",  "text": "Follow for the next test."}
  ]
}
```

- ``kind`` in {hook, question, window, outcome, bridge, scorecard, endcard}.
  A ``window`` beat is optional (its question then carries the 2-word prompt).
- ``winner`` ("left" | "right") is required on question/window/outcome beats.
  It is copied into the manifest for the visual door choice and tally; it never
  changes a single audio sample.

words.json
----------
``[{"w": "doors", "s": 0.123, "e": 0.456, "line": 3}, ...]`` -- absolute
seconds from the start of voice.wav, one entry per spoken word, ``line`` is the
beat index.  Spans are monotonic and non-overlapping.

shotManifest.json
-----------------
```json
{
  "name": "door-test", "fps": 30, "duration": 41.83, "totalFrames": 1255,
  "beats": [{"i":0,"id":"hook","kind":"hook","s":0.0,"e":1.2,"text":"...",
             "words":[[0.10,0.28]]}],
  "decisions": [{"id":"d1","question":"d1q","window":"d1w","outcome":"d1o",
                 "silence":{"s":6.10,"e":6.70},"commitFrame":201,
                 "winner":"left"}],
  "tally": [{"decision":"d1","winner":"left","frame":201}]
}
```
Decisions are derived by pairing each question with its optional window, the
next outcome and the optional following bridge.  ``silence`` is the authored
0.60 s hesitation gap; ``commitFrame = round(silence.e * 30)``.  Nothing here
is hand-typed.

Usage
-----
    .venv-kokoro/bin/python scripts/voice.py --script work/<name>/script.json
    .venv-kokoro/bin/python scripts/voice.py --script work/<name>/script.json \
        --out extra/<name> --voice am_fenrir --speed 1.0 --auditions
"""

from __future__ import annotations

import argparse
import json
import re
import string
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

# --------------------------------------------------------------------------
# Constants (the whole timing policy lives here)
# --------------------------------------------------------------------------
FPS = 30
TTS_SR = 24000
OUT_SR = 48000

DEFAULT_GAP = 0.12       # default gap between two beats
HESITATION_GAP = 0.60    # the real silence the cursor freezes inside
TAIL_GAP = 0.60          # tail after the last beat

SENTENCE_PAUSE = 0.15
CLAUSE_PAUSE = 0.05
LANG = "en-us"

AUDITION_VOICES = ("am_michael", "am_fenrir", "bm_george", "af_heart")

REPO_ROOT = Path(__file__).resolve().parents[4]
MODEL_PATH = REPO_ROOT / "extra" / "kokoro" / "kokoro-v1.0.onnx"
VOICES_PATH = REPO_ROOT / "extra" / "kokoro" / "voices-v1.0.bin"

KINDS = {"hook", "question", "window", "outcome", "bridge", "scorecard", "endcard"}


def log(msg: str) -> None:
    print(msg, flush=True)


def warn(msg: str) -> None:
    print(f"WARN {msg}", file=sys.stderr, flush=True)


# --------------------------------------------------------------------------
# Text normalization (applied BEFORE synthesis, spoken text == normalized text)
# --------------------------------------------------------------------------
_ONES = (
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight",
    "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
    "sixteen", "seventeen", "eighteen", "nineteen",
)
_TENS = (
    "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy",
    "eighty", "ninety",
)
_ORD_IRREGULAR = {
    1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth", 6: "sixth",
    7: "seventh", 8: "eighth", 9: "ninth", 10: "tenth", 11: "eleventh",
    12: "twelfth", 13: "thirteenth", 14: "fourteenth", 15: "fifteenth",
    16: "sixteenth", 17: "seventeenth", 18: "eighteenth", 19: "nineteenth",
    20: "twentieth", 30: "thirtieth", 40: "fortieth", 50: "fiftieth",
    60: "sixtieth", 70: "seventieth", 80: "eightieth", 90: "ninetieth",
}


def _int_to_words(n: int) -> str:
    if n < 0:
        return "minus " + _int_to_words(-n)
    if n < 20:
        return _ONES[n]
    if n < 100:
        tens, rest = divmod(n, 10)
        return _TENS[tens] + (f"-{_ONES[rest]}" if rest else "")
    if n < 1000:
        hundreds, rest = divmod(n, 100)
        out = f"{_ONES[hundreds]} hundred"
        return out + (f" {_int_to_words(rest)}" if rest else "")
    for scale, name in ((1_000_000_000, "billion"),
                        (1_000_000, "million"),
                        (1_000, "thousand")):
        if n >= scale:
            head, rest = divmod(n, scale)
            out = f"{_int_to_words(head)} {name}"
            return out + (f" {_int_to_words(rest)}" if rest else "")
    return " ".join(_ONES[int(d)] for d in str(n))


def _number_to_words(token: str) -> str:
    if "." in token:
        whole, frac = token.split(".", 1)
        frac_words = " ".join(_ONES[int(d)] for d in frac)
        return f"{_int_to_words(int(whole))} point {frac_words}"
    return _int_to_words(int(token))


def _ordinal_to_words(token: str) -> str:
    n = int(token)
    if n in _ORD_IRREGULAR:
        return _ORD_IRREGULAR[n]
    if n < 100:
        tens = (n // 10) * 10
        return f"{_TENS[tens // 10]}-{_ORD_IRREGULAR[n % 10]}"
    return f"{_int_to_words(n)}th"


def normalize(text: str) -> str:
    """Expand numbers/currency/percent/abbreviations.  Idempotent."""
    s = text

    def _currency(m: re.Match) -> str:
        amount = m.group(1)
        unit = "dollar" if amount in ("1", "1.0") else "dollars"
        return f"{_number_to_words(amount)} {unit}"

    # Currency before bare numbers so the '$' and digits are consumed together.
    s = re.sub(r"\$(\d+(?:\.\d+)?)", _currency, s)
    # Percent before bare numbers for the same reason.
    s = re.sub(
        r"(\d+(?:\.\d+)?)\s*%",
        lambda m: f"{_number_to_words(m.group(1))} percent",
        s,
    )
    # Common abbreviations.
    s = re.sub(r"\be\.g\.", "for example", s, flags=re.IGNORECASE)
    s = re.sub(r"\bi\.e\.", "that is", s, flags=re.IGNORECASE)
    s = re.sub(r"\bvs\.?(?=\s|$|[.,;:!?])", "versus", s, flags=re.IGNORECASE)
    s = s.replace("&", "and")
    # Ordinals before cardinals ("1st" must not become "one" + "st").
    s = re.sub(
        r"\b(\d+)(?:st|nd|rd|th)\b",
        lambda m: _ordinal_to_words(m.group(1)),
        s,
        flags=re.IGNORECASE,
    )
    # Bare cardinals (integers and decimals).
    s = re.sub(
        r"\b\d+(?:\.\d+)?\b",
        lambda m: _number_to_words(m.group(0)),
        s,
    )
    # Collapse runs of whitespace; stable on a second pass.
    s = re.sub(r"\s+", " ", s).strip()
    return s


# --------------------------------------------------------------------------
# Audio helpers
# --------------------------------------------------------------------------
def write_wav_48k(audio: np.ndarray, path: Path) -> None:
    """Resample 24 kHz mono float to 48 kHz mono 16-bit PCM through ffmpeg."""
    path.parent.mkdir(parents=True, exist_ok=True)
    data = np.asarray(audio, dtype="<f4")
    cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "f32le", "-ar", str(TTS_SR), "-ac", "1", "-i", "pipe:0",
        "-ar", str(OUT_SR), "-ac", "1", "-c:a", "pcm_s16le", str(path),
    ]
    subprocess.run(cmd, input=data.tobytes(), check=True)


def wav_duration(path: Path) -> float:
    with wave.open(str(path), "rb") as w:
        return w.getnframes() / float(w.getframerate())


# --------------------------------------------------------------------------
# Word spans
# --------------------------------------------------------------------------
def _strip_punct(word: str) -> str:
    stripped = word.rstrip(string.punctuation + "…—–·")
    return stripped if stripped else word


def _groups_from_timings(timings) -> list[list]:
    groups: list[list] = []
    current: list = []
    for t in timings:
        if t.phoneme == " ":
            if current:
                groups.append(current)
                current = []
        else:
            current.append(t)
    if current:
        groups.append(current)
    return groups


def _distribute(tokens: list[str], start: float, end: float) -> list[tuple]:
    """Fallback: distribute [start, end] by token character count."""
    weights = [max(len(tok), 1) for tok in tokens]
    total = float(sum(weights))
    span = max(end - start, 0.0)
    out = []
    cursor = start
    for i, (tok, weight) in enumerate(zip(tokens, weights)):
        if i == len(tokens) - 1:
            e = end
        else:
            e = cursor + span * (weight / total)
        out.append((cursor, max(e, cursor), _strip_punct(tok), ""))
        cursor = e
    return out


def build_word_spans(timings, tokens: list[str], audio_dur: float,
                     beat_id: str, beat_index: int) -> list[tuple]:
    """Return [(abs_start, abs_end, w, raw_phonemes), ...] on the beat timeline.

    A new word starts at each timing whose phoneme is a single space.  Timing
    values are seconds relative to the beat's own audio start.
    """
    groups = _groups_from_timings(timings)
    if len(groups) == len(tokens) and groups:
        spans = []
        for tok, group in zip(tokens, groups):
            raw = "".join(t.phoneme for t in group)
            spans.append(
                (group[0].start, group[-1].end, _strip_punct(tok), raw)
            )
        return spans

    if not tokens:
        return []

    warn(f"{beat_id}: {len(tokens)} words vs {len(groups)} spans "
         f"(beat {beat_index}); distributing measured duration proportionally")
    if timings:
        start = timings[0].start
        end = timings[-1].end
        if end <= start:
            start, end = 0.0, audio_dur
    else:
        start, end = 0.0, audio_dur
    return _distribute(tokens, start, end)


# --------------------------------------------------------------------------
# Gap policy
# --------------------------------------------------------------------------
def gap_after(beats: list[dict], i: int) -> float:
    """Silence inserted after beat ``i``."""
    if i == len(beats) - 1:
        return TAIL_GAP
    kind = beats[i]["kind"]
    if kind == "window":
        return HESITATION_GAP
    if kind == "question" and beats[i + 1]["kind"] != "window":
        # No window beat: the question's own gap is the hesitation.
        return HESITATION_GAP
    return DEFAULT_GAP


# --------------------------------------------------------------------------
# Decision pairing
# --------------------------------------------------------------------------
def derive_decisions(beats_info: list[dict]) -> list[dict]:
    decisions = []
    n = len(beats_info)
    for i, b in enumerate(beats_info):
        if b["kind"] != "question":
            continue

        j = i + 1
        window = None
        if j < n and beats_info[j]["kind"] == "window":
            window = j
            j += 1

        outcome = None
        k = j
        while k < n and beats_info[k]["kind"] != "outcome":
            k += 1
        if k < n:
            outcome = k

        if outcome is None:
            warn(f"{b['id']}: question has no outcome beat; decision skipped")
            continue

        bridge = None
        if outcome + 1 < n and beats_info[outcome + 1]["kind"] == "bridge":
            bridge = outcome + 1

        anchor = window if window is not None else i
        silence_start = beats_info[anchor]["end"]
        silence_end = silence_start + HESITATION_GAP

        winner = beats_info[window]["winner"] if window is not None else b["winner"]
        if not winner:
            winner = b["winner"]
        for idx in (i, window, outcome):
            if idx is None:
                continue
            other = beats_info[idx].get("winner")
            if other and winner and other != winner:
                warn(f"{b['id']}: winner mismatch at beat "
                     f"{beats_info[idx]['id']} ({other} != {winner})")

        decision_id = b["id"][:-1] if b["id"].endswith("q") else f"d{len(decisions) + 1}"

        decisions.append({
            "id": decision_id,
            "question": b["id"],
            "window": beats_info[window]["id"] if window is not None else None,
            "outcome": beats_info[outcome]["id"],
            "bridge": beats_info[bridge]["id"] if bridge is not None else None,
            "silence": {"s": round(silence_start, 3),
                        "e": round(silence_end, 3)},
            "commitFrame": int(round(silence_end * FPS)),
            "winner": winner,
        })
    return decisions


# --------------------------------------------------------------------------
# CLI / main
# --------------------------------------------------------------------------
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Kokoro voice stage for a choice-cut reel."
    )
    p.add_argument("--script", required=True, type=Path,
                   help="work/<name>/script.json")
    p.add_argument("--out", type=Path, default=None,
                   help="output dir (default extra/<name>)")
    p.add_argument("--voice", default=None,
                   help="override script.json voice")
    p.add_argument("--speed", type=float, default=None,
                   help="override script.json speed")
    p.add_argument("--auditions", action="store_true",
                   help="also render the first question in four voices")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    script_path = args.script
    if not script_path.is_file():
        warn(f"script not found: {script_path}")
        return 2

    script = json.loads(script_path.read_text(encoding="utf-8"))
    name = script.get("name") or script_path.parent.name
    beats = script.get("beats")
    if not isinstance(beats, list) or not beats:
        warn("script.json has no beats")
        return 2

    for i, b in enumerate(beats):
        if "id" not in b or "kind" not in b:
            warn(f"beat {i} missing id/kind")
            return 2
        if b["kind"] not in KINDS:
            warn(f"beat {b['id']}: unknown kind {b['kind']!r}")
        if b["kind"] in ("question", "window", "outcome") and not b.get("winner"):
            warn(f"beat {b['id']}: {b['kind']} has no winner")

    voice = args.voice or script.get("voice") or "am_michael"
    speed = float(args.speed if args.speed is not None
                  else script.get("speed", 1.0))
    out_dir = args.out if args.out is not None else REPO_ROOT / "extra" / name
    voice_dir = out_dir / "voice"
    voice_dir.mkdir(parents=True, exist_ok=True)

    try:
        from kokoro_onnx import Kokoro
    except ImportError:
        warn("kokoro-onnx is not installed in this interpreter")
        return 2

    if not MODEL_PATH.is_file() or not VOICES_PATH.is_file():
        warn(f"missing Kokoro models under {REPO_ROOT / 'extra' / 'kokoro'}")
        return 2

    log(f"Loading Kokoro ({MODEL_PATH.name}) ...")
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
    if not getattr(kokoro, "has_timings", False):
        warn("Kokoro model does not expose timings (--has_timings is False)")
        return 2

    chunks: list[np.ndarray] = []
    cursor = 0  # samples on the 24 kHz timeline
    beats_info: list[dict] = []
    all_words: list[dict] = []
    raw_log: list[str] = []

    for i, b in enumerate(beats):
        text = (b.get("text") or "").strip()
        norm = normalize(text)

        if norm:
            audio, sr, timings = kokoro.create_timed(
                norm,
                voice=voice,
                speed=speed,
                lang=LANG,
                trim=True,
                sentence_pause=SENTENCE_PAUSE,
                clause_pause=CLAUSE_PAUSE,
            )
            if sr != TTS_SR:
                warn(f"{b['id']}: unexpected sample rate {sr} (expected {TTS_SR})")
            audio = np.asarray(audio, dtype=np.float32)
        else:
            audio = np.zeros(0, dtype=np.float32)
            timings = []

        start = cursor / TTS_SR
        dur = audio.size / TTS_SR
        end = start + dur

        tokens = norm.split()
        spans = build_word_spans(timings, tokens, dur, b["id"], i)

        for widx, (s, e, w, raw) in enumerate(spans):
            abs_s = start + s
            abs_e = start + e
            all_words.append({
                "w": w,
                "s": abs_s,
                "e": abs_e,
                "line": i,
            })
            raw_log.append(
                f"line={i} word={widx} w={w!r} raw={raw!r} "
                f"s={abs_s:.4f} e={abs_e:.4f}"
            )
        if not norm and tokens:
            warn(f"{b['id']}: non-empty words but empty normalized text")

        chunks.append(audio)
        cursor += audio.size

        gap = gap_after(beats, i)
        gap_samples = int(round(gap * TTS_SR))
        if gap_samples > 0:
            chunks.append(np.zeros(gap_samples, dtype=np.float32))
            cursor += gap_samples

        beats_info.append({
            "i": i,
            "id": b["id"],
            "kind": b["kind"],
            "text": text,
            "norm": norm,
            "start": start,
            "end": end,
            "dur": dur,
            "words": [(start + s, start + e) for (s, e, _w, _r) in spans],
            "winner": b.get("winner"),
        })

    full = np.concatenate(chunks) if chunks else np.zeros(TTS_SR // 10, dtype=np.float32)
    wav_path = voice_dir / "voice.wav"
    write_wav_48k(full, wav_path)
    duration = wav_duration(wav_path)

    # Enforce monotonic, non-overlapping word spans after rounding.
    prev_end = 0.0
    for w in all_words:
        s = round(max(w["s"], prev_end), 3)
        e = round(max(w["e"], s), 3)
        w["s"] = s
        w["e"] = e
        prev_end = e

    words_path = voice_dir / "words.json"
    words_path.write_text(
        json.dumps([{"w": w["w"], "s": w["s"], "e": w["e"], "line": w["line"]}
                    for w in all_words],
                   ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8",
    )

    # Raw-phoneme log (punctuation stays attached here; w is stripped).
    (voice_dir / "spans.log").write_text("\n".join(raw_log) + "\n",
                                         encoding="utf-8")

    decisions = derive_decisions(beats_info)
    total_frames = int(round(duration * FPS))
    manifest_beats = []
    for bi in beats_info:
        manifest_beats.append({
            "i": bi["i"],
            "id": bi["id"],
            "kind": bi["kind"],
            "s": round(bi["start"], 3),
            "e": round(bi["end"], 3),
            "text": bi["text"],
            "words": [[round(s, 3), round(e, 3)] for (s, e) in bi["words"]],
        })
    manifest = {
        "name": name,
        "fps": FPS,
        "duration": round(duration, 3),
        "totalFrames": total_frames,
        "beats": manifest_beats,
        "decisions": decisions,
        "tally": [
            {"decision": d["id"], "winner": d["winner"],
             "frame": d["commitFrame"]}
            for d in decisions
        ],
    }
    manifest_path = out_dir / "shotManifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n",
                             encoding="utf-8")

    # ------------------------------------------------------------------
    # Summary tables
    # ------------------------------------------------------------------
    log("")
    log(f"{'#':>2}  {'kind':<9} {'id':<8} {'start':>7} {'dur':>7} {'words':>5}  text")
    log("-" * 86)
    for bi in beats_info:
        shown = bi["text"] if len(bi["text"]) <= 36 else bi["text"][:33] + "..."
        log(f"{bi['i']:>2}  {bi['kind']:<9} {bi['id']:<8} "
            f"{bi['start']:>7.3f} {bi['dur']:>7.3f} {len(bi['words']):>5}  {shown}")

    if decisions:
        log("")
        log(f"{'decision':<9} {'silence':<17} {'commit':>6} {'winner':<7} "
            f"question/window/outcome")
        log("-" * 86)
        for d in decisions:
            sil = f"{d['silence']['s']:.3f}-{d['silence']['e']:.3f}"
            chain = "/".join(x or "-" for x in
                             (d["question"], d["window"], d["outcome"]))
            log(f"{d['id']:<9} {sil:<17} {d['commitFrame']:>6} "
                f"{d['winner'] or '-':<7} {chain}")

    log("")
    log(f"voice : {voice}  speed={speed}")
    log(f"wav   : {wav_path}  ({duration:.3f}s, {OUT_SR} Hz, mono, pcm_s16le)")
    log(f"words : {len(all_words)} words -> {words_path}")
    log(f"manifest: {manifest_path}  ({total_frames} frames @ {FPS} fps)")

    # ------------------------------------------------------------------
    # Auditions
    # ------------------------------------------------------------------
    if args.auditions:
        q = next((bi for bi in beats_info
                  if bi["kind"] == "question" and bi["norm"]), None)
        if q is None:
            q = next((bi for bi in beats_info if bi["norm"]), None)
        if q is None:
            warn("auditions requested but no non-empty beat exists")
        else:
            aud_dir = voice_dir / "auditions"
            aud_dir.mkdir(parents=True, exist_ok=True)
            log("")
            log("Auditions (first question line):")
            log(f"{'voice':<12} {'dur':>7} {'words':>5}  path")
            log("-" * 72)
            for v in AUDITION_VOICES:
                audio, sr, _t = kokoro.create_timed(
                    q["norm"],
                    voice=v,
                    speed=speed,
                    lang=LANG,
                    trim=True,
                    sentence_pause=SENTENCE_PAUSE,
                    clause_pause=CLAUSE_PAUSE,
                )
                path = aud_dir / f"{v}.wav"
                write_wav_48k(np.asarray(audio, dtype=np.float32), path)
                log(f"{v:<12} {len(audio) / TTS_SR:>7.3f} "
                    f"{len(q['norm'].split()):>5}  {path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
