# "The Road That Outlived It" — Rome script v1 (2026-12-06)

**Angle:** the empire is the thing that ends; the road is the thing that stays.
One legionary carries a standard to the edge of the world, the empire grows,
splits, loses its western half — and the paving he walked on is still under
someone's shoes, still carrying the shape of his soles.

**Route:** `references/NARRATION.md` (8-beat route + sentence rules S1–S4).
**Format:** `stickman-2d3d`, 1080x1920 @ 30 fps, 12 beats, one narrator,
present tense, English.
**Runtime:** 116 words → 33.1 s of pure speech at 3.5 w/s, **~39.7 s** with the
12 beat pauses (0.55 s each). Inside the 38–42 s window.
**IP:** original script. No line, character, name or structure borrowed from the
reference channel.

## Script

Every line carries the entity ids it names (`ENTITIES.md`). One line = one
caption unit = one breath.

| # | beat | line | words | entities |
| --- | --- | --- | --- | --- |
| B1 | HOOK | This stone road will outlast the empire that built it. | 10 | E1, E21 |
| B2 | SETUP | A young legionary walks north, serving twenty-five years. | 8 | E1, E2, E3 |
| B3 | ESCALATION 1 | He plants the standard, and the frontier starts here. | 9 | E2, E3, E4 |
| B4 | ESCALATION 2 | Behind him, a stone wall rises out of bare hills. | 10 | E5, E22 |
| B5 | ESCALATION 3 | The road runs through it, straight as a thrown spear. | 10 | E1, E5, E20 |
| B6 | ESCALATION 4 | The map keeps swelling: past the inland sea, into Asia. | 10 | E6, E7 |
| B7 | ESCALATION 5 | A single edict makes every free person a Roman citizen. | 10 | E8, E9, E10 |
| B8 | SNAP | Then the empire splits: two capitals, two courts, two futures. | 10 | E6, E11, E12 |
| B9 | CONSEQUENCE 1 | In the west, the throne passes to a Germanic king. | 10 | E13, E14, E15, E23 |
| B10 | ACTION | Follow the road east; the walls and the emperors remain. | 10 | E1, E16, E17 |
| B11 | CONSEQUENCE 2 | His road is still underfoot, and the empire is gone. | 10 | E1, E2, E21 (absent) |
| B12 | CALLBACK | Walk it today: the stones still carry his bootprints. | 9 | E1, E18, E19 |

Total: **116 words**, 12 lines, every line ≤ 10 words.

### Beat-route mapping

1. HOOK — B1 (lands at 3.4 s, well inside the 6 s rule).
2. SETUP — B2.
3. ESCALATION / LIST — B3–B7, five items, each object + reason in one breath:
   standard/frontier, wall, road, map, edict.
4. SNAP — B8, on the hard cut of the map tearing.
5. ACTION — B10, the short imperative ("Follow the road east").
6. EXPLANATION — folded into B7: the empire's glue is a document, not a border
   (one idea, no lecture, and it is the set-up for the split).
7. CONSEQUENCE — B9 then B11: the west goes, the road stays.
8. CALLBACK — B12, to E1 (the road) and E19 (the worn groove), both present
   since frame 1.

### Pacing arithmetic

| measure | value |
| --- | --- |
| words | 116 |
| pure speech at 3.5 w/s | 33.1 s |
| 12 beat pauses × 0.55 s | 6.6 s |
| estimated total | **39.7 s** (range 38.5–41.0 s at 0.4–0.6 s pauses) |
| effective rate over total | 2.9 w/s |

Note on the rate target: the 10-word line cap and the 10–12 line range bound the
script at 120 words, i.e. 34.3 s of pure speech at 3.5 w/s. The 38–42 s window is
therefore reached only with the beat pauses counted — which is how the style's
pace contract counts duration. Read the lines at 3.5–3.7 w/s (no drag), keep the
pauses at 0.4–0.6 s, and the take lands at ~39 s. If the rendered take comes in
under 37 s, drop `--rate` a step rather than adding words.

### Caption integrity (S1–S4)

- S1 — every line is a complete thought; no line is a function word.
- S2 — the interruption device is **not used**. NARRATION §2 makes it optional
  ("may interrupt"), and this short has no interrupted phrase to stage; the SNAP
  is carried by a hard cut plus the tear. No ellipsis caption appears.
- S3 — every item carries its object and its reason in one breath.
- S4 — one caption unit per spoken phrase; no line spans two thoughts.

## Facts (each claim, one source)

Six claims survive. Everything else the short could have said (road kilometrage,
province counts, army sizes, reign lengths, the eastern empire's end date) was cut
because it cannot be staged or would be a second number read aloud.

| # | claim as spoken | beats | checkable fact | source |
| --- | --- | --- | --- | --- |
| F1 | a stone road outlasts the empire that built it | B1, B5, B11, B12 | Roman main roads were laid on accurately surveyed straight courses, stone-paved and cambered for drainage, and substantial stretches survive and are still in use | Wikipedia, "Roman roads" — https://en.wikipedia.org/wiki/Roman_roads ; Wikipedia, "Appian Way" — https://en.wikipedia.org/wiki/Appian_Way |
| F2 | a legionary serves twenty-five years | B2 | under the Principate a legionary's term was 25 years or more before the veterans' payout (*praemia*) | Wikipedia, "Roman legion", § Pay — https://en.wikipedia.org/wiki/Roman_legion ; A. Goldsworthy, *The Complete Roman Army* (Thames & Hudson, 2003), ch. 3 |
| F3 | the frontier is a ditch/palisade line and a stone wall, with the road running through a gate | B3, B4, B5 | Roman frontiers were marked by ditches, timber palisades and stone walls (Hadrian's Wall begun AD 122), and roads passed through gateways in them | Wikipedia, "Hadrian's Wall" — https://en.wikipedia.org/wiki/Hadrian%27s_Wall ; Wikipedia, "Limes (Roman Empire)" — https://en.wikipedia.org/wiki/Limes_(Roman_Empire) |
| F4 | the map swells past the inland sea into Asia | B6 | the empire reached its greatest territorial extent under Trajan, by his death in AD 117, running from Britain to Mesopotamia | Wikipedia, "Trajan" — https://en.wikipedia.org/wiki/Trajan ; Encyclopaedia Britannica, "Trajan" — https://www.britannica.com/biography/Trajan |
| F5 | one edict makes every free person a Roman citizen | B7 | the *Constitutio Antoniniana* (Edict of Caracalla), AD 212, granted Roman citizenship to all free inhabitants of the empire | Wikipedia, "Constitutio Antoniniana" — https://en.wikipedia.org/wiki/Constitutio_Antoniniana ; Cassius Dio, *Roman History* 78.9 |
| F6 | the empire splits, the west's throne passes to a Germanic king, the eastern walls and emperors remain | B8, B9, B10 | from AD 395 the empire was governed by two separate co-equal courts, west and east; in AD 476 Odoacer deposed Romulus Augustulus and ruled Italy as king; the eastern empire continued with its own emperors | Wikipedia, "Western Roman Empire" — https://en.wikipedia.org/wiki/Western_Roman_Empire ; Wikipedia, "Deposition of Romulus Augustus" — https://en.wikipedia.org/wiki/Deposition_of_Romulus_Augustus ; Encyclopaedia Britannica, "Odoacer" — https://www.britannica.com/biography/Odoacer |

Dropped on purpose (no row, no line): the 80,000 km paved-road figure (would be a
second spoken number and cannot be staged); the 5 million km² extent; legion and
province counts; the AD 1453 end of the eastern empire (a third date the story
does not need).

Only one quantitative figure is spoken: *twenty-five years*. "Two capitals, two
courts, two futures" counts parts of one thing, not data.

## Narration (plain text for TTS)

`VOICE.txt`, one line per beat, no numbering:

```
This stone road will outlast the empire that built it.
A young legionary walks north, serving twenty-five years.
He plants the standard, and the frontier starts here.
Behind him, a stone wall rises out of bare hills.
The road runs through it, straight as a thrown spear.
The map keeps swelling: past the inland sea, into Asia.
A single edict makes every free person a Roman citizen.
Then the empire splits: two capitals, two courts, two futures.
In the west, the throne passes to a Germanic king.
Follow the road east; the walls and the emperors remain.
His road is still underfoot, and the empire is gone.
Walk it today: the stones still carry his bootprints.
```
