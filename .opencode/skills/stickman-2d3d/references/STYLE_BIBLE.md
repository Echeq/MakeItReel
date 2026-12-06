# STYLE_BIBLE — stickman-2d3d

The look contract for "flat 2D stickman characters in a cinematic 3D world" with
karaoke captions. Format: 1080x1920 (9:16), 30 fps, short narrated stories with
punchy pacing.

Studied from published videos of a reference YouTube channel (style only). The
IP rule is absolute: never copy that channel's scripts, characters, names or
content in any video or document. Original stories only.

Rendering contracts live in the templates: `templates/toon.ts` (drawing),
`templates/cast.ts` (billboards), `templates/story.ts` (shots + camera),
`templates/lights.ts` (light presets), `templates/ink.ts` / `grade.ts` /
`lensblur.ts` (post chain). This bible defines the *targets*; the templates are
the implementation.

---

## Characters

Flat 2D cartoon figures composited INTO the fully 3D environment (camera-facing
billboards on the NOINK layer, `templates/cast.ts`).

- **Head**: big round WHITE head, proportionally LARGER than the source
  templates' bean heads — roughly **1/3 of total figure height including head**.
  Circle, not superellipse; pure white fill with the standard ink outline.
- **Face**: expressive drawn cartoon face inside the head — eyebrows (angle
  carries emotion), eye whites with dark pupils, and a mouth shape library
  (smile, open shout, flat deadpan, grimace, "o" surprise). No catchlights.
- **Limbs**: thin black stick limbs, single strokes. Stroke width relative to
  head width ≈ **0.05–0.07**. Round caps; ink-dot hands.
- **Body**: simple flat-color clothing shapes drawn ON the body — vest, coat,
  jacket, pants, boots — each a filled polygon with the ink outline, lit
  per `cardShade()` (`templates/cardshade.ts`).
- **Props**: hats (bowler, conductor cap, samurai topknot/helmet, striped cap),
  swords, canes, tools. Props are part of the outfit or held as separate cards.
- **Gesture hands** (tap / pour / grip / open-palm cards): stickman anatomy — thin ink
  strokes + ink dots, consistent with the limbs (short wrist, ink palm dot, 2-4 finger
  strokes with tip dots). Never detailed white hands (creepy) and never blobs.
  Contract: `templates/toon.ts` HAND-ANATOMY CONTRACT; gate `../shared/QA.md` §
  Held-prop & pose policy (d).

## Stickman anatomy spec

The cast is a stick figure: every gesture must read as the END of a connected limb chain, never a floating card.

- **Limb chains.** Arm = shoulder -> elbow -> wrist, one continuous stroke (round caps); leg = hip -> knee ->
  ankle, one continuous stroke. No detached segments, no double joints, no parts hovering beside the body.
- **Hands.** The hand is an ink dot at the wrist end (r ≈ 7-8 design px at the 600x1000 canvas, ~5.5 design
  units). A gesture (tap, open palm, grip) draws its fingers FROM that dot, outward, in the same ink.
- **Held props.** A prop's grip point sits exactly on the hand dot (single-source position). A prop never
  floats in an empty frame: a character holds it, or it rests on a surface.
- **Seated geometry.** Hip at seat height, thighs toward the knees, shins down to the floor, torso upright;
  the table hides the lap, never the shoulders.
- **Thickness.** Limbs ≈ 0.055 of the head width; fingers/gesture strokes thinner (≈ 0.02-0.03 head width).
- **Feet.** Ink dots or short strokes at the ankle, same weight as the hand dots.
- **Readability at the close-up.** A gesture must be readable in its close-up: the gesture hand's fingers
  clearly drawn at >= 1.2x the hand-dot width (bent at the mid joint, slightly apart, tip dots), and the
  close-up frames the GESTURE HAND (the fingers occupy ~15-20 % of the frame width) — never a whole-body
  framing where the gesture shrinks to a dot. Other hands rest.
- **One hand, one gesture.** Only ONE hand performs a gesture; the other rests. Gesture close-ups are CHEST-UP:
  the face is visible with margin AND the gesture hand sits in the lower third — never crop the head.
- **Flows are 2D cards.** Liquids (tea pour), steam and smoke are NOINK camera-facing painted cards (the
  steam-card pattern); thin 3D jets do not render reliably at these scales. A stream runs from the spout lip
  into the receiving vessel, tapered and translucent.
- **Check.** Every close-up: does the limb chain connect to the torso? Is the gesture attached to a visible
  arm? Is the prop held? Any floating part is a failure (QA § Held-prop & pose policy (d)).

## Environments

Fully 3D rendered worlds (three.js, `templates/world.ts` + `templates/build.ts`
with recoloured Kenney CC0 props). Environment families for this style:

- Desert canyon railway (track, canyon walls, scrub).
- Train exterior + lit train interior.
- Country road with one big tree; open grass fields.
- Night camp with fires and tent interior (see night preset below).
- Dramatic skies with sun rays and volumetric-ish light shafts.

**Light presets** (`templates/lights.ts` — each preset fills `LightPreset` +
`WorldLook` exactly; the CHAR and POST agents read the field names):

- **day** — az 75 / el 48; blue-sky look, cool fog.
- **golden** — az 6 / el 7; sunset backlight, warm horizon.
- **night** — NEW for this style (do not exist in the source pack; add a
  `"night"` key to `LIGHTS` and `LOOK`): dark blue sky (`top ≈ #0c1430`,
  horizon ≈ #24365e, low fog luminance), warm fire/lantern **practicals**
  (small emissive discs + blobs on the NOINK layer, bloom picks them up via the
  emissive-only threshold), moonlit cool rim (`sideTint` pushed toward blue,
  low `el` key so faces stay readable), crowd/tent lit by orange bounce.

## Camera vocabulary

The grammar is `templates/story.ts`: symmetric smootherstep glides
(`glide()`), reframes bigger than ~half a frame width or 40% zoom are hard
cuts, no hand-held float. Extended vocabulary for this style:

- **Slow push-in** on the narrator's hook: 18–40 f, 0.15–0.35 %/f hold push,
  ~0.6 %/f for ~35 f on punch words.
- **Cuts on big jumps**: place/time/beat changes cut on the key frame; small
  reframes glide.
- **Low-angle sky reveal**: camera below the subject looking UP through a tree
  canopy / rigging to a bright sky; sun disc + rays.
- **Dutch angles**: 4–6° roll over ≥ 18 f on emphasis beats (the templates
  allow 4–8°; keep to the low half for this style).
- **Whip pans**: fast glide with lens-blur smear (raise the pre-blur amount for
  the glide duration only); land as a cut.
- **Tracking follow**: camera walks alongside/behind a walking character,
  look locked on the head, slight bob matching the walk phase.
- **Dramatic reveal**: foreground occluder (tree, doorframe, tent flap) slides
  out of frame while the subject reframes in — glide, not cut.
- **Subject-first camera**: the camera focuses the narration line's named
  object, not the character by default — the push/glide arrives at the named
  object on/just before the subject word (reactions land 0-3 f early),
  character secondary. Look-check gate: the still-check must include the
  frame at the subject word — see `../../shared/QA.md` (Subject-first camera
  policy).

## Captions

Captions are REQUIRED in this style (inverted from the source pack, which
forbade them). Implementation: `templates/captions.tsx` (planned module —
write it in the video's own folder, mirroring the template file layout, until
it is promoted into the pack).

- **Source of truth**: `extra/<name>/voice/words.json`
  (`[{"w": "word", "s": s, "e": e}]`, seconds) from `scripts/voice_tts.py`.
- **Karaoke pop-in**: each word appears at its `s` timestamp, word-by-word —
  a 2–3 frame scale/opacity pop (no fade-in longer than 3 frames), words stay
  on screen through their `e`.
- **Style**: white bold sans, black outline (4–6 px at 1080p), centered
  horizontally, sitting LOW in frame.
- **Safe area** (Instagram): top 220 px and bottom 420 px of the 1920-tall
  frame are excluded. Captions sit INSIDE the safe box — baseline above
  y ≈ 1500, never in the bottom chrome zone. See `../shared/QA.md`.

## Palette / Grade

Saturated, warm-leaning environments; clean readable contrast; near-black ink
lines everywhere.

- Post chain order is fixed (`templates/Bridge.tsx` manual composer):
  **ink → lens pre → lens main (DOF per shot) → [bloom (emissive only) +
  NEUTRAL tone map + grade + grain] in one merged EffectPass, MSAA 4.**
  NEVER use `@react-three/postprocessing`'s `<EffectComposer>`.
- `templates/ink.ts`: world ink `#030303`, 5.1 px near → 3.3 px far
  (6 m → 90 m), widths scale with output height (pxScale = height/1920);
  billboards/effects/sky on the NOINK layer never get world ink outlines.
- `templates/shade.ts`: world two-tone (lit/shade/lift linear multipliers from
  the light preset, lambert + terminator control). `templates/paint.ts`:
  HD Canvas2D painted albedo textures; `templates/cardshade.ts`: card lighting
  for character billboards.
- `templates/grade.ts`: per-light grade presets (day/golden fitted; add a
  `GRADE_NIGHT` when the night light preset lands), display-referred — always
  after tone mapping. Crossfade layers grade with their own shot's light.
- Targets: saturated mid-tones, warm key on faces, cool shadows at day;
  keep `uSat` ≈ 1.05–1.1; never blow the white head above the QA white-frame
  threshold (mean luma 0.93).

---

## QA / verification

Two permanent gates — full text in `../shared/QA.md`:

- **Dense contact sheets** on every finished short: 1 frame / 25 default via
  `src/tools/contact_sheet.py`. Sparse spot stills (~10 per video) are not
  sufficient QA.
- **Occlusion policy**: a character/billboard card never visibly intersects
  solid geometry; held items sit ON or ABOVE surfaces. Before any render,
  the still-check includes at least one frame per shot with the character
  near furniture, checked for card-geometry intersection.

## Adaptation deltas from cartoon-3d-short

The pack's templates are byte-copies of the MIT cartoon-3d-short templates
(see `TEMPLATES-PROVENANCE.md`). This style diverges in four ways:

1. **Heads**: bean superellipse heads → rounder, BIGGER heads (≈ 1/3 of figure
   height), pure white, with the full expressive face set (eyebrows, eye
   whites, pupils, mouth library). Change the head construction in
   `templates/toon.ts` and the expression library, keep the plum
   variable-width outline and walk/blink machinery.
2. **Captions enabled**: the source pack forbids captions; this style REQUIRES
   karaoke captions (spec above). New `templates/captions.tsx` module fed from
   `words.json`.
3. **Night light preset**: new `"night"` entries in `LIGHTS` / `LOOK` and a
   matching `GRADE_NIGHT` (dark blue sky, warm fire/lantern practicals,
   moonlit rim) — see Environments.
4. **Camera moves extended**: low-angle sky reveals, whip pans with motion
   blur, tracking follow and dramatic reveals added on top of the base glide /
   cut / push-in grammar in `templates/story.ts`.

Everything else (manual composer order, angle-egl, NOINK layering, teal Kenney
recolour, sight-line culling, audio chain) carries over unchanged.
