// dim-sum cast: the restaurant TABLE as lit flat sprites in the 3D hall. Protagonist = NARRATOR (mustard sweater,
// seated on a chair at the far side); supporting: FRIEND_L (pours the tea), FRIEND_R (reacts at the snap) and the
// WAITER at the trolley. The narration's physical claims are STAGED, not described (NARRATION.md E1-E4):
//   hook        pot pours (world potTilt + stream) -> the two-finger tap close-up (fxTapHand + tapAt)
//   item1       friend tilts the pot -> the narrator answers with two fingers ON the word "gracias"
//   item2       prop-only insert: chopsticks (world chopB) descend into bao B, stand upright, steam curls (incense)
//   item3       the cart is there, the waiter presents a steamer, the narrator asks with an open palm, his
//               chopsticks stay FLAT on the rest; card "HAR GOW · SIU MAI" at "cesta"
//   snap        raise (23.0) -> PLANT at "Clavé" 23.552 (world chopA + camera kick) -> table silence: every head
//               turns, faces freeze; hard cut + flash confirms "mesa…" at 26.43 s
//   action      the sticks come down from the bao and are laid across the rest
//   consequence the cup cools (prop-only insert)
//   callback    the two-finger tap returns on the same lens/angle as the hook; the friend refills
// Poses are EXCLUSIVE (toon.ts POSE CONTRACT): each seated character is in exactly ONE two-arm chair pose.
// Shared props never intersect a character card: the tap hand card and the device cards sit ON/ABOVE the tabletop
// plane, in front of the seated cards (they are NOINK cards, so the world ink pass never outlines their quads).
import * as THREE from "three";
import { Pen, NARRATOR, FRIEND_L, FRIEND_R, WAITER, bodyFront, fxShadow, fxContact, fxItemBadge, fxAgeCard, fxBasketCard, fxRipple, type Expr, type FrontOpts, type Outfit } from "./toon";
import { FPS, SHOTS, smooth, clamp01, tapAt, WAITER_P } from "./story";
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
// OCCLUSION (dim-sum): hero table (0, 0.75, 0) r 0.62 occupies z -0.62..0.62. The narrator's card plane is at
// z = -0.70, i.e. entirely BEYOND the table's far rim z -0.62 (never inside it); the friends' planes at z -1.35
// are 0.73 m beyond that rim and their cards are depth-staggered 0.65 m behind the narrator's (no plane crossing). The waiter at (3.0, 0, -0.05) clears the trolley AABB
// (x 1.78..2.62, z 0.21..0.89). Device cards float >= 0.6 m above the tabletop; the tap hand card lies ON the
// tabletop plane (y bottom 0.79) in front of the seated cards.
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean; opacity?: number; solid?: boolean };
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const q = (v: number, n = 120) => Math.round(v * n) / n;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1080x1920 frame */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1620, 2700, 2.7] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light (fixed warm sun through the left-wall window: toward +x) ----------------
const SUN = new THREE.Vector3(0.82, 0.46, 0.28).normalize();
const tmp = new THREE.Vector3();
const light2D = (mirror: boolean) => {
  const sx = SUN.x * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

// ---------------- life: blinks and reaction timing ----------------
const LEAD = 2 / FPS;
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = {
  1: [0.9, 3.6],   // the legend lands
  2: [6.4],        // leaning in
  3: [11.0, 12.2], // tea served, then the thanks tap
  5: [19.2, 20.9], // the cart, the basket
  6: [23.55, 25.42, 26.43], // plant, silence, confirm
  7: [28.3, 30.2],
  8: [32.23],
  10: [39.6, 42.2],
};
const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13));
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

/** one character drawing in the 600 x 1000 design space, sized by camera distance; `who` separates the pool keys */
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

/** contact shadow under a seated/standing card (multiply, blue-violet): tight pool + soft tail away from the window */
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

// ---------------- cast by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };
export const SEAT = {
  narrator: { x: 0.0, z: -0.70, s: 0.95 },
  // friends on the far arc BEHIND the narrator (depth-staggered): their planes sit at z -1.35, i.e. 0.73 m
  // behind the narrator's plane and 0.73 m beyond the table's far rim, so no card ever crosses the table volume
  // and the three heads read side by side inside the wide lens (no frame-edge clipping).
  friendL: { x: -0.64, z: -1.35, s: 0.82 },
  friendR: { x: 0.64, z: -1.35, s: 0.82 },
  waiter: { x: WAITER_P.x, z: WAITER_P.z, s: WAITER_P.s },
};

/** pop timeline for device cards: hidden before t0; ~4 f settle-in (scale 1.15 -> 1); hold; ease out over `out` s */
const popScale = (t: number, t0: number, hold: number, out: number): { s: number; o: number } | null => {
  if (t < t0 || t >= t0 + hold + out) return null;
  const fi = (t - t0) * FPS;
  const inS = 1.15 - 0.15 * smooth(Math.min(1, fi / 4));
  const op = Math.min(1, fi / 2);
  const tail = t >= t0 + hold ? smooth(clamp01((t0 + hold + out - t) / out)) : 1;
  return { s: inS * (0.9 + 0.1 * tail), o: op * tail };
};

/** narrator expressions, beat by beat (reactions land 0-3 f before their word) */
const narratorExpr = (id: number, t: number): Expr => {
  switch (id) {
    case 1: return "smile";
    case 2: return t < 6.4 ? "smile" : "grin";                 // first dim sum: leaning in
    case 3: return t < 11.0 ? "smile" : t < 12.2 ? "neutral" : "grin"; // thanked, pleased
    case 5: return t < 19.2 ? "neutral" : "grin";              // the cart: asks with an open palm
    case 6: return t < 23.55 ? "neutral" : t < 25.42 ? "nervous" : "freeze";
    case 7: return t < 28.3 ? "nervous" : t < 30.2 ? "stare" : "smile_closed";
    case 8: return t < 32.23 ? "stare" : "smile_closed";
    case 10: return t < 39.6 ? "neutral" : "grin";
    default: return "neutral";
  }
};
const friendExpr = (id: number, t: number, i: number): Expr => {
  if (id === 6) return t < 25.42 ? (i === 0 ? "nervous" : "shock") : "stare";
  if (id === 3) return t < 11.0 ? "neutral" : i === 0 ? "smile_closed" : "smile";
  if (id === 5) return "smile";
  if (id === 8) return t < 32.23 ? "neutral" : "smile_closed";
  if (id === 10) return "smile_closed";
  return i === 0 ? "smile" : "grin";
};



/** everything with a face (and the device props) in shot `id` at time t */
export const stage = (id: number, t: number, _b: unknown, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  // slot 1 keeps the trio out of the table insert (the legend pour) but the S1c tap close-up NEEDS the face +
  // tap hand: it used to be empty (a table-and-wall frame with no character; the designed fxTapHand card is
  // never placed), so the trio comes back on the 3.57 s cut.
  const showTrio = !(id === 1 && t > 0.34 && t < 3.57);
  const push = (who: string, o: Outfit, seat: { x: number; z: number; s: number }, fo: FrontOpts) => {
    out.places.push(person(cam, who, o, seat.x, 0, seat.z, fo, seat.s));
    blob(out, seat.x, 0, seat.z, seat.s);
  };
  const tapp = tapAt(t);

  // ---- item 2 (rule illustration) and the consequence cup are prop-only inserts: no character in the insert ----
  if (id === 4 || id === 9) {
    if (id === 4) {
      const p2 = popScale(t, 14.10, 0.7, 0.3); // item cue 2 on "Dos"
      if (p2) out.fx.push({ key: `n2|${q(p2.s, 30)}`, cw: 200, ch: 200, draw: (pp) => fxItemBadge(pp, 2), x: -0.02, y: 1.44, z: 0.50, w: 0.24 * p2.s, h: 0.24 * p2.s, solid: true });
    }
    return out;
  }

  // ---- seated trio ----
  const nExpr = narratorExpr(id, t);
  const nBase: FrontOpts = { mode: "chair", expr: nExpr, blink: lidAt(t, 11, SWAPS[id]), look: id === 8 ? -0.4 : 0 };
  if (id === 1 || id === 3 || id === 10) nBase.tapFingers = tapp;
  if (id === 5) nBase.ask = smooth(clamp01((t - 19.1) / 0.5)) * (0.75 + 0.25 * Math.sin(t * 2.1));
  if (id === 6) {
    // raise at 23.0 -> the hand drives down as the sticks plant at "Clavé" (23.552); then it rests on the table
    const raise = smooth(clamp01((t - 23.0) / 0.32));
    const plant = smooth(clamp01((t - 23.44) / 0.12));
    nBase.chopHand = Math.max(0, raise * (1 - 1.25 * plant));
    nBase.tilt = -3 * (1 - plant) * raise; // leans in over the bao
  }
  if (id === 7) {
    // still holding the sticks as they come free, then both hands settle on the table (the sticks lie on the rest)
    nBase.chopHand = t < 28.3 ? 0.55 * (1 - smooth(clamp01((t - 27.6) / 0.6))) : 0;
    nBase.tilt = 2;
  }
  if (id === 8) nBase.tilt = 3; // head down, then the small nod
  if (showTrio) push("narrator", NARRATOR, SEAT.narrator, nBase);

  if (id !== 1 || showTrio) {
    // friend L: pours the tea (item 1 and the callback refill), otherwise watches the table
    const pourL = (id === 3 && t > 10.5 && t < 13.2) || (id === 10 && t > 39.7);
    push("friendL", FRIEND_L, SEAT.friendL, {
      mode: "chair", expr: friendExpr(id, t, 0), blink: lidAt(t, 21, SWAPS[id]), look: id === 3 ? 1 : 0,
      ask: id === 3 || id === 10 ? (pourL ? 0.92 : 0.35) : 0,
      tilt: id === 3 && pourL ? -4 : 0,
    });
    // friend R: reacts at the snap, then stares
    push("friendR", FRIEND_R, SEAT.friendR, {
      mode: "chair", expr: friendExpr(id, t, 1), blink: lidAt(t, 31, SWAPS[id]), look: id === 6 ? -0.7 : 0,
    });
  }

  // ---- waiter: holds the pot for the hook / setup / item 1 (his hand dot IS the pot handle, story.ts POT_HOLD);
  // ---- at the trolley for item 3. Present from each shot's first frame (continuity).
  if (id === 1 || id === 2 || id === 3 || id === 5) {
    const atCart = id === 5;
    const wx = atCart ? 3.0 : SEAT.waiter.x, wz = atCart ? -0.05 : SEAT.waiter.z, ws = atCart ? 0.80 : SEAT.waiter.s;
    out.places.push(person(cam, "waiter", WAITER, wx, 0, wz, {
      mode: "stand", expr: atCart ? "smile" : "neutral", blink: lidAt(t, 41, SWAPS[id]),
      ask: atCart ? 0.85 : 0,
      pourHold: atCart ? undefined : 1,
    }, ws));
    blob(out, wx, 0, wz, ws);
  }

  // ---- device cards + the tap hand (solid NOINK cards, pop like the captions) ----
  const card = (key: string, cw: number, ch: number, draw: (p: Pen) => void, cx: number, cy: number, cz: number,
    w: number, h: number, p: { s: number; o: number }, rot = 0) => {
    out.fx.push({ key: `${key}|${q(p.s, 30)}`, cw, ch, draw, x: cx, y: cy, z: cz, w: w * p.s, h: h * p.s, solid: true, rot });
  };
  if (id === 1) {
    const p = popScale(t, 0.30, 1.95, 0.4); // "300 AÑOS" at "emperador" (0.323 s)
    if (p) card("age", 760, 300, fxAgeCard, 0.45, 1.55, -0.44, 0.44, 0.174, p);
  }
  if (id === 3) {
    const p = popScale(t, 9.69, 0.75, 0.3); // item cue 1 on "Uno"
    if (p) card("n1", 200, 200, (pp) => fxItemBadge(pp, 1), 0.62, 1.42, -0.40, 0.24, 0.24, p);
  }
  if (id === 5) {
    const p3 = popScale(t, 18.29, 0.65, 0.28); // item cue 3 on "Tres"
    if (p3) card("n3", 200, 200, (pp) => fxItemBadge(pp, 3), 2.10, 1.78, 0.55, 0.24, 0.24, p3);
    const pb = popScale(t, 20.75, 1.55, 0.4); // "HAR GOW · SIU MAI" at "cesta" (20.780)
    if (pb) card("basket", 800, 440, fxBasketCard, 1.62, 1.55, 1.02, 0.42, 0.231, pb);
    // (the narrator's open palm is his own in-card arm chain: nBase.ask above — no floating hand card)
  }
  if (id === 6) {
    // the table also answers: the sticks are the world prop; the camera kick + flash land the contact
    const ring = t > 26.35 && t < 26.9 ? smooth(clamp01((t - 26.35) / 0.5)) : 0;
    if (ring > 0) out.fx.push({ key: `ripple6|${q(ring, 20)}`, cw: 400, ch: 400, draw: (p) => fxRipple(p, ring), x: -0.05, y: 0.80, z: -0.36, w: 0.34, h: 0.34, soft: false, opacity: 1 - ring });
  }
  if (id === 10) {
    // tea ripple in the cup on "golpean" (42.117)
    const rk = clamp01((t - 42.10) / 0.55);
    if (rk > 0 && rk < 1) out.fx.push({ key: `rippleC|${q(rk, 24)}`, cw: 400, ch: 400, draw: (p) => fxRipple(p, rk), x: -0.05, y: 0.80, z: -0.36, w: 0.32, h: 0.32, soft: false, opacity: 0.85 });
  }

  return out;
};

export { FPS };
