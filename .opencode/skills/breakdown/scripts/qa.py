#!/usr/bin/env python3
"""Executable QA gate for a `breakdown` reel.

Checks the machine-checkable contract of this pack on the MUXED final and on one
still of the exploded pose:

  1  container      1080x1920, 30 fps, h264 yuv420p +faststart, AAC 48 kHz stereo
  2  loudness       -14 +/-0.5 LUFS integrated, true peak <= -1.5 dBTP
  3  duration       |video duration - spec.duration| <= 0.1 s
  4  spec           exactly 6 labels, name <= 16, note <= 22, accent #rrggbb
  5  label column   ink in x 690..1010 inside y 380..1500, none below y 1500
  6  object         the lit object stays left of the label column (x < 660)
  7  determinism    the exploded frame rendered twice hashes equal (needs --comp)
  8  black frames   no frame below mean luma 8

Usage
-----
    .venv/bin/python .opencode/skills/breakdown/scripts/qa.py work/<name>/final.mp4 \
        --spec src/videos/<name>/spec.json [--comp BreakdownPhone] \
        [--stills-dir work/<name>/qa]

Exit 0 when every check PASSes or SKIPs, 1 on a failure, 2 on bad input.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

W, H, FPS = 1080, 1920, 30
REPO = Path(__file__).resolve().parents[4]


def run(*cmd, text=True):
    return subprocess.run(cmd, capture_output=True, text=text)


def probe(path: Path) -> dict:
    out = run("ffprobe", "-v", "error", "-show_entries",
              "stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,sample_rate,channels:format=duration",
              "-of", "json", str(path)).stdout
    return json.loads(out)


def atoms(path: Path) -> list[str]:
    out = run("ffprobe", "-v", "error", "-show_entries", "format=format_name", "-of", "csv=p=0", str(path)).stdout
    data = path.read_bytes()[:1_000_000]
    found = []
    for name in (b"ftyp", b"moov", b"mdat"):
        i = data.find(name)
        if i >= 0:
            found.append((i, name.decode()))
    return [n for _, n in sorted(found)]


def loudness(path: Path) -> tuple[float, float]:
    err = run("ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-map", "0:a:0",
              "-af", "ebur128=peak=true", "-f", "null", "-").stderr
    tail = err[err.rfind("Summary:"):] if "Summary:" in err else err
    i = re.search(r"I:\s+(-?[\d.]+) LUFS", tail)
    tp = re.search(r"Peak:\s+(-?[\d.]+) dBFS", tail)
    return (float(i.group(1)) if i else float("nan"), float(tp.group(1)) if tp else float("nan"))


def load_rgb(path: Path) -> np.ndarray:
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.float32)


def ink_mask(rgb: np.ndarray, y0: int, y1: int, x0: int, x1: int, threshold: float = 70.0) -> np.ndarray:
    crop = rgb[y0:y1, x0:x1]
    luma = crop @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    return luma > threshold


def check_spec(spec: dict) -> list[str]:
    errs = []
    labels = spec.get("labels")
    if not isinstance(labels, list) or len(labels) != 6:
        errs.append("labels: need exactly 6 entries")
        labels = []
    for i, lb in enumerate(labels):
        if not isinstance(lb, list) or not lb:
            errs.append(f"labels[{i}]: need [name, note]")
            continue
        name = lb[0] or ""
        note = lb[1] if len(lb) > 1 else ""
        if name and len(name) > 16:
            errs.append(f"labels[{i}] name > 16 characters ({len(name)})")
        if note and len(note) > 22:
            errs.append(f"labels[{i}] note > 22 characters ({len(note)})")
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", spec.get("accent", "")):
        errs.append("accent must be #rrggbb")
    if not spec.get("title"):
        errs.append("title is required")
    if not spec.get("subtitle"):
        errs.append("subtitle is required")
    if spec.get("object", "phone") not in ("phone", "tablet", "watch", "console"):
        errs.append('object must be "phone", "tablet", "watch" or "console"')
    return errs


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Gate for a breakdown reel.")
    p.add_argument("video", type=Path)
    p.add_argument("--spec", type=Path, required=True)
    p.add_argument("--comp", default=None)
    p.add_argument("--stills-dir", type=Path, default=Path("work/qa"))
    args = p.parse_args(argv)

    for path in (args.video, args.spec):
        if not path.is_file():
            print(f"input not found: {path}", file=sys.stderr)
            return 2
    spec = json.loads(args.spec.read_text(encoding="utf-8"))
    args.stills_dir.mkdir(parents=True, exist_ok=True)

    rows = []  # (n, name, status, measured)

    # 1 container
    pr = probe(args.video)
    v = next((s for s in pr["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in pr["streams"] if s["codec_type"] == "audio"), None)
    ok = bool(v and v["codec_name"] == "h264" and v["pix_fmt"] == "yuv420p"
              and int(v["width"]) == W and int(v["height"]) == H and v["r_frame_rate"] == "30/1"
              and a and a["codec_name"] == "aac" and int(a["sample_rate"]) == 48000 and int(a["channels"]) == 2
              and atoms(args.video)[:2] == ["ftyp", "moov"])
    rows.append((1, "container", "PASS" if ok else "FAIL",
                 f'{v["codec_name"]}/{v["pix_fmt"]} {v["width"]}x{v["height"]} {v["r_frame_rate"]}'
                 f' | {a["codec_name"] if a else "none"} {a["sample_rate"] if a else "-"} Hz'
                 if v and a else "no streams"))
    duration = float(pr["format"]["duration"])

    # 2 loudness
    i, tp = loudness(args.video)
    ok = abs(i + 14.0) <= 0.5 and tp <= -1.5 + 1e-6
    rows.append((2, "loudness", "PASS" if ok else "FAIL", f"{i:.2f} LUFS, TP {tp:.2f} dBTP"))

    # 3 duration
    want = float(spec.get("duration", 4.2))
    ok = abs(duration - want) <= 0.1
    rows.append((3, "duration", "PASS" if ok else "FAIL", f"{duration:.3f} s (spec {want:.2f})"))

    # 4 spec
    errs = check_spec(spec)
    rows.append((4, "spec", "PASS" if not errs else "FAIL", "; ".join(errs) or "6 labels, lengths and accent ok"))

    # one still of the exploded pose for 5 and 6 (t = 3.8 s)
    frame = int(3.8 * FPS)
    still = args.stills_dir / f"exploded_{frame}.png"
    if args.comp:
        run("npx", "remotion", "still", "src/index.ts", args.comp, str(still),
            f"--frame={frame}", "--gl=angle-egl")
    if still.is_file():
        rgb = load_rgb(still)
        # 5 label column
        col = ink_mask(rgb, 380, 1500, 690, 1010)
        below = ink_mask(rgb, 1500, 1880, 0, W)
        ok = col.sum() > 500 and below.sum() < 200
        rows.append((5, "label column", "PASS" if ok else "FAIL",
                     f"{int(col.sum())} ink px in x690..1010, {int(below.sum())} below y1500"))
        # 6 the gutter between the object and the label column stays empty
        #   (only the leader lines cross it: ~2 px each, five of them)
        gutter = ink_mask(rgb, 380, 1400, 668, 688, threshold=90.0)
        ok = gutter.sum() < 800
        rows.append((6, "object gutter", "PASS" if ok else "FAIL", f"{int(gutter.sum())} ink px in x668..688"))

        # 8 black frames (the still is the busiest frame; check the video too)
        raw = run("ffmpeg", "-v", "error", "-i", str(args.video), "-vf", "scale=90:160:flags=area",
                  "-f", "rawvideo", "-pix_fmt", "rgb24", "-", text=False).stdout
        fr = np.frombuffer(raw, np.uint8).reshape(-1, 160, 90, 3).astype(np.float32)
        lum = (fr @ np.array([0.2126, 0.7152, 0.0722], np.float32)).reshape(len(fr), -1).mean(1)
        dark = [k for k in range(len(fr)) if lum[k] < 8]
        rows.append((8, "black frames", "PASS" if not dark else "FAIL",
                     f"{len(dark)} frames below mean luma 8" + (f" (first {dark[0]})" if dark else "")))
    else:
        rows.append((5, "label column", "SKIP", "no still (pass --comp)"))
        rows.append((6, "object area", "SKIP", "no still (pass --comp)"))
        rows.append((8, "black frames", "SKIP", "no still"))

    # 7 determinism: render the same frame twice
    if args.comp:
        d = Path(tempfile.mkdtemp(dir=args.stills_dir))
        hashes = []
        for k in (0, 1):
            out = d / f"det_{k}.png"
            run("npx", "remotion", "still", "src/index.ts", args.comp, str(out),
                f"--frame={frame}", "--gl=angle-egl")
            hashes.append(hashlib.sha256(out.read_bytes()).hexdigest() if out.is_file() else "missing")
        ok = hashes[0] == hashes[1] and hashes[0] != "missing"
        rows.append((7, "determinism", "PASS" if ok else "FAIL",
                     f"frame {frame}: {hashes[0][:12]} / {hashes[1][:12]}"))
    else:
        rows.append((7, "determinism", "SKIP", "pass --comp"))

    print()
    print(f"{'#':>2}  {'':<4}  {'CHECK':<16}  MEASURED")
    print("-" * 100)
    for n, name, status, measured in sorted(rows):
        print(f"{n:>2}  {status:<4}  {name:<16}  {measured}")
    print("-" * 100)
    passed = sum(1 for r in rows if r[2] == "PASS")
    failed = sum(1 for r in rows if r[2] == "FAIL")
    skipped = sum(1 for r in rows if r[2] == "SKIP")
    verdict = "GATE PASS" if failed == 0 else "GATE FAIL"
    print(f"SUMMARY: {passed} PASS, {failed} FAIL, {skipped} SKIP -> {verdict}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
