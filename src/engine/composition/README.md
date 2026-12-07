# Composition contract

A composition folder is data, not code. It holds exactly:

- `video.config.json` — `{ "pack": "<pack id>", "comp": "<composition id>" }`
- `manifest.json` — the validated timing/shots contract
- `words.json` — the voice word timings

Nothing else is required: the engine (`ShortVideo` + `packs.ts`) resolves the
pack through the static registry and renders its `CanvasStage`. A new pack is
one import and one row in `packs.ts`; a new short is a folder of three JSON
files plus one `Composition` entry in `src/Root.tsx`.

`Root.tsx` passes `pack`, `manifest` and `words` to `ShortVideo` and derives
`durationInFrames` from `manifest.totalFrames`. Validation runs once in the
component's `useMemo`, so a stale manifest fails loudly instead of rendering a
broken frame.
