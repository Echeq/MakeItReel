#!/usr/bin/env python3
"""Gate report contract — one shape for every QA gate.

A gate is an executable measurement, not a library of styles: it reads the
muxed ``final.mp4`` (plus words/manifest when the check needs them) and returns
a :class:`Report`.  The report never carries thresholds or prose: those belong
to the gate that compares them.  This module has no behaviour beyond parsing,
rendering and JSON, so an adapter can be tested without running ffmpeg.

Shape
-----
    Check(id: str, name: str, status: "PASS"|"FAIL"|"SKIP", measured: str)
    Report(gate: str, video: str, ok: bool, checks: list[Check])

``print_table`` reproduces the fixed-width table the three existing gates print,
followed by ``SUMMARY: N PASS, M FAIL, K SKIP (of T) -> GATE PASS|FAIL``.
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

STATUSES = ("PASS", "FAIL", "SKIP")
RULE = "-" * 110


@dataclass(frozen=True)
class Check:
    """One measured gate line."""

    id: str
    name: str
    status: str  # "PASS", "FAIL" or "SKIP"
    measured: str

    def to_json(self) -> dict[str, str]:
        return {
            "id": self.id,
            "name": self.name,
            "status": self.status,
            "measured": self.measured,
        }

    @classmethod
    def from_json(cls, data: dict[str, Any] | str) -> "Check":
        if isinstance(data, str):
            data = json.loads(data)
        return cls(
            id=str(data["id"]),
            name=str(data["name"]),
            status=str(data["status"]),
            measured=str(data["measured"]),
        )


@dataclass
class Report:
    """The unified result of one gate run."""

    gate: str
    video: str
    ok: bool
    checks: list[Check] = field(default_factory=list)

    def counts(self) -> dict[str, int]:
        return {
            "pass": sum(1 for check in self.checks if check.status == "PASS"),
            "fail": sum(1 for check in self.checks if check.status == "FAIL"),
            "skip": sum(1 for check in self.checks if check.status == "SKIP"),
        }

    def to_json(self) -> dict[str, Any]:
        return {
            "gate": self.gate,
            "video": self.video,
            "ok": self.ok,
            "checks": [check.to_json() for check in self.checks],
        }

    def to_json_text(self) -> str:
        return json.dumps(self.to_json(), indent=2, ensure_ascii=False)

    @classmethod
    def from_json(cls, data: dict[str, Any] | str) -> "Report":
        if isinstance(data, str):
            data = json.loads(data)
        checks = data.get("checks") or []
        return cls(
            gate=str(data["gate"]),
            video=str(data["video"]),
            ok=bool(data["ok"]),
            checks=[Check.from_json(check) for check in checks],
        )


def print_table(report: Report) -> None:
    """Print the table the gates already use, then the summary line."""
    print()
    print(f"{'#':>2}  {'':<4}  {'CHECK':<26}  {'MEASURED'}")
    print(RULE)
    for check in report.checks:
        print(f"{check.id:>2}  {check.status:<4}  {check.name:<26}  "
              f"{check.measured}")
    print(RULE)
    counts = report.counts()
    verdict = "PASS" if report.ok else "FAIL"
    print(f"SUMMARY: {counts['pass']} PASS, {counts['fail']} FAIL, "
          f"{counts['skip']} SKIP (of {len(report.checks)}) -> GATE {verdict}")


def dumps(report: Report) -> str:
    return report.to_json_text()


def loads(text: str) -> Report:
    return Report.from_json(text)


def write_json(report: Report, path: Path | str) -> None:
    Path(path).write_text(report.to_json_text() + "\n", encoding="utf-8")


def read_json(path: Path | str) -> Report:
    return Report.from_json(Path(path).read_text(encoding="utf-8"))
