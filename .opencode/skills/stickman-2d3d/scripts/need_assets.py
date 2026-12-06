#!/usr/bin/env python3
"""need_assets.py — what the video folder references but extra/static/ does not have.

Scans a video source directory (`<dir>/**/*.ts`, `**/*.tsx`) for string literals
that look like asset paths, resolves each one against the Remotion publicDir
(`extra/static/`, see remotion.config.ts) and prints one row per asset:

    asset | referenced in | status (ok/missing) | next

`next` names the Kenney pack to fetch through the browser MCP when the filename
or path suggests one, otherwise it says "ask the user". A pack is only ever
downloaded from kenney.nl (CC0) and always lands in `extra/static/<pack>/` with
a `PROVENANCE.md` next to it — this script never downloads or invents anything.

Usage:
    python3 need_assets.py <dir> [--manifest <json>] [--static <dir>]
    python3 need_assets.py --audit [--static <dir>] [--sources <dir>]
    python3 need_assets.py --self-test [<dir>]
    python3 need_assets.py --audit --self-test

Audit mode (`--audit`) walks `extra/static/` and reports the asset-layer
hygiene of the quality-over-quantity rule:
  - orphans:    files under `extra/static/<pack>/` not named by any scanned
                source (whole-line comments ignored). The scan runs from the
                repo root over ALL of:
                  * `src/videos/**/*.{ts,tsx,json}`   — the delivered shorts;
                  * `.opencode/skills/**/*.{ts,tsx,json,py,md}` — the style
                    packs, whose templates name the fonts and Kenney packs a
                    new short copies, so a font used only by a template is not
                    an orphan;
                  * every directory passed with `--sources` (additive: it is
                    scanned on top of the two roots above, never instead of
                    them), with `*.{ts,tsx,json,py,md}`.
  - duplicates: files with an identical sha256 (one group per hash);
  - oversized:  files larger than 4 MB, with their size;
  - a per-pack summary: file count, total MB, orphan count.
`PROVENANCE.md` / `README.md` / `LICENSE*` inside a pack are metadata, not
assets, and are never counted as orphans. Audit exit code: 0 = clean,
1 = at least one orphan, duplicate or oversized file, 2 = bad usage.

Manifest format (`--manifest`, optional): a JSON list, or an object with an
"assets" / "required" key, of strings or of objects carrying "asset" / "path" /
"file". Listed assets are checked exactly like referenced ones.

Recognised extensions: .glb .gltf .png .jpg .jpeg .hdr .ktx2 .webp
(plus font files .ttf .otf .woff .woff2, which the caption module loads from the
same publicDir).

Exit codes: 0 = every referenced asset resolves, 1 = at least one is missing,
2 = bad usage/unreadable manifest.

stdlib only.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ASSET_EXTS = (".glb", ".gltf", ".png", ".jpg", ".jpeg", ".hdr", ".ktx2", ".webp",
              ".ttf", ".otf", ".woff", ".woff2")

# audit thresholds / metadata names (a pack's PROVENANCE.md is required, not an asset)
AUDIT_MAX_BYTES = 4 * 1024 * 1024
AUDIT_META_NAMES = {"provenance.md", "readme.md", "readme.txt", "license",
                    "license.txt", "license.md", ".ds_store"}

# everywhere a static asset path may legitimately be named, relative to the repo root.
# The style packs ship the templates that name the fonts and Kenney packs every new
# short copies, so scanning only src/videos/ makes template-only assets look orphaned.
AUDIT_SCAN_ROOTS = (
    ("src/videos", (".ts", ".tsx", ".json")),
    (".opencode/skills", (".ts", ".tsx", ".json", ".py", ".md")),
)
# an explicit --sources directory is scanned on top of the roots above, permissively
AUDIT_EXTRA_SOURCE_EXTS = (".ts", ".tsx", ".json", ".py", ".md")

# quoted literal ending in a recognised asset extension (template literals kept)
LITERAL_RE = re.compile(
    r"""(?P<q>["'`])(?P<val>[^"'`\n\r]*?(?P<ext>""" +
    "|".join(re.escape(e) for e in ASSET_EXTS) +
    r"""))(?P=q)""",
    re.IGNORECASE,
)

# coarse keyword -> Kenney pack slug; only used to suggest a pack to browse
PACK_HINTS = (
    ("train", "train-kit"), ("rail", "train-kit"), ("wagon", "train-kit"),
    ("track", "train-kit"), ("locomotive", "train-kit"),
    ("tree", "nature-kit"), ("plant", "nature-kit"), ("bush", "nature-kit"),
    ("rock", "nature-kit"), ("grass", "nature-kit"), ("flower", "nature-kit"),
    ("castle", "castle-kit"), ("tower", "castle-kit"), ("battlement", "castle-kit"),
    ("grave", "graveyard-kit"), ("tomb", "graveyard-kit"), ("crypt", "graveyard-kit"),
    ("coffin", "graveyard-kit"), ("fence", "graveyard-kit"),
    ("town", "fantasy-town-kit"), ("shop", "city-kit-commercial"),
    ("house", "city-kit-suburban"), ("suburb", "city-kit-suburban"),
    ("road", "city-kit-roads"), ("street", "city-kit-roads"),
    ("crossroad", "city-kit-roads"), ("intersection", "city-kit-roads"),
    ("factory", "city-kit-industrial"), ("industrial", "city-kit-industrial"),
    ("crate", "city-kit-industrial"), ("barrel", "city-kit-industrial"),
    ("character", "blocky-characters"), ("person", "blocky-characters"),
    ("human", "blocky-characters"),
    ("prototype", "prototype-kit"),
)


def repo_root(start: Path) -> Path | None:
    """Nearest ancestor that looks like the Remotion project root."""
    for base in (start, Path.cwd()):
        for cand in (base, *base.parents):
            if (cand / "remotion.config.ts").is_file() and (cand / "extra" / "static").is_dir():
                return cand
    for base in (start, Path.cwd()):
        for cand in (base, *base.parents):
            if (cand / "extra" / "static").is_dir():
                return cand
    return None


def strip_comments(text: str) -> str:
    """Drop whole comment lines; keep everything else (asset literals are inline code)."""
    kept = []
    for line in text.splitlines():
        s = line.lstrip()
        if s.startswith("//") or s.startswith("/*") or s.startswith("*") or s.startswith("*/"):
            kept.append("")
        else:
            kept.append(line)
    return "\n".join(kept)


def iter_source_files(root: Path):
    for pattern in ("*.ts", "*.tsx"):
        for p in sorted(root.rglob(pattern)):
            yield p


def iter_corpus_files(root: Path, exts: tuple[str, ...]):
    """Every file under `root` whose suffix is in `exts` (audit reference scan)."""
    if not root.is_dir():
        return
    wanted = {e.lower() for e in exts}
    for p in sorted(root.rglob("*")):
        if p.is_file() and p.suffix.lower() in wanted:
            yield p


def looks_dynamic(val: str) -> bool:
    return "${" in val or "{" in val


def normalise(val: str) -> str:
    v = val.strip().replace("\\", "/")
    while v.startswith("./"):
        v = v[2:]
    v = v.lstrip("/")
    return v


def guess_next(asset: str) -> str:
    """`browse kenney.nl/assets/<pack>` when the name suggests a pack, else ask the user."""
    low = re.sub(r"\$\{[^}]*\}", " ", asset.lower())
    low = re.sub(r"\{[^}]*\}", " ", low)
    hits = [(kw, pack) for kw, pack in PACK_HINTS if kw in low]
    if hits:
        # longest keyword wins ("plant" beats "train" on "plantpot")
        kw, pack = max(hits, key=lambda h: len(h[0]))
        return "browse kenney.nl/assets/%s" % pack
    return "ask the user"


def resolve(asset: str, static_dir: Path) -> bool:
    if looks_dynamic(asset):
        prefix = asset.split("{")[0]
        parent = prefix.rsplit("/", 1)[0] if "/" in prefix else ""
        base = static_dir / parent if parent else static_dir
        if not base.is_dir():
            return False
        exts = {e.lower() for e in ASSET_EXTS}
        return any(p.suffix.lower() in exts for p in base.rglob("*") if p.is_file())
    target = (static_dir / asset)
    if target.is_file():
        return True
    # tolerate case-only differences on case-sensitive filesystems
    if target.parent.is_dir():
        low = target.name.lower()
        return any(p.is_file() and p.name.lower() == low for p in target.parent.iterdir())
    return False


def collect_manifest(path: Path) -> list[tuple[str, str]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    raw = data
    if isinstance(data, dict):
        for key in ("assets", "required", "requires"):
            if key in data:
                raw = data[key]
                break
        else:
            raw = list(data.values())
    if not isinstance(raw, list):
        raise ValueError("manifest must be a list or an object with an 'assets' list")
    out = []
    for item in raw:
        if isinstance(item, str):
            out.append((normalise(item), str(path)))
            continue
        if isinstance(item, dict):
            for key in ("asset", "path", "file", "src"):
                if isinstance(item.get(key), str):
                    out.append((normalise(item[key]), str(path)))
                    break
            else:
                raise ValueError("manifest entry has no asset/path/file key: %r" % (item,))
            continue
        raise ValueError("unsupported manifest entry: %r" % (item,))
    return out


def scan(target_dir: Path, static_dir: Path, manifest: Path | None) -> tuple[list[dict], int]:
    rows: dict[str, dict] = {}

    def add(asset: str, where: str) -> None:
        if not asset or asset.endswith("/"):
            return
        row = rows.setdefault(asset, {"asset": asset, "refs": [], "where": ""})
        if where not in row["refs"]:
            row["refs"].append(where)

    def rel(p: Path) -> str:
        try:
            return p.resolve().relative_to(Path.cwd().resolve()).as_posix()
        except ValueError:
            return p.as_posix()

    for src in iter_source_files(target_dir):
        text = strip_comments(src.read_text(encoding="utf-8", errors="replace"))
        for lineno, line in enumerate(text.splitlines(), start=1):
            for m in LITERAL_RE.finditer(line):
                add(normalise(m.group("val")), "%s:%d" % (rel(src), lineno))

    if manifest is not None:
        for asset, where in collect_manifest(manifest):
            add(asset, where)

    out = []
    missing = 0
    for asset in sorted(rows, key=lambda a: a.lower()):
        ok = resolve(asset, static_dir)
        if not ok:
            missing += 1
        out.append({
            "asset": asset,
            "where": ", ".join(rows[asset]["refs"]),
            "status": "ok" if ok else "missing",
            "next": "" if ok else guess_next(asset),
        })
    return out, missing


def print_table(rows: list[dict]) -> None:
    if not rows:
        print("no asset references found")
        return
    headers = ("asset", "referenced in", "status", "next")
    widths = [len(h) for h in headers]
    for r in rows:
        for i, key in enumerate(("asset", "where", "status", "next")):
            widths[i] = max(widths[i], len(str(r[key])))
    line = "  ".join(h.ljust(widths[i]) for i, h in enumerate(headers))
    print(line)
    print("  ".join("-" * w for w in widths))
    for r in rows:
        print("  ".join(str(r[k]).ljust(widths[i]) for i, k in enumerate(("asset", "where", "status", "next"))))


def run_scan(target_dir: Path, static_dir: Path, manifest: Path | None) -> int:
    rows, missing = scan(target_dir, static_dir, manifest)
    print("scan: %s  ->  %s" % (target_dir.as_posix(), static_dir.as_posix()))
    print_table(rows)
    print("%d asset(s), %d missing" % (len(rows), missing))
    return missing


def strip_hash_comments(text: str) -> str:
    """Drop whole `#` comment lines (python); inline code is kept."""
    return "\n".join("" if line.lstrip().startswith("#") else line for line in text.splitlines())


def corpus_text(path: Path) -> str:
    """Source text with whole-line comments removed; markdown is prose, so kept as-is."""
    text = path.read_text(encoding="utf-8", errors="replace")
    suffix = path.suffix.lower()
    if suffix == ".md":
        return text
    if suffix == ".py":
        return strip_hash_comments(text)
    return strip_comments(text)


def source_corpus(roots) -> str:
    """All asset-ish references under `roots`, comments stripped and lower-cased.

    `roots` is a sequence of (directory, suffixes) pairs: src/videos, the style
    packs, and any --sources directory.
    """
    chunks = []
    for root, exts in roots:
        for src in iter_corpus_files(root, exts):
            try:
                chunks.append(corpus_text(src))
            except OSError:
                continue
    return "\n".join(chunks).lower()


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def describe_root(root: Path) -> str:
    """Scan root as a short path relative to the cwd (absolute when outside it)."""
    try:
        return root.resolve().relative_to(Path.cwd().resolve()).as_posix() + "/**"
    except ValueError:
        return root.as_posix() + "/**"


def audit(static_dir: Path, roots) -> dict:
    """Collect orphans, duplicate hash groups, oversized files and a per-pack summary."""
    corpus = source_corpus(roots)
    scanned = [{"path": describe_root(root), "exts": list(exts)} for root, exts in roots]

    files = []
    for path in sorted(static_dir.rglob("*")):
        if not path.is_file() or path.name.lower() in AUDIT_META_NAMES:
            continue
        rel = path.relative_to(static_dir).as_posix()
        pack = rel.split("/", 1)[0] if "/" in rel else "."
        files.append({
            "path": rel,
            "pack": pack,
            "size": path.stat().st_size,
            "referenced": rel.lower() in corpus,
            "abs": path,
        })

    orphans = [f for f in files if not f["referenced"]]
    oversized = [f for f in files if f["size"] > AUDIT_MAX_BYTES]

    # hash only same-size candidates: different sizes can never be identical
    by_size: dict[int, list[dict]] = {}
    for f in files:
        by_size.setdefault(f["size"], []).append(f)
    duplicates = []
    for group in by_size.values():
        if len(group) < 2:
            continue
        by_hash: dict[str, list[dict]] = {}
        for f in group:
            by_hash.setdefault(sha256_of(f["abs"]), []).append(f)
        for digest, same in sorted(by_hash.items()):
            if len(same) > 1:
                duplicates.append({
                    "sha256": digest,
                    "size": same[0]["size"],
                    "paths": [f["path"] for f in same],
                })

    packs: dict[str, dict] = {}
    for f in files:
        row = packs.setdefault(f["pack"], {"files": 0, "bytes": 0, "orphans": 0})
        row["files"] += 1
        row["bytes"] += f["size"]
        if not f["referenced"]:
            row["orphans"] += 1

    return {
        "static": static_dir.as_posix(),
        "sources": scanned,
        "files": files,
        "orphans": [f["path"] for f in orphans],
        "duplicates": duplicates,
        "oversized": [{"path": f["path"], "size": f["size"]} for f in oversized],
        "packs": packs,
    }


def fmt_mb(nbytes: int) -> str:
    return "%.2f" % (nbytes / (1024 * 1024))


def run_audit(static_dir: Path, roots, as_json: bool = False) -> int:
    report = audit(static_dir, roots)
    problems = bool(report["orphans"] or report["duplicates"] or report["oversized"])

    if as_json:
        print(json.dumps({
            "static": report["static"],
            "sources": report["sources"],
            "files": len(report["files"]),
            "orphans": report["orphans"],
            "duplicates": report["duplicates"],
            "oversized": report["oversized"],
            "packs": report["packs"],
            "clean": not problems,
        }, indent=2))
        return 1 if problems else 0

    print("audit: static=%s  sources=%s"
          % (report["static"],
             ", ".join(s["path"] for s in report["sources"]) or "none"))
    print("")

    print("orphans (not referenced by any scanned source): %d" % len(report["orphans"]))
    if not report["orphans"]:
        print("  none")
    for rel in report["orphans"]:
        print("  - %s" % rel)
    print("")

    print("duplicates (identical sha256): %d group(s)" % len(report["duplicates"]))
    if not report["duplicates"]:
        print("  none")
    for group in report["duplicates"]:
        print("  - %s  (%s, %s bytes)" % (group["sha256"][:16], fmt_mb(group["size"]) + " MB",
                                          group["size"]))
        for rel in group["paths"]:
            print("      %s" % rel)
    print("")

    print("oversized (> %.2f MB): %d" % (AUDIT_MAX_BYTES / (1024 * 1024), len(report["oversized"])))
    if not report["oversized"]:
        print("  none")
    for row in report["oversized"]:
        print("  - %s  (%s MB)" % (row["path"], fmt_mb(row["size"])))
    print("")

    print("packs:")
    if not report["packs"]:
        print("  none")
    else:
        headers = ("pack", "files", "MB", "orphans")
        table = []
        for name in sorted(report["packs"]):
            row = report["packs"][name]
            table.append((name, str(row["files"]), fmt_mb(row["bytes"]), str(row["orphans"])))
        widths = [len(h) for h in headers]
        for row in table:
            for i, cell in enumerate(row):
                widths[i] = max(widths[i], len(cell))
        print("  " + "  ".join(h.ljust(widths[i]) for i, h in enumerate(headers)))
        print("  " + "  ".join("-" * w for w in widths))
        for row in table:
            print("  " + "  ".join(cell.ljust(widths[i]) for i, cell in enumerate(row)))

    total_bytes = sum(f["size"] for f in report["files"])
    print("")
    print("%d file(s), %s MB, %d orphan(s), %d duplicate group(s), %d oversized"
          % (len(report["files"]), fmt_mb(total_bytes), len(report["orphans"]),
             len(report["duplicates"]), len(report["oversized"])))
    if problems:
        print("AUDIT FAIL: remove orphans and unused/oversized packs before delivery"
              " (the audit only reports; nothing was deleted).")
        return 1
    print("AUDIT PASS: no orphans, no duplicates, no oversized files.")
    return 0


SELF_TEST_SOURCE = """\
import { staticFile } from "remotion";
const PRESENT = "fonts/Present-Regular.ttf";
const URL = staticFile(PRESENT);
"""


def self_test(explicit_python: str | None = None) -> bool:
    """Temp tree: one present asset, one missing asset; assert both exit codes."""
    script = Path(__file__).resolve()
    python = explicit_python or sys.executable
    ok = True
    with tempfile.TemporaryDirectory(prefix="need-assets-selftest-") as tmp:
        tmp = Path(tmp)
        static_dir = tmp / "extra" / "static"
        (static_dir / "fonts").mkdir(parents=True)
        (static_dir / "fonts" / "Present-Regular.ttf").write_bytes(b"\x00")
        src = tmp / "src" / "videos" / "probe"
        src.mkdir(parents=True)

        (src / "present.ts").write_text(SELF_TEST_SOURCE, encoding="utf-8")
        rc = subprocess.run([python, str(script), str(src), "--static", str(static_dir)],
                            capture_output=True, text=True).returncode
        if rc != 0:
            print("SELF-TEST FAIL: all-present tree exited %d, expected 0" % rc)
            ok = False
        else:
            print("SELF-TEST ok: all-present tree exits 0")

        (src / "missing.tsx").write_text(
            'const TREE = "kenney/tree_oak.glb";\nconst GONE = "textures/floor.png";\n',
            encoding="utf-8")
        rc = subprocess.run([python, str(script), str(src), "--static", str(static_dir)],
                            capture_output=True, text=True).returncode
        if rc != 1:
            print("SELF-TEST FAIL: missing-asset tree exited %d, expected 1" % rc)
            ok = False
        else:
            print("SELF-TEST ok: missing-asset tree exits 1")

        manifest = tmp / "manifest.json"
        manifest.write_text(json.dumps({"assets": ["fonts/Present-Regular.ttf"]}), encoding="utf-8")
        (src / "present.ts").write_text("// no literals here\n", encoding="utf-8")
        (src / "missing.tsx").write_text("// no literals here\n", encoding="utf-8")
        rc = subprocess.run([python, str(script), str(src), "--static", str(static_dir),
                             "--manifest", str(manifest)], capture_output=True, text=True).returncode
        if rc != 0:
            print("SELF-TEST FAIL: manifest tree exited %d, expected 0" % rc)
            ok = False
        else:
            print("SELF-TEST ok: manifest resolves and exits 0")
    return ok


def audit_self_test(explicit_python: str | None = None) -> bool:
    """Dirty tree (orphan + duplicate pair + 5 MB file) must exit 1; clean tree 0."""
    script = Path(__file__).resolve()
    python = explicit_python or sys.executable
    ok = True

    def run(static_dir: Path, sources_dir: Path) -> int:
        return subprocess.run([python, str(script), "--audit", "--static", str(static_dir),
                               "--sources", str(sources_dir)],
                              capture_output=True, text=True).returncode

    with tempfile.TemporaryDirectory(prefix="need-assets-audit-") as tmp:
        tmp = Path(tmp)

        dirty_static = tmp / "dirty" / "extra" / "static"
        dirty_src = tmp / "dirty" / "src" / "videos" / "probe"
        (dirty_static / "kit").mkdir(parents=True)
        dirty_src.mkdir(parents=True)
        (dirty_static / "kit" / "used.glb").write_bytes(b"U" * 128)
        (dirty_static / "kit" / "orphan.glb").write_bytes(b"O" * 128)
        (dirty_static / "kit" / "dup_a.glb").write_bytes(b"D" * 64)
        (dirty_static / "kit" / "dup_b.glb").write_bytes(b"D" * 64)
        (dirty_static / "kit" / "big.png").write_bytes(b"\x00" * (5 * 1024 * 1024))
        (dirty_src / "assets.ts").write_text(
            'const USED = ["kit/used.glb", "kit/dup_a.glb", "kit/dup_b.glb", "kit/big.png"];\n',
            encoding="utf-8")
        rc = run(dirty_static, dirty_src)
        if rc != 1:
            print("SELF-TEST FAIL: dirty audit tree exited %d, expected 1" % rc)
            ok = False
        else:
            print("SELF-TEST ok: orphan + duplicate pair + 5 MB file exits 1")

        clean_static = tmp / "clean" / "extra" / "static"
        clean_src = tmp / "clean" / "src" / "videos" / "probe"
        (clean_static / "kit").mkdir(parents=True)
        clean_src.mkdir(parents=True)
        (clean_static / "kit" / "used.glb").write_bytes(b"U" * 128)
        (clean_static / "kit" / "prop.glb").write_bytes(b"P" * 256)
        (clean_static / "kit" / "PROVENANCE.md").write_text("source, licence, date\n", encoding="utf-8")
        (clean_src / "assets.ts").write_text(
            'const USED = ["kit/used.glb", "kit/prop.glb"];\n', encoding="utf-8")
        rc = run(clean_static, clean_src)
        if rc != 0:
            print("SELF-TEST FAIL: clean audit tree exited %d, expected 0" % rc)
            ok = False
        else:
            print("SELF-TEST ok: clean tree (metadata ignored) exits 0")
    return ok


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description="Report assets referenced by a video folder but absent from extra/static/.")
    ap.add_argument("dir", nargs="?", help="video source directory to scan (src/videos/<name>)")
    ap.add_argument("--manifest", help="JSON list of required assets")
    ap.add_argument("--static", help="publicDir root (default: extra/static of the repo)")
    ap.add_argument("--audit", action="store_true",
                    help="asset hygiene on extra/static/: orphans, duplicates, oversized files")
    ap.add_argument("--sources", help="extra directory to scan for references (additive: "
                                      "scanned on top of src/videos/ and .opencode/skills/)")
    ap.add_argument("--self-test", action="store_true", help="build a temp tree and assert exit codes")
    ap.add_argument("--json", action="store_true", help="print the table as JSON")
    args = ap.parse_args(argv)

    if not args.dir and not args.self_test and not args.audit:
        ap.print_usage(sys.stderr)
        print("error: give a directory to scan, or --audit, or --self-test", file=sys.stderr)
        return 2

    if args.self_test:
        if not (audit_self_test() if args.audit else self_test()):
            return 1
        if args.audit or not args.dir:
            return 0

    if args.audit:
        root = repo_root(Path.cwd())
        if args.static:
            static_dir = Path(args.static).expanduser().resolve()
            root = root or repo_root(static_dir)
        elif root is not None:
            static_dir = root / "extra" / "static"
        else:
            print("error: cannot locate extra/static/ (the Remotion publicDir); pass --static",
                  file=sys.stderr)
            return 2
        if not static_dir.is_dir():
            print("error: publicDir not found: %s" % static_dir, file=sys.stderr)
            return 2
        base = root.resolve() if root is not None else Path.cwd().resolve()
        roots = []
        for rel_dir, exts in AUDIT_SCAN_ROOTS:
            cand = base / rel_dir
            if cand.is_dir():
                roots.append((cand, exts))
        if args.sources:
            sources_dir = Path(args.sources).expanduser().resolve()
            if not sources_dir.is_dir():
                print("error: sources directory not found: %s" % sources_dir, file=sys.stderr)
                return 2
            roots.append((sources_dir, AUDIT_EXTRA_SOURCE_EXTS))
        if not roots:
            print("error: no scan root resolves (looked for %s under %s); create one or pass --sources"
                  % (", ".join(rel for rel, _ in AUDIT_SCAN_ROOTS), base), file=sys.stderr)
            return 2
        return run_audit(static_dir, roots, as_json=args.json)

    target = Path(args.dir).expanduser().resolve()
    if not target.is_dir():
        print("error: not a directory: %s" % target, file=sys.stderr)
        return 2

    if args.static:
        static_dir = Path(args.static).expanduser().resolve()
    else:
        root = repo_root(target)
        if root is None:
            print("error: cannot locate extra/static/ (the Remotion publicDir) above %s; pass --static"
                  % target, file=sys.stderr)
            return 2
        static_dir = root / "extra" / "static"
    if not static_dir.is_dir():
        print("error: publicDir not found: %s" % static_dir, file=sys.stderr)
        return 2

    manifest = Path(args.manifest).expanduser().resolve() if args.manifest else None
    if manifest is not None and not manifest.is_file():
        print("error: manifest not found: %s" % manifest, file=sys.stderr)
        return 2

    if args.json:
        rows, missing = scan(target, static_dir, manifest)
        print(json.dumps({"assets": rows, "missing": missing}, indent=2))
    else:
        try:
            missing = run_scan(target, static_dir, manifest)
        except (ValueError, json.JSONDecodeError) as exc:
            print("error: bad manifest: %s" % exc, file=sys.stderr)
            return 2

    if missing:
        print("REFUSING TO BUILD: %d referenced asset(s) missing. Follow the asset policy"
              " (browser MCP -> kenney.nl CC0 -> extra/static/<pack>/ + PROVENANCE.md);"
              " never generate a placeholder texture." % missing, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
