// Billionaire timeline: "El teléfono suena antes del amanecer" — 12 narration lines, 1080x1920 @ 30 fps.
// Voice: extra/billionaire/voice/words.json (101 words, 12 lines, speech 0.100-39.744 s, wav 39.744 s = 1192 f).
// ONE shot per narration line, in order. Boundaries are frames = round(word seconds * 30); shots tile the
// timeline with no gap and no overlap (S1 is pulled back to f0 so the 0.100 s lead-in is not a hole):
//   S1  hook         f    0-  91   0.00-3.03   "The phone rings before sunrise"
//   S2  setup        f   91- 192   3.03-6.40   "His assistant walks in with the suit already pressed"
//   S3  escalation   f  192- 303   6.40-10.10  "The helicopter lifts off the roof for the airport"
//   S4  escalation   f  303- 411  10.10-13.70  "Inside the plane the chef serves him lunch"
//   S5  escalation   f  411- 507  13.70-16.90  "The dog settles into the seat beside him"
//   S6  escalation   f  507- 615  16.90-20.50  "At the office he signs the last page without looking"
//   S7  snap         f  615- 718  20.50-23.93  "The pen runs dry halfway through the signature"
//   S8  escalation   f  718- 830  23.93-27.65  "The car starts by itself, the engine already warm"
//   S9  consequence  f  830- 921  27.65-30.69  "He dives into the pool still dressed"
//   S10 action       f  921-1005  30.69-33.51  "A drone brings the towel to the edge"
//   S11 consequence  f 1005-1105  33.51-36.84  "Back in bed he stares at the same ceiling"
//   S12 callback     f 1105-1192  36.84-39.73  "The dog jumps up and he makes room"
// TOTAL = 1192 = round(last word end 39.744 * 30): the voice fills the timeline exactly, no tail.
// `line` is the English gloss of the Spanish narration the voice actually says (repo language rule: artifacts in
// English, the take stays Spanish).
// Camera grammar (STYLE_BIBLE): symmetric smootherstep glides, cuts on beats, 0.15-0.35 %/f hold pushes,
// dutch on emphasis, kicks decay in 7 f, no hand-held float.
export const FPS = 30;
export const TOTAL = 1192;
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };

// ---------------- shots ----------------
/** light presets come from lights.ts verbatim: "golden" (low warm sun: pre-dawn, the pool at golden hour, the
 *  loop's dawn) and "day" (working daylight) and "blackout" (the night bedroom). No new preset is defined here. */
export type Light = "day" | "golden" | "blackout";
/** one line of narration = one shot; `a`/`b` are the frame span, `kind` is the route slot from BEATS.md */
export type ShotKind = "hook" | "setup" | "escalation" | "snap" | "consequence" | "action" | "callback";
export type ShotDef = { id: number; a: number; b: number; light: Light; kind: ShotKind; line: string };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 91, light: "golden", kind: "hook", line: "The phone rings before sunrise" },
  { id: 2, a: 91, b: 192, light: "day", kind: "setup", line: "His assistant walks in with the suit already pressed" },
  { id: 3, a: 192, b: 303, light: "day", kind: "escalation", line: "The helicopter lifts off the roof for the airport" },
  { id: 4, a: 303, b: 411, light: "day", kind: "escalation", line: "Inside the plane the chef serves him lunch" },
  { id: 5, a: 411, b: 507, light: "day", kind: "escalation", line: "The dog settles into the seat beside him" },
  { id: 6, a: 507, b: 615, light: "day", kind: "escalation", line: "At the office he signs the last page without looking" },
  { id: 7, a: 615, b: 718, light: "day", kind: "snap", line: "The pen runs dry halfway through the signature" },
  { id: 8, a: 718, b: 830, light: "day", kind: "escalation", line: "The car starts by itself, the engine already warm" },
  { id: 9, a: 830, b: 921, light: "golden", kind: "consequence", line: "He dives into the pool still dressed" },
  { id: 10, a: 921, b: 1005, light: "golden", kind: "action", line: "A drone brings the towel to the edge" },
  { id: 11, a: 1005, b: 1105, light: "blackout", kind: "consequence", line: "Back in bed he stares at the same ceiling" },
  { id: 12, a: 1105, b: TOTAL, light: "golden", kind: "callback", line: "The dog jumps up and he makes room" },
];
/** crossfades: none — every beat is a hard cut (this short reads on cuts) */
export const XFADE: Record<number, number> = {};
/** white 4-frame flash 2 f AFTER the "snap" cut (S7 the dry pen starts f615): the cut lands, then the flash hits */
export const FLASH_AT = SHOTS[6].a + 2;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const lightAt = (f: number): Light => shotAt(f).light;
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- story state (world reads this; props/pose helpers below) ----------------
export type WorldState = Record<string, never>;
export const bridgeState = (_id: number, _t: number): WorldState => ({});

// ---------------- camera ----------------
type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });

// ---- framings: one record = lens pose + hold-push rate + the shot's thin-lens focus, so CAMS and DOF can
//  never disagree about a shot. The grammar is inherited from the Rome build (opening framing -> cut framing on
//  the beat, symmetric glide, 0.15-0.35 %/f hold push, thin-lens focus that follows the same pose); the
//  POSITIONS are new: every pair now sits on its set anchor instead of on the Rome table.
//
//  SIX SETS ON ONE X AXIS (world.ts SETS): bedroom 0 · helipad 180 · jet 360 · office 540 · car 720 · pool 900.
//  180 m pitch, one ~90 x 90 m lot each, and every set's geometry is authored around its OWN origin: the bed is
//  on the bedroom origin, the desk on the office origin (z -1), the pool basin on the pool origin, the car on
//  the garage origin. So a framing is "SETS[set] + local offset", never an absolute world number.
//  The anchors are repeated here as numbers rather than imported from world.ts: world.ts already imports this
//  module (FPS, camAt, lightAt, ...), so importing SETS back would close the cycle and read it uninitialised.
//
//  SHOT -> SET: 1,2 bedroom · 3 helipad · 4,5 jet · 6,7 office · 8 car · 9,10 pool · 11,12 bedroom.
//  Local offsets are metres from the anchor: +z is the camera side (the open fourth wall), y is up from the
//  set floor (y 0), and the look target is in the same local frame as the pose.
type Frm = { pos: V3; look: V3; fov: number; roll?: number; rate: number; cInf: number; focus?: V3 };
const SET_X = { bedroom: 0, helipad: 180, jet: 360, office: 540, car: 720, pool: 900 } as const;
/** a point in a set's local frame -> world space: SETS[set].x + x, y, SETS[set].z + z */
const P = (set: keyof typeof SET_X, x: number, y: number, z: number): V3 => [SET_X[set] + x, y, z];

// ---- A. bedroom (x 0): 10.4 x 13 m room, ceiling 3.3, window wall + night skyline at z -7, bed on (0, 0),
//  nightstand + phone at (2.7, -1.9), pressed suit on the rail at (4.15, -5.7). The fourth wall stands at
//  z 5.9, so a bedroom lens has to live inside z 5.8 -- there is no framing outside the room.
/** hook establish: the bed low in frame, the night city behind it, the window band across the top.
 *  NOTE the 6.6 m of the brief would sit 0.6 m BEHIND the camera-side wall (a solid shell box at z 5.8-6.0):
 *  the first probe frame came back as a flat beige wall. The wide therefore sits 0.3 m inside the room, at
 *  z 5.5, which is the same view of the bed and the window from the open side of the fourth wall. */
const BED_WIDE: Frm = { pos: P("bedroom", 0.15, 2.05, 4.4), look: P("bedroom", 0, 1.05, 0.3), fov: 58, rate: 0.0011, cInf: 6, focus: P("bedroom", -0.4, 1.0, -0.3) };
/** medium: same axis, closer, the bed and the nightstand with the glowing phone. */
const BED_MED: Frm = { pos: P("bedroom", 0.1, 1.75, 3.2), look: P("bedroom", -0.1, 1.15, 0.45), fov: 50, rate: 0.0013, cInf: 8, focus: P("bedroom", -0.55, 1.05, -0.2) };
/** the pressed suit on the rail of the right wall: a 3/4 insert from the room floor. */
const BED_SUIT: Frm = { pos: P("bedroom", 2.1, 1.75, 1.0), look: P("bedroom", 3.9, 1.4, -5.4), fov: 32, rate: 0.0011, cInf: 11, focus: P("bedroom", 3.75, 1.35, -4.9) };
/** close on the bed head: the pillows and the headboard (S12's closing framing). */
const BED_CLOSE: Frm = { pos: P("bedroom", 0.05, 1.45, 2.5), look: P("bedroom", 0.05, 1.35, -1.2), fov: 48, rate: 0.0014, cInf: 12, focus: P("bedroom", 0.05, 1.1, -1.2) };
/** S11 blackout: bed height, still, looking up at the ceiling slab and the crack above the bed. A 0 push and
 *  cInf 0 so the shot holds completely (the consequence beat does not move). */
const CEIL_LOW: Frm = { pos: P("bedroom", 0, 1.15, 3.6), look: P("bedroom", 0.4, 2.2, -0.2), fov: 72, rate: 0.0006, cInf: 0 };
/** S11's cut: tighter and tilted up onto the crack itself (the "same ceiling" callback). */
const CEIL_TIGHT: Frm = { pos: P("bedroom", 0.1, 1.2, 2.2), look: P("bedroom", 0.55, 3.05, 0.5), fov: 46, rate: 0.0006, cInf: 0, focus: P("bedroom", 0.5, 3.26, 0.6) };

// ---- B. helipad (x 180): 30 x 30 m rooftop slab, deck top y 0.5, H at the centre, helicopter body (0, 1.7-2.9,
//  -0.2) with its rotor at y 3.55, tail boom running to z +8.25, city blocks 30 m behind at z -30.
/** wide: the whole roof from the open side, the H and the helicopter, city behind. */
const HELI_WIDE: Frm = { pos: P("helipad", 2.6, 2.35, 12.5), look: P("helipad", 0, 1.55, 0.4), fov: 48, rate: 0.0011, cInf: 6, focus: P("helipad", 0, 1.8, 0.4) };
/** cut: a 3/4 from the deck's right side, close on the body and cockpit (the tail boom falls behind the lens). */
const HELI_TIGHT: Frm = { pos: P("helipad", 3.9, 2.45, 8.6), look: P("helipad", 0.2, 1.95, 2.1), fov: 42, rate: 0.0014, cInf: 7, focus: P("helipad", 0.2, 1.95, 2.2) };

// ---- C. jet (x 360): cabin 8 x 18 m, ceiling 2.7, seats at x +/-1.8 z -5.4/-0.4/+4.6, table at z -7.4,
//  the dog's accent cushion on the middle right seat (1.8, 1.15, -0.76).
/** medium from the rear aisle: the two seat columns and the front table. */
const JET_MED: Frm = { pos: P("jet", 0, 1.65, 8.4), look: P("jet", -0.25, 1.2, -0.5), fov: 56, rate: 0.0012, cInf: 8, focus: P("jet", -0.2, 1.2, -0.5) };
/** cut: two rows closer, the aisle and the middle seats. */
const JET_CLOSE: Frm = { pos: P("jet", 0, 1.5, 5.6), look: P("jet", -0.45, 1.15, -0.5), fov: 50, rate: 0.0014, cInf: 9, focus: P("jet", -0.4, 1.15, -0.5) };
/** the seat beside him: a 3/4 on the middle right seat and its cushion (S5's subject). */
const JET_SEAT: Frm = { pos: P("jet", -0.4, 1.6, 3.4), look: P("jet", 1.8, 1.25, -0.8), fov: 36, rate: 0.0013, cInf: 10, focus: P("jet", 1.8, 1.3, -0.8) };

// ---- D. office (x 540): 14 x 14 m room, ceiling 3.3, window wall at z -7, desk top y 1.05-1.17 spanning
//  x +/-2.5 z -2.1..0.1, the four-sheet stack at (-1.0, -0.85), the pen at (0.35, 1.2, -0.32), the chair at
//  (0, 1.5). Like the bedroom, the fourth wall is at z +6.9: the wide sits just inside it.
/** wide: the room across the desk to the day window and the skyline. Same fourth wall as the bedroom, so the
 *  wide sits at z 6.4 (0.4 m inside the shell) rather than on its outer face at z 7. */
const OFF_WIDE: Frm = { pos: P("office", 0.25, 1.8, 5.8), look: P("office", 0, 1.3, -0.5), fov: 48, rate: 0.0011, cInf: 7, focus: P("office", -0.3, 1.2, -0.8) };
/** cut: the desk from the chair side, the document stack and the wall clock in frame. */
const OFF_DESK: Frm = { pos: P("office", 0.1, 1.55, 3.6), look: P("office", 0, 1.2, -0.7), fov: 44, rate: 0.0013, cInf: 9, focus: P("office", -0.3, 1.2, -0.8) };
/** S7 the dry pen: a high 3/4 insert over the page — the sheet under the lens, the pen barrel across the
 *  lower right of it, the day window gone to a pale band at the top. */
const PEN: Frm = { pos: P("office", 1.1, 2.0, 2.4), look: P("office", -0.15, 1.10, -0.75), fov: 38, rate: 0.0016, cInf: 16, focus: P("office", 0.35, 1.20, -0.32) };

// ---- E. car (x 720): 18 x 22 m garage, ceiling 3.4, sealed door at z -10.9, the low sports car side-on at
//  (0, 0.22-1.5, 0.5), 4.6 m long on x, headlights at the -x nose.
/** medium: the car broadside across the garage, the wall light over the sealed door behind it. */
const CAR_MED: Frm = { pos: P("car", 0, 1.95, 10.5), look: P("car", 0, 0.9, 0.4), fov: 46, rate: 0.0011, cInf: 7, focus: P("car", 0, 0.8, 0.4) };
/** cut: low and close on the cabin and the hood line. */
const CAR_CLOSE: Frm = { pos: P("car", -3.9, 1.4, 4.6), look: P("car", -1.1, 0.85, 0.3), fov: 42, rate: 0.0014, cInf: 10, focus: P("car", -1.6, 0.8, 0.4) };

// ---- F. pool (x 900): 6 x 12 m basin on the origin, water y 0.25, deck y 0.4, lounger at (7.5, 0.3), drone
//  hovering over the left deck at (-5, 3.2, 8) with the towel hanging at y 2.55-3.15.
/** wide: from the near deck down the water axis to the far coping. */
const POOL_WIDE: Frm = { pos: P("pool", 0.4, 1.95, 8.5), look: P("pool", 0, 0.95, 0.2), fov: 56, rate: 0.0011, cInf: 6, focus: P("pool", -0.4, 0.45, 1.2) };
/** cut: a low lens skimming the water toward the far wall (the dive). */
const POOL_DIVE: Frm = { pos: P("pool", 1.3, 1.35, -1.1), look: P("pool", -0.55, 0.55, -3.1), fov: 46, rate: 0.0013, cInf: 8, focus: P("pool", -0.5, 0.45, -3.0) };
/** S10: from the far deck corner across the terrace to the drone and its hanging towel. */
const DRONE_WIDE: Frm = { pos: P("pool", 3.6, 1.95, 13.0), look: P("pool", -4.2, 1.85, 7.4), fov: 54, rate: 0.0011, cInf: 7, focus: P("pool", -5, 2.8, 8) };
/** S10's cut: the drone itself, low sun-side, the towel in the lower third. */
const DRONE_CLOSE: Frm = { pos: P("pool", 0.6, 2.6, 10.6), look: P("pool", -4.9, 2.85, 8.0), fov: 40, rate: 0.0014, cInf: 9, focus: P("pool", -5, 2.85, 8) };

/** the framing takes its push from the frame the shot starts on (no stale absolute f0 anywhere) */
const at = (p: Frm, f: number, f0: number): Shot => {
  const s = dolly(p.pos, p.look, pushK(f, f0, p.rate), { fov: p.fov });
  return p.roll ? { ...s, roll: p.roll } : s;
};
/** per line: the opening framing, the framing the cut lands on, and where in the shot that cut falls.
 *  Both framings of a pair sit in the SAME set: the set is chosen by the narration line, and cutting from one
 *  lens to another inside that set is what carries the beat (the camera never travels between sets mid-shot). */
const CAM_PAIR: Record<number, [Frm, Frm, number]> = {
  1: [BED_WIDE, BED_MED, 0.50],   // bedroom    hook: the room before sunrise -> in on the bed and the ringing phone
  2: [BED_MED, BED_SUIT, 0.40],   // bedroom    setup: the bed -> the pressed suit on the rail
  3: [HELI_WIDE, HELI_TIGHT, 0.50], // helipad  the roof -> the helicopter lifting off it
  4: [JET_MED, JET_CLOSE, 0.55],  // jet        escalation: the cabin -> the table the chef serves
  5: [JET_CLOSE, JET_SEAT, 0.50], // jet        the dog's seat beside him
  6: [OFF_WIDE, OFF_DESK, 0.50],  // office     the room -> the last page on the desk
  7: [OFF_DESK, PEN, 0.45],       // office     SNAP: the page -> the pen running dry (insert)
  8: [CAR_MED, CAR_CLOSE, 0.40],  // car        the garage -> the ignition catching by itself
  9: [POOL_WIDE, POOL_DIVE, 0.50],// pool       the terrace -> the water he dives into
  10: [DRONE_WIDE, DRONE_CLOSE, 0.50], // pool   action: the drone and the towel
  11: [CEIL_LOW, CEIL_TIGHT, 0.50],    // bedroom blackout: the bed frame -> the same ceiling, tighter
  12: [BED_MED, BED_CLOSE, 0.80],      // bedroom callback: the dog jumps up, then in on the bed head
};

// CAMS and DOF are BUILT from SHOTS + CAM_PAIR: a shot's keys always sit inside its own span.
const CAMS: Record<number, Key[]> = {};
export const DOF: Dof[] = [];
for (const s of SHOTS) {
  const [A, B, frac] = CAM_PAIR[s.id];
  const f2 = s.a + Math.max(8, Math.round((s.b - s.a) * frac));
  CAMS[s.id] = [
    { f: s.a, s: (f: number) => at(A, f, s.a) },
    { f: f2, cut: true, s: (f: number) => at(B, f, f2) },
  ];
  DOF.push({ f: s.a, cInf: A.cInf, focus: A.focus ? () => A.focus! : undefined });
  DOF.push({ f: f2, cInf: B.cInf, focus: B.focus ? () => B.focus! : undefined });
}

// kicks: image offset flips sign every frame (~3 px at 720p per unit), decays to 0 in 7 f. On the cut frames
// (S2, S6, the S7 snap, S12).
const KICKS: [number, number][] = [[SHOTS[1].a, 0.5], [SHOTS[5].a, 1.25], [SHOTS[6].a, 1.3], [SHOTS[11].a, 0.7]];
export const kickAt = (t: number) => {
  const f = t * FPS;
  let a = 0;
  for (const [f0, g] of KICKS) {
    const n = Math.floor(f - f0 + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
const T = (f: number) => f / FPS;

// ---------------- lens: depth of field ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
