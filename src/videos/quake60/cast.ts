// quake60 cast: ONE protagonist (STYLE_BIBLE stickman) as a lit flat sprite in the 3D interior. Each frame the
// character asks for a drawing (a key + a draw call); the pool keeps one canvas per distinct drawing. The card is
// a yaw-only billboard shaded by cardShade() and stands on a soft multiply contact blob. Cards and blobs live on
// the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import { Pen, HERO, bodyFront, fxShadow, fxContact, fxBeam, fxBeamCore, fxDrip, fxBig5, fxTresDias, rrect, INK,
  type Expr, type FrontOpts, type ItemKind } from "./toon";
import { FPS, SHOTS, smooth, clamp01, BLACKOUT0, BEAM0, SNAP_T } from "./story";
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

// ---------------- light (fixed interior sun: daylight through the window at -z) ----------------
const SUN = new THREE.Vector3(0.35, 0.62, -0.7).normalize();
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
  1: [2.4, 3.9],  // "sesenta segundos" nervous, "diez" shock
  2: [10.0],      // phone grabbed -> calm
  8: [28.09],     // snap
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

/** one character drawing in the 600 x 1000 design space, sized by camera distance */
const person = (cam: CamInfo, x: number, y: number, z: number, fo: FrontOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2 * scale, z)) / scale;
  const [w, h, k] = tier(d);
  const light = light2D(false);
  const f2: FrontOpts = { ...fo, light, seed: 5 };
  const key = `F|hero|${fkey(f2)}`;
  return {
    key, x, y, z, scale, tierKey: `${w}`,
    draw: (p) => bodyFront(p, HERO, f2),
    size: [w, h, k],
  };
};

/** contact shadow under a standing card (multiply, blue-violet): tight pool under the feet + a soft tail away
 *  from the window sun */
const CONTACT: [number, number, number] = [0.2, 0.21, 0.33];
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
  const tc = hexOf(TAIL, k);
  out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
    w: 0.72 * sc, h, flat: true, rot });
  const cc = hexOf(CONTACT, k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- hero by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };

/** where the hero stands, per shot (words.json beats) */
type HeroSpot = { x: number; z: number; scale?: number };
// Occlusion rule: the card is a ~0.97 m wide billboard centred on the spot; its corners reach ~0.5 m from the
// spot in xz (rotated toward the lens). Every spot keeps the whole card clear of furniture volumes:
// table x 1.65..3.15 / z -3.05..-2.15, bed x -3.9..-1.4 / z 1.0..4.4, nightstand x -1.15..-0.45 / z 4.0..4.7,
// shelf x >= 3.88 / z -1.9..-0.7. Never place the card plane inside a solid box.
const SPOT: Record<number, HeroSpot> = {
  1: { x: 0.3, z: -1.2 },
  2: { x: 1.55, z: -1.7 },   // in front of the table, clear of its front edge (z -2.15)
  3: { x: 3.2, z: -1.15 },
  4: { x: -0.75, z: 3.5 },   // beside the nightstand, clear of the bed edge (x -1.4)
  5: { x: 2.0, z: -1.65 },   // in front of the table, clear of its front edge
  6: { x: 3.15, z: -1.05 },
  7: { x: 0.35, z: -1.35 },
  8: { x: 0.35, z: -1.35 },  // runs to (1.5, -1.8), stopping short of the table front edge
  9: { x: -0.4, z: 1.5 },    // central, clear of the bed edge (x -1.4) AND the shoes at the bedside (z 2.5..2.88)
};
/** which item he grabs and the reach window (s), keyed to the words that name each item */
const ITEM: Record<number, { kind: ItemKind; t0: number; t1: number }> = {
  2: { kind: "phone", t0: 8.9, t1: 9.95 },     // "el teléfono"
  3: { kind: "bottle", t0: 13.55, t1: 14.0 },  // "el agua"
  4: { kind: "papers", t0: 17.25, t1: 17.93 }, // "los documentos"
  5: { kind: "meds", t0: 21.05, t1: 21.86 },   // "tus medicamentos"
  6: { kind: "flash", t0: 24.5, t1: 25.04 },   // "la linterna"
};

const exprAt = (id: number, t: number): Expr => {
  switch (id) {
    case 1: return t < 2.4 ? "neutral" : t < 3.9 ? "nervous" : "shock";
    case 2: return t < 10.0 ? "neutral" : "smile_closed";
    case 3: return t < 14.0 ? "neutral" : t < 15.05 ? "smile" : "dry"; // dehydrated at "no se perdonan"
    case 4: return t < 17.93 ? "neutral" : "smile";
    case 5: return t < 21.86 ? "neutral" : "smile";
    case 6: return t < 25.04 ? "neutral" : t >= BLACKOUT0 ? "nervous" : "smile"; // groping in the dark
    case 7: return "shock";                       // the cut-off "tú..." (in the dark, beam on)
    case 8: return "shock";
    default: return t < 36.0 ? "smile" : "smile_closed";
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
const fxBigPhone = (p: Pen) => { // oversized phone: dark body, lit screen, home dot
  p.poly(rrect(40, 30, 320, 610, 40), "#2e3138", 12);
  p.poly(rrect(62, 70, 298, 560, 16), "#aee0ff", 6);
  p.poly(rrect(84, 96, 276, 210, 10), "#5aa8e0", 4);
  p.dot(180, 586, 13, "#4a5058");
};
const fxCharger = (p: Pen) => { // wall charger: white brick, two prongs, cable stub
  p.poly(rrect(120, 40, 150, 122, 6), "#8a8f98", 6);
  p.poly(rrect(170, 40, 200, 122, 6), "#8a8f98", 6);
  p.poly(rrect(70, 118, 230, 330, 24), "#f1efe6", 10);
  p.stroke([[150, 328], [150, 392]], 16, INK);
};
const fxSpark = (p: Pen) => { // charge bolt
  p.poly([[150, 20], [88, 132], [134, 132], [94, 242], [188, 104], [136, 104], [172, 20]], "#f3d35a", 8);
};

/** everything with a face in shot `id` at time t */
export const stage = (id: number, t: number, _b: unknown, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const spot = SPOT[id] ?? SPOT[1];
  let x = spot.x, z = spot.z;
  let mode: FrontOpts["mode"] = "stand";
  let phase = 0;
  let look = 0;
  let prop: FrontOpts["prop"] = null;
  const sc = spot.scale ?? 0.75; // 1.62 m figure against 3.0 m walls
  if (id === 8) {
    // snap: brace, then run toward the table, stopping SHORT of its front edge (no card-furniture intersection)
    const u = smooth((t - 28.3) / 1.0);
    x = 0.35 + (1.5 - 0.35) * u;
    z = -1.35 + (-1.8 + 1.35) * u;
    mode = t > 28.3 ? "march" : "stand";
    phase = t > 28.3 ? ((t - 28.3) * 2.6) % 1 : 0;
  }
  const item = ITEM[id];
  if (item) {
    const k = clamp01((t - item.t0) / Math.max(0.2, item.t1 - item.t0));
    prop = ["item", item.kind, q(k, 60)];
  }
  if (id === 7) look = -0.6; // eyes dart: the sentence is cut off
  const expr = exprAt(id, t);
  const blink = lidAt(t, id, SWAPS[id]);
  const fo: FrontOpts = { mode, phase, expr, blink, look, prop, lift: 90 };
  // blackout: the hero gropes — a searching raised arm while the room is dark (before the beam is on)
  if (t >= BLACKOUT0 && t < BEAM0 && (id === 6 || id === 7)) fo.wave = q(0.55 + 0.35 * Math.sin(t * 5), 40);
  out.places.push(person(cam, x, 0, z, fo, sc));
  blob(out, x, 0, z, sc);
  // ---- dramatization beats (all keys off words.json; cards clear before the next shot) ----
  const card = (key: string, cw: number, ch: number, draw: (p: Pen) => void, cx: number, cy: number, cz: number,
    w: number, h: number, p: { s: number; o: number }) => {
    // solid: true -> hard alphaTest material that WRITES DEPTH, so the world ink pass (which only knows the world
    // buffer) cannot draw furniture ink lines across the card; soft cards (drips, beam) stay translucent.
    out.fx.push({ key: `${key}|${q(p.s, 30)}`, cw, ch, draw, x: cx, y: cy, z: cz, w: w * p.s, h: h * p.s, solid: true });
  };
  if (id === 1 && t >= 6.5 && t < 8.6) { // BIG 5 at "cinco cosas" (6.567 s) — centred above the hero's head
    const p = popScale(t, 6.55, 1.6, 0.4);
    if (p) card("big5", 400, 560, fxBig5, x, 1.6, z + 0.06, 0.45, 0.63, p);
  }
  if (id === 2 && t >= 9.5 && t < 12.2) { // big phone at "teléfono" (9.577 s) + charger + spark at "cargador" (10.181 s)
    const pp = popScale(t, 9.55, 2.0, 0.4);
    if (pp) card("phoneBig", 360, 640, fxBigPhone, x + 0.3, 1.36, z + 0.25, 0.28, 0.48, pp);
    const cp = popScale(t, 10.16, 1.6, 0.4);
    if (cp) card("charger", 300, 400, fxCharger, x + 0.2, 1.06, z + 0.25, 0.16, 0.22, cp);
    if (t >= 10.18 && t < 10.65 && Math.floor(((t - 10.18) * FPS) % 4) < 2)
      card("spark", 260, 260, fxSpark, x + 0.2, 1.24, z + 0.25, 0.12, 0.12, { s: 1, o: 1 });
  }
  if (id === 3) {
    const p = popScale(t, 14.2, 1.4, 0.35); // "3 DÍAS / SIN AGUA" at "tres días" (14.258 s) — above the hero's head
    if (p) card("tresdias", 640, 280, fxTresDias, x, 1.35, z + 0.06, 0.6, 0.27, p);
    if (t >= 15.05 && t < 16.1) { // dehydration drips at "no se perdonan" (15.31 s)
      for (const [dx, ph] of [[0.3, 0], [0.44, 0.45]] as const) {
        const u = ((t - 15.05 + ph) % 0.9) / 0.9;
        const o = Math.min(1, u * 6) * (1 - smooth(clamp01((u - 0.75) / 0.25)));
        if (o <= 0.02) continue;
        card("drip", 128, 200, fxDrip, x + dx, 1.45 - 0.32 * u, z + 0.06, 0.09, 0.14, { s: 1, o });
      }
    }
  }
  // flashlight beam: warm cone + bright core from the hand while the room is dark (through the "tú..." close-up)
  if ((id === 6 || id === 7) && t >= BEAM0 && t < SNAP_T) {
    out.fx.push({ key: "beam", cw: 400, ch: 600, draw: fxBeam, x, y: 1.3, z: z + 0.3, w: 1.15, h: 1.75, soft: true, opacity: 0.85 });
    out.fx.push({ key: "beamCore", cw: 200, ch: 200, draw: fxBeamCore, x, y: 1.02, z: z + 0.34, w: 0.34, h: 0.34, soft: true, opacity: 0.9 });
  }
  return out;
};

export { FPS };
