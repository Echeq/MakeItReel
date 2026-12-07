"""Adapter for the ``stickman-2d3d`` three.js gate (``short_qa.py``).

The pack script prints a summary, not a PASS/FAIL table: SPECS, LOUDNESS,
SILENCES, FRAMES, POPS, MOTION and per-shot stats.  This adapter converts each
summary line into a check using the thresholds the pack's own QA notes state
(1080x1920 @ 30 fps, -14 +/- 0.5 LUFS, true peak <= -1.5 dBTP, no black/white/
frozen frames).  POPS and per-shot stats are reported as SKIP: the script flags
them for a reviewer and has no threshold of its own.  ``ok`` is the exit code
AND the absence of any FAIL row.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

from ._common import (execute, finish, gate_script, temp_dir,
                      with_parse_checks)

try:  # imported as a package
    from ..contract import Check
except ImportError:  # run as a script: src/engine/gates is on sys.path
    from contract import Check

NAME = "shortqa"
SCRIPT = ".opencode/skills/stickman-2d3d/scripts/short_qa.py"

SPECS_RE = re.compile(
    r"^SPECS\s+(\d+)x(\d+)\s+(\S+)\s+fps,\s+(\S+)\s+frames,\s+"
    r"([\d.]+)\s+s;\s+audio:\s*(.*)$"
)
LOUDNESS_RE = re.compile(
    r"^LOUDNESS\s+I:\s*(-?[\d.]+)\s+LUFS\s+\|\s+LRA:\s*(-?[\d.]+)\s+LU\s+"
    r"\|\s+Peak:\s*(-?[\d.]+)\s+d?BFS"
)
FRAMES_RE = re.compile(
    r"^FRAMES\s+(\d+);\s+black\s+(\[.*?\]);\s+unplanned white\s+(\[.*?\]);\s+"
    r"frozen spans >=12f\s+(\[.*?\])"
)
POPS_RE = re.compile(r"^POPS\b.*?:\s*(\[.*\])\s*$")
MOTION_RE = re.compile(
    r"^MOTION mean diff\s+([\d.]+);\s+frames with diff<0\.3 \(held\):\s+"
    r"(\d+)\s+\((\d+)%\)"
)
SHOT_RE = re.compile(r"^\s+shot\s+(\d+)\s+f(\d+)-(\d+):\s+(.*)$")
SILENCES_RE = re.compile(r"^SILENCES\s*(.*)$")
KNOWN = ("SPECS", "LOUDNESS", "SILENCES", "FRAMES", "POPS", "MOTION")

LUFS_TARGET, LUFS_TOLERANCE, TRUE_PEAK_MAX = -14.0, 0.5, -1.5
WIDTH, HEIGHT, FPS = 1080, 1920, 30.0


def _python(explicit: str | None) -> str:
    if explicit:
        return explicit
    venv = Path(__file__).resolve().parents[4] / ".venv" / "bin" / "python"
    return str(venv) if venv.is_file() else sys.executable


def _rate(text: str) -> float:
    try:
        if "/" in text:
            num, den = text.split("/", 1)
            return float(num) / float(den) if float(den) else 0.0
        return float(text)
    except (TypeError, ValueError, ZeroDivisionError):
        return 0.0


def _empty_list(text: str) -> bool:
    return text.strip() in ("[]", "")


def _parse(output: str):
    checks = []
    unparsed: list[str] = []
    shots: list[tuple[int, int, int, str]] = []
    for raw in output.splitlines():
        line = raw.rstrip()
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("shot ") or stripped.startswith("PER SHOT"):
            if stripped.startswith("PER SHOT"):
                continue
            match = SHOT_RE.match(line)
            if match:
                shots.append((int(match.group(1)), int(match.group(2)),
                              int(match.group(3)), match.group(4)))
            else:
                unparsed.append(stripped)
            continue
        keyword = stripped.split()[0]
        if keyword not in KNOWN:
            continue
        if keyword == "SPECS":
            match = SPECS_RE.match(stripped)
            if not match:
                unparsed.append(stripped)
                continue
            width, height = int(match.group(1)), int(match.group(2))
            fps, frames, seconds = _rate(match.group(3)), match.group(4), match.group(5)
            audio = match.group(6).strip()
            failures = []
            if (width, height) != (WIDTH, HEIGHT):
                failures.append(f"resolution {width}x{height}")
            if abs(fps - FPS) > 1e-3:
                failures.append(f"fps {fps:g}")
            if not audio or audio.upper() == "NONE":
                failures.append("no audio stream")
            checks.append(_check("1", "Container & stream specs",
                                 failures, f"{width}x{height} {fps:g} fps, "
                                 f"{frames} frames, {seconds} s; audio: {audio}"))
        elif keyword == "LOUDNESS":
            match = LOUDNESS_RE.match(stripped)
            if not match:
                unparsed.append(stripped)
                continue
            integrated, peak = float(match.group(1)), float(match.group(3))
            failures = []
            if abs(integrated - LUFS_TARGET) > LUFS_TOLERANCE:
                failures.append(f"integrated {integrated:.2f} LUFS")
            if peak > TRUE_PEAK_MAX:
                failures.append(f"true peak {peak:.2f} dBTP")
            checks.append(_check("3", "Loudness", failures,
                                 f"I={integrated:.2f} LUFS, "
                                 f"TP={peak:.2f} dBTP"))
        elif keyword == "SILENCES":
            match = SILENCES_RE.match(stripped)
            if not match:
                unparsed.append(stripped)
                continue
            value = match.group(1).strip() or "none"
            if value.lower() == "none":
                checks.append(_check("4b", "Silences", [],
                                     "none detected at -45 dB / 0.3 s"))
            else:
                events = value.count("silence_start")
                checks.append(Check(
                    id="4b", name="Silences", status="SKIP",
                    measured=f"{events or 'some'} silence events at -45 dB / "
                             f"0.3 s (review)"))
        elif keyword == "FRAMES":
            match = FRAMES_RE.match(stripped)
            if not match:
                unparsed.append(stripped)
                continue
            black, white, frozen = (match.group(2), match.group(3),
                                    match.group(4))
            failures = []
            if not _empty_list(black):
                failures.append(f"black frames {black}")
            if not _empty_list(white):
                failures.append(f"unplanned white {white}")
            if not _empty_list(frozen):
                failures.append(f"frozen spans {frozen}")
            checks.append(_check("5", "Frames", failures,
                                 f"{match.group(1)} frames; black {black}; "
                                 f"unplanned white {white}; frozen {frozen}"))
        elif keyword == "POPS":
            match = POPS_RE.match(stripped)
            if not match:
                unparsed.append(stripped)
                continue
            values = [part for part in match.group(1).strip("[]").split(",")
                      if part.strip()]
            checks.append(Check(
                id="6", name="Pops (review)", status="SKIP",
                measured=f"{len(values)} unplanned spikes"
                + (f": {match.group(1)[:160]}" if values else "")))
        elif keyword == "MOTION":
            match = MOTION_RE.match(stripped)
            if not match:
                unparsed.append(stripped)
                continue
            mean, held, percent = (float(match.group(1)),
                                   int(match.group(2)), int(match.group(3)))
            failures = []
            if mean <= 0.0:
                failures.append("no frame difference")
            if percent >= 100:
                failures.append("every frame held")
            checks.append(_check("7", "Motion", failures,
                                 f"mean diff {mean:.2f}, held {held} "
                                 f"({percent}%)"))
    if shots:
        means = [float(parts.split("/")[0]) for *_, parts in shots]
        checks.append(Check(
            id="8", name="Per-shot stats", status="SKIP",
            measured=f"{len(shots)} shots, luma mean "
                     f"{min(means):.3f}-{max(means):.3f} (review)"))
    return checks, unparsed


def _check(check_id: str, name: str, failures: list[str], measured: str) -> Check:
    return Check(id=check_id, name=name,
                 status="FAIL" if failures else "PASS",
                 measured=measured + (" | " + "; ".join(failures)
                                      if failures else ""))


def run(video: Path, *, shots: Path | str | None = None,
        out_dir: Path | str | None = None, python: str | None = None,
        timeout: float | None = None):
    """Run ``short_qa.py`` and return a contract ``Report``."""
    video_path = Path(video).resolve()
    out = Path(out_dir) if out_dir else temp_dir(
        f"gate-shortqa-{video_path.stem}")
    cmd = [_python(python), str(gate_script(SCRIPT)), str(video_path),
           str(out.resolve())]
    if shots is not None:
        cmd.append(str(Path(shots).resolve()))

    returncode, stdout, stderr = execute(cmd, timeout=timeout)
    output = "\n".join(part for part in (stdout, stderr) if part)
    checks, unparsed = _parse(output)
    return finish(NAME, video, returncode, output,
                  with_parse_checks(checks, unparsed, output))
