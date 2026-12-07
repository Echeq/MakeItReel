"""Adapter for the ``stickman-2d`` canvas gate (13 checks).

Wraps ``.opencode/skills/stickman-2d/scripts/qa.py`` unchanged, forwards only
the flags the script accepts, and maps its table + SUMMARY line into the shared
report.  ``ok`` is the script's exit code AND the absence of any FAIL row.
"""

from __future__ import annotations

import sys
from pathlib import Path

from ._common import (execute, finish, gate_script, parse_table, temp_dir,
                      with_parse_checks)

NAME = "canvas13"
SCRIPT = ".opencode/skills/stickman-2d/scripts/qa.py"


def _python(explicit: str | None) -> str:
    if explicit:
        return explicit
    venv = Path(__file__).resolve().parents[4] / ".venv" / "bin" / "python"
    return str(venv) if venv.is_file() else sys.executable


def run(video: Path, *, words: Path | str | None = None,
        manifest: Path | str | None = None, comp: str | None = None,
        determinism: bool = False, stills_dir: Path | str | None = None,
        ground: str | None = None, static_max: float | None = None,
        python: str | None = None, timeout: float | None = None) -> object:
    """Run the canvas gate and return a contract ``Report``."""
    video_path = Path(video).resolve()
    stills = Path(stills_dir) if stills_dir else temp_dir(
        f"gate-canvas13-{video_path.stem}")

    cmd = [_python(python), str(gate_script(SCRIPT)), str(video_path)]
    if words is not None:
        cmd += ["--words", str(Path(words).resolve())]
    if manifest is not None:
        cmd += ["--manifest", str(Path(manifest).resolve())]
    if comp:
        cmd += ["--comp", comp]
    if determinism:
        cmd.append("--determinism")
    cmd += ["--stills-dir", str(stills)]
    if ground:
        cmd += ["--ground", ground]
    if static_max is not None:
        cmd += ["--static-max", str(static_max)]

    returncode, stdout, stderr = execute(cmd, timeout=timeout)
    output = "\n".join(part for part in (stdout, stderr) if part)
    checks, unparsed = parse_table(output)
    return finish(NAME, video, returncode, output,
                  with_parse_checks(checks, unparsed, output))
