# videos/ — the delivery shelf

This folder is where a finished short lands at runtime: the gate-passed
`final.mp4` is copied here with a readable name, exactly as it ships. Nothing in
here is tracked — every media extension (`*.mp4`, `*.webm`, `*.mov`, `*.gif`) is
ignored, because the renders are published externally and the repo stays small.

- Naming: `<readable-name>.mp4` (e.g. `bottle-pe-low.mp4`, `rome.mp4`). The
  technical copy stays in `work/<name>/final.mp4`; the delivery name is the one
  a human reads.
- Index: `docs/VIDEOS.md` maps each delivery file to its source project, script,
  duration and pack.
- Links: `docs/DEMOS.md` is where the published URLs live — upload each render
  to a release, YouTube or a site, then paste the URL there. `README.md` points
  at that file, not at this folder.

This `README.md` is the only tracked file in `videos/`; it exists so the
directory is present in a fresh clone even though no render ever is.
