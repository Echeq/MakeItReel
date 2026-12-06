# "The Bridge That Fell for a Song" — original script v2 (2026-11)

Route: `references/NARRATION.md` (8-beat route + sentence-integrity rules S1–S4).
Pace contract: 2.4–2.6 words/s effective, 35–45 s, hook ≤ 6 s.
Facts: Broughton Suspension Bridge, Salford, 12 April 1831; 74 men of the 60th Rifle Corps marching four abreast;
felt the bridge vibrate in time with their steps, found it amusing, some whistled a marching tune and stepped to it;
a badly forged single bolt in a stay-chain snapped; one end fell 16-18 ft into the River Irwell, about 2 ft deep there;
nobody killed, 20 injured; British Army then ordered troops to "break step" on bridges. (Wikipedia, Broughton Suspension Bridge)

## Entity ledger

Written before the script (`references/NARRATION.md` § 0), consumed by the
script, shot plan and QA. In the working script every beat line carries the
ids it names, e.g. `[E1,E2] Seventy-four soldiers knocked down an iron bridge
just by walking across it.`; this example shows the mapping through the
"beats named in" column.

| id | type | visual description | beats named in | continuity needs | contained props | flag |
| --- | --- | --- | --- | --- | --- | --- |
| E1 | PERSON | 74 soldiers in red coats, four abreast, marching | B1, B3, B7, B8 | exists from B1; column walks in through the bridge portal | boots (marching feet) | named |
| E2 | PLACE | iron suspension bridge, stone towers, chain stays over the water | B1, B2, B4, B6, B8 | exists from B1; camera tracks the deck | planks, one stay-chain bolt | named |
| E3 | PLACE | River Irwell, shallow water below the deck | B2, B4, B5 | exists from B2; visible under the bridge from B1 | water | named |
| E4 | ITEM | one iron stay-chain bolt, close-up scale | B4 | exists before B4 as part of E2's chain (never pops) | — | named |
| E5 | ITEM | garden swing, two ropes + plank seat | B6 | enters on screen at the B6 analogy cut (separate set) | — | named |
| E6 | PERSON | kid on the swing, pushed by an adult hand | B6 | enters with E5 at the B6 cut | — | supporting |

## Script (beat-mapped)

### 1. HOOK
Seventy-four soldiers knocked down an iron bridge just by walking across it.

### 2. SETUP
It's 1831, and the brand new bridge over the river is the pride of the whole town.

### 3. ESCALATION / LIST
The men are marching home four across, every boot hitting the planks at the exact same moment.
Halfway over, the bridge starts bouncing under their feet.
A normal person would slow down, but these guys think it's hilarious.
Somebody starts whistling a marching tune, and the whole column stomps along to it, a little harder every step.
The bounce gets bigger, the chains start groaning, and nobody wants to be the one who breaks step.

### 4. SNAP
Then a single bolt snaps, and the whole end of the bridge drops into the river.

### 5. ACTION
Luckily, the river was only two feet deep.

### 6. EXPLANATION
You see, every bridge has a rhythm it naturally likes to sway at.
Ever pushed a kid on a swing? Each push is tiny, but if they all land at just the right moment, the swing goes higher and higher.
Seventy-four men stepping together were pushing that bridge like a swing.

### 7. CONSEQUENCE
Nobody died, but the army made a rule: never cross a bridge in step.

### 8. CALLBACK
So now, the best drilled soldiers in the world cross every bridge like a crowd of tourists.

## Review checklist (NARRATION.md § 6 — before any voice generation)

- [ ] Hook ≤ 6 s and stakes visible.
- [ ] ≤ 5 items, each object + reason in one breath.
- [ ] Exactly one interruption, at the snap, ellipsis-marked.
- [ ] Every caption unit passes S1–S4.
- [ ] Callback prop exists in the world plan.
- [ ] w/s projected 2.4–2.6.
- [ ] **Beat-staging audit** — list every physical event the narration
      implies; for each, name its staged arc (approach/attempt/outcome/
      reaction) and the shot that carries it (see `references/NARRATION.md`
      § 3b). A claim without an arc is a creativity error.
- [ ] Entity ledger complete (items/people/places, named beats, continuity,
      held-by).
- [ ] Every named entity has screen presence at its word.
- [ ] Person entities carry their narrated traits.
