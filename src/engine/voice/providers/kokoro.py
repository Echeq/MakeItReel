"""Kokoro provider — offline, sample-accurate timings from create_timed.

Wraps .opencode/skills/stickman-2d/scripts/voice.py and only passes the flags
that script actually accepts: --script, --out, --voice, --speed (plus the
optional --auditions, which the facade never asks for).
"""

from __future__ import annotations

import json
from pathlib import Path

from . import Plan

NAME = "kokoro"
PROVIDER_SCRIPT = ".opencode/skills/stickman-2d/scripts/voice.py"
VENV = ".venv-kokoro"


def _script_from_lines(lines: list[str], name: str) -> dict:
    """Minimal pack script for a flat text source (one beat per line)."""
    beats = [
        {
            "id": f"line-{i}",
            "kind": "beat",
            "text": line,
            "shot": "wide",
            "action": "idle",
            "dir": "l",
            "subject": "",
            "bg": "",
        }
        for i, line in enumerate(lines)
    ]
    return {"name": name, "fps": 30, "cast": [], "beats": beats}


def plan(lines, *, script_path, out_dir, python, repo,
         voice=None, speed=None, rate=None, wav=None, words=None) -> Plan:
    """Build the adapter command.  The adapter re-reads script.json itself."""
    adapter = (Path(repo) / PROVIDER_SCRIPT).resolve()
    text_files = ()
    notes = []
    if script_path is None:
        script_path = (Path(out_dir) / "script.json").resolve()
        script = _script_from_lines(list(lines), script_path.parent.name)
        text_files = ((script_path, json.dumps(script, ensure_ascii=False, indent=1) + "\n"),)
        notes.append(
            "facade writes a minimal beats[] script.json from the text file; "
            "all beats are kind 'beat' with neutral shot metadata"
        )
    cmd = [
        str(python),
        str(adapter),
        "--script", str(script_path),
        "--out", str(out_dir),
    ]
    if voice:
        cmd += ["--voice", str(voice)]
    if speed is not None:
        cmd += ["--speed", f"{float(speed):g}"]

    notes.extend((
        "kokoro is offline and writes <out>/voice/voice.wav + words.json "
        "with absolute spans",
        "kokoro also writes <out>/shotManifest.json; the facade ignores it "
        "(the manifest is the caller's contract, not the provider's)",
    ))
    return Plan(cmds=(tuple(cmd),), notes=tuple(notes), text_files=text_files)
