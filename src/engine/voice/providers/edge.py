"""edge-tts provider — network, WordBoundary timings from Microsoft's endpoint.

Wraps .opencode/skills/stickman-2d3d/scripts/voice_tts.py with the flags it
accepts: --text-file, --voice, --rate, --out.  The facade materialises the text
file (one line per script line) just before the run, then the adapter writes
<out>/voice.wav and a words.json of {w, s, e} — the facade adds ``line``.
"""

from __future__ import annotations

from pathlib import Path

from . import Plan

NAME = "edge"
PROVIDER_SCRIPT = ".opencode/skills/stickman-2d3d/scripts/voice_tts.py"
VENV = ".venv"


def plan(lines, *, script_path, out_dir, python, repo,
         voice=None, speed=None, rate=None, wav=None, words=None) -> Plan:
    """Build the adapter command and the text file it will read."""
    adapter = (Path(repo) / PROVIDER_SCRIPT).resolve()
    text_path = (Path(out_dir) / "script.txt").resolve()
    cmd = [
        str(python),
        str(adapter),
        "--text-file", str(text_path),
        "--out", str(out_dir),
        "--rate", rate or "+0%",
    ]
    if voice:
        cmd += ["--voice", str(voice)]

    text = "\n".join(lines).rstrip() + "\n"
    notes = (
        f"facade writes {text_path} (one line per script line) before the run",
        "edge-tts needs network access and retries four times on its own",
        "the adapter emits words without 'line'; the facade assigns it from "
        "the script lines after the run",
    )
    return Plan(cmds=(tuple(cmd),), notes=notes, text_files=((text_path, text),))
