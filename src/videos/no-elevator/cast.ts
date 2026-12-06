// no-elevator cast: the stairwell CAST as lit flat sprites in the 3D shaft. Protagonist = prospective BUYER
// (navy jacket); supporting: two FIREFIGHTERS carrying a STRETCHER (item-1 vignette: the stretcher card is
// mounted TILTED between them — it doesn't make the narrow turn), a sofa-carry pair (item 2: BUYER + CARRIER
// under a sofa card on their shoulders, sweating, knee-buckle faces) and the REALTOR (item 3). Each frame the
// characters ask for a drawing (a key + a draw call); the pool keeps one canvas per distinct drawing. The card is
// a yaw-only billboard shaded by cardShade() and stands on a soft multiply contact blob. Cards and blobs live on
// the NOINK layer so the world ink pass never outlines their quads. Device cards (price / 6 / sofa / stretcher /
// +20 %) are SOLID NOINK cards (quake60 ink-leak fix: they write depth so the world ink can't cross them).
import * as THREE from "three";
import { Pen, BUYER, FIRE1, FIRE2, CARRIER, REALTOR, FATHER, bodyFront, fxShadow, fxContact, fxDrip, fxPrice, fxSix, fxSofa,
  fxStretcher, fxPlus20, INK, type Expr, type FrontOpts, type ItemKind, type Outfit } from "./toon";
import { FPS, SHOTS, smooth, clamp01, FF_ENTRY, SOFA_CLIMB } from "./story";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);

/** lit flat character: cardShade() material, receives shadows, silhouette via the cut-out depth card */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px seams on blurred far cards
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out or soft see-through */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean; opacity?: number; solid?: boolean };
/** sun = world direction TOWARD the sun (optional: fixed interior sun used when absent) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const q = (v: number, n = 120) => Math.round(v * n) / n;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1080x1920 frame */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1620, 2700, 2.7] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light (fixed interior sun: daylight through the right-wall windows at +x) ----------------
const SUN = new THREE.Vector3(0.72, 0.5, 0.2).normalize();
const tmp = new THREE.Vector3();
const light2D = (mirror: boolean) => {
  const sx = SUN.x * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
/** expression swap times (s) per shot: blink across the change */
const SWAPS: Record<number, number[]> = {
  1: [1.15, 3.4],  // "euros" price shock, then settle
  2: [7.4],        // "no lo tiene" worry
  3: [11.15],      // shock at the clank -> resigned (blink covers the swap)
  4: [16.26],      // "rodillas" knee-buckle
  5: [22.0],       // "veinte" reaction
  6: [25.77],      // "malo…" the snap
  8: [34.5],       // "peldaño" spent
  10: [41.4],      // "pagar" resolve
};
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

/** one character drawing in the 600 x 1000 design space, sized by camera distance; `who` separates the pool keys
 *  per cast member (BUYER / FIRE1 / FIRE2 / CARRIER / REALTOR). */
const person = (cam: CamInfo, who: string, o: Outfit, x: number, y: number, z: number, fo: FrontOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2 * scale, z)) / scale;
  const [w, h, k] = tier(d);
  const light = light2D(false);
  const f2: FrontOpts = { ...fo, light, seed: 5 };
  const key = `F|${who}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, tierKey: `${w}`,
    draw: (p) => bodyFront(p, o, f2),
    size: [w, h, k],
  };
};

/** contact shadow under a standing card (multiply, blue-violet): tight pool under the feet + a soft tail away
 *  from the window sun; y0 = the surface the figure stands ON (step tread / landing). */
const CONTACT: [number, number, number] = [0.2, 0.21, 0.33];
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y0: number, z: number, sc = 1, k = 1) => {
  const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
  const tc = hexOf(TAIL, k);
  out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y0 + 0.018, z: z + oz * c,
    w: 0.72 * sc, h, flat: true, rot });
  const cc = hexOf(CONTACT, k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y0 + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- stairwell geometry helpers (mirror world.ts constants) ----------------
/** tread top y of the flight step under z (flight rises 0.2 per 0.3 m tread from z 2.0 up-slope to z -2.2);
 *  z >= 2.0 (the bottom landing) is the ground. */
const stepY = (z: number) => {
  if (z >= 2.0) return 0;
  const i = Math.floor((2.0 - z) / 0.3);
  return Math.min(2.8, 0.2 * (i + 1));
};

// ---------------- cast by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };

/** occlusion rule: a character card is a ~0.97 m wide billboard (x0.75 scale -> 0.73 m, corners reach ~0.37 m
 *  from the spot). Flight treads span x 0.15..1.75, railing line at x ~0.19, walls at x = +-1.75. Every spot
 *  keeps the whole card clear of the railing and the walls; standing spots sit ON a tread (card base = tread top).
 *  Spots: S1/S2/S10 bottom landing (z 2.0..3.4, ground), S4/S7/S8/S9 ON flight treads at x ~0.55..1.25,
 *  S5 bottom landing, S6a standing on the tread at z 0.95. */
type Spot = { x: number; z: number; scale?: number };

const exprAt = (id: number, t: number): Expr => {
  switch (id) {
    case 1: return t < 1.15 ? "neutral" : t < 3.4 ? "shock" : "smile_closed"; // price shock on "euros"
    case 2: return t < 7.4 ? "neutral" : "nervous";                            // "no lo tiene"
    case 4: return "pained";                                                   // knee-buckle under the sofa
    case 5: return t < 22.0 ? "neutral" : "smile_closed";
    case 6: return t < 25.77 ? "nervous" : "pained";                           // "malo…" hand to face
    case 7: return "stern";                                                    // counting, determined
    case 8: return t < 34.5 ? "neutral" : "dry";                               // spent by "peldaño"
    case 9: return "nervous";
    default: return t < 41.4 ? "neutral" : "smile_closed";
  }
};

// ---------------- dramatization cards (NOINK, camera-facing; pop like the captions) ----------------
/** pop timeline: hidden before t0; ~4 f settle-in (scale 1.15 -> 1, opacity 0 -> 1); hold; ease out over `out` s */
const popScale = (t: number, t0: number, hold: number, out: number): { s: number; o: number } | null => {
  if (t < t0 || t >= t0 + hold + out) return null;
  const fi = (t - t0) * FPS;
  const inS = 1.15 - 0.15 * smooth(Math.min(1, fi / 4));
  const op = Math.min(1, fi / 2);
  const tail = t >= t0 + hold ? smooth(clamp01((t0 + hold + out - t) / out)) : 1;
  return { s: inS * (0.9 + 0.1 * tail), o: op * tail };
};

/** where the buyer stands per shot (words.json beats); motion shots override below */
const SPOT: Record<number, Spot> = {
  1: { x: -0.75, z: 2.75 },  // bottom landing by the portal (front wall z 3.4, door x -0.55..0.55)
  2: { x: -0.4, z: 2.5 },    // landing, flight filling the frame behind
  4: { x: 0.55, z: 0.66 },   // carrying the sofa, standing on flight step 4 (tread top y 1.0, z 0.5..0.8)
  5: { x: -0.35, z: 2.55 },  // with the realtor on the landing
  6: { x: 1.0, z: 0.95 },    // worried on flight step 3, shifted right so the father two-shot fits (dutch)
  7: { x: 0.9, z: 1.7 },     // marching up the flight (z animated below)
  8: { x: 0.9, z: -0.85 },   // paused mid-flight on step 8 (tread top y 1.8, z -0.7..-1.0)
  9: { x: 0.9, z: 0.35 },    // below the high-angle lens, on step 5 (tread top y 1.2, z 0.2..0.5)
  10: { x: -0.55, z: 2.6 },  // beside the portal door (callback, subject-first: the door is the subject)
};

/** which item the realtor brandishes and the reach window (s), keyed to the words that name it */
const ITEM: Record<number, { kind: ItemKind; t0: number; t1: number }> = {
  5: { kind: "papers", t0: 19.45, t1: 20.4 }, // "al revender": the folder comes up
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, _b: unknown, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const pushBuyer = (x: number, y: number, z: number, fo: FrontOpts, sc = 0.75) => {
    out.places.push(person(cam, "buyer", BUYER, x, y, z, fo, sc));
    blob(out, x, y, z, sc);
  };

  // ---- device cards helper: solid -> hard alphaTest material that WRITES DEPTH, so the world ink pass (which
  // only knows the world buffer) cannot draw stair/railing ink lines across the card (quake60 ink-leak fix) ----
  const card = (key: string, cw: number, ch: number, draw: (p: Pen) => void, cx: number, cy: number, cz: number,
    w: number, h: number, p: { s: number; o: number }, rot = 0) => {
    out.fx.push({ key: `${key}|${q(p.s, 30)}`, cw, ch, draw, x: cx, y: cy, z: cz, w: w * p.s, h: h * p.s, solid: true, rot });
  };

  if (id === 3) {
    // ITEM 1 (4-phase mini-narrative, FF_ENTRY): A walk in through the portal already carrying -> B ATTEMPT:
    // advance to the flight foot, stretcher nose-up -> C COLLISION at "escalera" (10.68 s): hard stop, recoil,
    // tilt slaps down (+ the camera kick) -> D DEFEAT: lower it nearly flat and slump (gritted faces stay in
    // frame; the S4 cut carries them out). The card tracks the pair (shared-prop rule); the "6" card pops at
    // "bomberos" (12.351 s).
    const e = FF_ENTRY(t);
    const expr3: Expr = t < 10.68 ? (Math.sin(t * 3.1) > 0 ? "pained" : "nervous")
      : t < 11.15 ? "shock"                                   // surprised at the clank
      : "dry";                                                // resigned defeat
    const slump = smooth(clamp01((t - 11.1) / 0.5));          // resigned slump: shoulders drop smoothly
    const mode3: FrontOpts["mode"] = e.moving ? "stroll" : "stand";
    out.places.push(person(cam, "fire1", FIRE1, e.x1, e.y1, e.z1,
      { expr: expr3, blink: lidAt(t, 31, SWAPS[3] ?? []), gripDown: true, facing: 1, mode: mode3, phase: e.phase, tilt: 8 * slump }, 0.72));
    blob(out, e.x1, e.y1, e.z1, 0.72);
    out.places.push(person(cam, "fire2", FIRE2, e.x2, e.y2, e.z2,
      { expr: expr3, blink: lidAt(t, 32, SWAPS[3] ?? []), gripDown: true, facing: -1, mode: mode3, phase: e.phase, tilt: 8 * slump }, 0.72));
    blob(out, e.x2, e.y2, e.z2, 0.72);
    card("stretcher", 620, 240, fxStretcher, e.cardX, e.cardY, e.cardZ, 1.4, 0.54, { s: 1, o: 1 }, e.cardTilt);
    const p6 = popScale(t, 12.32, 0.6, 0.3); // "6" at "bomberos" (12.351 s), above the helmets
    if (p6) card("six", 320, 320, fxSix, 0.14, 1.9, e.cardZ, 0.4, 0.4, p6);
    return out;
  }

  if (id === 4) {
    // ITEM 2 (locomotion): the sofa-carry pair CLIMBS the flight (~3 steps across the shot, SOFA_CLIMB:
    // planted-step y jumps + march bob/sway) — real carrying progression, never a static hold. The sofa card
    // tracks the pair; sweat drips fall at "rodillas" (16.262 s = f487.9) from under the moving sofa.
    const c = SOFA_CLIMB(t);
    const fo = (e: Expr, i: number): FrontOpts => ({ expr: e, blink: lidAt(t, 40 + i, SWAPS[4]), carry: true, mode: "march", phase: c.phase, lift: 90 });
    const xb = c.x - 0.29, xc = c.x + 0.29, zc = c.z;
    out.places.push(person(cam, "buyer", BUYER, xb, c.y, zc, fo("pained", 0), 0.75));
    blob(out, xb, c.y, zc, 0.75);
    out.places.push(person(cam, "carrier", CARRIER, xc, c.y, zc + 0.02, fo("pained", 1), 0.75));
    blob(out, xc, c.y, zc + 0.02, 0.75);
    if (t >= 14.05 && t < 18.4) card("sofa", 560, 340, fxSofa, c.x, c.y + 1.72, zc - 0.08, 1.35, 0.82, { s: 1, o: 1 }, -0.05);
    if (t >= 16.26 && t < 17.4) { // sweat falling from under the moving sofa at "rodillas"
      for (const [dx, ph] of [[xb - 0.17, 0], [xc + 0.16, 0.4]] as const) {
        const u = ((t - 16.26 + ph) % 0.85) / 0.85;
        const o = Math.min(1, u * 6) * (1 - smooth(clamp01((u - 0.72) / 0.28)));
        if (o <= 0.02) continue;
        card("drip", 128, 200, fxDrip, dx, c.y + 1.5 - 0.5 * u, zc - 0.08, 0.09, 0.14, { s: 1, o });
      }
    }
    return out;
  }

  if (id === 5) {
    // ITEM 3: buyer + realtor on the bottom landing; realtor brandishes the folder at "revender" (19.438 s);
    // "+20 %" arrow card pops at "veinte" (22.085 s = f662.6).
    const item = ITEM[5];
    const k = item ? clamp01((t - item.t0) / Math.max(0.2, item.t1 - item.t0)) : 0;
    out.places.push(person(cam, "realtor", REALTOR, 0.7, 0, 2.4, { expr: "grin", blink: lidAt(t, 51, SWAPS[5]), prop: ["item", "papers", q(k, 60)] }, 0.78));
    blob(out, 0.7, 0, 2.4, 0.78);
    const spot = SPOT[5];
    pushBuyer(spot.x, 0, spot.z, { expr: exprAt(5, t), blink: lidAt(t, 50, SWAPS[5]) });
    const p20 = popScale(t, 22.06, 1.1, 0.35); // "+20 %" at "veinte" (22.085 s)
    if (p20) card("plus20", 640, 460, fxPlus20, 0.18, 2.05, 2.42, 0.62, 0.45, p20);
    return out;
  }

  // ---- buyer shots (1, 2, 6, 7, 8, 9, 10) ----
  const spot = SPOT[id] ?? SPOT[1];
  let x = spot.x, z = spot.z, y = 0;
  let mode: FrontOpts["mode"] = "stand";
  let phase = 0;
  let look = 0;
  const sc = spot.scale ?? 0.75;
  const fo: FrontOpts = { mode, phase, expr: exprAt(id, t), blink: lidAt(t, id, SWAPS[id]), look, lift: 90 };

  if (id === 7) {
    // ACTION: the buyer marches UP the flight; z runs 1.7 -> -0.2 over the shot, y follows the tread tops.
    const u = clamp01((t - 27.78) / 2.6);
    z = 1.7 - 1.9 * u;
    y = stepY(z);
    const steps = Math.max(0, (1.7 - z) / 0.3);
    phase = (0.5 * steps) % 1;
    mode = "march";
  }
  if (id === 6) {
    // SNAP (still/worried): the buyer stands on the tread, hand comes UP TO THE FACE on "malo…" (25.77 s).
    // CHARACTER CONTINUITY: the buyer AND the father both remain visible through the interruption cut
    // (f795) + flash — nobody vanishes across the stylized transition; the low-angle up-shot keeps them
    // small at the bottom while the well answers. The father exits with the S7 shot cut.
    y = stepY(z);
    look = -0.5;
    fo.handFace = smooth((t - 25.77) / 0.5);
  }
  if (id === 8) y = stepY(z);
  if (id === 9) y = stepY(z);
  fo.mode = mode; fo.phase = phase;
  pushBuyer(x, y, z, fo, sc);

  if (id === 6) {
    // the FATHER: old (gray hair, stout, slight hunch via tilt) and on CRUTCHES (Outfit.crutches), standing
    // on step 2 behind the buyer (deep enough that the two-shot fits the S6a frame); his card footprint
    // includes the crutch tips (occlusion contract). He is on BOTH sides of the flash cut and leaves only
    // with the S7 shot cut.
    const fy = stepY(0.6);
    out.places.push(person(cam, "father", FATHER, 0.65, fy, 0.6,
      { expr: "pained", blink: lidAt(t, 61, SWAPS[6] ?? []), tilt: 5, facing: -1 }, 0.7));
    blob(out, 0.65, fy, 0.6, 0.7);
  }

  // ---- device cards on the buyer shots ----
  if (id === 1) {
    const p = popScale(t, 1.15, 2.0, 0.4); // HOOK: the 190.000 € price card at "euros" (1.165 s)
    if (p) card("price", 900, 320, fxPrice, x, y + 1.72, z - 0.06, 1.15, 0.41, p);
  }
  return out;
};

export { FPS };
