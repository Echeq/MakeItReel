"""Adapter for the ``choice-cut`` gate (15 checks).

Wraps ``.opencode/skills/choice-cut/scripts/qa.py`` unchanged.  That gate exits
2 on unusable input and 1 on any FAIL, so the adapter keeps the exit code as
part of ``ok`` and parses the same table as ``canvas13``.  The choice-cut gate
has no ``--ground``/``--static-max`` flags and its default stills dir sits next
to the video, so the adapter always names a scratch dir itself.
"""

from __future__ import annotations

import sys
from pathlib import Path

from ._common import (execute, finish, gate_script, parse_table, temp_dir,
                      with_parse_checks)

NAME = "choice15"
SCRIPT = ".opencode/skills/choice-cut/scripts/qa.py"


def _python(explicit: str | None) -> str:
    if explicit:
        return explicit
    venv = Path(__file__).resolve().parents[4] / ".venv" / "bin" / "python"
    return str(venv) if venv.is_file() else sys.executable


def run(video: Path, *, words: Path | str | None = None,
        manifest: Path | str | None = None, comp: str | None = None,
        determinism: bool = False, stills_dir: Path | str | None = None,
        python: str | None = None, timeout: float | None = None):
    """Run the choice-cut gate and return a contract ``Report``."""
    video_path = Path(video).resolve()
    stills = Path(stills_dir) if stills_dir else temp_dir(
        f"gate-choice15-{video_path.stem}")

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

    returncode, stdout, stderr = execute(cmd, timeout=timeout)
    output = "\n".join(part for part in (stdout, stderr) if part)
    checks, unparsed = parse_table(output)
    return finish(NAME, video, returncode, output,
                  with_parse_checks(checks, unparsed, output))
