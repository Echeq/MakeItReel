#!/usr/bin/env python3
"""Unified gate CLI — one report, three executable adapters.

    python3 src/engine/gates/cli.py --gate canvas13 --video videos/bottle-pe.mp4 \
        --words extra/bottle-pe/voice/words.json \
        --manifest extra/bottle-pe/shotManifest.json \
        --comp BottlePE --ground '#A8DCF2'

    python3 src/engine/gates/cli.py --gate shortqa --video videos/rome.mp4 \
        --shots work/rome/shots.json

    python3 src/engine/gates/cli.py --gate choice15 --video videos/door-test.mp4 \
        --words extra/door-test/voice/words.json \
        --manifest extra/door-test/shotManifest.json

Prints the fixed-width table the pack gates already use; ``--json`` prints the
report instead.  Exit 0 only when the report is ok (clean exit and no FAIL).
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

try:  # imported as a package
    from .adapters import canvas13, choice15, shortqa
    from .contract import Report, print_table
except ImportError:  # run as a script: src/engine/gates is sys.path[0]
    from adapters import canvas13, choice15, shortqa
    from contract import Report, print_table

ADAPTERS = {
    canvas13.NAME: canvas13,
    shortqa.NAME: shortqa,
    choice15.NAME: choice15,
}


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run one QA gate behind the shared report contract.",
    )
    parser.add_argument("--gate", choices=sorted(ADAPTERS), required=True)
    parser.add_argument("--video", type=Path, required=True,
                        help="final muxed <video>.mp4")
    parser.add_argument("--json", action="store_true",
                        help="print the report JSON instead of the table")
    # canvas13 / choice15
    parser.add_argument("--words", type=Path, default=None)
    parser.add_argument("--manifest", type=Path, default=None)
    parser.add_argument("--comp", default=None)
    parser.add_argument("--determinism", action="store_true")
    parser.add_argument("--stills-dir", type=Path, default=None)
    # canvas13 only
    parser.add_argument("--ground", default=None, metavar="HEX")
    parser.add_argument("--static-max", type=float, default=None)
    # shortqa only
    parser.add_argument("--shots", type=Path, default=None)
    parser.add_argument("--out-dir", type=Path, default=None)
    return parser.parse_args(argv)


def build_kwargs(gate: str, args: argparse.Namespace) -> dict:
    if gate == canvas13.NAME:
        return {
            "words": args.words, "manifest": args.manifest, "comp": args.comp,
            "determinism": args.determinism, "stills_dir": args.stills_dir,
            "ground": args.ground, "static_max": args.static_max,
        }
    if gate == choice15.NAME:
        return {
            "words": args.words, "manifest": args.manifest, "comp": args.comp,
            "determinism": args.determinism, "stills_dir": args.stills_dir,
        }
    return {"shots": args.shots, "out_dir": args.out_dir}


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not args.video.is_file():
        print(f"ERROR: video not found: {args.video}", file=sys.stderr)
        return 2

    adapter = ADAPTERS[args.gate]
    try:
        report: Report = adapter.run(args.video,
                                     **build_kwargs(args.gate, args))
    except Exception as exc:  # noqa: BLE001 - one clear line, no traceback
        print(f"ERROR: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 2

    if args.json:
        print(report.to_json_text())
    else:
        print_table(report)
    return 0 if report.ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
