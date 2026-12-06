# Shot fixes — cursor hold + endcard motion

- **Decision.ts hold gate:** `inC = f >= C.f0 && f < C.f1`; `rampIn = clamp((C.f0 - f)/3, 0, 1)`; `rampOut = clamp((f - (C.f1 - 1))/3, 0, 1)`; `hold = inC ? 0 : max(rampIn, rampOut)`. Jitter dx/dy is multiplied by `hold`; the authored drift/commit target is untouched, so the centre is exactly frozen across C (0 px drift, ≤ 2 px) with 3-frame ramps on each side (no pop).
- **Endcard underline:** accent bar 8·scale tall, 0.24·w wide, x = −0.2·w + 1.4·w·progress, i.e. −0.2w → 1.2w once over the endcard beat; it moves ~3.7 px/frame at 1080 wide, so every 5-frame step differs.
- **Endcard tally count-up:** `min(tally, 1 + floor(local/40 · tally))` over local frames 0–40, capped so it lands exactly on the real tally; digit glyph changes are large-area frame diffs.
- **Endcard CTA drift:** y += `sin(progress·2π) · 0.015 · size · scale` (1.5 % of the 64–80 px CTA size, ≈ 1.2 px), a slow breathing motion for the whole beat.
- All motion is frame-seeded (no `Math.random`, no `Date.now`); underline y = top+604·scale = 1084–1092 and CTA block ≤ ~1060, inside y 220..1500 and clear of the caption band y 1180..1420.
