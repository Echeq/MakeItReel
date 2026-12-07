# Gates — one report contract, three adapters

A gate measures the muxed `final.mp4` and returns one report. The contract is
`contract.py`:

```python
Check(id: str, name: str, status: "PASS"|"FAIL"|"SKIP", measured: str)
Report(gate: str, video: str, ok: bool, checks: list[Check])
```

`Report.to_json()` is a plain object (`gate`, `video`, `ok`, `checks`);
`write_json`/`read_json` and `print_table` are the only extra surface. The
table is byte-compatible with what the pack gates print today.

## Adapters

| Gate | Wraps | Needs |
| --- | --- | --- |
| `canvas13` | `stickman-2d/scripts/qa.py` (13 checks) | `--words`, `--manifest`, optional `--comp`, `--determinism`, `--ground`, `--static-max`, `--stills-dir` |
| `shortqa` | `stickman-2d3d/scripts/short_qa.py` (summary lines) | optional `--shots`, `--out-dir` |
| `choice15` | `choice-cut/scripts/qa.py` (15 checks) | `--words`, `--manifest`, optional `--comp`, `--determinism`, `--stills-dir` |

Run one through `cli.py`:

```
python3 src/engine/gates/cli.py --gate canvas13 --video videos/bottle-pe.mp4 \
    --words extra/bottle-pe/voice/words.json \
    --manifest extra/bottle-pe/shotManifest.json --json
```

`ok` is the wrapped script's exit code **and** the absence of any FAIL row.
Unparsable rows become `Check("parse", "unparsed output", "SKIP", <line>)`
instead of a traceback. `shortqa` has no PASS/FAIL table of its own, so its
adapter applies the thresholds its QA notes state; POPS and per-shot stats stay
SKIP because the script only flags them for a reviewer.

## Add a gate

1. Drop `adapters/<name>.py` with `NAME` and
   `run(video: Path, **kwargs) -> Report`.
2. Parse with `parse_table`/`with_parse_checks` from `_common.py`, or map a
   custom summary line exactly as `shortqa.py` does.
3. Register it in `ADAPTERS` in `cli.py`.

**A gate never edits the video or the manifest.** It only reads them, writes
scratch frames under `/tmp/opencode`, and returns a report.
