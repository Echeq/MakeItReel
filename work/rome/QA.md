# Rome — QA gate (v2 final)

`work/rome/final_v2.mp4` — 1080x1920, 30 fps, 1228 frames, 40.933 s, h264 yuv420p, AAC 48 kHz stereo, 9,460,879 B. Delivered as `videos/rome.mp4` (byte-identical, sha256 `05045c08…78d5`).
Renderer: stickman-2d3d, three.js camera stage in `src/videos/rome/Bridge.tsx` + `story.ts` (12 shots, 1 line each), Remotion render `npx remotion render … --gl=angle-egl` exit 0 (206.1 s, 0.168 s/frame), mux `-c:v copy` (bitstream MD5 unchanged).
Gate: `.venv/bin/python .opencode/skills/stickman-2d3d/scripts/short_qa.py work/rome/final_v2.mp4 work/rome/qa_v2 work/rome/shots.json` → exit 0.

## Gate summary (`work/rome/qa_v2.log`)
- SPECS 1080x1920 30/1 fps, 1228 frames, 40.933 s; audio aac 48000 Hz 2ch — PASS
- LOUDNESS I -14.0 LUFS | LRA 1.8 LU | Peak -1.6 dBFS — PASS (target -14.0 ±0.5, TP ≤ -1.5)
- SILENCES none — PASS
- FRAMES 1228; black []; unplanned white []; frozen spans ≥12f [] — PASS
- MOTION mean diff 1.58, held frames 185 (15 %) — PASS (static wide plates and holds; no frozen span)
- POPS 17 — all designed: 12 intra-shot CAM_PAIR A→B cuts (f 48, 138, 250, 349, 436, 533, 631, 736, 858, 958, 1059, 1204), the S2 kick decay at 97 (kick f96), the S6 kick decay at 482–484 (kick f481), the flash fade-out at 694 (white flash f690–693)
- PER SHOT luma mean 0.67–0.75, p2 ≥ 0.071, sat 0.21–0.34 — all inside the pack ceilings

## Shots
| # | frames | line |
| --- | --- | --- |
| 1 | 0–95 | This stone road will outlast the empire that built it |
| 2 | 96–201 | A young legionary walks north serving twenty-five years |
| 3 | 202–297 | He plants the standard and the frontier starts here |
| 4 | 298–390 | Behind him a stone wall rises out of bare hills |
| 5 | 391–480 | The road runs through it straight as a thrown spear |
| 6 | 481–584 | The map keeps swelling past the inland sea into Asia |
| 7 | 585–687 | A single edict makes every free person a Roman citizen |
| 8 | 688–808 | Then the empire splits two capitals two courts two futures |
| 9 | 809–906 | In the west the throne passes to a Germanic king |
| 10 | 907–1007 | Follow the road east the walls and the emperors remain |
| 11 | 1008–1108 | His road is still underfoot and the empire is gone |
| 12 | 1109–1227 | Walk it today the stones still carry his bootprints |

## Audio
20 voice-keyed cues (`extra/rome/audio/cues.md`: boots ×11, standard clank, stone settle, parchment, rumble, gong, crowd murmur) + two-chord bed (Dm → Bb at the split); I -14.0 LUFS / TP -1.6 dBTP.

## Known deviations
- The 12 intra-shot CAM_PAIR cuts are hard cuts inside the shots, so the pop detector flags them by design.
- The 7-frame kicks at f96/f481/f688/f1109 read as pops on their first frames (97, 482–484); no other kick trips.
- The 4-frame white flash f690–693 is planned and masked; f694 is its fade-out, not an unplanned white frame.
- v2 changes shot 11's lens (ROAD/ROAD2, road-as-subject) and the walker centring; shots 1–7 are frame-identical to v1 (sheets 01–03 hash-identical), shot 11 and the centred walker land in sheets 04–05.
- Contact sheets: `work/rome/sheet_01.jpg` … `sheet_05.jpg` (1 frame/25, 50 thumbs, 5 sheets).
