"""Gate adapters — one module per executable gate.

Each module exposes ``run(video: Path, **kwargs) -> Report`` and imports at
most other gate adapters' shared parsing helpers (``_common``).  The adapter
runs the existing pack script unchanged, parses its table/summary defensively
and never edits the video, the words or the manifest.
"""

from __future__ import annotations

__all__ = ["canvas13", "choice15", "shortqa"]
