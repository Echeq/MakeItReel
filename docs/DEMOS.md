# DEMOS — the published renders

Engine page with example stills: [stickman-2d3d](packs/stickman-2d3d.md).

> The renders are not in the repository. Upload each to a release/YouTube/site
> and paste the URL here; `README.md` links to this file.

Every short below passed its QA gate before it was delivered. The file names are
the ones used on the delivery shelf (`videos/<readable-name>.mp4`); the bytes
live outside git — a single render is 2–20 MB and the repo stays small.

| Name | Style | Duration | Gate | Link |
| --- | --- | --- | --- | --- |
| `bottle-pe` | stickman-2d (cartoon chibi) | 32.6 s | 13/13 | _add URL_ |
| `bottle-pe-min` | minimalistic-graphics | 32.6 s | 13/13 | _add URL_ |
| `bottle-pe-low` | low-poly (facets) | 32.6 s | 13/13 | _add URL_ |
| `bottle-pe-mc` | minecraft (voxel) | 32.6 s | 13/13 | _add URL_ |
| `bottle-pe-zach` | zach-d-films (perspective) | 32.6 s | 13/13 | _add URL_ |
| `rome` | stickman-2d3d (three.js) | 40.9 s | PASS | _add URL_ |
| `door-test` | choice-cut | 40.3 s | 15/15 | _add URL_ |
| `billionaire` | stickman-2d3d (three.js) | 39.7 s | PASS | _add URL_ |
| `hablemos-del-pez-espada` | stickman-2d (shot renderer) | 32.4 s | 11/13 + 2 skip | _add URL_ |
| `breakdown-phone` | breakdown (three.js) | 6.0 s | 8/8 | _add URL_ |
| `breakdown-console` | breakdown (three.js) | 6.0 s | 8/8 | _add URL_ |

## How to add a render

1. Run the pack pipeline and let the gate pass — a failing render never reaches
   the shelf.
2. Copy the muxed file to the shelf with a readable name:
   `cp work/<name>/final.mp4 videos/<readable-name>.mp4`.
3. Upload it (GitHub release asset, YouTube unlisted, or a site), paste the URL
   into the `Link` cell, and add the row to `docs/VIDEOS.md`.
4. Commit only the two Markdown files — the media stays ignored.

## How to regenerate

Each short keeps its script and QA under `work/<name>/` and its Remotion
composition under `src/videos/<name>/`. The duration and gate columns above are
the recorded results; re-rendering reproduces the same frames because the
renderer is deterministic (no `Math.random`, `Date.now` or `requestAnimationFrame`).
