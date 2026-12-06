# NARRATION — the canonical narration route for stickman-2d3d

Every stickman-2d3d short follows this route. Fix the architecture here, not
per video. Script example mapped to the beats: `../SCRIPT_example.md`.

## 0. Entity ledger (before the script)

The script is written AGAINST an entity ledger, never the other way round.
Before any script line or voice take, extract from the topic/story concept
every thing the narration can name, and write `work/<name>/ENTITIES.md` with
this table:

| id | type | visual description | beats named in | continuity needs | contained props | flag |
| --- | --- | --- | --- | --- | --- | --- |
| E1 | ITEM / PERSON / PLACE / PROP | what the camera must actually show (silhouette, colour, scale, the glance-readable detail) | B1, B3 | exists before its beat / enters on screen (how: walk-in, held) / held by E2 | things it carries or contains (cup of tea, stretcher) | named / supporting |

- **type** — `ITEM` (teacup, bolt), `PERSON` (waiter, father), `PLACE`
  (stairwell, river), `PROP` (table, door).
- **beats named in** — every beat/line id that speaks the entity's name.
- **continuity needs** — the stage on which it first appears and how it gets
  there; a held entity names its holder (`held by E2`).
- **contained props** — the things inside/on the entity that the narration
  also names (a cup of tea in a tea set; a stretcher under two people).
- **PERSON rows carry the narrated traits** — age, mobility, uniform, mood —
  as model specs, not notes: "gray-haired father on crutches" is a build
  requirement, gated by `../shared/QA.md` § Story-continuity policy (c).

Hard rules:

- **Every beat line tags the entity ids it names** (`[E2] El té se enfría.`).
  A line with no tag is either entity-free by design or a ledger gap.
- **An entity named by the narration MUST be visible on screen at its word** —
  on screen, inside the safe area, at that word's frame in `words.json`. Not
  "in the scene", not "implied". This subsumes and extends E1 (§3b): event
  staging is only valid if the things the event names exist on screen.
- **Entities the narration never names but the staging needs** (the waiter
  pouring, the second firefighter) get a row with the `supporting` flag. They
  are staged too, just not tied to a word.

Canonical failure (dim-sum, 2026-12-04): the narration line "el té se enfría"
named a cup of tea — and no teacup existed anywhere on screen. The ledger
would have listed the ITEM (cup of tea, kept on the table, present before its
beat) and the shot plan would have had something to check it against.

### 0a. Shot-plan mapping (per shot)

The shot plan consumes the ledger; it is not written from the script alone.

- Every shot lists the **entity ids present** in it, and for each named entity
  the **word frame** from `words.json` that names it.
- The **named-entity-at-its-word check** is explicit per shot: at that frame
  the entity is visible and FEATURED — subject-first when the line's subject
  is the entity (`../shared/QA.md` § Subject-first camera).
- **Still-check gate**: render each named-entity word frame and verify the
  entity is visible/featured. A missing entity is a ledger or staging bug,
  never a look-check taste call.

## 1. Pace contract

- Spanish effective rate: **2.4–2.6 words/s** (hard bounds 2.2–2.8).
- Sentence pauses: **0.6–0.9 s**.
- Total duration: **35–45 s** per short; the hook lands **≤ 6 s**.
- Measure w/s from `words.json` after EVERY take. Outside 2.2–2.8 → retake at
  an adjusted `--rate`. Never ship outside the contract.

## 2. The 8-beat route

Every short follows this order:

1. **HOOK** — the shocking stakes in one sentence (timer / deadline /
   absurd fact). Land it in ≤ 6 s.
2. **SETUP** — one line: why now.
3. **ESCALATION / LIST** — the actionable core. ≤ 5 items; each item =
   numbered cue + object + short reason **in one breath** (one caption
   unit). Each item gets a visual device (big card / number /
   mini-vignette) per `STYLE_BIBLE.md`.
4. **SNAP** — the turn. May interrupt the flow (see §3, S2).
5. **ACTION** — short imperative ("¡Vete ahora!").
6. **EXPLANATION** — one idea, everyday analogy, never lecturing.
7. **CONSEQUENCE** — the rule it creates, aphoristic ("las cosas se
   reponen, la vida no").
8. **CALLBACK** — loop to a physical prop / setup from beat 3; the camera
   focuses the callback prop (subject-first policy, `../shared/QA.md`).

## 3. Sentence-integrity rules (caption level)

- **S1** — No caption unit is a lone function word. Every unit is a
  complete thought OR an explicitly marked interruption ("tú…", with
  ellipsis). Evidence (quake60): a sentence ending on "tú…" rendered a
  one-word karaoke caption that read as a caption bug.
- **S2** — The interruption device is allowed **once per short**, only at
  the SNAP, and must be visually confirmed within **≤ 1.5 s** (cut /
  flash / kick). The interrupted word's caption carries the ellipsis.
- **S3** — Items never orphan their object: object + reason in the same
  breath.
- **S4** — One caption unit = one spoken phrase; captions never span two
  thoughts.

## 3b. Event-staging rules (visual completeness)

Narration can claim physical events; the visual must dramatize the FULL event
arc, not stage only the aftermath. For EVERY narrated physical claim, the shot
plan stages the arc: **APPROACH** (setup/entry on screen) → **ATTEMPT** (the
action toward the obstacle/goal) → **COLLISION/OUTCOME** (contact with visible
recoil or failure beat) → **REACTION** (faces/posture sell it).

- **E1** — Every physical claim in the script maps to ≥ 1 staged arc; list
  them in the shot plan.
- **E2** — The OUTCOME frame must exist: a still-checkable frame where the
  contact/failure is visible.
- **E3** — Graphic devices (price cards, numbers) may summarize, but physical
  events may not be replaced by a card.
- **E4** — Arcs key to the narration words: attempt on the claim word,
  outcome on or just after it.

Canonical failure (no-elevator): narration says "la camilla no cabe en la
escalera", but v1 staged only firefighters holding a tilted stretcher —
aftermath, no event. The fix round added approach → lift attempt → collision +
recoil → defeat.

## 4. Timing coupling

- Reactions/cuts land **0–3 frames before** their word.
- Shot cuts sit on the **last word** of a thought.
- Captions: karaoke word-pop from `words.json` — contract in
  `../shared/VOICE.md`.
- Captions live inside the safe area (top 220 px / bottom 420 px of 1920
  excluded), `../shared/QA.md` § Safe area.

## 5. Voice-take protocol

- `edge-tts` via `scripts/voice_tts.py`; default voice
  `es-ES-AlvaroNeural` (one steady narrator).
- Generate take → measure w/s + duration from `words.json` → retake **once**
  if outside the pace contract.
- Keep both takes on disk (`voice/`, `voice2/`); the chosen take's
  `words.json` is the single timing source for shots, captions, SFX and
  mix.

## 6. Script review checklist

Apply before ANY voice generation:

- [ ] Hook ≤ 6 s and stakes visible.
- [ ] ≤ 5 items, each object + reason in one breath.
- [ ] Exactly one interruption, at the snap, ellipsis-marked.
- [ ] Every caption unit passes S1–S4.
- [ ] Callback prop exists in the world plan.
- [ ] w/s projected 2.4–2.6.
