#!/usr/bin/env python3
"""Voice stage for the stickman-2d short: offline Kokoro -> 48 kHz voice.wav.

This script is the single audio source of truth for a stickman-2d short.  It
reads ``work/<name>/script.json``, synthesizes every beat with Kokoro's
sample-accurate ``create_timed`` (no ASR, no syllable estimation), concatenates
the beats on a 48 kHz timeline with the pack's exact silence policy, and
writes the three artifacts every downstream stage keys off:

    extra/<name>/voice/voice.wav          48 kHz mono 16-bit PCM
    extra/<name>/voice/words.json         absolute word spans
    extra/<name>/shotManifest.json        beats, decisions (always empty)

Forked from ``choice-cut/scripts/voice.py``.  The synthesis, chunking,
normalization, word-span extraction and CLI plumbing are unchanged; only the
beat grammar, the gap policy and the manifest builder differ.

Script schema (single source of truth)
--------------------------------------
```json
{
  "name": "ladder-test",
  "fps": 30,
  "cast": [{"id": "kai", "color": "#f5d90a"}],
  "beats": [
    {"id": "hook", "kind": "hook", "text": "Two ladders. One fall.",
     "shot": "wide", "action": "idle", "dir": "l", "subject": "kai",
     "bg": "alley"},
    {"id": "end", "kind": "endcard", "text": "Follow for the next fall.",
     "shot": "medium", "action": "point", "dir": "r", "subject": "kai",
     "bg": "alley", "prop": "none"}
  ]
}
```

- ``kind`` in {hook, scene, beat, endcard}.
- ``shot`` in {wide, medium, close, insert}.
- ``action`` in {idle, walk, run, jump, fall, point, swing}.
- ``dir`` in {l, r}.
- ``prop`` (optional) in {none, door, fountain, machine, bus, gate, bench,
  bottle, label, light}; defaults to ``none`` when absent.  The prop is the
  physical object the renderer draws for the beat.
- ``subject`` and ``bg`` are free-form strings naming the acting cast id and
  the background.  Unknown fields (for example ``winner``) are rejected: the
  stickman grammar has no decisions.
- Optional top-level ``voice`` and ``speed`` (overridable from the CLI).

words.json
----------
``[{"w": "ladders", "s": 0.123, "e": 0.456, "line": 3}, ...]`` -- absolute
seconds from the start of voice.wav, one entry per spoken word, ``line`` is the
beat index.  Spans are monotonic and non-overlapping.

shotManifest.json
-----------------
```json
{
  "name": "ladder-test", "fps": 30, "duration": 1.63, "totalFrames": 49,
  "cast": [{"id": "kai", "color": "#f5d90a"}],
  "beats": [{"i": 0, "id": "hook", "kind": "hook", "prop": "none",
             "s": 0.05, "e": 1.33,
             "text": "...", "words": [[0.05, 0.28]],
             "shot": "wide", "action": "idle", "dir": "l",
             "subject": "kai", "bg": "alley"}],
  "decisions": []
}
```
Beat ``s`` is the first word onset, ``e`` the last word end.  ``duration`` is
the last beat end plus the 0.30 s tail; ``totalFrames = round(duration*fps)``.
``decisions`` is always present and always empty.

Gap policy
----------
0.10 s of silence between consecutive lines, 0.30 s before the ``endcard``
line, 0.30 s tail after the last line.  The gaps are authored into the wav.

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

DEFAULT_GAP = 0.10       # silence between two consecutive lines
ENDCARD_GAP = 0.30       # silence before the endcard line
TAIL_GAP = 0.30          # tail after the last line

SENTENCE_PAUSE = 0.15
CLAUSE_PAUSE = 0.05
LANG = "en-us"

AUDITION_VOICES = ("am_michael", "am_fenrir", "bm_george", "af_heart")

REPO_ROOT = Path(__file__).resolve().parents[4]
MODEL_PATH = REPO_ROOT / "extra" / "kokoro" / "kokoro-v1.0.onnx"
VOICES_PATH = REPO_ROOT / "extra" / "kokoro" / "voices-v1.0.bin"

KINDS = {"hook", "scene", "beat", "endcard"}
SHOTS = {"wide", "medium", "close", "insert"}
ACTIONS = {"idle", "walk", "run", "jump", "fall", "point", "swing"}
DIRS = {"l", "r"}
PROPS = {"none", "door", "fountain", "machine", "bus", "gate", "bench",
         "bottle", "label", "light"}

BEAT_FIELDS = {"id", "kind", "text", "shot", "action", "dir", "subject", "bg"}
BEAT_OPTIONAL_FIELDS = {"prop"}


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
    if beats[i + 1]["kind"] == "endcard":
        return ENDCARD_GAP
    return DEFAULT_GAP


# --------------------------------------------------------------------------
# Script validation (the stickman grammar is closed: unknown fields fail)
# --------------------------------------------------------------------------
def validate_script(script: dict, name: str) -> tuple[str, int, list, list, list[str]]:
    """Return (name, fps, cast, beats, errors)."""
    errors: list[str] = []

    fps = script.get("fps", FPS)
    if not isinstance(fps, int) or isinstance(fps, bool) or fps <= 0:
        errors.append(f"script: fps must be a positive integer, got {fps!r}")
        fps = FPS

    cast = script.get("cast", [])
    if not isinstance(cast, list):
        errors.append(f"script: cast must be a list, got {type(cast).__name__}")
        cast = []
    cast_ids = set()
    for ci, c in enumerate(cast):
        if not isinstance(c, dict):
            errors.append(f"cast[{ci}]: must be an object")
            continue
        cid = c.get("id")
        if not isinstance(cid, str) or not cid:
            errors.append(f"cast[{ci}]: missing non-empty string 'id'")
        else:
            cast_ids.add(cid)
        if not isinstance(c.get("color"), str) or not c.get("color"):
            errors.append(f"cast[{ci}] ({cid!r}): missing non-empty string 'color'")
        extra = set(c) - {"id", "color"}
        if extra:
            errors.append(f"cast[{ci}] ({cid!r}): unknown field(s) "
                          f"{sorted(extra)}; allowed id, color")

    beats = script.get("beats")
    if not isinstance(beats, list) or not beats:
        errors.append("script: 'beats' must be a non-empty list")
        return name, fps, cast, [], errors

    seen_ids = set()
    for i, b in enumerate(beats):
        if not isinstance(b, dict):
            errors.append(f"beat {i}: must be an object")
            continue
        bid = b.get("id")
        label = bid if isinstance(bid, str) and bid else f"#{i}"
        if not isinstance(bid, str) or not bid:
            errors.append(f"beat {i}: missing non-empty string 'id'")
        elif bid in seen_ids:
            errors.append(f"beat {bid}: duplicate id")
        else:
            seen_ids.add(bid)

        unknown = set(b) - (BEAT_FIELDS | BEAT_OPTIONAL_FIELDS)
        if unknown:
            errors.append(f"beat {label}: unknown field(s) {sorted(unknown)}; "
                          f"allowed {sorted(BEAT_FIELDS | BEAT_OPTIONAL_FIELDS)}")
        missing = BEAT_FIELDS - set(b)
        if missing:
            errors.append(f"beat {label}: missing field(s) {sorted(missing)}")

        if "kind" in b and b["kind"] not in KINDS:
            errors.append(f"beat {label}: kind {b['kind']!r} not in "
                          f"{sorted(KINDS)}")
        if "shot" in b and b["shot"] not in SHOTS:
            errors.append(f"beat {label}: shot {b['shot']!r} not in "
                          f"{sorted(SHOTS)}")
        if "action" in b and b["action"] not in ACTIONS:
            errors.append(f"beat {label}: action {b['action']!r} not in "
                          f"{sorted(ACTIONS)}")
        if "dir" in b and b["dir"] not in DIRS:
            errors.append(f"beat {label}: dir {b['dir']!r} not in "
                          f"{sorted(DIRS)}")
        if "prop" in b and b["prop"] not in PROPS:
            errors.append(f"beat {label}: prop {b['prop']!r} not in "
                          f"{sorted(PROPS)}")
        if "text" in b and not isinstance(b["text"], str):
            errors.append(f"beat {label}: text must be a string")
        for field in ("subject", "bg"):
            if field in b and not isinstance(b[field], str):
                errors.append(f"beat {label}: {field} must be a string")
        if isinstance(b.get("subject"), str) and cast_ids and \
                b["subject"] not in cast_ids:
            warn(f"beat {label}: subject {b['subject']!r} is not a cast id "
                 f"{sorted(cast_ids)} (allowed, checked by the shot compiler)")

    endcards = [i for i, b in enumerate(beats)
                if isinstance(b, dict) and b.get("kind") == "endcard"]
    if len(endcards) > 1:
        errors.append(f"script: at most one endcard beat allowed, got "
                      f"{len(endcards)}")
    if endcards and endcards[-1] != len(beats) - 1:
        errors.append(f"beat {beats[endcards[-1]].get('id')!r}: endcard must "
                      f"be the last beat")

    return name, fps, cast, beats, errors


# --------------------------------------------------------------------------
# CLI / main
# --------------------------------------------------------------------------
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Kokoro voice stage for a stickman-2d short."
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
                   help="also render the first line in four voices")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    script_path = args.script
    if not script_path.is_file():
        warn(f"script not found: {script_path}")
        return 2

    script = json.loads(script_path.read_text(encoding="utf-8"))
    name = script.get("name") or script_path.parent.name

    name, fps, cast, beats, errors = validate_script(script, name)
    if errors:
        for err in errors:
            warn(err)
        warn(f"script.json rejected: {len(errors)} error(s)")
        return 2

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
            "prop": b.get("prop", "none"),
            "text": text,
            "norm": norm,
            "start": start,
            "end": end,
            "dur": dur,
            "words": [(start + s, start + e) for (s, e, _w, _r) in spans],
            "shot": b["shot"],
            "action": b["action"],
            "dir": b["dir"],
            "subject": b["subject"],
            "bg": b["bg"],
        })

    full = np.concatenate(chunks) if chunks else np.zeros(TTS_SR // 10, dtype=np.float32)
    wav_path = voice_dir / "voice.wav"
    write_wav_48k(full, wav_path)
    wav_dur = wav_duration(wav_path)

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

    # ------------------------------------------------------------------
    # Manifest: beat s/e are first-word onset / last-word end
    # ------------------------------------------------------------------
    manifest_beats = []
    for bi in beats_info:
        words = [[round(s, 3), round(e, 3)] for (s, e) in bi["words"]]
        b_s = words[0][0] if words else round(bi["start"], 3)
        b_e = words[-1][1] if words else round(bi["end"], 3)
        manifest_beats.append({
            "i": bi["i"],
            "id": bi["id"],
            "kind": bi["kind"],
            "prop": bi["prop"],
            "s": b_s,
            "e": b_e,
            "text": bi["text"],
            "words": words,
            "shot": bi["shot"],
            "action": bi["action"],
            "dir": bi["dir"],
            "subject": bi["subject"],
            "bg": bi["bg"],
        })

    last_end = manifest_beats[-1]["e"]
    duration = round(last_end + TAIL_GAP, 3)
    total_frames = int(round(duration * fps))
    manifest = {
        "name": name,
        "fps": fps,
        "duration": duration,
        "totalFrames": total_frames,
        "cast": cast,
        "beats": manifest_beats,
        "decisions": [],
    }
    manifest_path = out_dir / "shotManifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n",
                             encoding="utf-8")

    # ------------------------------------------------------------------
    # Summary tables
    # ------------------------------------------------------------------
    log("")
    log(f"{'#':>2}  {'kind':<8} {'id':<8} {'shot':<7} {'action':<6} "
        f"{'start':>7} {'dur':>7} {'words':>5}  text")
    log("-" * 104)
    for bi in beats_info:
        shown = bi["text"] if len(bi["text"]) <= 30 else bi["text"][:27] + "..."
        log(f"{bi['i']:>2}  {bi['kind']:<8} {bi['id']:<8} {bi['shot']:<7} "
            f"{bi['action']:<6} {bi['start']:>7.3f} {bi['dur']:>7.3f} "
            f"{len(bi['words']):>5}  {shown}")

    log("")
    log(f"voice : {voice}  speed={speed}")
    log(f"wav   : {wav_path}  ({wav_dur:.3f}s, {OUT_SR} Hz, mono, pcm_s16le)")
    log(f"words : {len(all_words)} words -> {words_path}")
    log(f"manifest: {manifest_path}  ({total_frames} frames @ {fps} fps, "
        f"duration {duration:.3f}s)")

    # ------------------------------------------------------------------
    # Auditions
    # ------------------------------------------------------------------
    if args.auditions:
        q = next((bi for bi in beats_info
                  if bi["kind"] == "beat" and bi["norm"]), None)
        if q is None:
            q = next((bi for bi in beats_info if bi["norm"]), None)
        if q is None:
            warn("auditions requested but no non-empty beat exists")
        else:
            aud_dir = voice_dir / "auditions"
            aud_dir.mkdir(parents=True, exist_ok=True)
            log("")
            log("Auditions (first line):")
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
