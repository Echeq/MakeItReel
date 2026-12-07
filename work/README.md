# work/ — local scratch, not committed

This folder is generated state, one directory per short (`work/<name>/`). It holds
everything the pipeline produces on the way to a render:

- the authored documents: `script.json`, `SCRIPT.md`, `QA.md`, beat sheets;
- the frames: stills, QA crops, contact sheets;
- the segments and the media: `seg/`, `video.mp4` (pre-mux), `final.mp4`.

None of it is tracked: `.gitignore` ignores `work/**` and re-includes only this
README, so the folder survives a clone while the scratch stays out of the repo.

Deleting it is safe. Every byte is reproducible — a re-render rebuilds the frames,
and the scripts and QA notes are simply re-authored if you still need them.

Clean everything except this README and the Remotion temp dir:

```bash
find work -mindepth 1 -maxdepth 1 ! -name README.md ! -name remotion-tmp -exec rm -rf {} +
```

`work/remotion-tmp` is Remotion's temp directory (`TEMP`/`TMP`/`REMOTION_TMP`).
Remove it once no render is running; the next render recreates it.
