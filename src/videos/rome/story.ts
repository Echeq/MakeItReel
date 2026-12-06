// Rome timeline: "This stone road..." — 12 narration lines, 1080x1920 @ 30 fps.
// Voice: extra/rome/voice/words.json (114 words, 12 lines, speech 0.093-39.429 s, wav 40.176 s = 1205 f).
// ONE shot per narration line, in order. Boundaries are frames = round(word seconds * 30); shots tile the
// timeline with no gap and no overlap (S1 is pulled back to f0 so the 0.093 s lead-in is not a hole):
//   S1  hook         f    0-  96   0.00-3.20   "This stone road will outlast the empire that built it"
//   S2  setup        f   96- 202   3.20-6.73   "A young legionary walks north serving twenty-five years"
//   S3  escalation   f  202- 298   6.73-9.93   "He plants the standard and the frontier starts here"
//   S4  escalation   f  298- 391   9.93-13.03  "Behind him a stone wall rises out of bare hills"
//   S5  escalation   f  391- 481  13.03-16.02  "The road runs through it straight as a thrown spear"
//   S6  escalation   f  481- 585  16.02-19.52  "The map keeps swelling past the inland sea into Asia"
//   S7  escalation   f  585- 688  19.52-22.93  "A single edict makes every free person a Roman citizen"
//   S8  snap         f  688- 809  22.93-26.96  "Then the empire splits two capitals two courts two futures"
//   S9  consequence  f  809- 907  26.96-30.24  "In the west the throne passes to a Germanic king"
//   S10 action       f  907-1008  30.24-33.59  "Follow the road east the walls and the emperors remain"
//   S11 consequence  f 1008-1109  33.59-36.95  "His road is still underfoot and the empire is gone"
//   S12 callback     f 1109-1228  36.95-40.93  "Walk it today the stones still carry his bootprints"
// TOTAL = 1228 = round(last word end 39.429 * 30) + 45 f tail; the voice (1205 f) ends inside the callback.
// Camera grammar (STYLE_BIBLE): symmetric smootherstep glides, cuts on beats, 0.15-0.35 %/f hold pushes,
// dutch on emphasis, kicks decay in 7 f, no hand-held float.
export const FPS = 30;
export const TOTAL = 1228;
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };

// ---------------- shots ----------------
export type Light = "day"; // warm restaurant preset (LIGHTS.day), single look
/** one line of narration = one shot; `a`/`b` are the frame span, `kind` is the route slot from BEATS.md */
export type ShotKind = "hook" | "setup" | "escalation" | "snap" | "consequence" | "action" | "callback";
export type ShotDef = { id: number; a: number; b: number; light: Light; kind: ShotKind; line: string };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 96, light: "day", kind: "hook", line: "This stone road will outlast the empire that built it" },
  { id: 2, a: 96, b: 202, light: "day", kind: "setup", line: "A young legionary walks north serving twenty-five years" },
  { id: 3, a: 202, b: 298, light: "day", kind: "escalation", line: "He plants the standard and the frontier starts here" },
  { id: 4, a: 298, b: 391, light: "day", kind: "escalation", line: "Behind him a stone wall rises out of bare hills" },
  { id: 5, a: 391, b: 481, light: "day", kind: "escalation", line: "The road runs through it straight as a thrown spear" },
  { id: 6, a: 481, b: 585, light: "day", kind: "escalation", line: "The map keeps swelling past the inland sea into Asia" },
  { id: 7, a: 585, b: 688, light: "day", kind: "escalation", line: "A single edict makes every free person a Roman citizen" },
  { id: 8, a: 688, b: 809, light: "day", kind: "snap", line: "Then the empire splits two capitals two courts two futures" },
  { id: 9, a: 809, b: 907, light: "day", kind: "consequence", line: "In the west the throne passes to a Germanic king" },
  { id: 10, a: 907, b: 1008, light: "day", kind: "action", line: "Follow the road east the walls and the emperors remain" },
  { id: 11, a: 1008, b: 1109, light: "day", kind: "consequence", line: "His road is still underfoot and the empire is gone" },
  { id: 12, a: 1109, b: TOTAL, light: "day", kind: "callback", line: "Walk it today the stones still carry his bootprints" },
];
/** crossfades: none — every beat is a hard cut (this short reads on cuts) */
export const XFADE: Record<number, number> = {};
/** white 4-frame flash 2 f AFTER the "splits" cut (S8 starts f688): the cut lands, then the flash hits */
export const FLASH_AT = SHOTS[7].a + 2;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const lightAt = (f: number): Light => shotAt(f).light;
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- beats (seconds, from words.json) ----------------
export const BEAT = {
  road: 0.589, empire: 1.451,
  legionary: 3.545, north: 4.300,
  standard: 7.306, frontier: 8.114,
  wall: 10.894, hills: 11.897,
  straight: 14.181, spear: 14.925,
  swelling: 16.595, sea: 17.791, asia: 18.394,
  edict: 19.978, citizen: 21.681,
  splits: 23.653, capitals: 24.332, futures: 25.700,
  west: 27.252, king: 29.138,
  east: 30.916, emperors: 31.994,
  underfoot: 34.418, gone: 35.862,
  today: 37.306, bootprints: 38.858,
} as const;

// ---------------- story state (world reads this; props/pose helpers below) ----------------
export type WorldState = Record<string, never>;
export const bridgeState = (_id: number, _t: number): WorldState => ({});

// ---------------- prop staging (single source: world.ts poses the 3D props, cast.ts places the hand cards) ----------------
export type Chop = { show: boolean; x: number; y: number; z: number; rz: number; rx: number };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** SINGLE SOURCE for the hero-table prop positions: world.ts imports these for the meshes AND chopA/chopB use
 *  them for the animated sticks — the two can never drift (the round-3 still check caught a 0.2 m drift). */
export const REST = { x: 0.20, y: 0.805, z: 0.46 };  // chopstick rest, near-right of the hero table
export const BAO_A = { x: 0.34, y: 0.825, z: 0.26 }; // the narrator's bao (SNAP plant)
export const BAO_B = { x: -0.14, y: 0.825, z: 0.44 };// the rule-illustration bao (item 2, stays planted)
export const POT_P = { x: 0.14, y: 0.772, z: -0.10 };   // rest position on the hero table
export const CUP_P = { x: 0.24, y: 0.78, z: -0.36 };     // the narrator's cup (stream target)
/** the WAITER holds the pot for the hook + setup + item 1 (single-source prop: his in-card hand dot is at
 *  design (110,470) on a card at (0.90,0,-0.50) scale 0.85 -> world (0.551, 0.927); the pot's base sits 0.10 m
 *  under the grip so the handle lands exactly in the hand). */
export const WAITER_P = { x: 0.90, z: -0.50, s: 0.85 };
export const POT_HOLD = { x: 0.551, y: 0.827, z: -0.48 };
export const POT_AT = (id: number, t: number): { x: number; y: number; z: number; ry: number } => {
  const held = id <= 3;
  return held
    ? { x: POT_HOLD.x, y: POT_HOLD.y, z: POT_HOLD.z, ry: -2.78 }   // spout aimed at CUP_P
    : { x: POT_P.x, y: POT_P.y, z: POT_P.z, ry: 2.19 };
};
/** narrator's chopsticks: lying on the rest until the SNAP, raised -> planted at "Clavé" (23.552), then laid down
 *  again across the rest during ACTION. The group origin is the TIP (sticks extend +y in local space). */
export const chopA = (id: number, t: number): Chop => {
  const lying = (): Chop => ({ show: true, x: REST.x, y: REST.y, z: REST.z, rz: -Math.PI / 2, rx: 0 });
  if (id <= 5) return lying();
  if (id === 6) {
    if (t < 23.0) return lying();
    const raise = smooth(clamp01((t - 23.0) / 0.42));       // hand + sticks up over the bao
    const plant = smooth(clamp01((t - 23.42) / 0.13));      // fast drive at "Clavé" (23.552)
    // 2-stage move: rest -> the hand in front of his chest (raise) -> down into bao A (plant). Keeping the raised
    // tips at hand height/line makes the pair read as HELD; the painted grip card marks the hand (shared-prop).
    const rx0 = lerp(REST.x, 0.16, raise), rz0 = lerp(REST.z, 0.18, raise), ry0 = lerp(REST.y, 1.00, raise);
    return { show: true,
      x: lerp(rx0, BAO_A.x, plant), z: lerp(rz0, BAO_A.z, plant),
      y: lerp(ry0, BAO_A.y, plant),
      rz: lerp(lerp(-Math.PI / 2, -0.30, raise), 0, plant),
      rx: lerp(0, 0.05, raise) * (1 - plant) };
  }
  if (id === 7) {
    if (t < 28.25) return { show: true, x: BAO_A.x, y: BAO_A.y, z: BAO_A.z, rz: 0, rx: 0 };
    const u = smooth(clamp01((t - 28.25) / 0.85));
    return { show: true, x: lerp(BAO_A.x, REST.x, u), y: lerp(BAO_A.y, REST.y, u), z: lerp(BAO_A.z, REST.z, u), rz: lerp(0, -Math.PI / 2, u), rx: 0 };
  }
  return lying();
};
/** the rule-illustration chopsticks: descend and stand upright in bao B at "palillos" (14.777); stay planted. */
export const chopB = (t: number): Chop => {
  const planted: Chop = { show: true, x: BAO_B.x, y: BAO_B.y, z: BAO_B.z, rz: 0, rx: 0 };
  if (t < 13.9) return planted;
  if (t >= 14.777) return planted;
  const u = smooth(clamp01((t - 13.95) / 0.827));
  return { show: true, x: BAO_B.x, y: lerp(BAO_B.y + 0.30, BAO_B.y, u), z: BAO_B.z, rz: lerp(-0.42, 0, u), rx: 0 };
};
/** friend L tilts the pot: item 1 pour (tea is served) and the callback refill. 0 = level, 1 = full tilt. */
export const potTilt = (id: number, t: number): number => {
  if (id === 1) return smooth(clamp01((t - 1.20) / 0.45)) * (1 - smooth(clamp01((t - 2.55) / 0.4))); // the legend pour
  if (id === 3) return smooth(clamp01((t - 10.55) / 0.5)) * (1 - smooth(clamp01((t - 13.0) / 0.4)));
  if (id === 10) return smooth(clamp01((t - 39.85) / 0.45)) * (1 - smooth(clamp01((t - 43.2) / 0.5)));
  if (id === 2) return 0.25 * smooth(clamp01((t - 5.6) / 0.6)); // the pot is already warm on the table
  return 0;
};
/** table noise dies at the SNAP: steam over the untouched cup thins after "enfría" (36.362) — consequence state. */
export const steamK = (t: number): number => 1 - 0.82 * smooth(clamp01((t - 36.15) / 1.1));

// ---------------- two-finger tap (叩手礼): strike windows, in seconds ----------------
const TAP_T = [3.90, 4.25, 12.10, 12.45, 40.00, 40.35, 42.20, 42.55];
/** 0 = resting, 1 = fingertips pressed on the tabletop; 9-frame strike, 6-frame lift */
export const tapAt = (t: number): number => {
  let k = 0;
  for (const t0 of TAP_T) {
    const n = (t - t0) * FPS;
    if (n >= 0 && n < 8) k = Math.max(k, Math.sin((Math.PI * n) / 8));
    else if (n >= -6 && n < 0) k = Math.max(k, 0.25 * (1 + (n + 6) / 6));
  }
  return k;
};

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
//  never disagree about a shot (world reference: hero table centre (0, 0.75, 0) r 0.62; narrator seat
//  (0, 0, -0.98); friends (-1.28 / +1.30, 0, -0.42); trolley (2.2, 0, 0.55); waiter (2.7, 0, -0.32);
//  bao A (0.30, 0.86, 0.30); bao B (-0.30, 0.86, 0.34); narrator cup (-0.05, 0.78, -0.36).) ----
type Frm = { pos: V3; look: V3; fov: number; roll?: number; rate: number; cInf: number; focus?: V3 };
const TAB = (x: number, y: number, z: number): V3 => [x, y, z];
const TAP_PT: V3 = [0.00, 0.85, -0.62];
const WIDE: Frm = { pos: [1.15, 1.62, 3.45], look: [-0.15, 1.15, -1.7], fov: 50, rate: 0.0011, cInf: 6, focus: TAB(0, 1.1, -0.9) };
const NEAR: Frm = { pos: [1.05, 1.42, 1.90], look: [0.55, 1.02, -0.40], fov: 58, rate: 0.0016, cInf: 9, focus: TAB(0.40, 0.95, -0.45) };
const TAP: Frm = { pos: [0.16, 1.30, 1.05], look: [0.00, 1.05, -0.55], fov: 34, rate: 0.0012, cInf: 10, focus: TAP_PT };
const WIDE2: Frm = { pos: [0.28, 1.60, 3.55], look: [0.00, 1.06, -1.10], fov: 48, rate: 0.0011, cInf: 6, focus: TAB(0, 1.05, -0.9) };
const NEAR2: Frm = { pos: [0.14, 1.46, 3.20], look: [0.00, 1.06, -1.00], fov: 48, rate: 0.0012, cInf: 8, focus: TAB(0, 1.02, -0.8) };
const TWO: Frm = { pos: [1.08, 1.42, 1.92], look: [0.50, 1.00, -0.35], fov: 58, rate: 0.0013, cInf: 9, focus: TAB(0.38, 0.94, -0.42) };
const PROP: Frm = { pos: [-0.46, 1.44, 1.22], look: [-0.14, 0.94, 0.42], fov: 36, rate: 0.0012, cInf: 12, focus: TAB(BAO_B.x, 0.94, BAO_B.z) };
const PROP2: Frm = { pos: [-0.50, 1.16, 1.02], look: [-0.14, 0.98, 0.44], fov: 30, rate: 0.0014, cInf: 16, focus: TAB(BAO_B.x, 0.98, BAO_B.z) };
const RIGHT: Frm = { pos: [0.60, 1.50, 2.70], look: [2.15, 1.05, 0.40], fov: 46, rate: 0.0011, cInf: 7, focus: TAB(1.7, 1.0, -0.2) };
const RIGHT2: Frm = { pos: [0.55, 1.55, 2.45], look: [1.95, 1.22, 0.50], fov: 40, rate: 0.0014, cInf: 9, focus: TAB(1.95, 1.30, 0.55) };
const FACES: Frm = { pos: [0.18, 1.50, 3.30], look: [0.00, 1.10, -0.95], fov: 48, rate: 0.0011, cInf: 8, focus: TAB(-0.05, 1.12, -0.92) };
const FACES2: Frm = { pos: [0.14, 1.44, 2.95], look: [-0.02, 1.10, -0.98], fov: 44, rate: 0.0013, cInf: 10, focus: TAB(-0.05, 1.14, -0.95) };
const SILENT: Frm = { pos: [0.22, 1.52, 3.30], look: [0.02, 1.06, -0.95], fov: 50, roll: -0.03, rate: 0.0012, cInf: 0 };
const CUP: Frm = { pos: [1.15, 1.55, 0.42], look: [0.16, 0.92, -0.30], fov: 32, rate: 0.0022, cInf: 13, focus: TAB(CUP_P.x, 0.85, CUP_P.z) };
const CUP2: Frm = { pos: [0.72, 1.20, 0.02], look: [0.24, 0.840, -0.36], fov: 22, rate: 0.0012, cInf: 15, focus: TAB(CUP_P.x, 0.85, CUP_P.z) };
const END: Frm = { pos: [0.30, 1.56, 3.40], look: [0.00, 1.05, -0.98], fov: 50, rate: 0.001, cInf: 0 };
/** S11 "his road is still underfoot": the paving IS the subject. Low lens (0.95 m, i.e. 0.83 m over the
 *  slab tops at y 0.12) aimed down the via at (0.40, 0.15, -6), so the slab rows and both kerbs converge. */
const ROAD: Frm = { pos: [0.62, 0.95, 1.35], look: [0.40, 0.15, -6.00], fov: 58, rate: 0.0012, cInf: 5, focus: TAB(0.40, 0.14, -2.60) };
/** the second half of S11: lower still and closer to the stones, the kerbs running into the vanishing point. */
const ROAD2: Frm = { pos: [0.44, 0.78, 0.34], look: [0.40, 0.13, -6.30], fov: 54, rate: 0.0018, cInf: 4, focus: TAB(0.40, 0.13, -1.80) };

/** the framing takes its push from the frame the shot starts on (no stale absolute f0 anywhere) */
const at = (p: Frm, f: number, f0: number): Shot => {
  const s = dolly(p.pos, p.look, pushK(f, f0, p.rate), { fov: p.fov });
  return p.roll ? { ...s, roll: p.roll } : s;
};
/** per line: the opening framing, the framing the cut lands on, and where in the shot that cut falls */
const CAM_PAIR: Record<number, [Frm, Frm, number]> = {
  1: [WIDE, NEAR, 0.50],    // hook: wide establish -> push in on the road
  2: [WIDE2, NEAR2, 0.40],  // setup: the column on the road
  3: [RIGHT, RIGHT2, 0.50], // the standard goes in at the frontier
  4: [PROP, PROP2, 0.55],   // prop vignette: the wall course out of bare hills
  5: [NEAR, TAP, 0.50],     // the road, straight as a spear
  6: [TWO, TAP, 0.50],      // the map swells past the inland sea
  7: [FACES, FACES2, 0.45], // the edict: the faces round the table
  8: [SILENT, FACES2, 0.40],// SNAP: the split — silent wide, then the faces (+ flash)
  9: [RIGHT, TWO, 0.50],    // consequence: the west
  10: [WIDE2, TAP, 0.50],   // action: follow the road east
  11: [ROAD, ROAD2, 0.50],  // consequence: still underfoot, the empire gone — the road itself, low along the via
  12: [TAP, END, 0.80],     // callback: back to the table, then the closing wide on the last word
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

// kicks: image offset flips sign every frame (~3 px at 720p per unit), decays to 0 in 7 f. On the cut frames.
const KICKS: [number, number][] = [[SHOTS[1].a, 0.5], [SHOTS[5].a, 1.25], [SHOTS[7].a, 1.3], [SHOTS[11].a, 0.7]];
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
