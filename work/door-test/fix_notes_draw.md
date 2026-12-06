# draw.ts fixes (t14a)

1. **Scorecard window** — starts in the bridge after a decision's outcome phase (`E.f1` → next `A.f0`), never inside A..E, never on the endcard. Gate: the card must not sit on d4's resolve (the old 55 % start landed there).
2. **Palette interrupt band** — the inverted ground is painted only from `layout.safe.top` (220) to `layout.safe.bottom` (1500); the base ground is always `PALETTE.ground`. Gate: ink bbox must stay in y 220..1500 on inverted frames (f240 previously spanned y 2..1918).
3. **Captions on every shot** — `if (chunk) drawCaption(...)` replaces the hook/decision/resolve whitelist. Gate: narration must always carry caption ink (f705/f719/f1198/f1212/f1232 had none).

Scorecard formula: `len = round(1.0 * fps)`; gaps `[E.f1, next A.f0 | endStart]` with `f1 > f0`; pick the gap that fits `len` and whose midpoint is closest to `totalFrames * 0.55`; else the widest gap; `cardLen = min(len, room)`, `start = f0 + floor((room - cardLen) / 2)`. No phases → old 55 % placement.

tsc: `npx tsc --noEmit` exits 0. Template and `src/videos/door-test/lib/draw.ts` are byte-identical.
