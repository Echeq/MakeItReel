// dim-sum timeline: "Dos dedos sobre la mesa" (44 s @ 30 fps, ONE warm Cantonese dim-sum restaurant).
// Voice: extra/dim-sum/voice/words.json — 108 words, speech 43.031 s (wav 43.968 s). Beats (s):
//   hook "emperador" 0.323, "dedos" end 4.370; setup "dim sum" 5.817; item1 "Uno" 9.691 "té" 10.916
//   "gracias" 12.661; item2 "Dos" 14.109 "palillos" 14.777 "incienso" 16.300; item3 "Tres" 18.293
//   "carrito" 19.159 "cesta" 20.780; SNAP "Clavé" 23.552 "mesa…" 25.421-25.780 "muda" 26.424-26.906
//   (interruption: hard cut at 26.43 + 4-frame flash, i.e. 0.05 s after the ellipsis, well inside <=1.5 s);
//   ACTION "Aprende" 27.760; EXPLANATION "respeto" 32.228; CONSEQUENCE "enfría" 36.362;
//   CALLBACK "Ahora" 39.555 "golpean" 42.117, last word end 43.131. TOTAL = 1320 (44.0 s).
// Camera grammar (STYLE_BIBLE): symmetric smootherstep glides, cuts on beats, 0.15-0.35 %/f hold pushes
// (~0.6 %/f on punch words), dutch 4-6 deg on emphasis, kicks decay in 7 f, no hand-held float.
export const FPS = 30;
export const TOTAL = 1320;
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };

// ---------------- shots ----------------
export type Light = "day"; // warm restaurant preset (LIGHTS.day), single look
export type ShotDef = { id: number; a: number; b: number; light: Light };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 147, light: "day" },    // hook: legend vignette — pot pours, two fingers answer (0-4.9 s)
  { id: 2, a: 147, b: 255, light: "day" },  // setup: first dim sum in Canton — carts, steam, hush (4.9-8.5 s)
  { id: 3, a: 255, b: 405, light: "day" },  // item1: tea is served, two fingers say thanks (8.5-13.5 s)
  { id: 4, a: 405, b: 546, light: "day" },  // item2: chopsticks upright in the bao = funeral incense (13.5-18.2 s)
  { id: 5, a: 546, b: 690, light: "day" },  // item3: the cart, ask for the basket, never with chopsticks (18.2-23.0 s)
  { id: 6, a: 690, b: 828, light: "day" },  // snap: raise -> plant -> the table goes mute; cut + flash at 26.43 s
  { id: 7, a: 828, b: 945, light: "day" },  // action: learn the rule, lay the chopsticks on the rest (27.6-31.5 s)
  { id: 8, a: 945, b: 1080, light: "day" }, // explanation: respect — the face/table two-shot (31.5-36.0 s)
  { id: 9, a: 1080, b: 1176, light: "day" },// consequence: the tea cools, the shame stays (36.0-39.2 s)
  { id: 10, a: 1176, b: TOTAL, light: "day" }, // callback: two fingers strike the table again (39.2-44.0 s)
];
/** crossfades: none — every beat is a hard cut (this short reads on cuts) */
export const XFADE: Record<number, number> = {};
/** white 4-frame flash right after the interruption cut (f795 = 26.5 s; "mesa…" 25.421-25.780) */
export const FLASH_AT = 795;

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
  emperor: 0.323, dedos: 4.370,
  dimsum: 5.817,
  uno: 9.691, te: 10.916, gracias: 12.661,
  dos: 14.109, palillos: 14.777, incienso: 16.300,
  tres: 18.293, carrito: 19.159, cesta: 20.780,
  clave: 23.552, mesa: 25.421, muda: 26.424,
  aprende: 27.760, respeto: 32.228, enfria: 36.362,
  ahora: 39.555, golpean: 42.117,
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

// ---- framings (world reference: hero table centre (0, 0.75, 0) r 0.62; narrator seat (0, 0, -0.98);
//  friends (-1.28 / +1.30, 0, -0.42); trolley (2.2, 0, 0.55); waiter (2.7, 0, -0.32); bao A (0.30, 0.86, 0.30);
//  bao B (-0.30, 0.86, 0.34); narrator cup (-0.05, 0.78, -0.36); pot (-0.33, 0.78, -0.20).) ----
// S1 hook: warm wide establish -> the pot pouring into the cup (the legend) -> SUBJECT-FIRST table-level close on
// the two tapping fingers ("dedos" end 4.370 s).  "300 AÑOS" card pops at "emperador" (0.323 s).
const S1a = (f: number) => dolly([1.15, 1.62, 3.45], [-0.15, 1.15, -1.7], pushK(f, 0, 0.0011), { fov: 50 });
const S1b = (f: number) => dolly([1.05, 1.42, 1.90], [0.55, 1.02, -0.40], pushK(f, 10, 0.0016), { fov: 58 });
const S1c = (f: number) => dolly([0.16, 1.30, 1.05], [0.00, 1.05, -0.55], pushK(f, 107, 0.0012), { fov: 34 });
// S2 setup: the first dim sum — three seats, the trolley deep right, steamers and lamps; closer on "dim sum"
const S2a = (f: number) => dolly([0.28, 1.60, 3.55], [0.00, 1.06, -1.10], pushK(f, 147, 0.0011), { fov: 48 });
const S2b = (f: number) => dolly([0.14, 1.46, 3.20], [0.00, 1.06, -1.00], pushK(f, 174, 0.0012), { fov: 48 });
// S3 item1: the friend tilts the pot over the narrator's cup -> SUBJECT-FIRST tap close-up at "té" (10.916 s)
const S3a = (f: number) => dolly([1.08, 1.42, 1.92], [0.50, 1.00, -0.35], pushK(f, 255, 0.0013), { fov: 58 });
const S3b = (f: number) => dolly([0.16, 1.30, 1.05], [0.00, 1.05, -0.55], pushK(f, 360, 0.0013), { fov: 34 });
// S4 item2: prop vignette — the chopsticks drive into bao B and stand like incense (no character in frame)
const S4a = (f: number) => dolly([-0.46, 1.44, 1.22], [-0.14, 0.94, 0.42], pushK(f, 405, 0.0012), { fov: 36 });
const S4b = (f: number) => dolly([-0.50, 1.16, 1.02], [-0.14, 0.98, 0.44], pushK(f, 489, 0.0014), { fov: 30 });
// S5 item3: the cart rolls by, the waiter offers a steamer; closer on "cesta" (20.780 s) with the basket card
const S5a = (f: number) => dolly([0.60, 1.50, 2.70], [2.15, 1.05, 0.40], pushK(f, 546, 0.0011), { fov: 46 });
const S5b = (f: number) => dolly([0.55, 1.55, 2.45], [1.95, 1.22, 0.50], pushK(f, 623, 0.0014), { fov: 40 });
// S6 snap: TABLE-LEVEL low dramatic — bao A foreground, the narrator raising/planting behind it.  Then the
// interruption confirm: HARD CUT at 26.43 s to the silent wide (all three staring) + flash (f795).
const S6a = (f: number) => dolly([0.64, 0.98, 1.46], [0.16, 1.14, 0.04], pushK(f, 690, 0.0011), { fov: 40, roll: 0.06 });
const S6b = (f: number) => dolly([0.22, 1.52, 3.30], [0.02, 1.06, -0.95], pushK(f, 793, 0.0012), { fov: 50, roll: -0.03 });
// S7 action: hands + chopstick rest insert -> the small nod two-shot at "antes" (30.4 s)
const S7a = (f: number) => dolly([0.80, 1.24, 1.52], [0.38, 0.90, 0.34], pushK(f, 828, 0.0013), { fov: 44 });
const S7b = (f: number) => dolly([0.30, 1.50, 3.30], [0.02, 1.06, -0.95], pushK(f, 900, 0.0012), { fov: 48 });
// S8 explanation: the three faces around the quiet table; push on "respeto" (32.228 s)
const S8a = (f: number) => dolly([0.18, 1.50, 3.30], [0.00, 1.10, -0.95], pushK(f, 945, 0.0011), { fov: 48 });
const S8b = (f: number) => dolly([0.14, 1.44, 2.95], [-0.02, 1.10, -0.98], pushK(f, 967, 0.0013), { fov: 44 });
// S9 consequence: the same cup as item 1, steam gone — static insert, tiny drift on "enfría" (36.362 s)
// S9 consequence: the SAME cup as item 1, steam gone. The old framing looked at (-0.14, 0.86, -0.30) — a stale
// cup position 0.38 m LEFT of CUP_P (0.24, -0.36): at 29/26 deg the cup sat outside the frame entirely (the shot
// showed the wall + the teapot's right edge). Now the lens sits on the cup's +x side (clear of the teapot at
// (0.14,-0.10), 0.23 m off the sight line) and glides in, arriving exactly on "enfría" (36.362 s = f1091).
const S9a = (f: number) => dolly([1.15, 1.55, 0.42], [0.16, 0.92, -0.30], pushK(f, 1080, 0.0022), { fov: 32 });
const S9b = (f: number) => dolly([0.85, 1.32, 0.12], [0.24, 0.845, -0.36], pushK(f, 1091, 0.0016), { fov: 26 });
const S9c = (f: number) => dolly([0.72, 1.20, 0.02], [0.24, 0.840, -0.36], pushK(f, 1130, 0.0012), { fov: 22 });
// S10 callback: SAME lens/angle as the hook tap (subject-first), the loop closing on the two fingers; final pull
// back to the restaurant wide on the last word
const S10a = (f: number) => dolly([0.16, 1.30, 1.05], [0.00, 1.05, -0.55], pushK(f, 1176, 0.0011), { fov: 34 });
const S10b = (f: number) => dolly([0.30, 1.56, 3.40], [0.00, 1.05, -0.98], pushK(f, 1296, 0.001), { fov: 50 });

const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },
    { f: 10, cut: true, s: S1b },    // "emperador" 0.323 s -> f9.7: pot + cup + 300 AÑOS card
    { f: 107, cut: true, s: S1c },   // 3.57 s: table-level tap close-up
  ],
  2: [
    { f: 147, s: S2a },
    { f: 174, cut: true, s: S2b },   // "dim sum" 5.817 s -> f174.5
  ],
  3: [
    { f: 255, s: S3a },
    { f: 360, cut: true, s: S3b },   // 12.0 s: pour played in the wide, then the tap close-up (taps 12.1/12.55)
  ],
  4: [
    { f: 405, s: S4a },
    { f: 489, cut: true, s: S4b },   // "incienso" 16.300 s -> f489
  ],
  5: [
    { f: 546, s: S5a },
    { f: 623, cut: true, s: S5b },   // "cesta" 20.780 s -> f623.4
  ],
  6: [
    { f: 690, s: S6a },              // low table-level: bao A + raise + plant at "Clavé" 23.552 s
    { f: 793, cut: true, s: S6b },   // INTERRUPTION CONFIRM: hard cut at 26.43 s (0.05 s after "mesa…"), flash f795
  ],
  7: [
    { f: 828, s: S7a },
    { f: 900, cut: true, s: S7b },   // 30.0 s: the nod
  ],
  8: [
    { f: 945, s: S8a },
    { f: 967, cut: true, s: S8b },   // "respeto" 32.228 s -> f967
  ],
  9: [
    { f: 1080, s: S9a },
    { f: 1091, dur: 11, s: S9b },    // the glide lands ON "enfría" 36.362 s (f1091): cup centred, steam gone
    { f: 1130, cut: true, s: S9c },  // then a closer lens holds the cooling cup
  ],
  10: [
    { f: 1176, s: S10a },
    { f: 1296, dur: 24, s: S10b },   // final pull-back on the last word (43.2 s)
  ],
};

// kicks: image offset flips sign every frame (~3 px at 720p per unit), decays to 0 in 7 f.
const KICKS: [number, number][] = [[3.90, 0.5], [23.552, 1.25], [26.43, 1.3], [42.20, 0.7]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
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
const TAB = (x: number, y: number, z: number): V3 => [x, y, z];
const TAP_PT: V3 = [0.00, 0.85, -0.62];
export const DOF: Dof[] = [
  { f: 0, cInf: 6, focus: () => TAB(0, 1.1, -0.9) },        // wide establish, lamps soft
  { f: 10, cInf: 9, focus: () => TAB(0.40, 0.95, -0.45) }, // spout + cup + waiter
  { f: 107, cInf: 10, focus: () => TAP_PT },                // tap close-up
  { f: 147, cInf: 6, focus: () => TAB(0, 1.05, -0.9) },     // setup wide
  { f: 174, cInf: 8, focus: () => TAB(0, 1.02, -0.8) },
  { f: 255, cInf: 9, focus: () => TAB(0.38, 0.94, -0.42) }, // pot pour
  { f: 360, cInf: 10, focus: () => TAP_PT },                // subject-first tap
  { f: 405, cInf: 12, focus: () => TAB(BAO_B.x, 0.94, BAO_B.z) }, // bao B insert
  { f: 489, cInf: 16, focus: () => TAB(BAO_B.x, 0.98, BAO_B.z) },
  { f: 546, cInf: 7, focus: () => TAB(1.7, 1.0, -0.2) },    // trolley
  { f: 623, cInf: 9, focus: () => TAB(1.95, 1.30, 0.55) },   // basket card
  { f: 690, cInf: 10, focus: () => TAB(BAO_A.x, 1.0, BAO_A.z) }, // the plant
  { f: 793, cInf: 0 },                                      // silence: everything sharp
  { f: 828, cInf: 12, focus: () => TAB(0.34, 0.84, 0.40) }, // hands + rest
  { f: 900, cInf: 8, focus: () => TAB(0, 1.05, -0.85) },
  { f: 945, cInf: 8, focus: () => TAB(-0.05, 1.12, -0.92) },
  { f: 967, cInf: 10, focus: () => TAB(-0.05, 1.14, -0.95) },
  { f: 1080, cInf: 13, focus: () => TAB(CUP_P.x, 0.85, CUP_P.z) }, // the cooling cup (focus ON the cup, not the old point)
  { f: 1130, cInf: 15, focus: () => TAB(CUP_P.x, 0.85, CUP_P.z) },
  { f: 1176, cInf: 10, focus: () => TAP_PT },               // callback tap
  { f: 1296, cInf: 0 },                                     // closing wide
];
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
