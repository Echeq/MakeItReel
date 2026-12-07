#!/usr/bin/env python3
"""Voice facade — one contract, three providers (kokoro, edge, file).

    python3 src/engine/voice/cli.py --provider edge --script work/rome/script.json \
        --out /tmp/voice --voice en-US-GuyNeural --rate +16%

    python3 src/engine/voice/cli.py --provider edge --text-file work/rome/VOICE.txt \
        --out /tmp/voice --voice en-US-GuyNeural --rate +16%

--script and --text-file are alternatives: the first is the pack's script.json,
the second is the 2d3d convention of one beat per line (work/<name>/VOICE.txt).
The facade validates the inputs, resolves the absolute provider script, prints
the exact command it will run (always) and stops there under --dry-run.  On a
real run it executes the provider and normalises the result: <out>/voice.wav
must be 48 kHz mono 16-bit PCM and <out>/words.json must be a list of
{"w", "s", "e", "line"} with s < e and monotonic, non-overlapping spans.

The manifest is NOT produced here: shotManifest.json is the caller's contract
(see docs/ARCHITECTURE.md).  Kokoro still writes one as a side effect; the
facade ignores it.
"""

from __future__ import annotations

import argparse
import json
import re
import shlex
import string
import subprocess
import sys
import wave
from pathlib import Path

from providers import Plan, edge, file as file_provider, kokoro

REPO_ROOT = Path(__file__).resolve().parents[3]
OUT_SR = 48_000
RATE_RE = re.compile(r"^[+-]\d{1,3}%$")

PROVIDERS = {
    kokoro.NAME: kokoro,
    edge.NAME: edge,
    file_provider.NAME: file_provider,
}


class FacadeError(Exception):
    """A user-facing failure: printed as ERROR, exit code 2."""


# ---------------------------------------------------------------------------
# Inputs
# ---------------------------------------------------------------------------
def read_script(path: Path) -> list[str]:
    """Return the script lines (positional, empty beats kept as "")."""
    if not path.is_file():
        raise FacadeError(f"script not found: {path}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise FacadeError(f"script is not valid JSON: {path} ({exc})") from exc

    if isinstance(data, list) and all(isinstance(x, str) for x in data):
        lines = list(data)
    elif isinstance(data, dict) and isinstance(data.get("beats"), list):
        lines = []
        for i, beat in enumerate(data["beats"]):
            if not isinstance(beat, dict) or not isinstance(beat.get("text"), str):
                raise FacadeError(f"script beat {i} has no string 'text'")
            lines.append(beat["text"].strip())
    elif isinstance(data, dict) and isinstance(data.get("lines"), list):
        lines = [str(line) for line in data["lines"]]
    else:
        raise FacadeError(
            "script must be a JSON list of lines, or an object with "
            "'beats[].text' or 'lines[]'"
        )

    if not any(line.strip() for line in lines):
        raise FacadeError(f"script has no non-empty lines: {path}")
    return lines


def read_text_file(path: Path) -> list[str]:
    """Return one stripped line per beat; blank lines are ignored."""
    if not path.is_file():
        raise FacadeError(f"text file not found: {path}")
    try:
        raw = path.read_text(encoding="utf-8")
    except UnicodeDecodeError as exc:
        raise FacadeError(f"text file is not UTF-8: {path} ({exc})") from exc
    lines = [line.strip() for line in raw.splitlines() if line.strip()]
    if not lines:
        raise FacadeError(f"text file has no non-empty lines: {path}")
    return lines


def validate_flags(args: argparse.Namespace) -> None:
    """Reject flags the chosen provider would silently ignore."""
    if args.speed is not None and args.speed <= 0:
        raise FacadeError(f"--speed must be > 0, got {args.speed}")
    if args.rate is not None and not RATE_RE.match(args.rate):
        raise FacadeError(f"--rate must look like +16% or -5%, got {args.rate!r}")

    provider = args.provider
    if provider == "kokoro":
        if args.rate is not None:
            raise FacadeError("kokoro takes --speed, not --rate")
        if args.wav or args.words:
            raise FacadeError("kokoro takes neither --wav nor --words")
    elif provider == "edge":
        if args.speed is not None:
            raise FacadeError("edge takes --rate, not --speed")
        if args.wav or args.words:
            raise FacadeError("edge takes neither --wav nor --words")
        if not args.voice:
            raise FacadeError(
                "edge needs --voice (the id is not inferred; list voices with "
                "python3 .opencode/skills/stickman-2d3d/scripts/voice_tts.py --list en)"
            )
    else:  # file
        if args.voice or args.speed is not None or args.rate is not None:
            raise FacadeError("file provider takes --wav and --words only")
        if not args.wav:
            raise FacadeError("file provider needs --wav (the recording)")
        if not args.words:
            raise FacadeError(
                "file provider needs --words (a words.json for this take); "
                "alignment/transcription is a TODO"
            )
        for flag, value in (("--wav", args.wav), ("--words", args.words)):
            if not Path(value).expanduser().is_file():
                raise FacadeError(f"{flag} not found: {value}")


def resolve_python(provider, override: str | None) -> tuple[Path, str]:
    if override:
        path = Path(override).expanduser().resolve()
        if not path.is_file():
            raise FacadeError(f"--python not found: {path}")
        return path, "explicit"
    if provider.VENV:
        venv_python = REPO_ROOT / provider.VENV / "bin" / "python"
        if venv_python.is_file():
            return venv_python, provider.VENV
    return Path(sys.executable), "current interpreter (no venv found)"


# ---------------------------------------------------------------------------
# Normalisation (the facade's whole job after the provider returns)
# ---------------------------------------------------------------------------
def wav_info(path: Path) -> float:
    if not path.is_file():
        raise FacadeError(f"provider did not write {path}")
    try:
        with wave.open(str(path), "rb") as handle:
            rate = handle.getframerate()
            channels = handle.getnchannels()
            width = handle.getsampwidth()
            frames = handle.getnframes()
    except (wave.Error, EOFError) as exc:
        raise FacadeError(f"{path} is not a readable PCM wav ({exc})") from exc
    if rate != OUT_SR or channels != 1 or width != 2:
        raise FacadeError(
            f"{path} must be 48 kHz mono 16-bit PCM, got {rate} Hz / "
            f"{channels} ch / {width * 8} bit; re-encode with "
            f"ffmpeg -ar 48000 -ac 1 -c:a pcm_s16le"
        )
    return frames / float(rate)


def _token(text: str) -> str:
    """Comparison form of a spoken word or a script token."""
    return text.strip().lower().strip(string.punctuation + "…—–·’")


def _edge_token(word: str, first: bool) -> str:
    """First or last token of a provider word (edge merges 'The road')."""
    parts = word.split()
    if not parts:
        return ""
    return _token(parts[0] if first else parts[-1])


def assign_lines(words: list[dict], lines: list[str]) -> None:
    """Assign each word a line index, in order.

    When the script's token counts already match the word count the mapping is
    exact.  Otherwise a deterministic DP picks boundaries that first match the
    first spoken token of each line, then minimise the squared deviation from
    each line's token count (TTS may merge or split a word across a boundary).
    """
    counts = [len(line.split()) for line in lines]
    token_lines = [line.split() for line in lines]
    firsts = [_token(tokens[0]) if tokens else "" for tokens in token_lines]
    lasts = [_token(tokens[-1]) if tokens else "" for tokens in token_lines]
    total = len(words)
    if sum(counts) == total:
        index = 0
        for line_no, count in enumerate(counts):
            for word in words[index:index + count]:
                word["line"] = line_no
            index += count
        return

    line_count = len(lines)
    inf = float("inf")
    cost = [[inf] * (total + 1) for _ in range(line_count + 1)]
    back = [[0] * (total + 1) for _ in range(line_count + 1)]
    cost[0][0] = 0.0
    for k in range(1, line_count + 1):
        expected = counts[k - 1]
        first, last = firsts[k - 1], lasts[k - 1]
        for i in range(total + 1):
            best, arg = inf, 0
            for j in range(i + 1):
                if cost[k - 1][j] == inf:
                    continue
                penalty = 0
                if i > j:
                    if first and _edge_token(words[j]["w"], True) != first:
                        penalty += 1000
                    if last and _edge_token(words[i - 1]["w"], False) != last:
                        penalty += 1000
                elif expected:
                    penalty = 1000
                candidate = cost[k - 1][j] + (i - j - expected) ** 2 + penalty
                if candidate < best:
                    best, arg = candidate, j
            cost[k][i], back[k][i] = best, arg

    bounds = [0] * (line_count + 1)
    bounds[line_count] = total
    for k in range(line_count, 0, -1):
        bounds[k - 1] = back[k][bounds[k]]
    for k in range(line_count):
        for word in words[bounds[k]:bounds[k + 1]]:
            word["line"] = k


def normalise(out_dir: Path, lines: list[str]) -> None:
    wav_path = out_dir / "voice.wav"
    words_path = out_dir / "words.json"
    duration = wav_info(wav_path)

    if not words_path.is_file():
        raise FacadeError(f"provider did not write {words_path}")
    try:
        raw = json.loads(words_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise FacadeError(f"{words_path} is not valid JSON ({exc})") from exc
    if not isinstance(raw, list) or not raw:
        raise FacadeError(f"{words_path} must be a non-empty list")

    words: list[dict] = []
    for i, item in enumerate(raw):
        if not isinstance(item, dict):
            raise FacadeError(f"words.json[{i}] must be an object")
        unknown = set(item) - {"w", "s", "e", "line"}
        if unknown:
            raise FacadeError(f"words.json[{i}] has unknown field(s) {sorted(unknown)}")
        for field in ("w", "s", "e"):
            if field not in item:
                raise FacadeError(f"words.json[{i}] is missing {field!r}")
        word = item["w"]
        start, end = item["s"], item["e"]
        if not isinstance(word, str) or not word:
            raise FacadeError(f"words.json[{i}] has a non-string/empty 'w'")
        if isinstance(start, bool) or not isinstance(start, (int, float)):
            raise FacadeError(f"words.json[{i}] has a non-numeric 's'")
        if isinstance(end, bool) or not isinstance(end, (int, float)):
            raise FacadeError(f"words.json[{i}] has a non-numeric 'e'")
        start, end = float(start), float(end)
        if start < 0 or end <= start:
            raise FacadeError(f"words.json[{i}] has an invalid span ({start}, {end})")
        words.append({"w": word, "s": start, "e": end, "line": item.get("line")})

    missing = [i for i, word in enumerate(words) if word["line"] is None]
    if missing and len(missing) != len(words):
        raise FacadeError(
            f"words.json is inconsistent: {len(missing)} of {len(words)} words "
            f"lack 'line'; supply all or none"
        )
    if missing:
        assign_lines(words, lines)
    for i, word in enumerate(words):
        line = word["line"]
        if isinstance(line, bool) or not isinstance(line, int) or not 0 <= line < len(lines):
            raise FacadeError(f"words.json[{i}] has line {line!r} outside 0..{len(lines) - 1}")

    previous_start = previous_end = -1.0
    for i, word in enumerate(words):
        if i:
            if word["s"] + 1e-6 < previous_start:
                raise FacadeError(
                    f"words.json[{i}] start {word['s']} goes backwards "
                    f"(previous {previous_start}); times must be monotonic"
                )
            if word["s"] + 1e-3 < previous_end:
                raise FacadeError(
                    f"words.json[{i}] overlaps the previous word "
                    f"({word['s']} < {previous_end})"
                )
        previous_start, previous_end = word["s"], word["e"]

    words_path.write_text(
        json.dumps(words, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )

    if words[-1]["e"] > duration + 0.02:
        print(f"WARN last word ends at {words[-1]['e']:.3f}s, past the wav "
              f"({duration:.3f}s)", file=sys.stderr)
    print(f"wav      : {wav_path}  ({duration:.3f} s, 48000 Hz, mono, pcm_s16le)")
    print(f"words    : {len(words)}  ({words[0]['w']} {words[0]['s']:.3f}s ... "
          f"{words[-1]['w']} {words[-1]['e']:.3f}s)")
    print(f"rate     : {len(words) / duration:.2f} words/s")
    print(f"lines    : {len(lines)}")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------
def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Voice facade: one contract, three providers."
    )
    parser.add_argument("--provider", required=True, choices=sorted(PROVIDERS))
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--script", type=Path,
                        help="script.json (beats[].text or lines[])")
    source.add_argument("--text-file", type=Path,
                        help="UTF-8 text, one beat per line (2d3d VOICE.txt)")
    parser.add_argument("--out", required=True, type=Path,
                        help="output dir; gets voice.wav + words.json")
    parser.add_argument("--voice", help="provider voice id")
    parser.add_argument("--speed", type=float, help="kokoro speed multiplier")
    parser.add_argument("--rate", help='edge speech rate, e.g. "+16%%"')
    parser.add_argument("--wav", help="file provider: the recording")
    parser.add_argument("--words", help="file provider: words.json for the take")
    parser.add_argument("--python", help="interpreter override for the adapter")
    parser.add_argument("--dry-run", action="store_true",
                        help="print the command and stop; writes nothing")
    return parser.parse_args(argv)


def run(args: argparse.Namespace) -> int:
    validate_flags(args)
    provider = PROVIDERS[args.provider]
    out_dir = args.out.expanduser().resolve()
    if args.script is not None:
        source_path = args.script.expanduser().resolve()
        lines = read_script(source_path)
        script_path = source_path
        source_kind = "script"
    else:
        source_path = args.text_file.expanduser().resolve()
        lines = read_text_file(source_path)
        script_path = None
        source_kind = "text file"
    python, origin = resolve_python(provider, args.python)

    if provider.PROVIDER_SCRIPT:
        adapter = (REPO_ROOT / provider.PROVIDER_SCRIPT).resolve()
        if not adapter.is_file():
            raise FacadeError(f"provider script not found: {adapter}")

    plan: Plan = provider.plan(
        lines,
        script_path=script_path,
        out_dir=out_dir,
        python=python,
        repo=REPO_ROOT,
        voice=args.voice,
        speed=args.speed,
        rate=args.rate,
        wav=args.wav,
        words=args.words,
    )

    print(f"provider : {provider.NAME}")
    print(f"{source_kind:<9}: {source_path}  ({len(lines)} lines)")
    print(f"out      : {out_dir}")
    print(f"python   : {python}  ({origin})")
    for cmd in plan.cmds:
        print(f"command  : {shlex.join(cmd)}")
    for note in plan.notes:
        print(f"note     : {note}")

    if args.dry_run:
        print("dry-run  : provider not executed; nothing written")
        return 0

    out_dir.mkdir(parents=True, exist_ok=True)
    for path, text in plan.text_files:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
    for cmd in plan.cmds:
        result = subprocess.run(cmd, check=False)
        if result.returncode != 0:
            raise FacadeError(f"provider command exited {result.returncode}: "
                              f"{shlex.join(cmd)}")

    normalise(out_dir, lines)
    return 0


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        return run(args)
    except FacadeError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
