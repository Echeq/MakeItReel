// quake60 timeline: "Un terremoto viene" (40 s @ 30 fps, one warm home interior).
// Shots cut on the words.json beats (work/quake60/voice/words.json, 102 words, 39.552 s):
//   S1 hook 0-8.8 s (wide interior + slow push-in) - S2-S6 one grab item each (~3-4 s, quick cuts) -
//   S7 the cut-off "tú..." close-up (dutch) - S8 snap "Ya está temblando" (low angle, kick + flash) -
//   S9 callback by the bed ("deja los zapatos junto a la cama") + closing.
// Camera grammar (STYLE_BIBLE): symmetric smootherstep glides, cuts on beats, 0.15-0.35 %/f hold pushes
// (~0.6 %/f on punch words), dutch 4-6 deg on emphasis, kicks flip sign every frame and decay in 7 f, no hand-held float.
export const FPS = 30;
export const TOTAL = 1200; // 40 s (original fast voice take, 39.552 s)
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
/** reference camera ease: symmetric smootherstep (attack = release, ~10 f each on a 23 f move) */
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

// ---------------- shots ----------------
export type Light = "day" | "blackout";
/** dramatization beats (frames @30fps, keyed to voice2/words.json — 88 words, 45.816 s):
 *  "cinco" f214 -> big 5 card; "teléfono" f329 / "cargador" f352 -> big phone + charger + spark;
 *  "agua" f465 -> "3 DÍAS" card, "no se perdonan" f525 -> dehydrated hero + drips;
 *  "linterna" f873 -> grab; "edificio" f900 -> lights fade; "oscuras" f929 -> full blackout
 *  (through the "tú..." close-up); flashlight beam f929; snap back to daylight at the S8 cut (f992). */
export const BLACKOUT0 = 26.0;  // s: the room starts going dark ("edificio se queda...")
export const BEAM0 = 26.7;      // s: flashlight beam flicks ON ("oscuras")
export const SNAP_T = 28.05;    // s: snap back to daylight at the quake cut ("Ya", f843)
export const lightAt = (f: number): Light => (f / FPS >= BLACKOUT0 && f / FPS < SNAP_T ? "blackout" : shotAt(f).light);
export type ShotDef = { id: number; a: number; b: number; light: Light };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 263, light: "day" },    // hook: "Un terremoto viene ... cinco cosas ... mochila" (0-8.785 s)
  { id: 2, a: 263, b: 385, light: "day" },  // "Primero el teléfono con el cargador" (table, 8.785-12.842 s)
  { id: 3, a: 385, b: 497, light: "day" },  // "Segundo el agua ... no se perdonan" (shelf, 12.842-16.56 s)
  { id: 4, a: 497, b: 612, light: "day" },  // "Tercero los documentos ... quién eres" (nightstand, 16.56-20.404 s)
  { id: 5, a: 612, b: 714, light: "day" },  // "Cuarto tus medicamentos ... farmacia abre" (table, 20.404-23.81 s)
  { id: 6, a: 714, b: 815, light: "day" },  // "Y quinto la linterna ... edificio" (shelf, low angle, 23.81-27.154 s)
  { id: 7, a: 815, b: 843, light: "day" },  // "tú..." cut-off close-up (dutch, dark + beam, 27.154-28.087 s)
  { id: 8, a: 843, b: 893, light: "day" },  // "Ya está temblando" (snap + kick + flash + run, 28.087-29.769 s)
  { id: 9, a: 893, b: TOTAL, light: "day" },// "Vete ahora ... deja los zapatos junto a la cama ... vidrios" (29.769-40.0 s)
];
/** crossfades (frames) at place/time changes; none: every beat is a hard cut */
export const XFADE: Record<number, number> = {};
/** white 4-frame flash right after the snap word "Ya" (28.087 s = f842.6) */
export const FLASH_AT = 845;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
/** layers to draw at frame f: base shot, plus the next shot fading in during a crossfade */
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- story state (world reads this: the quake wobble) ----------------
export type QuakeState = { shake: number };
export const QUAKE0 = 28.05; // s: the ground starts moving just before "Ya está temblando"
export const bridgeState = (id: number, t: number): QuakeState => ({ shake: id === 8 && t >= QUAKE0 ? smooth((t - QUAKE0) / 0.35) : 0 });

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
/** push-in factor since f0: the subject grows ~rate per frame; `punch` raises it (with 8 f soft edges) for the first n frames */
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
/** dolly push: camera slides toward the look point by factor k */
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
/** zoom push (camera stays put): tan(fov/2) shrinks by k */
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });

// ---- framings (f -> camera); each pushes in from the frame its key starts ----
// (hero: 1.62 m tall at scale 0.75 -> head centre y ~1.16, chest ~0.85, crown ~1.37; table top 0.78)
// S1 hook: wide establishing -> eye-level MS on "sesenta segundos" -> closer on "decide hoy"
const S1a = (f: number) => dolly([3.1, 2.0, 2.6], [0.2, 1.2, -1.4], pushK(f, 0, 0.002), { fov: 48 });
const S1b = (f: number) => dolly([1.4, 1.5, 0.9], [0.3, 1.15, -1.35], pushK(f, 66, 0.0012), { fov: 40 });
const S1c = (f: number) => dolly([1.1, 1.6, 1.0], [0.32, 1.1, -1.25], pushK(f, 162, 0.0008), { fov: 38 });
// S2 phone at the table: MS of the reach -> closer on the hands + table on "cargador" (f305, 10.18 s)
const S2a = (f: number) => dolly([0.7, 1.55, 0.0], [2.0, 0.95, -2.1], pushK(f, 263, 0.0012), { fov: 40 });
const S2b = (f: number) => dolly([1.0, 1.5, -0.4], [2.05, 0.9, -2.15], pushK(f, 305, 0.001), { fov: 36 });
// S3 water at the shelf: side MS -> closer on "tres días" (f427, 14.25 s)
const S3a = (f: number) => dolly([1.7, 1.5, 0.5], [3.3, 1.1, -1.3], pushK(f, 385, 0.0012), { fov: 40 });
const S3b = (f: number) => dolly([1.85, 1.45, 0.35], [3.2, 1.05, -1.25], pushK(f, 427, 0.001), { fov: 36 });
// S4 documents at the nightstand (bedroom nook): wide through the room -> closer on "papeles" (f548, 18.26 s)
const S4a = (f: number) => dolly([-0.5, 1.6, 1.5], [-0.85, 1.05, 4.0], pushK(f, 497, 0.001), { fov: 42 });
const S4b = (f: number) => dolly([-0.9, 1.45, 2.2], [-0.85, 1.0, 4.05], pushK(f, 548, 0.001), { fov: 36 });
// S5 meds back at the table, from the other side: MS -> zoom closer on "farmacia" (f686, 22.8 s)
const S5a = (f: number) => dolly([4.0, 1.6, -0.4], [2.15, 0.95, -1.95], pushK(f, 612, 0.0012), { fov: 40 });
const S5b = (f: number) => zoom([3.8, 1.5, -0.7], [2.15, 0.95, -2.0], 38, pushK(f, 686, 0.0012), {});
// S6 flashlight at the shelf: LOW ANGLE up at the hero + shelf -> closer on "a oscuras" (f796, 26.4 s)
const S6a = (f: number) => dolly([1.3, 0.7, 1.1], [3.3, 1.3, -1.4], pushK(f, 714, 0.0012), { fov: 44 });
const S6b = (f: number) => dolly([1.85, 1.35, 0.4], [3.2, 1.15, -1.25], pushK(f, 762, 0.001), { fov: 34 });
// S7 "tú..." cut-off close-up: dutch roll 4.2 deg
const S7a = (f: number) => dolly([1.35, 1.5, 0.45], [0.35, 1.1, -1.4], pushK(f, 815, 0.001), { fov: 32, roll: 0.073 });
// S8 snap: low angle wide, room shaking, hero runs for the bag -> cut to the table on "temblando" (f854)
const S8a = (f: number) => dolly([-2.4, 0.65, 0.8], [0.8, 1.2, -2.2], pushK(f, 843, 0.0015), { fov: 48, roll: -0.04 });
const S8b = (f: number) => dolly([0.55, 1.25, 0.45], [1.9, 0.95, -2.2], pushK(f, 866, 0.002), { fov: 40 });
// S9 callback by the bed: wide MS -> bed glide on "recuerdos" -> SHOES push (subject-first: "deja los zapatos"
// names the shoes, so the camera glides to the SHOES by the bed, not to the hero standing beside them) ->
// wide pull back on "vidrios" for the closing.
// Shoes on the floor at the bed foot (world.ts): x -1.0..-0.32, z 2.5..2.88 (pair centre ~(-0.66, 0.06, 2.7));
// the hero stands at (-0.4, 1.5) — central, south of the shoes and clear of the bed edge (x -1.4), so the card
// never touches the shoe boxes. S9c looks slightly left of the shoes so they land near
// the right-third strong point with the bed foot edge in frame-left as the "junto a la cama" cue.
const S9a = (f: number) => dolly([0.6, 1.5, -0.2], [-0.6, 1.05, 2.4], pushK(f, 893, 0.0012), { fov: 42 });
const S9b = (f: number) => dolly([1.2, 1.45, 0.1], [-0.55, 0.9, 2.0], pushK(f, 1000, 0.0015), { fov: 38 });
const S9c = (f: number) => dolly([0.75, 1.6, 4.6], [-0.66, 0.45, 2.55], pushK(f, 1078, 0.002), { fov: 40 });
const S9d = (f: number) => dolly([1.9, 2.0, -0.1], [-0.6, 0.8, 2.3], pushK(f, 1147, 0.0012), { fov: 44 });

const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },
    { f: 66, dur: 34, s: S1b },   // centred on f83 ("sesenta segundos" 2.77 s)
    { f: 162, dur: 24, s: S1c },  // centred on f174 ("decide" 5.82 s)
  ],
  2: [
    { f: 263, s: S2a },           // cut on "Primero" (8.785 s)
    { f: 305, cut: true, s: S2b },// cut on "cargador" (10.181 s)
  ],
  3: [
    { f: 385, s: S3a },           // cut on "Segundo" (12.842 s)
    { f: 427, cut: true, s: S3b },// cut on "tres" (14.258 s)
  ],
  4: [
    { f: 497, s: S4a },           // cut on "Tercero" (16.56 s)
    { f: 548, cut: true, s: S4b },// cut on "papeles" (18.258 s)
  ],
  5: [
    { f: 612, s: S5a },           // cut on "Cuarto" (20.404 s)
    { f: 686, cut: true, s: S5b },// cut on "abre" (22.8 s)
  ],
  6: [
    { f: 714, s: S6a },           // cut on "Y" (23.81 s)
    { f: 762, cut: true, s: S6b },// cut on "edificio" (25.665 s)
  ],
  7: [{ f: 815, s: S7a }],
  8: [
    { f: 843, s: S8a },           // cut + kick on "Ya" (28.087 s)
    { f: 866, cut: true, s: S8b },// cut on "temblando" (28.473 s)
  ],
  9: [
    { f: 893, s: S9a },           // cut on "Vete" (29.769 s)
    { f: 1000, dur: 30, s: S9b }, // centred on f1015 ("recuerdos" 31.79 s)
    { f: 1078, dur: 24, s: S9c }, // glide onto the SHOES: "zapatos" 36.06 s = f1081.8, lands by "cama" 36.769 s = f1103
    { f: 1147, dur: 30, s: S9d }, // wide pull for the closing: "vidrios" 38.331 s = f1150
  ],
};

// quake kicks: the image offset flips sign every frame (~3 px at 720p per unit), decays to 0 in 7 f.
// Both land on the snap beat "Ya está temblando" (28.087 s / 28.6 s).
const KICKS: [number, number][] = [[28.087, 1.4], [28.6, 0.9]];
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
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a; // metres at the look distance for 3 px x a
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
const T = (f: number) => f / FPS;
/** frame at which the current key's move has finished (for picking billboard views per key, not per frame) */
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- lens: depth of field + foreground framing ----------------
/** Lens blur per shot (thin lens). cInf = blur-disc radius in px at 1080x1920 for things at infinity; 0 = all sharp. */
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 10, focus: () => [0.3, 1.15, -1.2] },    // hook wide: hero sharp, back wall soft
  { f: 263, cInf: 8, focus: () => [2.0, 0.9, -2.1] },    // table reach
  { f: 305, cInf: 12, focus: () => [2.05, 0.9, -2.15] }, // hands + table closer
  { f: 385, cInf: 8, focus: () => [3.25, 1.15, -1.25] }, // shelf reach
  { f: 427, cInf: 11, focus: () => [3.2, 1.05, -1.25] },
  { f: 497, cInf: 7, focus: () => [-0.85, 1.05, 4.0] },  // bedroom nook wide
  { f: 548, cInf: 11, focus: () => [-0.85, 1.0, 4.05] },
  { f: 612, cInf: 8, focus: () => [2.15, 0.95, -1.95] },
  { f: 686, cInf: 12, focus: () => [2.15, 0.95, -2.0] },
  { f: 714, cInf: 6, focus: () => [3.3, 1.35, -1.35] },  // low angle wide
  { f: 762, cInf: 11, focus: () => [3.2, 1.15, -1.25] },
  { f: 815, cInf: 12, focus: () => [0.35, 1.1, -1.4] },  // "tú..." close-up
  { f: 843, cInf: 0 },                                   // snap: everything sharp (shake reads better)
  { f: 866, cInf: 8, focus: () => [1.9, 0.95, -2.2] },
  { f: 893, cInf: 7, focus: () => [-0.6, 1.05, 2.4] },   // callback
  { f: 1000, cInf: 9, focus: () => [-0.55, 0.9, 2.0] },
  { f: 1078, dur: 24, cInf: 10, focus: () => [-0.7, 0.16, 2.62] }, // shoes push: lens on the shoes, hero beside them soft
  { f: 1147, cInf: 0 },                                            // closing wide
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
/** what the lens focuses on (DOF): the DOF table's focus point, else the camera look point */
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
