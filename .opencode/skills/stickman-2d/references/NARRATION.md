# NARRATION — story grammar for stickman-2d

Every short is one moving side-scroller interrupted by dialogue beats. The
script is written against an entity ledger, then every line becomes exactly one
beat with one action and one shot.

## 0. Entity ledger (before the script)

Reuse the `stickman-2d3d` convention — read `../../stickman-2d3d/references/NARRATION.md`
§ 0 and file `work/<name>/ENTITIES.md` with the same table (id, type, visual
description, beats named in, continuity needs, contained props, flag). Rule:
an entity the narration names must be visible at its word frame, inside the
safe area. A named-but-absent prop is a ledger bug, not a look call.

## 1. Story shape (30–60 s)

| Part | Beats | Budget | Job |
|---|---|---|---|
| Hook | 1–2 lines, `kind: "hook"` | <= 3.2 s | stakes + motion in the first second |
| Body | 3–5 beats, `kind: "scene"` or `"beat"` | 4–9 s each | one action, one turn |
| Endcard | 1 line, `kind: "endcard"` | 2.5–3.5 s | callback image + closing line |

- **Hook in two lines maximum**, first word <= 0.8 s, and the rig is already
  moving in frame 0 (walk or run), never a static title card.
- **One action per line.** A line that needs two actions is two beats.
- 3–5 body beats; 5–7 beats total is the legal range. Under 5 reads as a
  fragment, over 7 cannot fit 60 s honestly.
- Endcard returns to an image the hook established. No new entity on the last
  frame.

## 2. The `action` field is a label, not the picture

The voice stage still requires an `action` per line (`idle|walk|run|jump|fall|
point|swing`) because the manifest is the timing contract. The shot renderer
does not read it: the staging is `shots.ts`, where the line's shot draws its own
set, camera and pose. Keep the label honest (it documents the intent in the
manifest and the gate reports it) but never expect it to animate anything.

The one rule that still binds: **a line whose only possible staging is "the
figure walks" is a bad line.** Rewrite it so it names something that can be
drawn — a door, a bottle, a gate, a face doing something.

## 3. Line → beat → shot

Each line produces exactly one manifest beat:

- `text` is the spoken line, `words` its per-word spans from `words.json`.
- `kind`: `hook` for the opener, `scene` while the world scrolls, `beat` when
  the scroll stops and the rig acts front-on, `endcard` for the close.
- `shot`: a hint for the staging, recorded in the manifest. In the shot
  renderer `wide|medium|close|insert` maps to how big the figure is and how much
  set is in frame, but the shot file decides. Keep the label truthful.
- `dir` is the facing/scroll direction (`l` or `r`); it may flip only on a cut,
  never mid-beat.
- `bg` picks the B1/B2 prop kit: `street`, `room`, `void`, `rooftop`.
- `subject` names the cast entry the shot must feature at the subject word
  (subject-first, `../../shared/QA.md`).

## 4. Copy rules

- **No dialogue line longer than 8 words.** Longer lines are split across
  consecutive beats, 0.10 s apart; word-to-word that is ~0.22 s in the
  manifest (~0.34 s before the endcard).
- Present tense, active voice, one image per line; concrete nouns.
- **No on-screen statistics**: no percentages, counts, "3x", "90%", charts or
  crowd figures. The frame carries one accent event, not a data graphic.
- No captions that describe the picture ("he runs") while the picture already
  says it — the line must add the turn.
- Language follows the story, not the repo rule; files and artifact names stay
  English.

## 5. Review checklist (before voice generation)

- [ ] Ledger written; every named entity has a row and a beat.
- [ ] Hook <= 2 lines and motion visible at frame 0.
- [ ] 3–5 body beats, each with exactly one action.
- [ ] Every line <= 8 words; no statistics anywhere.
- [ ] `bg` and `shot` chosen per beat; `dir` fixed within a beat.
- [ ] Endcard callbacks the hook image.
