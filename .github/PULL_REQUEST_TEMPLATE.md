## Summary

<!-- One concern per PR. What changes, and why? -->

## Checklist

- [ ] `npx tsc --noEmit` reports 0 errors
- [ ] Every touched pack passes `sync_templates.py --pack <pack> --check` with 0 drift
- [ ] The affected pack's QA gate is green (13-check gate or `short_qa.py`)
- [ ] Proof stills (or a contact sheet) are attached above
- [ ] No video file is committed
- [ ] No non-CC0 asset was added, and `need_assets.py --audit` is clean
- [ ] Docs are updated (`README.md`, `docs/DEMOS.md`, `CHANGELOG.md` if relevant)
- [ ] No secret, token or private path is included
