#!/usr/bin/env python3
"""Spanish voice stage for the `cantante` short.

Why this wrapper exists
-----------------------
`stickman-2d/scripts/voice.py` is the canonical voice stage for this pack: it
reads `work/<name>/script.json` and writes, in one run,

    extra/<name>/voice/voice.wav          48 kHz mono 16-bit PCM
    extra/<name>/voice/words.json         absolute word spans
    extra/<name>/shotManifest.json        beats + empty decisions

but it hardcodes ``LANG = "en-us"`` and English audition voices. The repo rule
is "language follows the story" (NARRATION §4): this short is Spanish. So this
wrapper imports the pack module, sets its language global to ``es`` and calls
its ``main()`` with a Spanish Kokoro voice (``em_alex``). Nothing in the pack is
edited, and the three output artifacts keep the pack's exact contract — the
manifest validator and the QA gate cannot tell the difference.

Usage
-----
    .venv-kokoro/bin/python src/tools/cantante/voice_es.py [--speed 1.0]
"""

from __future__ import annotations

import argparse
import importlib.util
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
PACK_VOICE = REPO / ".opencode" / "skills" / "stickman-2d" / "scripts" / "voice.py"
SCRIPT = REPO / "work" / "cantante" / "script.json"


def load_pack_module():
    spec = importlib.util.spec_from_file_location("stickman2d_voice", PACK_VOICE)
    if spec is None or spec.loader is None:
        raise SystemExit(f"cannot load {PACK_VOICE}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)  # type: ignore[union-attr]
    return mod


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Spanish voice stage for `cantante`.")
    p.add_argument("--script", type=Path, default=SCRIPT)
    p.add_argument("--out", type=Path, default=None)
    p.add_argument("--voice", default="em_alex")
    p.add_argument("--speed", type=float, default=None)
    args = p.parse_args(argv)

    voice = load_pack_module()
    voice.LANG = "es"  # es synthesis, same spans, same manifest
    # Spanish em_alex leaves ~90 ms of air between words, so the pack's 0.10 s
    # inter-line policy lands at ~0.28 s of audible silence per cut. This short
    # narrates at a steady clip, so the gap is trimmed to 0.04 s (the take still
    # keeps a clear beat between lines: 0.22 s measured) — real silence removed,
    # not a threshold bent.
    voice.DEFAULT_GAP = 0.04
    call = ["--script", str(args.script), "--voice", args.voice]
    if args.out is not None:
        call += ["--out", str(args.out)]
    if args.speed is not None:
        call += ["--speed", str(args.speed)]
    return voice.main(call)


if __name__ == "__main__":
    sys.exit(main())
