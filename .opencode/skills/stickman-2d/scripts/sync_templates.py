#!/usr/bin/env python3
"""Copy the canonical stickman-2d renderer into a style pack and generate its style.ts.

The canonical tree is `<repo>/.opencode/skills/stickman-2d/templates` (derived from
this file's location, never hardcoded). A style pack owns only `style.json`; every
other template file is a verbatim copy, and `templates/lib/style.ts` is generated
from the pack's `style.json`.

Usage:
    sync_templates.py --pack <dir>          # sync, print file/action/sha256 table
    sync_templates.py --pack <dir> --check  # report drift, exit 1 on any
    sync_templates.py --self-test           # build a temp pack and assert the contract

Exit codes: 0 ok, 1 drift (--check), 2 invalid input, 3 canonical tree changed.
"""

from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve()
CANONICAL = SCRIPT.parent.parent / "templates"

STYLE_REL = Path("lib") / "style.ts"
STYLE_MARKER = "export const STYLE: Style = "

RENDERERS = ["flat", "facets", "voxel", "cartoon", "perspective", "plot", "map", "diagram", "callout", "ink"]
DEFAULT_RENDERER = "flat"

PALETTE_KEYS = ["ground", "paper", "accent", "far", "mid", "ink"]
BAND_IDS = ["sky", "far", "mid", "ground"]
FIGURE_KEYS = [
    "headRadius",
    "neck",
    "shoulder",
    "pelvis",
    "shoulderHalfWidth",
    "upperArm",
    "lowerArm",
    "upperLeg",
    "lowerLeg",
]
TOP_IGNORED_KEYS = {"$schema", "name", "description"}

HEX_RE = re.compile(r"^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


# --------------------------------------------------------------------------- #
# small helpers
# --------------------------------------------------------------------------- #


def _eprint(*args: object) -> None:
    print(*args, file=sys.stderr)


def fail(message: str, code: int = 2) -> "NoReturn":  # type: ignore[valid-type]
    _eprint(f"sync_templates: error: {message}")
    raise SystemExit(code)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(path.read_bytes())


def is_within(child: Path, parent: Path) -> bool:
    try:
        child.relative_to(parent)
        return True
    except ValueError:
        return False


def snapshot_tree(root: Path) -> dict[str, str]:
    """sha256 of every regular file under *root*, keyed by POSIX relative path."""
    if not root.is_dir():
        fail(f"canonical templates dir not found: {root}")
    result: dict[str, str] = {}
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        if "__pycache__" in path.parts:
            continue
        rel = path.relative_to(root).as_posix()
        result[rel] = sha256_file(path)
    return result


def assert_canonical_unchanged(before: dict[str, str]) -> None:
    after = snapshot_tree(CANONICAL)
    if before == after:
        return
    keys = sorted(set(before) | set(after))
    changed = [key for key in keys if before.get(key) != after.get(key)]
    fail(
        "canonical tree changed during this run (it is read-only): "
        + ", ".join(changed),
        3,
    )


def print_table(
    rows: list[tuple[str, str, str]],
    headers: tuple[str, str, str] = ("file", "action", "sha256"),
) -> None:
    width = max([len(row[0]) for row in rows] + [len(headers[0]), 4])
    action_width = max([len(row[1]) for row in rows] + [len(headers[1]), 9])
    h1, h2, h3 = headers
    print(f"{h1:<{width}} | {h2:<{action_width}} | {h3}")
    print(f"{'-' * width}-+-{'-' * action_width}-+-{'-' * 64}")
    for rel, action, digest in rows:
        print(f"{rel:<{width}} | {action:<{action_width}} | {digest}")


# --------------------------------------------------------------------------- #
# style.json validation
# --------------------------------------------------------------------------- #


def _number(value: object, where: str) -> int | float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        fail(f"{where}: expected a finite number")
    if isinstance(value, float) and not math.isfinite(value):
        fail(f"{where}: expected a finite number")
    return value


def _hex(value: object, where: str) -> str:
    if not isinstance(value, str):
        fail(f"{where}: expected a hex colour string")
    match = HEX_RE.match(value.strip())
    if not match:
        fail(f"{where}: not a hex colour: {value!r}")
    digits = match.group(1).upper()
    if len(digits) == 3:
        digits = "".join(ch * 2 for ch in digits)
    return "#" + digits


def validate_style(data: object) -> dict[str, object]:
    if not isinstance(data, dict):
        fail("style.json must be a JSON object")

    # `renderer` is optional for backwards compatibility: absent means "flat",
    # which is also the canonical painter recorded in lib/style.ts.
    renderer = data.get("renderer", DEFAULT_RENDERER)
    if not isinstance(renderer, str) or renderer not in RENDERERS:
        fail(
            "style.json: 'renderer' must be one of " + ", ".join(RENDERERS)
            + f", got {renderer!r}"
        )

    palette = data.get("palette")
    if not isinstance(palette, dict):
        fail("style.json: 'palette' must be an object")
    if set(palette) != set(PALETTE_KEYS):
        missing = sorted(set(PALETTE_KEYS) - set(palette))
        extra = sorted(set(palette) - set(PALETTE_KEYS))
        bits: list[str] = []
        if missing:
            bits.append("missing " + ", ".join(missing))
        if extra:
            bits.append("unexpected " + ", ".join(extra))
        detail = f" ({'; '.join(bits)})" if bits else ""
        fail(
            "style.json: 'palette' must have exactly six keys"
            " (ground, paper, accent, far, mid, ink)" + detail
        )
    normalised_palette = {
        key: _hex(palette[key], f"palette.{key}") for key in PALETTE_KEYS
    }

    bands = data.get("bands")
    if not isinstance(bands, list):
        fail("style.json: 'bands' must be a list")
    if len(bands) != 4:
        fail(f"style.json: 'bands' must contain exactly four entries, got {len(bands)}")
    by_id: dict[str, tuple[int | float, int | float]] = {}
    for index, band in enumerate(bands):
        if not isinstance(band, dict):
            fail(f"style.json: bands[{index}] must be an object")
        band_id = band.get("id")
        if band_id not in BAND_IDS:
            fail(
                f"style.json: bands[{index}].id must be one of "
                + ", ".join(BAND_IDS)
                + f", got {band_id!r}"
            )
        if band_id in by_id:
            fail(f"style.json: bands contains id {band_id!r} more than once")
        mult = _number(band.get("mult"), f"bands[{index}].mult")
        value = _number(band.get("value"), f"bands[{index}].value")
        by_id[band_id] = (mult, value)
    missing_bands = [band_id for band_id in BAND_IDS if band_id not in by_id]
    if missing_bands:
        fail("style.json: bands missing id(s): " + ", ".join(missing_bands))
    ordered_bands = [
        (band_id, by_id[band_id][0], by_id[band_id][1]) for band_id in BAND_IDS
    ]

    figure = data.get("figure")
    if not isinstance(figure, dict):
        fail("style.json: 'figure' must be an object")
    if set(figure) != set(FIGURE_KEYS):
        missing = sorted(set(FIGURE_KEYS) - set(figure))
        extra = sorted(set(figure) - set(FIGURE_KEYS))
        bits = []
        if missing:
            bits.append("missing " + ", ".join(missing))
        if extra:
            bits.append("unexpected " + ", ".join(extra))
        detail = f" ({'; '.join(bits)})" if bits else ""
        fail(
            "style.json: 'figure' must have exactly nine keys" + detail
        )
    normalised_figure: dict[str, int | float] = {}
    for key in FIGURE_KEYS:
        value = _number(figure[key], f"figure.{key}")
        if not value > 0:
            fail(f"style.json: figure.{key} must be > 0, got {value!r}")
        normalised_figure[key] = value

    props = data.get("props")
    if not isinstance(props, list) or not props:
        fail("style.json: 'props' must be a non-empty list")
    seen: set[str] = set()
    for index, prop in enumerate(props):
        if not isinstance(prop, str) or not prop.strip():
            fail(f"style.json: props[{index}] must be a non-empty string")
        if prop in seen:
            fail(f"style.json: props contains duplicate {prop!r}")
        seen.add(prop)

    return {
        "renderer": renderer,
        "palette": normalised_palette,
        "bands": ordered_bands,
        "figure": normalised_figure,
        "props": list(props),
    }


def load_style(path: Path) -> dict[str, object]:
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        fail(f"cannot read {path}: {exc}")

    def reject_constant(token: str) -> object:
        raise ValueError(f"non-finite number {token!r}")

    try:
        data = json.loads(text, parse_constant=reject_constant)
    except json.JSONDecodeError as exc:
        fail(f"{path}: invalid JSON: {exc}")
    except ValueError as exc:
        fail(f"{path}: {exc}")
    return validate_style(data)


# --------------------------------------------------------------------------- #
# deterministic style.ts generation
# --------------------------------------------------------------------------- #


def fmt_number(value: int | float) -> str:
    """Integers stay bare, floats use repr so 1.0 stays 1.0."""
    if isinstance(value, bool):  # defensive; validation rejects bools
        fail("internal: boolean where a number was expected")
    if isinstance(value, int):
        return str(value)
    return repr(float(value))


def render_style_ts(style: dict[str, object], canonical_text: str) -> str:
    marker_at = canonical_text.find(STYLE_MARKER)
    if marker_at < 0:
        fail(f"canonical {STYLE_REL} has no {STYLE_MARKER!r} marker")
    prefix = canonical_text[:marker_at]

    palette = style["palette"]
    bands = style["bands"]
    figure = style["figure"]
    props = style["props"]
    renderer = style["renderer"]

    lines: list[str] = [STYLE_MARKER + "{"]
    lines.append(f"  renderer: {json.dumps(renderer)},")
    lines.append("  palette: {")
    for key in PALETTE_KEYS:
        lines.append(f"    {key}: {json.dumps(palette[key])},")
    lines.append("  },")
    lines.append("  bands: [")
    for band_id, mult, value in bands:  # type: ignore[misc]
        lines.append(
            f'    {{ id: {json.dumps(band_id)}, mult: {fmt_number(mult)},'
            f" value: {fmt_number(value)} }},"
        )
    lines.append("  ],")
    lines.append("  figure: {")
    for key in FIGURE_KEYS:
        lines.append(f"    {key}: {fmt_number(figure[key])},")
    lines.append("  },")
    lines.append("  props: [")
    for prop in props:  # type: ignore[union-attr]
        lines.append(f"    {json.dumps(prop)},")
    lines.append("  ],")
    lines.append("};")
    return prefix + "\n".join(lines) + "\n"


# --------------------------------------------------------------------------- #
# canonical file iteration / sync / check
# --------------------------------------------------------------------------- #


def iter_canonical_copies():
    for path in sorted(CANONICAL.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(CANONICAL)
        if any(part.startswith(".") for part in rel.parts):
            continue
        if any(part == "__pycache__" for part in rel.parts):
            continue
        if rel == STYLE_REL:
            continue
        yield rel, path


def sync_pack(pack: Path, style_bytes: bytes) -> None:
    templates_dir = pack / "templates"
    rows: list[tuple[str, str, str]] = []

    for rel, source in iter_canonical_copies():
        data = source.read_bytes()
        target = templates_dir / rel
        if target.is_file() and target.read_bytes() == data:
            action = "unchanged"
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            action = "copied"
        rows.append((rel.as_posix(), action, sha256_bytes(data)))

    style_target = templates_dir / STYLE_REL
    style_target.parent.mkdir(parents=True, exist_ok=True)
    style_target.write_bytes(style_bytes)
    rows.append((STYLE_REL.as_posix(), "generated", sha256_bytes(style_bytes)))

    rows.sort(key=lambda row: row[0])
    print_table(rows)


def check_pack(pack: Path, style_bytes: bytes) -> int:
    templates_dir = pack / "templates"
    rows: list[tuple[str, str, str]] = []
    drift = False
    known: set[Path] = set()

    for rel, source in iter_canonical_copies():
        known.add(rel)
        expected = source.read_bytes()
        target = templates_dir / rel
        if not target.is_file():
            status = "missing"
            drift = True
        elif target.read_bytes() != expected:
            status = "changed"
            drift = True
        else:
            status = "ok"
        rows.append((rel.as_posix(), status, sha256_bytes(expected)))

    known.add(STYLE_REL)
    style_target = templates_dir / STYLE_REL
    if not style_target.is_file():
        style_status = "missing"
        drift = True
    elif style_target.read_bytes() != style_bytes:
        style_status = "changed"
        drift = True
    else:
        style_status = "ok"
    rows.append((STYLE_REL.as_posix(), style_status, sha256_bytes(style_bytes)))

    rows.sort(key=lambda row: row[0])
    print_table(rows, headers=("file", "status", "sha256"))

    extras: list[str] = []
    if templates_dir.is_dir():
        for path in sorted(templates_dir.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(templates_dir)
            if rel in known:
                continue
            if any(part.startswith(".") for part in rel.parts):
                continue
            if any(part == "__pycache__" for part in rel.parts):
                continue
            extras.append(rel.as_posix())
    for rel in extras:
        print(f"{rel} | extra | ignored")
    if extras:
        print(f"extra files ignored: {len(extras)}")

    print(f"style.ts matches style.json: {'yes' if style_status == 'ok' else 'no'}")
    print("check: DRIFT" if drift else "check: OK")
    return 1 if drift else 0


# --------------------------------------------------------------------------- #
# minimal parser for the canonical STYLE object (used by the round-trip test)
# --------------------------------------------------------------------------- #


class _TsObjectParser:
    def __init__(self, text: str) -> None:
        self.text = text
        self.pos = 0

    def parse(self) -> object:
        value = self._value()
        self._ws()
        if self.pos < len(self.text) and self.text[self.pos] == ";":
            self.pos += 1
        self._ws()
        if self.pos != len(self.text):
            raise ValueError(f"trailing characters at offset {self.pos}")
        return value

    def _ws(self) -> None:
        while self.pos < len(self.text) and self.text[self.pos] in " \t\r\n":
            self.pos += 1

    def _value(self) -> object:
        self._ws()
        if self.pos >= len(self.text):
            raise ValueError("unexpected end of input")
        char = self.text[self.pos]
        if char == "{":
            return self._object()
        if char == "[":
            return self._array()
        if char == '"':
            return self._string()
        if char == "-" or char.isdigit():
            return self._number()
        match = re.match(r"[A-Za-z_$][\w$]*", self.text[self.pos :])
        if match:
            name = match.group(0)
            self.pos += len(name)
            if name == "true":
                return True
            if name == "false":
                return False
            if name == "null":
                return None
            raise ValueError(f"unexpected identifier {name!r}")
        raise ValueError(f"unexpected character {char!r}")

    def _object(self) -> dict[str, object]:
        self.pos += 1
        result: dict[str, object] = {}
        self._ws()
        if self.text[self.pos] == "}":
            self.pos += 1
            return result
        while True:
            self._ws()
            if self.text[self.pos] == "}":  # tolerate a trailing comma
                self.pos += 1
                return result
            if self.text[self.pos] == '"':
                key = self._string()
            else:
                match = re.match(r"[A-Za-z_$][\w$]*", self.text[self.pos :])
                if not match:
                    raise ValueError(f"expected object key at offset {self.pos}")
                key = match.group(0)
                self.pos += len(key)
            self._ws()
            if self.text[self.pos] != ":":
                raise ValueError(f"expected ':' at offset {self.pos}")
            self.pos += 1
            result[key] = self._value()
            self._ws()
            if self.text[self.pos] == ",":
                self.pos += 1
                continue
            if self.text[self.pos] == "}":
                self.pos += 1
                return result
            raise ValueError(f"expected ',' or '}}' at offset {self.pos}")

    def _array(self) -> list[object]:
        self.pos += 1
        result: list[object] = []
        self._ws()
        if self.text[self.pos] == "]":
            self.pos += 1
            return result
        while True:
            self._ws()
            if self.text[self.pos] == "]":  # tolerate a trailing comma
                self.pos += 1
                return result
            result.append(self._value())
            self._ws()
            if self.text[self.pos] == ",":
                self.pos += 1
                continue
            if self.text[self.pos] == "]":
                self.pos += 1
                return result
            raise ValueError(f"expected ',' or ']' at offset {self.pos}")

    def _string(self) -> str:
        start = self.pos
        self.pos += 1
        while self.pos < len(self.text):
            char = self.text[self.pos]
            if char == "\\":
                self.pos += 2
                continue
            if char == '"':
                self.pos += 1
                return json.loads(self.text[start : self.pos])
            self.pos += 1
        raise ValueError("unterminated string")

    def _number(self) -> int | float:
        match = re.match(
            r"-?(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?", self.text[self.pos :]
        )
        if not match:
            raise ValueError(f"invalid number at offset {self.pos}")
        token = match.group(0)
        self.pos += len(token)
        if any(char in token for char in ".eE"):
            return float(token)
        return int(token)


def parse_canonical_style_values() -> dict[str, object]:
    text = (CANONICAL / STYLE_REL).read_text(encoding="utf-8")
    marker_at = text.find(STYLE_MARKER)
    if marker_at < 0:
        fail(f"canonical {STYLE_REL} has no {STYLE_MARKER!r} marker")
    body = text[marker_at + len(STYLE_MARKER) :]
    try:
        raw = _TsObjectParser(body).parse()
    except ValueError as exc:
        fail(f"cannot parse canonical {STYLE_REL}: {exc}")
    if not isinstance(raw, dict):
        fail(f"canonical {STYLE_REL} STYLE is not an object")
    return raw


# --------------------------------------------------------------------------- #
# self-test
# --------------------------------------------------------------------------- #


def _run_script(args: list[str]) -> tuple[int, str, str]:
    proc = subprocess.run(
        [sys.executable, str(SCRIPT), *args],
        capture_output=True,
        text=True,
    )
    return proc.returncode, proc.stdout, proc.stderr


def self_test() -> int:
    base = Path("/tmp/opencode/sync-selftest")
    before = snapshot_tree(CANONICAL)
    passed = [0]

    def expect(condition: bool, message: str) -> None:
        if condition:
            passed[0] += 1
            print(f"PASS {message}")
            return
        print(f"FAIL {message}")
        raise SystemExit(1)

    try:
        if base.exists():
            shutil.rmtree(base)
        pack = base / "pack"
        pack.mkdir(parents=True)
        style_json = pack / "style.json"
        style_json.write_text(
            json.dumps(
                {
                    "name": "selftest",
                    "palette": {
                        "ground": "#111827",
                        "paper": "#F5F5F0",
                        "accent": "#00A3FF",
                        "far": "#1F2937",
                        "mid": "#18202C",
                        "ink": "#0B1220",
                    },
                    "bands": [
                        {"id": "sky", "mult": 0.08, "value": 0.20},
                        {"id": "far", "mult": 0.30, "value": 0.14},
                        {"id": "mid", "mult": 0.55, "value": 0.07},
                        {"id": "ground", "mult": 1.0, "value": 0.0},
                    ],
                    "figure": {
                        "headRadius": 0.08,
                        "neck": 0.79,
                        "shoulder": 0.74,
                        "pelvis": 0.44,
                        "shoulderHalfWidth": 0.12,
                        "upperArm": 0.21,
                        "lowerArm": 0.19,
                        "upperLeg": 0.22,
                        "lowerLeg": 0.22,
                    },
                    "props": ["none", "bench", "light"],
                },
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

        code, out, err = _run_script(["--pack", str(pack)])
        expect(
            code == 0,
            f"sync exit 0 (got {code})" + (f": {err.strip()}" if err.strip() else ""),
        )
        expect("style.ts" in out and "generated" in out, "sync table lists style.ts generated")

        code, out, err = _run_script(["--pack", str(pack), "--check"])
        expect(
            code == 0,
            f"--check exit 0 after sync (got {code})"
            + (f": {err.strip()}" if err.strip() else ""),
        )

        generated = (pack / "templates" / STYLE_REL).read_text(encoding="utf-8")
        canonical = (CANONICAL / STYLE_REL).read_text(encoding="utf-8")
        expect(generated != canonical, "pack style.ts differs from canonical")
        expect("#00A3FF" in generated, "pack style.ts contains the new accent #00A3FF")
        expect('"bench"' in generated and '"light"' in generated, "reduced prop vocabulary present")
        expect('"door"' not in generated, "old prop vocabulary removed")

        marker = STYLE_MARKER
        g_body = generated.index(marker)
        c_body = canonical.index(marker)
        expect(
            generated[:g_body] == canonical[:c_body],
            "header + Style interface identical to canonical",
        )
        body_line = canonical[:c_body].count("\n")
        matcher = difflib.SequenceMatcher(
            None, canonical.splitlines(), generated.splitlines()
        )
        outside = [
            op for op in matcher.get_opcodes() if op[0] != "equal" and (op[1] < body_line or op[3] < body_line)
        ]
        expect(not outside, "style.ts differs only inside the STYLE object")

        parallax = pack / "templates" / "lib" / "parallax.ts"
        parallax.write_text(
            parallax.read_text(encoding="utf-8") + "\n// selftest drift\n",
            encoding="utf-8",
        )
        code, _, _ = _run_script(["--pack", str(pack), "--check"])
        expect(code == 1, f"--check exit 1 after appending to parallax.ts (got {code})")

        code, _, err = _run_script(["--pack", str(pack)])
        expect(code == 0, "re-sync after parallax drift exits 0")

        mutated = json.loads(style_json.read_text(encoding="utf-8"))
        mutated["palette"]["accent"] = "#FF0000"
        style_json.write_text(json.dumps(mutated, indent=2) + "\n", encoding="utf-8")
        code, _, _ = _run_script(["--pack", str(pack), "--check"])
        expect(code == 1, f"--check exit 1 after mutating style.json (got {code})")

        roundtrip = base / "roundtrip"
        roundtrip.mkdir(parents=True)
        canonical_values = parse_canonical_style_values()
        (roundtrip / "style.json").write_text(
            json.dumps(canonical_values, indent=2) + "\n", encoding="utf-8"
        )
        code, _, err = _run_script(["--pack", str(roundtrip)])
        expect(
            code == 0,
            f"round-trip sync exit 0 (got {code})"
            + (f": {err.strip()}" if err.strip() else ""),
        )
        roundtrip_style = (roundtrip / "templates" / STYLE_REL).read_text(
            encoding="utf-8"
        )
        expect(
            roundtrip_style.encode("utf-8") == canonical.encode("utf-8"),
            "canonical values round-trip byte-identical to canonical style.ts",
        )
        code, _, _ = _run_script(["--pack", str(roundtrip), "--check"])
        expect(code == 0, f"round-trip --check exit 0 (got {code})")

        after = snapshot_tree(CANONICAL)
        expect(after == before, "canonical tree hashes identical before and after self-test")

        print(f"SELF-TEST PASS ({passed[0]} checks)")
        return 0
    finally:
        shutil.rmtree(base, ignore_errors=True)


# --------------------------------------------------------------------------- #
# main
# --------------------------------------------------------------------------- #


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Copy the canonical stickman-2d renderer into a style pack and "
        "generate its lib/style.ts from the pack's style.json."
    )
    parser.add_argument("--pack", metavar="DIR", help="style pack directory")
    parser.add_argument(
        "--check",
        action="store_true",
        help="report drift instead of writing (exit 1 on any drift)",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="build a temp pack under /tmp/opencode/sync-selftest and assert the contract",
    )
    args = parser.parse_args(argv)

    if not CANONICAL.is_dir():
        fail(f"canonical templates dir not found: {CANONICAL}")

    if args.self_test:
        return self_test()

    if not args.pack:
        parser.error("--pack <dir> is required unless --self-test")

    canonical_before = snapshot_tree(CANONICAL)

    pack = Path(args.pack)
    if not pack.is_dir():
        fail(f"pack directory does not exist: {pack}")
    style_json = pack / "style.json"
    if not style_json.is_file():
        fail(f"pack has no style.json: {style_json}")

    templates_dir = pack / "templates"
    try:
        resolved_templates = templates_dir.resolve()
    except OSError:
        resolved_templates = templates_dir.absolute()
    if (
        resolved_templates == CANONICAL
        or is_within(resolved_templates, CANONICAL)
        or is_within(CANONICAL, resolved_templates)
    ):
        fail(
            f"refusing: pack templates path {templates_dir} resolves into the "
            f"canonical tree {CANONICAL}",
            2,
        )

    style = load_style(style_json)
    canonical_text = (CANONICAL / STYLE_REL).read_text(encoding="utf-8")
    style_bytes = render_style_ts(style, canonical_text).encode("utf-8")

    if args.check:
        exit_code = check_pack(pack, style_bytes)
    else:
        sync_pack(pack, style_bytes)
        exit_code = 0

    assert_canonical_unchanged(canonical_before)
    return exit_code


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except BrokenPipeError:
        raise SystemExit(0)
