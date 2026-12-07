"""Shared parsing and process helpers for the gate adapters.

The three existing gates already print the same fixed-width table, so the
adapters share one defensive parser instead of three copies.  Nothing here
knows what a check means: statuses and measured values are copied verbatim,
and an unparsable row becomes ``Check("parse", "unparsed output", "SKIP", ...)``
rather than an exception.
"""

from __future__ import annotations

import re
import subprocess
import tempfile
from pathlib import Path
from typing import Iterable

try:  # imported as a package (src.engine.gates.adapters._common)
    from ..contract import Check, Report
except ImportError:  # run as a script: src/engine/gates is on sys.path
    from contract import Check, Report

REPO_ROOT = Path(__file__).resolve().parents[4]
TABLE_ROW = re.compile(
    r"^\s*(\S+)\s{2,}(PASS|FAIL|SKIP)\s{2,}(\S.*?)\s{2,}(\S.*)$"
)
POTENTIAL_ROW = re.compile(r"^\s*\S+\s{2,}(PASS|FAIL|SKIP)\b")
SUMMARY_ROW = re.compile(
    r"^SUMMARY:\s*(\d+)\s+PASS,\s*(\d+)\s+FAIL,\s*(\d+)\s+SKIP"
)
MAX_UNPARSED = 10


def gate_script(relative: str) -> Path:
    """Resolve a pack gate script against the repository root."""
    path = (REPO_ROOT / relative).resolve()
    if not path.is_file():
        raise FileNotFoundError(f"gate script not found: {path}")
    return path


def temp_dir(name: str) -> Path:
    """A writable scratch directory, preferring /tmp/opencode."""
    preferred = Path("/tmp/opencode")
    root = preferred if preferred.is_dir() else Path(tempfile.gettempdir())
    path = root / name
    path.mkdir(parents=True, exist_ok=True)
    return path


def execute(cmd: Iterable[str], *, timeout: float | None = None
            ) -> tuple[int, str, str]:
    """Run one gate; return ``(returncode, stdout, stderr)``, never raise."""
    try:
        result = subprocess.run(
            [str(part) for part in cmd],
            capture_output=True,
            text=True,
            timeout=timeout,
            cwd=str(REPO_ROOT),
            check=False,
        )
        return result.returncode, result.stdout, result.stderr
    except subprocess.TimeoutExpired:
        return 1, "", f"timeout after {timeout}s"
    except OSError as exc:
        return 1, "", f"{type(exc).__name__}: {exc}"


def parse_table(output: str) -> tuple[list[Check], list[str]]:
    """Parse the gate table; return checks plus the lines that would not parse."""
    checks: list[Check] = []
    unparsed: list[str] = []
    for line in output.splitlines():
        if not line.strip() or line.lstrip().startswith("SUMMARY:"):
            continue
        match = TABLE_ROW.match(line)
        if match:
            checks.append(Check(
                id=match.group(1),
                name=match.group(3).strip(),
                status=match.group(2),
                measured=match.group(4).strip(),
            ))
        elif POTENTIAL_ROW.match(line):
            unparsed.append(line.strip())
    return checks, unparsed


def with_parse_checks(checks: list[Check], unparsed: list[str],
                      output: str) -> list[Check]:
    """Append one SKIP per unparsable row (capped), never crash."""
    result = list(checks)
    for line in unparsed[:MAX_UNPARSED]:
        result.append(unparsed_check(line))
    if not result:
        first = next((line.strip() for line in output.splitlines()
                      if line.strip()), "no output")
        result.append(unparsed_check(first))
    return result


def unparsed_check(line: str) -> Check:
    return Check(
        id="parse",
        name="unparsed output",
        status="SKIP",
        measured=line[:200],
    )


def verdict(returncode: int, checks: list[Check]) -> bool:
    """A gate is green only on a clean exit and the absence of any FAIL."""
    return returncode == 0 and not any(c.status == "FAIL" for c in checks)


def finish(gate: str, video: Path, returncode: int, output: str,
           checks: list[Check]) -> Report:
    return Report(
        gate=gate,
        video=str(video),
        ok=verdict(returncode, checks),
        checks=checks,
    )


def summary_counts(checks: list[Check]) -> str:
    return (f"{sum(1 for c in checks if c.status == 'PASS')} PASS, "
            f"{sum(1 for c in checks if c.status == 'FAIL')} FAIL, "
            f"{sum(1 for c in checks if c.status == 'SKIP')} SKIP")
