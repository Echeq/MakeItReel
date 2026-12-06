# /stickman2D3D — the 3D stickman engine

Flat 2D stickman characters inside a real three.js world, rendered deterministically into a narrated 9:16 short.

> **Status: production-ready.** This is the only pack supported today: full pipeline, executable gate, and a
> delivered short. Treat every other pack as in development.

## What it renders

Hand-drawn-looking stickman figures — two dots, a round head, a thick torso outline — are drawn as 2D billboards
and placed inside a fully 3D scene built with three.js: a stone road, a colonnade, an arch, walls, real camera moves
and thin-lens depth of field. Output is 1080x1920 at 30 fps with offline narration, karaoke captions timed from real
word boundaries, and a mixed soundtrack. The look is one flat ink figure lit by a cinematic 3D world.

## Example shots

All four are stills from the delivered `rome` short, rendered at 540x960 for this page.

![The Roman via — slabs, colonnade, arch and wall](../images/stickman-2d3d/road.jpg)

*The Roman via: basalt slabs run between the colonnade and the far wall.*

![The legionary — helmet, cloak and scutum](../images/stickman-2d3d/legionary.jpg)

*The legionary: crested helmet, cloak and the red scutum on the road.*

![The court — emperor and courtier on opposite sides](../images/stickman-2d3d/court.jpg)

*The court: emperor and courtier stand on opposite sides of the split.*

![The modern walker — closing shot](../images/stickman-2d3d/walker.jpg)

*The modern walker: the closing shot, still on the same stones.*

## How it works

- **Manual composer.** `Bridge.tsx` builds `RenderPass → InkPass → lens blur (pre + main DOF) → bloom + neutral
  tone mapping + colour grade` with `postprocessing`'s `EffectComposer` directly. It avoids
  `@react-three/postprocessing`: its `<EffectComposer>` drops custom `<primitive>` passes and writes a blank frame.
- **Billboards.** `cast.ts` paints each character on a 2D canvas and maps it to a camera-facing plane;
  `cardshade.ts` adds a warm inner rim and the world's shadow so the flat body sits in the light.
- **Procedural world.** `world.ts` builds the road, colonnade, arch and walls from geometry at runtime, plus
  recoloured Kenney props; there are no scene files to load.
- **Karaoke captions.** `captions.tsx` reads `words.json` from the voice step and pops each word on its
  sample-accurate start, white bold inside a black outline, low in frame.
- **Mux by stream index.** Remotion always ships a silent track, so the mix replaces it explicitly:
  `-map 0:v:0 -map 1:a:0` with `-c:v copy`. Never `-shortest`.

## Pipeline

1. **Script + entity ledger** in `work/<name>/` — original story, shot list, narration lines.
2. **Voice** — `.opencode/skills/stickman-2d3d/scripts/voice_tts.py` writes `extra/<name>/voice/voice.wav`
   (48 kHz mono) and `words.json`.
3. **Templates** — copy `.opencode/skills/stickman-2d3d/templates/` into `src/videos/<name>/`; the delivered
   short is `src/videos/rome/`.
4. **Look check** — render stills against the pack's `references/STYLE_BIBLE.md` before any video.
5. **Audio** — SFX and mix into `extra/<name>/audio/mix.wav`.
6. **Render** — Remotion, h264 `yuv420p`, `--gl=angle-egl`.
7. **Gate** — `.opencode/skills/stickman-2d3d/scripts/short_qa.py` on the muxed `final.mp4`, then deliver.

## The gate

`short_qa.py` checks, in one run:

- **Specs** — 1080x1920, 30 fps, frame count, duration, audio codec/rate/channels.
- **Loudness** — -14 LUFS ±0.5 integrated, true peak ≤ -1.5 dBTP, no unexpected silence.
- **Frames** — no black frames, no unplanned white frames, no frozen span of 12 frames or more.
- **Pops** — no unplanned frame-difference spike above 3× the local median; designed cuts, kicks and flashes are
  declared in `shots.json` and masked.
- **Shot sanity** — per-shot luma/saturation extremes plus 2 s contact sheets for the visual pass.

A failing render stays in `work/<name>/` next to the QA report that says why. It never reaches `videos/`.

## Delivered example

`videos/rome.mp4` — 40.9 s, 12 shots, 1228 frames, gate PASS. Published links are in [../DEMOS.md](../DEMOS.md).

## Limits

- **Render cost.** On the T480 this short took ~200 s for 1228 frames (~0.17 s/frame); longer scripts scale with
  frame count, so budget the time.
- **Leg silhouette.** Thin stick legs are the fragile part at the 270x480 silhouette test: against dark stone they
  can merge into one line, so frame the walker against grass or sky, or thicken the leg stroke.
- **Support surface.** Only this pack is supported today; the canvas-2D packs are in development and can change.

## Run it

```bash
COMP_ID=Rome node src/tools/bridge-stills.mjs work/rome/still_ 1160 0.5
npx remotion render src/index.ts Rome work/rome/video.mp4 --gl=angle-egl --codec=h264 --crf=18 --pixel-format=yuv420p --audio-codec=aac
ffmpeg -v error -y -i work/rome/video.mp4 -i extra/rome/audio/mix.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -movflags +faststart work/rome/final.mp4
```
