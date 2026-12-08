# SPEC — one JSON per breakdown

The spec is the whole authoring surface: the engine draws the same object and
changes only the words, the accent and the preset.

## Fields

| field | type | required | rule |
|---|---|---|---|
| `title` | string | yes | header, uppercased; 1–20 characters |
| `subtitle` | string | yes | header after the slash, uppercased; 1–24 characters |
| `labels` | `[name, note][]` | yes | exactly 6, top layer first; `["", ""]` hides one |
| `labels[].name` | string | — | ≤ 16 characters |
| `labels[].note` | string | — | ≤ 22 characters |
| `accent` | `#rrggbb` | yes | one hue: numbers, dots, battery stripe |
| `object` | `phone\|tablet\|watch\|console` | no | default `phone` |
| `time` | string | no | lock-screen time, e.g. `9:41` |
| `date` | string | no | lock-screen date, e.g. `Saturday 1 November` |
| `duration` | number | no | seconds, default 4.2; 6.0 for a readable cut |
| `hold` | number | no | reserved |

Layer order is fixed, top to bottom: cover glass, display, frame, internals
(logic board + battery + cameras), back. The six labels follow that order; the
numbers on screen are assigned by projected height, so they always read 01..06
from the top of the frame.

## Presets

| preset | outline (w × l) | corner | camera | extras |
|---|---|---|---|---|
| `phone` | 3.6 × 7.5 | 0.62 | 46 | camera module, three side buttons |
| `tablet` | 5.0 × 7.0 | 0.45 | 43 | none |
| `watch` | 3.2 × 3.8 | 0.90 | 23 | crown on the right, no buttons |
| `console` | 4.0 × 4.0 | 0.26 | 35 | a console tower: top vent, fan + heatsink, board, PSU, feet |

A preset only changes the outline, the thickness scale and the camera distance;
the layer stack and the labels are the same — except `console`, which swaps the
layer contents for a tower slice (vented top shell, fan shroud, mid frame,
board + heatsink + fan + PSU, bottom chassis).

**Names are generic.** `title` and the labels name a category and its parts, never
a brand: "Console / Top shell", not a manufacturer's name or product line. No
logos, no trade dress, no proprietary part numbers. The pack is deliberately a
generic model so a teardown cannot read as a licensed product replica.

## Examples

Phone (the reference cut):

```json
{
  "title": "Phone", "subtitle": "Exploded view", "object": "phone",
  "labels": [["Cover glass", "toughened · 0.6 mm"], ["OLED display", "6.3 in · 120 Hz"],
             ["Titanium frame", "grade 5 · 7.8 mm"], ["Logic board", "3 nm chip · 8 GB"],
             ["Battery", "3,582 mAh"], ["Back glass", "matte · magnet ring"]],
  "time": "9:41", "date": "Saturday 1 November", "accent": "#F08A5D", "duration": 6.0
}
```

Watch, with a hidden layer:

```json
{
  "title": "Watch", "subtitle": "Inside the case", "object": "watch",
  "labels": [["Sapphire glass", "2.5D · 1.1 mm"], ["OLED display", "1.9 in · LTPO"],
             ["Titanium case", "grade 5 · 45 mm"], ["", ""],
             ["Battery", "542 mAh"], ["Back crystal", "sapphire · sensor hub"]],
  "time": "10:09", "accent": "#5FD0B4", "duration": 6.0
}
```

## Validation

`scripts/qa.py` re-validates the spec on every delivery: 6 entries, name and
note lengths, accent format, duration, and that the label column is on screen.
The build-time check (`build.py` in the source skill) is gone: the spec is read
straight by the composition and the gate is the only authority.
