# VIDEOS — delivery index

Index of finished shorts. The human-facing copy lives in `videos/` (readable
file names); the technical sources stay in `src/videos/<name>/` and
`work/<name>/` (QA, sheets, stills, `video.mp4`, `final.mp4`).

Columns: **Video** — short/project id; **Human file** — the copy on the
delivery shelf, exactly as named in `videos/`; **Source project** — the Remotion
composition folder and its `work/` folder; **Script** — the authored script the
render was built from; **Duration** — muxed length in seconds; **Notes** — pack
or engine used, gate result and any look/continuity decisions worth knowing.

Every file in `videos/` has one row and every row has one file: 16 delivered
shorts (`terremoto-60-segundos`, `apartamento-sin-ascensor`, `primer-dim-sum`,
`door-test`, `bottle-pe`, `bottle-pe-min`, `bottle-pe-low`, `bottle-pe-mc`,
`bottle-pe-zach`, `rome`, `arroz`, `billionaire`, `vida-de-un-cantante`,
`hablemos-del-pez-espada`, `breakdown-phone`, `breakdown-console`).

| Video | Human file (`videos/`) | Sources (local) | Script | Duration | Notes |
| --- | --- | --- | --- | --- | --- |
| quake60 | `terremoto-60-segundos.mp4` | `src/videos/quake60/`, `work/quake60/` | `work/quake60/SCRIPT.md` | 40 s | test short; drove the occlusion + subject-first-camera policies |
| no-elevator | `apartamento-sin-ascensor.mp4` | `src/videos/no-elevator/`, `work/no-elevator/` | `work/no-elevator/SCRIPT.md` | 44 s | first architecture-compliant short; fixes: 2-arm pose, shared-prop depth order, sign auto-fit; continuity fixes: stretcher walk-in through the portal + staged ATTEMPT→COLLISION gag at the flight ("escalera" clank + recoil + kick), sofa-carry pair climbs ~3 steps with tracking camera, crutched gray-haired father present on both sides of the snap flash cut |
| dim-sum | `primer-dim-sum.mp4` | `src/videos/dim-sum/`, `work/dim-sum/` | `work/dim-sum/SCRIPT.md` | 44 s | Cantonese yum-cha short: the 叩手礼 two-finger tea tap; real round table + lazy susan + bamboo steamers + trolley; chair-sit pose, staged plant (23.552) with table-silence drop and flash confirm at 26.43 s; warm restaurant preset; limb-chain anatomy, waiter holds the pot, pour stream rebuilt as a NOINK 2D card, gesture close-ups chest-up; 2026-12-04 hand fix v2 (user feedback): gesture hands now follow STICKMAN anatomy — thin ink wrist stroke + ink palm dot + two thin finger strokes with tip dots (叩手礼 tap), same for the waiter palm and chopstick grip; the detailed white hand pass read as creepy and the thick-rim pass as a black blob, both rejected; wrist stub shortened so the tap hand never crosses the teapot; 2026-12-04 final rebuild: two-tone amber pour stream spout→cup with droplets (pour tilt capped at 19.5° so the spout lip keeps a head of water), one gesture hand per gesture (叩手礼 tap close-up chest-up), and the f120 trio staging fix (all three diners restored in frame with a full face); 2026-12-04 S9 consequence re-frame: "el té se enfría" now cuts to the cooling cup itself — the old look target was a stale cup position 0.38 m off CUP_P, so the named subject was never in frame; the new lens sits above-right of the cup (clear of the teapot), glides in landing on the word at f1091, DOF focused on the cup and steamK forced to 0 for the insert (cold = steam gone) |
| door-test | `door-test.mp4` | `src/videos/door-test/`, `work/door-test/` | `work/door-test/script.md` | 40.3 s | choice-cut style; 6 binary decisions, each with a 0.600 s hesitation hold (byte-identical cursor pairs) and a visible payoff; QA gate 15/15 PASS, static run 0.833 s |
| bottle-pe | `bottle-pe.mp4` | `src/videos/bottle-pe/`, `work/bottle-pe/` | `work/bottle-pe/script.md` | 32.6 s | stickman-2d style in the cartoon chibi look (supersedes the flat-look render); "What if I forgot my bottle in PE class", 13 beats; QA gate 13/13 PASS (`work/bottle-pe/qa_cartoon2.log`); gate model corrections and look-change notes in `work/bottle-pe/QA.md` |
| bottle-pe-min | `bottle-pe-min.mp4` | `src/videos/bottle-pe-min/`, `work/bottle-pe-min/` | `work/bottle-pe/script.md` | 32.6 s | minimalistic-graphics style; same story as bottle-pe rendered through the style system, gate 13/13 |
| bottle-pe-low | `bottle-pe-low.mp4` | `src/videos/bottle-pe-low/`, `work/bottle-pe-low/` | `work/bottle-pe/script.md` | 32.6 s | low-poly style; same bottle-pe story rendered through the style system, gate 13/13 |
| bottle-pe-mc | `bottle-pe-mc.mp4` | `src/videos/bottle-pe-mc/`, `work/bottle-pe-mc/` | `work/bottle-pe/script.md` | 32.6 s | minecraft style; same bottle-pe story rendered through the style system, gate 13/13 |
| bottle-pe-zach | `bottle-pe-zach.mp4` | `src/videos/bottle-pe-zach/`, `work/bottle-pe-zach/` | `work/bottle-pe/script.md` | 32.6 s | zach-d-films style, perspective renderer; same bottle-pe story through the perspective renderer, gate 13/13 |
| rome | `rome.mp4` | `src/videos/rome/`, `work/rome/` | `work/rome/SCRIPT.md` | 40.9 s | stickman-2d3d; The Roman Empire, 12 shots, three.js, gate PASS (`work/rome/qa_v2.log`, notes in `work/rome/QA.md`) |
| arroz | `arroz.mp4` | `work/arroz/` (engine-built) | `work/arroz/SCRIPT.md` | 37.9 s | stick-figure; "¿Qué pasaría si dejamos de comer arroz?" — 11 shots, Spanish narration with exact word timings |
| billionaire | `billionaire.mp4` | `src/videos/billionaire/`, `work/billionaire/` | `work/billionaire/VOICE.txt` | 39.7 s | stickman-2d3d; "Un día de un multimillonario en Estados Unidos" — 12 shots across six procedural sets on one X axis (bedroom, helipad, jet cabin, office, garage, pool terrace), Spanish edge-tts narration (101 words, exact word timings), custom cast plus a drawn dog, gate PASS (`work/billionaire/qa/report.md`, build notes in `work/billionaire/QA.md`) |
| cantante | `vida-de-un-cantante.mp4` | `src/videos/cantante/`, `work/cantante/` | `work/cantante/script.json` | 31.0 s | stickman-2d (shot renderer); "La vida de un cantante" — 13 shots, one set per line, Spanish Kokoro narration (`em_alex`, 84 words, exact word timings), whip cuts and 1–2 word captions; gate PASS, 11 checks + 2 documented skips for the full-bleed frame (`work/cantante/qa/GATE.log`, notes in `work/cantante/QA.md`) |
| pez-espada | `hablemos-del-pez-espada.mp4` | `src/videos/pez-espada/`, `work/pez-espada/` | `work/pez-espada/script.json` | 32.4 s | stickman-2d (shot renderer); "Hablemos del pez espada" — 13 shots, one sea/market/kitchen set per line, Spanish Kokoro narration (`em_alex`, 88 words, exact word timings), a hand-drawn swordfish and a word-keyed sea mix; gate PASS, 11 checks + 2 documented full-bleed skips (`work/pez-espada/qa/GATE.log`, notes in `work/pez-espada/QA.md`) |
| breakdown-phone | `breakdown-phone.mp4` | `src/videos/breakdown-phone/`, `work/breakdown-phone/` | `src/videos/breakdown-phone/spec.json` | 6.0 s | breakdown; 3D exploded view of a phone — five layers, six mono labels with leader lines, three.js in Remotion, deterministic `render(t)`; gate 8/8 PASS (`work/breakdown-phone/qa/`, notes in `work/breakdown-phone/QA.md`) |
| breakdown-console | `breakdown-console.mp4` | `src/videos/breakdown-console/`, `work/breakdown-console/` | `src/videos/breakdown-console/spec.json` | 6.0 s | breakdown; 3D exploded view of a **generic** console tower — vented top shell, fan, heatsink, mainboard, power supply, chassis, six labels; gate 8/8 PASS (`work/breakdown-console/qa/`, notes in `work/breakdown-console/QA.md`) |

`work/<name>/` paths are local-only and not in the repository (see `work/README.md`).

## How to add an entry

After QA passes (`../skills` QA gate — see `.opencode/skills/shared/QA.md`),
copy the muxed render to the delivery shelf with a readable name:

```bash
cp work/<name>/final.mp4 videos/<readable-name>.mp4
```

then add one row to the table above (video name, human file, source project
paths, script file, duration, notes).
