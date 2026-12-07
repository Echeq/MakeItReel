"""Voice providers behind the facade in ../cli.py.

Each provider module declares NAME, PROVIDER_SCRIPT (repo-relative path of the
adapter script it wraps, or None), VENV (repo-relative interpreter preference)
and a ``plan(...)`` function that returns a Plan.  ``plan`` is pure: it never
writes, creates a directory or runs anything, so the facade can print it under
--dry-run.  See ../README.md for the port contract.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Plan:
    """Everything the facade needs to execute one provider run."""

    cmds: tuple[tuple[str, ...], ...]
    notes: tuple[str, ...] = ()
    # (path, contents) materialised right before the run; empty under --dry-run.
    text_files: tuple[tuple[Path, str], ...] = ()
