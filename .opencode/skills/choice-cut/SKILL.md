---
name: choice-cut
description: Make flat canvas-2D vertical "scripted prediction loop" shorts (1080x1920 @ 30 fps, 30-60 s) where every 6.4 s the frame poses a binary choice and visibly punishes the loser — use when the user says "this or that", "choose", "decision reel", or "canvas choice short".
---

# choice-cut

A flat canvas-2D vertical short built as a **scripted prediction loop**. Every
6.4 s the frame poses a binary choice behind two doors; a white "YOU" cursor
drifts toward one of them, freezes through 0.60 s of **real audio silence**,
commits, the loser is visibly punished, and a tally counter increments. The
viewer commits in their head before the cursor does.

> **Not touch-interactive.** There are no taps, swipes, buttons or quiz UI, and
> no frame may imply one. The "choice" is a prediction the viewer makes in
> their head during the silence; the video commits on a timer.

## Routing

Use this pack for new flat canvas-2D work. **It supersedes the
`canvas-2d-reel` stub for new work.** The stub file
(`../canvas-2d-reel/SKILL.md`) stays exactly as it is: historical
documentation of the old Playwright + `file://` + window-API renderer
contract. Do not render from the stub, do not extend it, and do not copy its
contract into a new build.

## References (read before the build they govern)

- `references/STORY.md` — the decision grammar; 2 worked cycles.
- `references/PACING.md` — the A-F timing budget, short structure, QA
  contract numbers.
- `references/LOOK.md` — palette, type, layout bands, motion grammar.
- `references/DETERMINISTIC_CANVAS.md` — the canvas 2D determinism rules.
- `references/AUDIO.md` — offline Kokoro voice, the exact 0.60 s gaps, SFX.
- `references/QA.md` — the executable gate and failure protocol.

## Pipeline

1. **Script** — `work/<name>/script.json`: a `beats` list (hook, 4-7
   decisions, end card). Each beat has `id`, `kind` in
   `hook|question|window|outcome|bridge|scorecard|endcard`, `text`, and
   `winner` on question/window/outcome beats. Grammar:
   `references/STORY.md`.
2. **Voice** — `scripts/voice.py` (offline Kokoro) writes
   `extra/<name>/voice/voice.wav` + `words.json`, one chunk per beat, joined
   by the gap policy in `references/AUDIO.md`. Contract:
   `references/AUDIO.md`; shared voice rules: `../shared/VOICE.md`.
3. **Manifest** — `scripts/voice.py` itself writes
   `extra/<name>/shotManifest.json` from the same invocation: cycle start
   frames, phase boundaries, per-beat spans, cut frames snapped to word
   boundaries, the interrupt and scorecard frames. There is no separate
   manifest step; the manifest lives in `extra/<name>/`, not `work/<name>/`,
   and is the single source of truth for the render and QA.
4. **Templates** — copy the pack's `templates/` into
   `src/videos/<name>/` and adapt there (never edit the pack in place);
   register the composition in `src/Root.tsx`.
5. **Typecheck** — `npx tsc --noEmit` must pass before any render.
6. **Stills look-check** — key frames per phase with `--gl=angle-egl`, against
   `references/LOOK.md`; iterate before rendering video.
7. **SFX + mix** — `scripts/sfx.py` synthesizes `commit_tick`, `lose_thud`,
   `tally_ping`; the mix recipe at `src/tools/<name>/audio/mix.py` writes
   `extra/<name>/audio/mix.wav` (levels and loudnorm per
   `references/AUDIO.md`).
8. **Render + mux** —
   `npx remotion render src/index.ts <Comp> work/<name>/video.mp4 --gl=angle-egl --codec=h264 --crf=18 --pixel-format=yuv420p`
   (set `REMOTION_TMP` to a big disk first), then mux by stream index per
   `../shared/FFMPEG.md`:
   `-map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -movflags +faststart`
   into `work/<name>/final.mp4`.
9. **QA gate** —
   `.venv/bin/python .opencode/skills/choice-cut/scripts/qa.py work/<name>/final.mp4 --words extra/<name>/voice/words.json --manifest extra/<name>/shotManifest.json [--comp <Comp>] [--determinism] [--stills-dir work/<name>/qa]`
   runs on the muxed final and evaluates the 14 check groups in
   `references/QA.md`.
10. **Deliver** — copy `final.mp4` to `videos/<readable-name>.mp4` and index
    it in `docs/VIDEOS.md` (`../shared/QA.md`, Delivery shelf).

## Repo conventions

- `work/<name>/` — `script.json`, stills, QA reports, `video.mp4`, technical
  `final.mp4`.
- `extra/<name>/voice/` — `voice.wav`, `words.json`; `extra/<name>/` —
  `shotManifest.json`; `extra/<name>/audio/` — `mix.wav` and the SFX stems.
- `src/videos/<name>/` — the adapted source, one folder per short.
- `videos/` — human-facing delivery shelf; QA-passed renders only.
- `work/remotion-tmp` — `REMOTION_TMP` target.

## Gotchas

- **Draw in `useLayoutEffect`, keyed on the frame.** `useEffect` paints one
  frame late and stills show the previous frame. Rules:
  `references/DETERMINISTIC_CANVAS.md`.
- **No `Math.random`, `Date.now`, `requestAnimationFrame`.** Frames render in
  parallel processes; any wall-clock or random source breaks the hash QA.
  Jitter comes from `mulberry32(hash(decisionId))`.
- **Fonts must gate the render.** `delayRender()` + `document.fonts.load()`
  then `continueRender()`, and `continueRender()` must still fire on failure
  or the render hangs. A fallback font silently breaks every caption width.
- **Module-level offscreen canvases, initialized lazily.** Static art
  (halftone tile, door plate) is built once; building it at module scope can
  run before a DOM exists.
- **`devicePixelRatio` is forbidden.** The canvas is authored 1080x1920 at dpr
  1; reading dpr makes parallel frames differ.
- **The 0.60 s silence is authored in `voice.wav`, never inserted at mix
  time.** Everything downstream is timed from `words.json`, so the gap has to
  exist in the source audio; no music bed under phase C and no noise gate.
- **Caption chunks are cut at authoring time.** A render-time split produces
  one-frame flashes and breaks the 14-char rule.
- **Tally increments once, at the start of E.** D and E both touching the
  counter is the classic double-increment bug.
- **No statistics on screen.** No percentages, no "X% chose", no crowd counts
  — see `references/STORY.md`.
- **`--gl=angle-egl` on every still and render**, and `REMOTION_TMP` before
  the first bundle: each bundle copies `extra/static/` and never deletes it.
- **Mux by stream index.** Remotion ships a silent audio track; `-shortest`
  is not a mux strategy.

## Shared references (read on demand, by path — never inline)

- `../shared/VOICE.md` — voice artifacts and the base `words.json` contract.
- `../shared/QA.md` — frame-level QA, loudness, safe area, delivery shelf.
- `../shared/FFMPEG.md` — T480 render/mux recipes, temp-disk rules.
- `../shared/STYLE_MANIFEST.md` — registry entry (`status: primary`,
  `renderer: canvas2d in Remotion`).
