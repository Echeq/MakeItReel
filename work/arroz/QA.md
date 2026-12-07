# arroz — QA

`¿Qué pasaría si dejamos de comer arroz?` — 11 shots, Spanish narration, delivered through the stick-figure engine as `videos/arroz.mp4`.

- Source: `work/arroz/arroz.mp4`, 54,222,236 B (51.71 MiB); `cp` to `videos/arroz.mp4` then `cmp` — identical.
- sha256: `3c96f630d92c9b81c66f4c734b919506373f7fb17ea619373030d12eaec61880` for both files.

## Pipeline
`work/arroz/build.sh` is an align-free copy of the stick-figure engine's `make.sh` with TTS and `align.py` removed.
Voice and timings are inputs, never outputs: it refuses to start without `audio/vo.wav` and `audio/words_new.json`.
It mixes music and SFX, renders with four parallel Playwright workers, concatenates with `-c copy`, then performs one compliant re-encode mux with `scale=in_range=full:out_range=limited`, BT.709 tags and a double `loudnorm` pass.

## Voice and timing
Kokoro `create_timed` in `tts_es.py`, Spanish `em_alex` with `lang="es"`, gives **exact word timings with no ASR**; 114 display words, last word ends at 37.565 s.

## Audio
36 cues are anchored to word times: the bowl clack on "¿Y" at 0.038 s, five map dings, methane pops, the arsenic sting at 25.882 s, the AWD slam on "menos" at 31.346 s and the final exhale at 37.183 s.
The music bed is a plucked Dm→Dmaj figure, ducked under the voice.

## Shots
1. Hook — a bowl slams onto the table as the question is asked.
2. "Just carbs" — a shrug dismisses rice as simple starch.
3. The crowd — the world's population under one giant bowl.
4. Asia map — 90 % grown and eaten there, marked by five dings.
5. Plate vs tiny protein — the plate dwarfs what sits beside it.
6. Three calorie bars — rice as the cheapest calorie for billions.
7. Methane night paddy — flooded fields, bubbles rising and popping.
8. Top-down counter — paddies as a major human methane source.
9. Arsenic grain — the grain carries the exposure warning.
10. AWD −48 % — the slam on "menos" lands the mitigation number.
11. Hands + planting — closes on cultivation, not abandonment.

## Spec
| Property | Value | Property | Value |
| --- | --- | --- | --- |
| Resolution | 1080 × 1920 | Pixel format | yuv420p |
| Colour range | tv / limited, bt709 | Frame rate | 30/1 |
| Frames | 1135 | Duration | 37.833 s |
| Loudness | −14.2 LUFS | True peak | −1.9 dBTP |
| Faststart | yes | Mean volume | −16.9 dB |

## Engine defects found and fixed
**D1 — full-range master.** The master carried `yuvj420p`; `setrange=tv` only relabelled the flag while the samples kept their 0..255 span, so the real fix is `scale=in_range=full:out_range=limited` plus BT.709 tags, remapping the samples to 16..235 — D1 from `docs/SKILL-REPLICATION.md`, reproduced in our own pipeline.

**D2 — negative frame index.** `render.js` called `renderFrame(-1)` because shot 1's warped span starts at −0.042 s, so `main.js` indexed `grains[-1]` and `createPattern` threw; fixed with a frame clamp and a safe modulo.

## Known limitation
The framed shots leave an empty table area under the caption band.
