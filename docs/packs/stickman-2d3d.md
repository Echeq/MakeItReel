# /stickman2D3D — the 3D stickman engine

<p align="center">
  <img src="https://img.shields.io/badge/status-ready-brightgreen" alt="status: ready">
  <img src="https://img.shields.io/badge/gate-13%2F13-brightgreen" alt="gate 13/13">
  <img src="https://img.shields.io/badge/1080x1920-%4030-blue" alt="1080x1920 at 30 fps">
  <img src="https://img.shields.io/badge/engine-three.js-black" alt="engine: three.js">
</p>

<p align="center"><img src="../images/stickman-2d3d/road.jpg" width="72%" alt="The Roman via"></p>

<p align="center"><sub><i>The Roman via — basalt slabs run between the colonnade and the far wall.</i></sub></p>

Flat 2D stickman characters inside a real three.js world, rendered deterministically into a narrated 9:16 short.

## What it renders

Hand-drawn-looking stickman figures — two dots, a round head, a thick torso outline — are drawn as 2D billboards and
placed inside a fully 3D scene: a stone road, a colonnade, an arch, walls, real camera moves and thin-lens depth of
field. Output is 1080x1920 at 30 fps with offline narration, karaoke captions timed from real word boundaries, and a
mixed soundtrack. The look is one flat ink figure lit by a cinematic 3D world.

## Example shots

<table>
<tr>
<td width="50%" align="center"><img src="../images/stickman-2d3d/legionary.jpg" width="100%" alt="The legionary"><br><sub><i>The legionary — crested helmet, cloak and the red scutum on the road.</i></sub></td>
<td width="50%" align="center"><img src="../images/stickman-2d3d/court.jpg" width="100%" alt="The court"><br><sub><i>The court — emperor and courtier stand on opposite sides of the split.</i></sub></td>
</tr>
<tr>
<td width="50%" align="center"><img src="../images/stickman-2d3d/walker.jpg" width="100%" alt="The modern walker"><br><sub><i>The modern walker — the closing shot, still on the same stones.</i></sub></td>
<td width="50%" align="center"><sub><i><b>What the gate checks</b><br>specs · loudness · black and white frames<br>frozen spans · pops · per-shot luma and saturation</i></sub></td>
</tr>
</table>

All four are stills from the delivered `rome` short.

## How it works

- **Billboards.** `cast.ts` paints each character on a 2D canvas and maps it to a camera-facing plane; `cardshade.ts`
  adds a warm inner rim and the world's shadow so the flat body sits in the light.
- **Procedural world.** `world.ts` builds the road, colonnade, arch and walls from geometry at runtime, plus recoloured
  Kenney props; there are no scene files to load.
- **Karaoke captions.** `captions.tsx` reads `words.json` from the voice step and pops each word on its sample-accurate
  start, white bold inside a black outline, low in frame.
- **One pass, one frame.** Every element is a pure function of the frame number: seeded jitter only, no clock and no
  random.

## Trigger

```
/stickman2D3D make a 3D stickman short about a courier crossing a flooded street
```

Use it when the ask sounds like **"stickman short"**, **"2D+3D animation"**, **"in the stickman style"**, or a narrated
9:16 story with stick figures inside a real 3D scene. The pack lives in `.opencode/skills/stickman-2d3d/`; the
delivered short is `src/videos/rome/`.

## The gate

`short_qa.py` checks, in one run:

- **Specs** — 1080x1920, 30 fps, frame count, duration, audio codec/rate/channels.
- **Loudness** — -14 LUFS ±0.5 integrated, true peak ≤ -1.5 dBTP, no unexpected silence.
- **Frames** — no black frames, no unplanned white frames, no frozen span of 12 frames or more.
- **Pops** — no unplanned frame-difference spike above 3× the local median; designed cuts, kicks and flashes are
  declared in `shots.json` and masked.
- **Shot sanity** — per-shot luma/saturation extremes plus 2 s contact sheets for the visual pass.

A failing render stays in `work/<name>/` next to the QA report that says why. It never reaches `videos/`.

## Run it

```bash
COMP_ID=Rome node src/tools/bridge-stills.mjs work/rome/still_ 1160 0.5
npx remotion render src/index.ts Rome work/rome/video.mp4 --gl=angle-egl --codec=h264 --crf=18 --pixel-format=yuv420p --audio-codec=aac
ffmpeg -v error -y -i work/rome/video.mp4 -i extra/rome/audio/mix.wav -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k -movflags +faststart work/rome/final.mp4
```

## Limits

- **Render cost.** On the T480 the 1228-frame short took ~200 s (~0.17 s/frame); longer scripts scale with frame
  count, so budget the time.
- **Leg silhouette.** Thin stick legs are the fragile part at the 270x480 silhouette test: against dark stone they can
  merge into one line, so frame the walker against grass or sky, or thicken the leg stroke.
- **Support surface.** Only this pack is supported today; the canvas-2D packs are in development and can change.

<details>
<summary>Technical notes</summary>

- **Manual composer.** `Bridge.tsx` builds `RenderPass → InkPass → lens blur (pre + main DOF) → bloom + neutral tone
  mapping + colour grade` with `postprocessing`'s `EffectComposer` directly. It avoids `@react-three/postprocessing`:
  its `<EffectComposer>` drops custom `<primitive>` passes and writes a blank frame.
- **NOINK layer.** Props and world geometry opt out of the ink pass with the `NOINK` layer, so only the characters and
  chosen silhouettes get the thick outline.
- **Ink pass.** The ink pass renders at low resolution and composites on top, giving the hand-drawn edge without
  re-rendering the scene.
- **Mux by stream index.** Remotion always ships a silent track, so the mix replaces it explicitly:
  `-map 0:v:0 -map 1:a:0` with `-c:v copy`. Never `-shortest`.
- **`--gl=angle-egl`.** Required on every still and render on this machine; software WebGL fails or drifts.

</details>
