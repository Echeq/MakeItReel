# QA — checklist for a finished CheapAnimation short

Run the frame-level QA script on the FINAL render (after mux, before delivery):

```bash
.venv/bin/python scripts/short_qa.py work/<name>/video.mp4 work/<name>/qa work/<name>/shots.json
```

`shots.json` (optional) declares planned events so real flashes/crossfades are
not flagged: `[{"id":1,"a":0,"b":130}, ...]` plus optional `{"flash":[130,134],`
`"xfade":[[1131,1137], ...]}`. The script reports SPECS, LOUDNESS (ebur128),
SILENCES, per-frame black/white/frozen spans, unplanned pops, motion stats, and
writes 2-second contact sheets (60 frames each, frame numbers burned in for the
reviewer only).

## Checklist

1. **Specs** — 1080x1920, 30 fps, h264 yuv420p, AAC 48 kHz stereo, +faststart.
2. **Black frames** — no unplanned fully-black frames (mean luma < 0.04);
   intentional dips to black must be listed in shots.json.
3. **White frames** — no unplanned blown-white frames (mean luma > 0.93).
   Known Remotion pitfall: replacing the manual composer with
   `<EffectComposer>` yields a blank frame — check here, not in dev.
4. **Frozen frames** — no unintended frozen spans >= 12 frames (per-frame
   diff < 0.02); planned holds are fine.
5. **Pop frames** — no unplanned frame-diff spikes (> 3x local median + 1.0).
   A pop usually means a dropped/frozen frame or a texture pop-in.
6. **Silences** — no unintended dead air longer than ~0.3 s at -45 dB.
7. **Captions** — word timings match audio spot-checks; captions respect the
   safe area (below); caption units pass the sentence-integrity rules
   (S1-S4), see `../stickman-2d3d/references/NARRATION.md`.
8. **Loudness** — see targets below.
9. **Side-by-side verifier sheets** — build review sheets with sbs_sheet.py:

```bash
.venv/bin/python scripts/sbs_sheet.py work/<name>/sbs.jpg --ours work/<name>/a.jpg work/<name>/b.jpg --ref ref1.jpg ref2.jpg --h 640
```

Row 1 = our frames, row 2 = reference frames, all scaled to the same height.
Use it to compare our shots against a style reference before sign-off.
10. **Occlusion** — run the occlusion policy check (below) on the contact
    sheets and on the pre-render stills.

## Contact sheets (policy)

Every finished short MUST produce dense contact sheets from the FINAL render —
in addition to `short_qa.py` checks — before sign-off. Default sampling is
1 frame every 25 frames (~1.2 s at 30 fps), tiled 10 thumbs per sheet
(2 cols x 5 rows, ~270x480 each). Sparse spot stills (~10 for a whole video)
are NOT enough: occlusion, prop and geometry mistakes hide between them.

```bash
.venv/bin/python src/tools/contact_sheet.py work/<name>/final.mp4 work/<name>
# denser pass for a shot you suspect: --every 12
```

Writes `sheet_01.jpg`, `sheet_02.jpg`, ... plus a summary line. Review every
sheet — dense sampling is what catches intersection/clipping errors.

## Held-prop & pose policy

Applies to every character rendering round and the still-check gate.

- **(a) One arm pose per character per frame — poses REPLACE, never add.** The default hanging arm
  (`templates/toon.ts`, the unconditional back-arm push at the head of the pose chain) must be skipped by any
  pose that owns the WHOLE pair (overhead carry, both-arms grip). One-arm poses (wave, reach, hand-to-face)
  keep the default back arm + one pose arm. Canonical failure: no-elevator `still_480` — the sofa-carry pair
  rendered each character with the carry pair PLUS both idle arms = 4 stick arms.
- **(b) Shared props never intersect character cards.** A prop card used by two characters must be depth-ordered
  IN FRONT of both or BEHIND both, never between; then draw grip dots (ink-dot hands, the `toon.ts` idiom) ON
  TOP of the prop's grip edges at each character's hand position so it reads "held". Canonical failure:
  no-elevator `still_320` — the stretcher card placed between two firefighter cards read as piercing a body.
- **(c) Still-check gate:** any frame with a carry/hold/shared-prop must be verified for (1) limb count — exactly
  one arm pair per character — and (2) prop intersection — the prop must not cross either card. Any frame with
  painted sign text (plaques, plates, boards) must be verified that every line fits INSIDE the sign's frame with
  side margins (measure-then-scale, never hard-coded font sizes; no-elevator CASA MERCÈ plaque overflow).
- **(d) Anatomy & connectivity.** Every still-check verifies LIMB CHAINS connect to the torso (shoulder ->
  elbow -> wrist as one stroke, hip -> knee -> ankle), that every gesture hand is attached to a visible arm
  (fingers drawn from the wrist hand dot, never a floating card), and that props are HELD by a hand (the grip
  point on the hand dot) or resting on a surface — no floating parts anywhere. Canonical failures: dim-sum
  2026-12-04 — the 叩手礼 tap hand rendered as a detached "spider" card, and the teapot poured in mid-air with
  no servant in frame. White anatomical hands (creepy) and ink blobs are also failures.
  **Flows:** liquids/steam/smoke must be NOINK camera-facing painted cards running from the source lip into the
  receiving vessel (thin 3D jets do not render reliably at these scales); a pour with no visible stream is a
  failure. Painted flow cards can also fail silently when the CanvasTexture samples empty — verify a suspected
  flow card with a solid-colour swap before tuning it, and use unlit thin geometry as the reliable fallback.
  Check the staging too: a prop pivoting on its base can level its spout lip with the receiving rim, leaving no
  head of water and therefore nothing to pour (dim-sum `still_345`, 2026-12-04). **Framing:** one gesture hand
  per gesture, and gesture close-ups are chest-up — face visible with margin, hand in the lower third, never a
  cropped head.

## Story-continuity policy

Applies to every narrated-physical short; three continuity rules with their still-check gates.

- **(a) PROPS-CONTINUITY — physical story props never pop in or out.** A prop the narration treats as a physical
  object exists in the world before its beat, or enters on-screen (walk-in through a door/edge already held).
  Graphic ANNOTATION cards (numbers, prices, arrows) MAY pop by design — that distinction is deliberate:
  quake60's big "5" popping at its beat is the allowed pattern; no-elevator's stretcher popping in mid-shot was
  the failure (fixed: the firefighters walk in through the portal already carrying it). Gate: in any shot where
  a physical prop is used, the prop must be present from the shot's first frame or visibly entering.
- **(b) LOCOMOTION — carries and walks progress through space.** A character carrying or walking moves across
  the shot (position lerp along the path + step-bob/planted-step jumps from the walk machinery), never a static
  hold. Canonical fix: no-elevator's sofa pair climbing ~3 steps through S4 with the camera tracking the path
  (SOFA_CLIMB). Gate: any shot with a carry/walk must show position progression between its first and last
  sampled frames.
- **(c) CHARACTER-CONTINUITY — named characters carry their described traits and never vanish within a shot or
  across a stylized transition.** Age/mobility traits must be on the model (no-elevator: the gray-haired father
  on crutches). A character present before a stylized transition (flash/kick inside one shot) must remain
  visible after it; they exit only via normal shot cuts that include them. Gate: for every stylized transition,
  sample frames on BOTH sides and verify every named character is still present.
- **(d) STAGING — when the narration states a physical failure ("no cabe", "no entra"), the video stages the
  ATTEMPT and the COLLISION, never just the aftermath or a static tableau.** The beat arc is approach → blocked
  contact (hard stop + recoil bounce, camera kick) → reaction (shock at the clank) → defeat/resignation.
  Canonical: no-elevator item 1 — the firefighters advance with the stretcher nose-up, it jams at the flight
  ("escalera" clank + recoil), then they lower it, slumped. Gate: the collision frame exists and shows a visible
  contact/recoil (position + prop angle change across 2-3 frames), not just the prop already abandoned.
- **(e) ENTITY VISIBILITY (from the ledger): every entity named by the narration is visible at its word
  frame; person traits on the model.** The entity ledger (`../stickman-2d3d/references/NARRATION.md` § 0)
  lists every item/person/place the narration names, the beats that name it, its continuity and its holder.
  At the `words.json` frame of each named entity's word the entity must be on screen inside the safe area and
  FEATURED (subject-first when it is the line's subject) — never merely somewhere in the scene, never implied
  by a beat card. PERSON rows keep their narrated traits on the model. Gate: at the still-check stage and on
  the final contact sheets, sample every named-entity word frame and verify presence/featured-ness; one named
  entity missing from its word frame fails the short. Canonical failure (dim-sum, 2026-12-04): the line
  "el té se enfría" named a cup of tea that was never on screen — the ledger would have exposed the gap
  before the build. DIAGNOSIS ORDER when a named entity is missing: before touching the staging, diff the
  shot's camera `look` and its DOF `focus` point against the entity's LIVE constant (dim-sum S9 aimed at a
  stale cup position 0.38 m left of `CUP_P`, so at a 26-29 deg lens the cup sat entirely outside the frame —
  the prop was there and unoccluded all along). Then check occlusion by the nearest props, then the shape of
  the beat: a consequence insert needs its contrast state (steamK forced to 0 for a cold cup) and the arrival
  of the glide on the naming word, not merely a camera that eventually gets there.

## Occlusion policy

A character or billboard card must never visibly intersect solid geometry
(furniture, props, walls): no limb, head or card edge clipping through a
table/chair/prop. Held items sit ON or ABOVE surfaces, never sunk into them.

Before any render, the still-check MUST include at least one frame per shot
where the character is near furniture, checked specifically for
card-geometry intersection. Canonical example (quake60 test short): the
stickman walked straight through the table — visible only in the dense
contact sheets, not in the sparse spot stills.

## Subject-first camera (policy)

The camera focuses the SUBJECT of the narration line, not the character by
default. When a line names an object (e.g. "deja los zapatos junto a la
cama"), the shot's push/glide must arrive at the named object as the visual
focus on/just before the subject word — reactions land 0-3 frames before the
word (existing convention) — with the character secondary (edge/soft-focus
acceptable).

Look-check gate: for every shot whose narration names an object, the
still-check must include the frame at the subject word and verify the named
object is the focus. Canonical failure: quake60 S9 — camera on the hero
while "zapatos" was the subject; fixed by re-aiming S9 CAMS to the shoes.

## Loudness targets

- Integrated loudness: **-14 LUFS** (social-platform standard).
- True peak: **-1.5 dBTP**.
- `short_qa.py` prints the ebur128 summary; if it misses, re-run the loudnorm
  pass (see FFMPEG.md) and re-render, do not hand-wave the level.

## Safe area (Instagram)

Instagram overlays cover roughly the **top 220 px** and **bottom 420 px** of a
1920-tall frame. Keep captions, watermarks, subject and any burned-in text
inside a box that clears both zones. Never place critical content under the
UI chrome.

## Deliverable spec

- Resolution: **1080x1920** (vertical 9:16); 1440x2560 for the 2K export path.
- Frame rate: **30 fps**.
- Video: **h264, yuv420p**, CRF 16-18.
- Audio: **AAC 48 kHz** stereo.
- Mux with **+faststart** so the moov atom leads and playback starts instantly
  when uploaded.

## Delivery shelf (canonical)

After QA passes, copy the muxed render to the human-facing delivery shelf with
a readable file name, then add a row to `docs/VIDEOS.md`:

```bash
cp work/<name>/final.mp4 videos/<readable-name>.mp4
```

`videos/` is the delivery step of every short; `work/<name>/` holds the
technical renders (video.mp4, final.mp4, qa, sheets, stills).
