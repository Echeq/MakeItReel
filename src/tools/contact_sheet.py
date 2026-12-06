#!/usr/bin/env python3
"""Dense contact sheets from a rendered mp4 (policy: .opencode/skills/shared/QA.md).

Samples 1 frame every N frames (default 25), tiles them into contact sheets
(default 10 thumbs per sheet, 2 cols x 5 rows, ~270x480 each) and writes
sheet_00.jpg, sheet_01.jpg, ... into the output dir, then prints a summary.

Stdlib + ffmpeg/ffprobe only — no image libraries needed (ffmpeg's tile filter
does the compositing).

Usage:
    contact_sheet.py <mp4> <out_dir> [--every 25] [--per-sheet 10]
"""

import argparse
import math
import os
import subprocess
import sys


def probe_frames(path: str) -> int:
    """Frame count via nb_frames metadata, falling back to a full decode count."""
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=nb_frames", "-of", "csv=p=0", path],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    if out.isdigit() and int(out) > 0:
        return int(out)
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames",
         "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", path],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    return int(out) if out.isdigit() else 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Dense contact sheets from an mp4.")
    ap.add_argument("mp4")
    ap.add_argument("out_dir")
    ap.add_argument("--every", type=int, default=25, metavar="N",
                    help="sample 1 frame every N frames (default 25)")
    ap.add_argument("--per-sheet", type=int, default=10, dest="per_sheet",
                    metavar="K", help="thumbnails per sheet (default 10)")
    ap.add_argument("--thumb-w", type=int, default=270)
    ap.add_argument("--thumb-h", type=int, default=480)
    args = ap.parse_args()

    if not os.path.isfile(args.mp4):
        print(f"contact_sheet: ERROR no such file: {args.mp4}", file=sys.stderr)
        return 1
    if args.every < 1 or args.per_sheet < 1:
        print("contact_sheet: ERROR --every and --per-sheet must be >= 1", file=sys.stderr)
        return 1

    os.makedirs(args.out_dir, exist_ok=True)
    cols = 2
    rows = math.ceil(args.per_sheet / cols)

    total = probe_frames(args.mp4)
    expected = math.ceil(total / args.every) if total else None
    sheets_expected = math.ceil(expected / args.per_sheet) if expected else None

    vf = (
        f"select='not(mod(n\\,{args.every}))',"
        f"scale={args.thumb_w}:{args.thumb_h}:force_original_aspect_ratio=decrease,"
        f"pad={args.thumb_w}:{args.thumb_h}:(ow-iw)/2:(oh-ih)/2,"
        f"tile={cols}x{rows}"
    )
    pattern = os.path.join(args.out_dir, "sheet_%02d.jpg")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", args.mp4,
           "-vf", vf, "-fps_mode", "passthrough", pattern]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        print("contact_sheet: ERROR ffmpeg failed:\n" + proc.stderr, file=sys.stderr)
        return 1

    sheets = sorted(f for f in os.listdir(args.out_dir)
                    if f.startswith("sheet_") and f.endswith(".jpg"))
    if not sheets:
        print("contact_sheet: ERROR no sheets written", file=sys.stderr)
        return 1

    thumbs = expected if expected is not None else "?"
    print(
        f"contact_sheet: {args.mp4} -> {args.out_dir}: "
        f"{total} frames, 1 every {args.every} -> {thumbs} thumbs, "
        f"{len(sheets)} sheets ({cols}x{rows}, {args.thumb_w}x{args.thumb_h}): "
        f"{', '.join(sheets)}"
    )
    if sheets_expected is not None and len(sheets) != sheets_expected:
        print(f"contact_sheet: WARNING expected {sheets_expected} sheets, got {len(sheets)}",
              file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
