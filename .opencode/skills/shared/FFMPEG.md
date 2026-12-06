# FFMPEG — T480 render/mux recipes (ThinkPad T480, 4-core, Intel UHD 620, no dGPU)

Headless render and audio finishing recipes that are proven on this machine.
Target: ThinkPad T480 (4-core 8th-gen, Intel UHD 620 iGPU, no discrete GPU).

## WebGL on this machine

Headless WebGL works via Chrome's ANGLE EGL path; software WebGL fails to
create a context. Use `--gl=angle-egl` (or the bridge override below).

```bash
node src/tools/bridge-stills.mjs work/<name>/x_ 100,400 0.5   # uses angle-egl internally
BRIDGE_GL=vulkan node src/tools/bridge-stills.mjs ...  # override if needed
```

For Remotion renders pass the flag directly:

```bash
npx remotion render src/index.ts <Comp> work/<name>/video.mp4 --gl=angle-egl --codec=h264 \
  --crf=18 --pixel-format=yuv420p --audio-codec=aac
```

## Temp-disk management (mandatory before rendering)

Every Remotion bundle copies `extra/static/` (the `remotion.config.ts`
publicDir, ~1.3 GB) and never deletes it. Point
the temp dir at a big writable disk BEFORE rendering or the T480's root
filesystem fills up:

```bash
export REMOTION_TMP=/path/to/big/disk/remotion-tmp
export TEMP="$REMOTION_TMP"
export TMP="$REMOTION_TMP"
```

Old bundles accumulate silently — prune the temp dir after long sessions.

## Muxing: replace Remotion's silent audio track

Remotion writes a silent audio track. When combining the rendered video with
the real voice/music mix, mux explicitly by stream index:

```bash
ffmpeg -v error -y -i work/<n>/video.mp4 -i extra/<n>/audio/mix.wav \
  -map 0:v:0 -map 1:a:0 \
  -c:v copy -c:a aac -b:a 192k \
  -movflags +faststart work/<n>/final.mp4
```

`-map 0:v:0 -map 1:a:0` is the whole point: take video from input 0, audio
from input 1, and drop the silent track that ships inside the render.

## Loudness normalization (two-pass loudnorm)

Target: -14 LUFS integrated, -1.5 dBTP. Pass 1 measures, pass 2 applies:

```bash
# Pass 1: measure
ffmpeg -i work/<n>/final.mp4 -map 1:a:0 -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 \
  | sed -n '/{/,/}/p' > /tmp/loudnorm.json
# Pass 2: apply (fill the *_measured values from pass 1 output)
ffmpeg -v error -y -i work/<n>/final.mp4 -i extra/<n>/audio/mix.wav \
  -map 0:v:0 -map 1:a:0 \
  -af loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=<I>:measured_TP=<TP>:measured_LRA=<LRA>:measured_thresh=<thresh>:offset=<offset>:linear=true \
  -c:v copy -c:a aac -b:a 192k -movflags +faststart work/<n>/final_loud.mp4
```

(Do the two-pass normalization on the audio before mux, or keep video `-c:v
copy` as above; either way verify afterwards with
`ffmpeg -af ebur128=peak=true` or `scripts/short_qa.py`.)

## 2K export scale flag

Remotion's `--scale` multiplies the composition size. The compositions are
1080x1920, so the 2K (1440x2560) export uses:

```bash
npx remotion render src/index.ts <Comp> work/<name>/video_2k.mp4 --gl=angle-egl \
  --codec=h264 --crf=16 --scale 1.3333 --pixel-format=yuv420p --audio-codec=aac
```

`--scale 1.3333` → 1440x2560. Note the same temp-disk and mux rules apply to
this path; 2K renders need even more bundle temp space.

## Python note

Use the repo `.venv/bin/python` for numpy/scipy/pillow scripts (Arch is PEP
668; system `python3` won't have them).
