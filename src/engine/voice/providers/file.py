"""User-recording provider — a real take plus its own word spans, no synthesis.

There is no transcription or forced alignment yet (TODO, phase 4): the provider
copies the recording and the existing words.json into <out> and the facade
normalises both.  The caller must therefore supply a transcript alignment, or
supply a words.json produced elsewhere for this exact take.
"""

from __future__ import annotations

from pathlib import Path

from . import Plan

NAME = "file"
PROVIDER_SCRIPT = None
VENV = None


def plan(lines, *, script_path, out_dir, python, repo,
         voice=None, speed=None, rate=None, wav=None, words=None) -> Plan:
    """Copy the take and its words file; validation happens in the facade."""
    if wav is None:
        raise ValueError("file provider needs --wav")
    if words is None:
        raise ValueError("file provider needs --words")
    src_wav = Path(wav).expanduser().resolve()
    src_words = Path(words).expanduser().resolve()
    dst_wav = Path(out_dir) / "voice.wav"
    dst_words = Path(out_dir) / "words.json"

    cmds = []
    if src_wav != dst_wav:
        cmds.append(("cp", "--", str(src_wav), str(dst_wav)))
    if src_words != dst_words:
        cmds.append(("cp", "--", str(src_words), str(dst_words)))
    if not cmds:
        cmds.append(("true",))

    notes = (
        "TODO: alignment is not implemented — the provider copies a recording "
        "and its existing words.json; it does not transcribe or re-align",
        "the take must be 48 kHz mono 16-bit PCM or the facade rejects it",
        "the facade assigns 'line' from the script when words.json lacks it",
    )
    return Plan(cmds=tuple(cmds), notes=notes)
