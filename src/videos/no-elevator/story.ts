// no-elevator timeline: "Piso sin ascensor" (44 s @ 30 fps, ONE Spanish stairwell world).
// Voice: work/no-elevator/voice/words.json — 107 words, 42.643 s speech (43.584 s wav). Beats (s):
//   hook "euros" 1.165 / "ascensor" 2.509 / hook end "Barcelona" 3.852; setup "pisos" 5.756 "venta" 6.288
//   "tiene" end 7.458; item1 "Uno" 8.374 "camilla" 9.226 "escalera" 10.223 "enfermo" 11.300 "bomberos" end 13.082;
//   item2 "Dos" 14.001 "sofá" 15.663 "rodillas" 16.262 "hombros" end 17.658; item3 "Tres" 18.574 "revender" 19.438
//   "veinte por ciento" 22.085-23.241; SNAP "malo…" 25.770-26.262 (interruption: visually confirm ≤ 1.5 s, i.e.
//   by t=27.77 — cut at 26.5 + 2f flash at 26.57); ACTION "Cuenta" 27.178 "escalones" 27.776 "comprar" end 29.398;
//   EXPLANATION "pozo" 31.341 "gravedad" 32.272 "peldaño" end 34.586; CONSEQUENCE "barato" 36.421 "abajo" end 38.270;
//   CALLBACK "Vuelve" 39.186 "portal" 39.704 "escalera" 40.595 "pagar" 41.473 LAST "veces" end 42.643.
// Shots cut on the beats; camera grammar per STYLE_BIBLE: symmetric smootherstep glides, cuts on beats,
// 0.15-0.35 %/f hold pushes (~0.6 %/f on punch words), dutch 4-6 deg on emphasis, kicks decay in 7 f, no hand-held float.
export const FPS = 30;
export const TOTAL = 1320; // 44.0 s (voice ends 42.643 s)
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
/** reference camera ease: symmetric smootherstep (attack = release) */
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
export type Light = "day"; // day short: no blackout machinery
export type ShotDef = { id: number; a: number; b: number; light: Light };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 172, light: "day" },    // hook: "Ciento noventa mil euros ... Barcelona" (0-5.73 s)
  { id: 2, a: 172, b: 251, light: "day" },  // setup: "Y un tercio de los pisos ... no lo tiene" (5.73-8.36 s)
  { id: 3, a: 251, b: 420, light: "day" },  // item1: "Uno: la camilla no cabe ... seis bomberos" (8.36-13.99 s)
  { id: 4, a: 420, b: 557, light: "day" },  // item2: "Dos: la compra, el sofá ... a hombros" (13.99-18.56 s)
  { id: 5, a: 557, b: 735, light: "day" },  // item3: "Tres: al revender ... veinte por ciento" (18.56-24.49 s)
  { id: 6, a: 735, b: 834, light: "day" },  // snap: "Y el día que tu padre se ponga malo..." — still/worried,
                                            // then the INTERRUPTION CONFIRM: hard cut at f795 + flash f797 (26.5-27.77 s)
  { id: 7, a: 834, b: 915, light: "day" },  // action: "Cuenta los escalones antes de comprar" (27.8-30.5 s)
  { id: 8, a: 915, b: 1092, light: "day" }, // explanation: "La escalera es un pozo estrecho ... peldaño" (30.5-36.4 s)
  { id: 9, a: 1092, b: 1176, light: "day" },// consequence: "El piso no está barato: está más abajo" (36.4-39.2 s)
  { id: 10, a: 1176, b: TOTAL, light: "day" }, // callback: "Vuelve al portal: esa escalera ... dos veces" (39.2-44.0 s)
];
/** crossfades (frames) at place/time changes; none: every beat is a hard cut */
export const XFADE: Record<number, number> = {};
/** white 4-frame flash right after the interruption cut (f795 = 26.5 s, "malo…" ended 26.262 s; confirm ≤ 27.77 s) */
export const FLASH_AT = 797;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
/** the light preset in effect at frame f (this short has a single "day" look; kept for the pack contract) */
export const lightAt = (f: number): Light => shotAt(f).light;
/** layers to draw at frame f: base shot, plus the next shot fading in during a crossfade */
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- story state (world reads this; no quake-style physics in this short) ----------------
export type WorldState = Record<string, never>;
export const bridgeState = (_id: number, _t: number): WorldState => ({});

// ---------------- motion paths (single source: cast.ts staging AND camera/DOF tracking read these) ----------------
/** ITEM 1 (S3) 4-phase mini-narrative keyed to the beats ('cabe' 9.757, 'escalera' 10.223-10.768):
 *  A walk-in through the portal already carrying (8.45-9.4) -> B ATTEMPT: advance to the flight foot and angle
 *  the stretcher nose-up (9.4-10.68, tilt 0.18->0.32) -> C COLLISION at "escalera" (10.68): hard stop + recoil
 *  back 0.08 m by 10.9, tilt slaps down (the camera KICKS entry lands here) -> D DEFEAT: lower the stretcher
 *  nearly flat and slump (11.1-11.9, they stay in frame; the S4 cut carries them out). The stretcher card
 *  tracks the pair midpoint (cardZ/cardY/cardTilt here; grip dots stay on the poles). Occlusion: every phase
 *  keeps the cards clear of the railing (x 0.17-0.21), the flight's first step (z <= 2.0, x >= 0.15) and the
 *  portal door (z >= 3.3). */
export const FF_ENTRY = (t: number) => {
  const ua = smooth(clamp01((t - 8.45) / 0.95));   // A: walk-in
  const ub = smooth(clamp01((t - 9.4) / 1.28));    // B: attempt advance + nose-up
  const rc = smooth(clamp01((t - 10.68) / 0.22));  // C: recoil after the jam
  const ud = smooth(clamp01((t - 11.1) / 0.8));    // D: lower + slump
  const z1 = 3.15 - 0.6 * ua - 0.35 * ub + 0.08 * rc;
  const z2 = 3.10 - 0.6 * ua - 0.35 * ub + 0.08 * rc;
  const steps = (3.15 - z1) / 0.3;
  const moving = t < 10.68;
  return {
    x1: -0.25, x2: 0.6, y1: 0, y2: 0, z1, z2, steps,
    phase: moving ? (0.5 * steps) % 1 : 0, moving,
    cardX: 0.175, cardZ: (z1 + z2) / 2 - 0.15 + 0.04 * rc,
    cardY: 0.7 + 0.08 * ub - 0.08 * rc - 0.08 * ud,
    cardTilt: 0.18 + 0.14 * ub - 0.12 * rc - 0.16 * ud,
  };
};
/** ITEM 2 climb (S4): the sofa-carry pair walks UP the flight (~3 steps) through the shot — real locomotion,
 *  never a static hold. y follows the tread tops (planted-step jumps), phase drives the march bob/sway;
 *  the sofa card tracks the pair. S4 camera looks and DOF focus follow this path. */
export const SOFA_CLIMB = (t: number) => {
  const u = smooth(clamp01((t - 14.05) / 4.1));
  const z = 0.66 - 0.91 * u;
  const i = Math.floor((2.0 - z) / 0.3);
  const y = Math.min(2.8, 0.2 * (i + 1));
  const steps = (0.66 - z) / 0.3;
  return { x: 0.91, y, z, steps, phase: (0.5 * steps) % 1 };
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
// (buyer: 1.62 m tall at scale 0.75 -> head centre y ~1.16 above his feet; portal door centre y ~1.05, top 2.1;
//  stair flight x 0.15..1.75 rising 0.2/0.3 m per step along -z from z 2.0 to -2.2; landings: back z -3.4..-2.2
//  at y 2.8/5.6... doors: portal on the front wall z=3.4 at y 0..2.1, "1º" on the back wall z=-3.4 at y 2.8..4.8,
//  "2º" on the front wall z=3.4 at y 5.6..7.6.)
// S1 hook: LOW-ANGLE UP the stairwell (the dramatic vertical establish) -> MS of the buyer by the portal
//          with the 190.000 € card at "euros" (1.165 s).
const S1a = (f: number) => dolly([-0.55, 0.6, 2.5], [0.35, 5.2, -1.1], pushK(f, 0, 0.002), { fov: 52 });
const S1b = (f: number) => dolly([-1.65, 1.7, -0.6], [-0.75, 1.05, 2.75], pushK(f, 36, 0.0012), { fov: 40 });
// S2 setup: buyer on the bottom landing, flight filling the frame -> closer on "venta" (f189, 6.29 s)
const S2a = (f: number) => dolly([-0.25, 1.5, -2.7], [-0.4, 1.0, 2.5], pushK(f, 172, 0.0012), { fov: 42 });
const S2b = (f: number) => dolly([-0.15, 1.35, -1.6], [-0.4, 1.0, 2.5], pushK(f, 218, 0.001), { fov: 38 });
// S3 item1: the firefighters walk IN through the portal already carrying the tilted stretcher (props
// continuity) and set up on the ground landing; "6" count card pops at "bomberos" (12.351 s = f370.5).
const S3a = (f: number) => dolly([0.08, 3.6, -0.5], [0.12, 1.0, 2.52], pushK(f, 251, 0.0012), { fov: 46 });
const S3b = (f: number) => dolly([0.05, 3.3, 0.3], [0.15, 1.05, 2.52], pushK(f, 307, 0.001), { fov: 44 });
// S4 item2: the sofa-carry pair CLIMBS the flight (~3 steps, tracking follow: the look point rides the
// SOFA_CLIMB path so the pair progresses through space) -> closer tracking on "sofá" (f470, 15.66 s);
// sweat at "rodillas" (f488).
const S4a = (f: number) => { const c = SOFA_CLIMB(f / FPS); return dolly([-0.85, 1.15, 2.9], [c.x, c.y + 1.05, c.z], pushK(f, 420, 0.0012), { fov: 44 }); };
const S4b = (f: number) => { const c = SOFA_CLIMB(f / FPS); return dolly([-1.05, 1.3, 3.1], [c.x, c.y + 1.0, c.z], pushK(f, 470, 0.001), { fov: 36 }); };
// S5 item3: buyer + realtor on the bottom landing -> closer on "ascensor" (f625, 20.84 s); "+20 %" card
// pops at "veinte" (22.085 s = f662.6).
const S5a = (f: number) => dolly([0.03, 3.6, -0.6], [0.05, 1.1, 2.5], pushK(f, 557, 0.0012), { fov: 48 });
const S5b = (f: number) => dolly([0.03, 3.45, -0.2], [0.35, 1.2, 2.42], pushK(f, 625, 0.001), { fov: 44 });
// S6 snap: STILL/WORRIED — the BUYER and the FATHER (old, crutches, on the step behind him) share the frame;
// both REMAIN through the interruption cut at f795 + flash (character continuity across the stylized
// transition); the low-angle up-shot keeps them small at the bottom, the well answering.
const S6a = (f: number) => dolly([-1.3, 1.65, 3.2], [0.72, 1.3, 1.15], pushK(f, 735, 0.0008), { fov: 40, roll: 0.073 });
const S6b = (f: number) => dolly([0.35, 0.5, 2.9], [0.25, 5.4, -1.5], pushK(f, 795, 0.002), { fov: 50, roll: 0.035 });
// S7 action: "Cuenta los escalones" — the buyer MARCHES up the flight; tracking follow from the landing ->
// 3/4 higher angle as he climbs ("antes de comprar", f875, 29.2 s)
const S7a = (f: number) => dolly([-0.95, 1.35, 2.9], [0.9, 1.2, 1.3], pushK(f, 834, 0.0012), { fov: 46 });
const S7b = (f: number) => dolly([1.55, 2.5, 2.6], [0.9, 1.95, 0.2], pushK(f, 875, 0.0015), { fov: 42 });
// S8 explanation: the buyer paused mid-flight; camera glides UP the flight on "gravedad" (32.27 s = f968):
// the "pozo estrecho" vertical read.
const S8a = (f: number) => dolly([-0.75, 2.3, 1.9], [0.9, 2.05, -0.85], pushK(f, 915, 0.001), { fov: 40 });
const S8b = (f: number) => dolly([-0.1, 1.05, 2.35], [0.8, 3.7, -1.05], pushK(f, 970, 0.0012), { fov: 46 });
// S9 consequence: "no está barato: está más abajo" — HIGH ANGLE looking DOWN the well at the buyer on the
// steps below; closer down-shot on "abajo" (37.685 s = f1130.6).
const S9a = (f: number) => dolly([0.55, 5.2, -2.75], [0.85, 1.35, 0.45], pushK(f, 1092, 0.0012), { fov: 46 });
const S9b = (f: number) => dolly([0.5, 4.4, -2.5], [0.85, 1.4, 0.45], pushK(f, 1131, 0.0015), { fov: 38 });
// S10 callback: SUBJECT-FIRST — "Vuelve al portal" names the PORTAL door, so the camera glides onto the
// door + plaque (the buyer stands beside it, secondary); final pull-back wide on "veces" (42.005 s = f1260).
const S10a = (f: number) => dolly([-1.5, 2.1, -0.55], [-0.15, 1.35, 3.4], pushK(f, 1176, 0.0015), { fov: 44 });
const S10b = (f: number) => dolly([-1.6, 2.5, -0.35], [-0.05, 1.35, 3.3], pushK(f, 1255, 0.0012), { fov: 46 });

const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },             // low-angle up the stairwell (the hook visual)
    { f: 36, cut: true, s: S1b }, // cut on "euros" (1.165 s -> f35) + price card pop
  ],
  2: [
    { f: 172, s: S2a },           // cut on "pisos" (5.756 s)
    { f: 218, cut: true, s: S2b },// cut on "venta" (6.288 s)
  ],
  3: [
    { f: 251, s: S3a },           // cut on "Uno" (8.374 s)
    { f: 307, cut: true, s: S3b },// cut on "escalera" (10.223 s)
  ],
  4: [
    { f: 420, s: S4a },           // cut on "Dos" (14.001 s)
    { f: 470, cut: true, s: S4b },// cut on "sofá" (15.663 s)
  ],
  5: [
    { f: 557, s: S5a },           // cut on "Tres" (18.574 s)
    { f: 625, cut: true, s: S5b },// cut on "ascensor" (20.835 s)
  ],
  6: [
    { f: 735, s: S6a },           // cut on "día" (24.493 s): still/worried sit
    { f: 795, cut: true, s: S6b },// INTERRUPTION CONFIRM: hard cut at "malo…" end + 0.06 (26.5 s), flash f797
  ],
  7: [
    { f: 834, s: S7a },           // cut on "escalones" (27.776 s)
    { f: 875, cut: true, s: S7b },// cut on "comprar" (28.773 s)
  ],
  8: [
    { f: 915, s: S8a },           // cut on "escalera" (30.557 s)
    { f: 970, dur: 30, s: S8b },  // glide UP the flight, centred on "gravedad" (32.272 s = f968)
  ],
  9: [
    { f: 1092, s: S9a },          // cut on "barato" (36.421 s): high angle down the well
    { f: 1131, cut: true, s: S9b },// cut on "abajo" (37.685 s)
  ],
  10: [
    { f: 1176, s: S10a },         // push onto the PORTAL door: "Vuelve" 39.186 s = f1175.6, "portal" 39.704 s
                                  // = f1191; the dolly push carries the door in subject-first
    { f: 1255, dur: 24, s: S10b },// final pull-back wide: "veces" 42.005 s = f1260.2
  ],
};

// kicks: the image offset flips sign every frame (~3 px at 720p per unit), decays to 0 in 7 f.
// Both land on the snap-interruption confirm window (cut at 26.5 s, confirm ≤ 27.77 s).
const KICKS: [number, number][] = [[10.68, 0.7], [26.5, 1.3], [27.15, 0.85]];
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
  { f: 0, cInf: 0 },                                     // low-angle up: everything sharp (vertical depth reads)
  { f: 36, cInf: 9, focus: () => [-0.75, 1.05, 2.75] },  // buyer + price card
  { f: 172, cInf: 8, focus: () => [-0.4, 1.0, 2.5] },    // setup wide
  { f: 218, cInf: 11, focus: () => [-0.4, 1.0, 2.5] },
  { f: 251, cInf: 7, focus: (f) => { const p = FF_ENTRY(f / FPS); return [0.175, 0.75, p.cardZ]; }, }, // firefighters + stretcher (tracking the entry walk)
  { f: 307, cInf: 11, focus: (f) => { const p = FF_ENTRY(f / FPS); return [0.175, 0.75, p.cardZ]; }, },
  { f: 420, cInf: 7, focus: (f) => { const c = SOFA_CLIMB(f / FPS); return [c.x, c.y + 1.1, c.z]; } },  // sofa pair climbing (tracking)
  { f: 470, cInf: 11, focus: (f) => { const c = SOFA_CLIMB(f / FPS); return [c.x, c.y + 1.1, c.z]; } },
  { f: 557, cInf: 8, focus: () => [0.05, 1.1, 2.5] },    // buyer + realtor (high centre-gap angle)
  { f: 625, cInf: 12, focus: () => [0.35, 1.2, 2.42] },
  { f: 735, cInf: 11, focus: () => [0.72, 1.3, 1.15] },  // worried buyer + the father on the step behind (dutch)
  { f: 795, cInf: 0 },                                   // interruption confirm: everything sharp (flash reads)
  { f: 834, cInf: 7, focus: () => [0.9, 1.2, 1.3] },     // march up
  { f: 875, cInf: 9, focus: () => [0.9, 1.95, 0.2] },
  { f: 915, cInf: 8, focus: () => [0.9, 2.05, -0.85] },  // paused mid-flight
  { f: 970, dur: 30, cInf: 10, focus: () => [0.8, 3.7, -1.05] }, // "pozo" vertical read
  { f: 1092, cInf: 0 },                                  // high angle down: everything sharp
  { f: 1131, cInf: 8, focus: () => [0.85, 1.4, 0.45] },
  { f: 1176, cInf: 9, focus: () => [-0.15, 1.35, 3.4] }, // subject-first: lens ON the portal door
  { f: 1255, cInf: 0 },                                  // closing wide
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
