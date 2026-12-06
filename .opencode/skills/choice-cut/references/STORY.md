# STORY — the decision grammar

The short is a chain of binary predictions. The story is not "which option is
right"; it is "what does the road not taken cost". Every decision must be
worth committing to before the cursor moves.

## Hard rules

| Rule | Requirement | Test |
|---|---|---|
| Binary | Exactly two options, two doors, one cursor. | A third option or an "or neither" frame is a rewrite. |
| Close to 50/50 | Both options defensible; neither is a joke option. | Say the question to someone; if they answer in under a second, the pair is too lopsided. Aim for a 55/45 split, never 90/10. |
| Consequential | Each option carries a **visible cost**: the winner shows its cost in E, the loser is punished. | Cover the outcome word. Can you still see what the choice cost? If not, the resolve is decorative. |
| Resolves <= 2 s | The outcome must be legible within 2 s of the commit. | At the default budget D (0.20 s) + E (1.4 s) = 1.6 s; F only carries narration. |
| No fabricated statistics | No percentages, crowd counts, "most people", "9 out of 10", "everyone picks". | Grep the script for digits, `%`, "most", "everyone". Any hit is a rewrite. |
| Count | 5-7 decisions per short (structure default 6). | Count the `question` lines in `script.json`. |
| Question length | 3-5 spoken words. | `len(question.split())`. |
| Outcome word | <= 14 characters, uppercased on the plate. | `len(outcome)`; it must fit one line at the resolve scale. |
| Bridge | 3-6 spoken words, carries into the next question. | `len(bridge.split())`. |
| Final beat | A callback to an earlier cost, or an honest CTA such as "follow for the next test". Never a fake tap prompt. | The last spoken line and the end card. |

Digits are banned in spoken lines because they are spelled out before
synthesis (`references/AUDIO.md`); a numeral in `script.json` is a QA failure,
not a style choice.

## What the viewer is doing

- A (1.6 s): the question lands and the doors snap in. The viewer forms a
  preference.
- B (1.2 s): the drain ring falls and the cursor drifts. The drift is real but
  reversible; it must not be readable as a commitment yet.
- C (0.60 s): silence. This is the viewer's commitment moment — they have
  already chosen in their head. The cursor only jitters.
- D (0.20 s): the cursor snaps. The viewer is now either with the video or
  against it.
- E (1.4 s): the loser is punished, the winner pays its cost, the outcome word
  slams, the tally ticks.
- F (1.2 s): the bridge reframes the next question.

The tally counts **commits, not correct answers**. Nothing in the frame may
imply a score, a win streak, or a right answer.

## `script.json` beat objects

`script.json` is a `beats` list. A decision is a question beat, an optional
window beat, an outcome beat, and an optional bridge beat, all carrying the
same `winner` (`"left"` or `"right"`):

| Field | Type | Rule |
|---|---|---|
| `id` | string | Stable, e.g. `d02q`; one per beat. |
| `kind` | string | `hook`, `question`, `window`, `outcome`, `bridge`, `scorecard`, or `endcard`. |
| `text` | string | Spoken line: question 3-5 words and ends `?`; window at most 2 words; outcome at most 14 characters; bridge 3-6 words. |
| `winner` | `"left"` \| `"right"` | Required on `question`, `window`, and `outcome` beats; all three must agree. It drives the visual commit, never the audio. |

A decision is `question -> [window] -> outcome -> [bridge]`. The writer
authors both options as door labels and costs, but those are staging notes,
not `script.json` fields: the voice only says the question, the optional
window prompt, the outcome line, and the bridge.

## Worked cycle 1 — `d02-rain`

| Step | Content |
|---|---|
| Question (3 words) | "Umbrella or hood?" |
| Door A | UMBRELLA — cost: one hand out of the pocket, a wet cuff |
| Door B | HOOD — cost: hairline damp, narrowed sightline |
| Cursor commits to | left (UMBRELLA) |
| Loser | B (HOOD) |
| Loser punishment | a water line climbs the HOOD plate, the hoodie sags and drips, the plate desaturates and shakes twice |
| Outcome word (6 chars) | SOAKED |
| Resolve | E 1.4 s, word slams on the first frame of E |
| Tally | 1 -> 2 at E start |
| Bridge (4 words) | "Next one gets worse." |

Both options are survivable, so the commit is a real prediction. The winner
still pays: the umbrella hand is out of frame's pocket for the rest of the
cycle, which is the cost the next bridge can callback to.

## Worked cycle 2 — `d06-bus` (final decision)

| Step | Content |
|---|---|
| Question (3 words) | "Bus or walk?" |
| Door A | BUS — cost: fare and a wait you cannot see |
| Door B | WALK — cost: twenty minutes and a splash at the curb |
| Cursor commits to | right (WALK) |
| Loser | A (BUS) |
| Loser punishment | the BUS doors shut in the plate's face and it pulls away leaving one exhaust puff; the plate goes 0.90 scale and desaturated |
| Outcome word (9 chars) | MISSED IT |
| Resolve | E 1.4 s |
| Tally | 5 -> 6 at E start, the last tick |
| Bridge (5 words) | "Follow for the next test." |

The final bridge is the honest CTA: it promises another test, not a tap.
There is no end-card button, arrow or "comment below".

## Rejection tests (run on every script)

1. **Coin-flip test** — if a reader answers the question instantly, the pair
   is lopsided; replace the obvious option.
2. **Consequence test** — mute the outcome word. If the frame no longer shows
   a cost, restage E.
3. **Statistics test** — grep for digits, `%`, "most", "everyone", "9/10".
   One hit fails the script.
4. **Tap-prompt test** — grep for "tap", "swipe", "vote", "comment", "choose
   below", "link in bio". One hit fails the script: this style is never
   interactive.
5. **Final-beat test** — the last line is either a callback to an earlier cost
   or "follow for the next test". Anything that asks the viewer to act inside
   the video is rewritten.
6. **Timing test** — every question is 3-5 words and every bridge 3-6 words;
   a 7-word line is a pacing failure before it is a QA failure.

## End card (2.2 s)

One line of copy, the final tally, and the handle. Options, in order of
preference:

- A callback: "the umbrella was the cheap one."
- The honest CTA: "follow for the next test."

No fake interface, no arrow, no "swipe up".
