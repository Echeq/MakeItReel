# bottle-pe — script

**Premise engine:** a world where one object is missing, played as one continuous
day. **Fix against the flat version:** every line is a staged action, every turn
is caused by the line before it, and the last two lines pay the hook.

Name: `bottle-pe` — 30 fps — cast: `you` (`#F4F1EA`) — 13 beats.

## Narration, line by line

1. One bottle stays behind.
2. The hall door locks.
3. The last bell rings, and the mouth dries.
4. The queue at the fountain does not move.
5. The tap coughs dust, then stops.
6. The machine eats the coin and stays shut.
7. The bus pulls away with both doors shut.
8. Night comes down and every shop is shut.
9. The gate is chained. The wall is not.
10. Under one dim light, the bottle still waits.
11. Warm water, and it tastes of old plastic.
12. The name on the label is not his.
13. Wrong bottle. Same bench. Same thirst.

## Beat table

| id | kind | shot | action | dir | bg | words | est. s |
|---|---|---|---|---|---|---|---|
| b0 | hook | wide | walk | r | room | 4 | 1.43 |
| b1 | hook | wide | run | r | room | 4 | 1.43 |
| b2 | scene | wide | run | r | street | 8 | 2.86 |
| b3 | beat | wide | point | r | street | 8 | 2.86 |
| b4 | beat | insert | point | r | street | 6 | 2.14 |
| b5 | beat | medium | swing | r | street | 8 | 2.86 |
| b6 | beat | wide | run | r | street | 8 | 2.86 |
| b7 | beat | medium | idle | l | street | 8 | 2.86 |
| b8 | beat | wide | jump | l | street | 8 | 2.86 |
| b9 | beat | insert | point | l | room | 8 | 2.86 |
| b10 | beat | close | idle | l | room | 8 | 2.86 |
| b11 | beat | insert | point | l | room | 8 | 2.86 |
| b12 | endcard | wide | idle | l | room | 6 | 2.14 |

Kinds: 2 hook, 1 scene, 9 beat, 1 endcard (last). One action per line, one `dir`
per beat; the only facing flip is b6 → b7, on a cut, and it is the story turn
(he stops and goes back). `b3`'s queue is drawn as B1 haze silhouettes, not as
cast rigs, so the one-figure rule holds. `b4`, `b9`, `b11` are `insert`s: the
bottle (or the tap, or the label) owns the frame, rig at the edge pointing.

## Escalation logic

- **The forgetting is staged as a closing room, not as a statement.** b0 walks
  out past the bench; b1 locks the door behind him, so the bottle is not
  "forgotten" in narration, it becomes unreachable on screen.
- **Thirst turns the object into a need, and each substitute fails because the
  previous one failed.** b2 dries the mouth, b3 puts a queue in front of the
  fountain, b4 shows that tap is dead too, b5 burns his last coin on a machine
  that eats it. He is pushed down the street by his own failed attempts.
- **The street closes every option, which forces the break-in.** b6 leaves him
  on the kerb behind a departing bus, b7 shuts every shop at nightfall, b8
  answers that with a chained gate and a climbable wall — the jump is the only
  route left, and it is caused by b7, not by mood.
- **The cost is paid at the object.** b9 finds it on the bench, b10 drinks, b11
  reads the label. The three lines are one action each, in the order a thirsty
  person would do them; the last one cracks the whole day open.

## Payoff

The hook promises one thing: *one bottle stays behind* — an object waiting is a
small debt, and the viewer expects it to be settled when he comes back. Two last
lines settle it and then refuse the comfort:

- **b11 — the reveal.** The bottle that waited was never his. The insert on the
  label is the same object the hook left on the bench, so the callback is
  literal, not thematic: the thing that stayed behind is wrong.
- **b12 — the endcard.** *Wrong bottle. Same bench. Same thirst.* The hook's
  "stays behind" is answered with "same bench", and the thirst that opened the
  day is still open at the end. The closing image is the hook image (bench,
  bottle, dim room) with no new entity on the last frame.

So the premise is not "what if you had no bottle" as a list of gags. It is one
day of physical substitution — queue, tap, machine, bus, shop, gate — where every
door closes because the last one did, and the door that finally opens gives him
somebody else's warm water.
