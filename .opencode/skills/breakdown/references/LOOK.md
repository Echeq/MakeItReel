# LOOK — the exploded-view studio

One dark room, one object, one column of labels. Nothing else is on screen.

## Frame

| Area | Pixels | What lives there |
|---|---|---|
| app safe top | y 0–220 | nothing |
| header | 110, 290 | `TITLE / SUBTITLE` in mono, letter-spaced |
| object | x 80–660, y 220–1500 | the lit object, exploded along its axis |
| label column | x 690–1000 | number, name, note; leader lines come in from the left |
| below | y 1500–1920 | background only |

## Studio

- Background: a radial gradient, `#2a2d33` at 42 %/48 % → `#16181b` at 55 % →
  `#0a0b0d` at the corners. Never a flat fill, never a visible floor line.
- Lighting: one white key from up-left (−6, 12, 8), a warm rim from behind
  (8, 4, −6), a cool hemisphere fill; `RoomEnvironment` at 0.75 intensity for
  the metal reflections. ACES tone mapping, exposure 1.05.
- The object is the only bright thing: it should read as a product shot, not a
  diagram. No grid, no axes, no arrows other than the leader lines.

## Materials

| Part | Material |
|---|---|
| back glass | `#3b4250`, clearcoat 0.6, roughness 0.42 |
| frame / buttons | `#a9adb3`, metalness 1, roughness 0.3 |
| display | `#050506` bezel + a lock-screen canvas texture (gradient, time, date) |
| cover glass | `#dfe9f5`, transparent 0.15, clearcoat 1, depthWrite off |
| internals | a battery card (canvas texture, `Li-ion` + capacity + accent stripe), a PCB (green with gold traces), metal shields, dark chips, lens rings |
| magnets | a chrome torus + a copper coil on the back panel |

## Type

- Header: JetBrains Mono 500, 26 px, tracking +0.16em, `#7d828a` for the
  subtitle, `#e9e6e1` for the title.
- Label number: JetBrains Mono 500, 24 px, the accent hue.
- Label name: Inter 600, 31 px, `#f3f1ed`.
- Label note: JetBrains Mono 500, 20 px, `#8b9098`.
- Names ≤ 16 characters, notes ≤ 22; no slogans, facts or one dry joke.

## Motion

| Beat | Time | What moves |
|---|---|---|
| settle | 0.00–0.45 s | the object is assembled, the camera starts its orbit |
| explode | 0.45–1.70 s | layers lift in order, top first, 0.07 s apart, ease-in-out cubic |
| label | 1.05–2.30 s | leaders draw out one by one (dot → elbow → column), labels fade up |
| drift | to `duration` | the object turns 10°, the camera eases back 9 units, a slow float |

Leader lines: 2 px, `#c9ccd1` at 0.85, a polyline dot → elbow → column. The dot
is a 6 px accent circle on the part. Labels are numbered in screen order, top to
bottom, not in layer order.

## Forbidden

Flat fills, visible floors, second accent hues, text over the object, labels on
the left, numbers out of screen order, motion blur, grain, glare sprites.
