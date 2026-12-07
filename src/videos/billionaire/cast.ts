// Billionaire cast: ONE day across SIX sets, every line staged on its own set anchor. story.ts owns the lens; this
// file owns who is in front of it. The grammar is inherited from the Rome build (billboarded flat figures at a
// per-lens depth, contact shadows only), but the STAGING is new: each beat is a place in its set, not a stand-off
// on a road.
//
//   S1  bedroom   he wakes in bed, the phone already lit in his hand
//   S2  bedroom   the assistant at the rail, the pressed suit on the hanger
//   S3  helipad   the pilot at the open door while he walks to the aircraft
//   S4  jet       the chef in the aisle with the tray, he is seated left
//   S5  jet       the dog takes the right-hand seat (the accent cushion)
//   S6  office    he signs the last page standing at the desk, looking away
//   S7  office    the pen insert — deliberately no figure
//   S8  car       the garage — deliberately no figure (the car starts itself)
//   S9  pool      he dives in still dressed, the water takes him
//   S10 pool      the drone and the towel — deliberately no figure
//   S11 bedroom   back in bed, staring at the same ceiling crack
//   S12 bedroom   the dog jumps up; he makes room
//
// PLACEMENT LAW: `place.y` is the CARD BASE (the figure stands on it, 2.106 m of card above it) and `place.roll`
// is a rotation in the card plane about that base — which is what lets a diving figure pivot head-first without a
// second rig. Seated figures use mode "sit" with the base raised to the cushion/mattress height (seat 0.62, bed
// 0.68) so the hip lands on the surface and the modelled furniture hides the legs.
import * as THREE from "three";
import { Pen, bodyFront, fxShadow, fxContact, type FrontOpts, type Outfit } from "./toon";
import { FPS, clamp01 } from "./story";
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
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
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
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const q = (v: number, n = 120) => Math.round(v * n) / n;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1080x1920 frame */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1620, 2700, 2.7] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light (fixed warm sun: toward +x across every set) ----------------
const SUN = new THREE.Vector3(0.82, 0.46, 0.28).normalize();
const tmp = new THREE.Vector3();
const light2D = (mirror: boolean) => {
  const sx = SUN.x * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

// ---------------- life: blinks ----------------
const LEAD = 2 / FPS;
const LID = [0.5, 1, 1, 0.5];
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
  return { key, x, y, z, scale, tierKey: `${w}`, draw: (p) => bodyFront(p, o, f2), size: [w, h, k] };
};

/** contact shadow under a standing card (multiply, blue-violet): tight pool + soft tail */
const CONTACT: [number, number, number] = [0.2, 0.21, 0.33];
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y0: number, z: number, sc = 1, k = 1) => {
  const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
  const tc = hexOf(TAIL, k);
  out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y0 + 0.006, z: z + oz * c,
    w: 0.72 * sc, h, flat: true, rot });
  const cc = hexOf(CONTACT, k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y0 + 0.01, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- costumes (this short's cast; toon.ts stays the shared kit) ----------------
/** he wears the suit all day, including into the pool: charcoal, white collar, grey at the temples */
const SUIT: Outfit = {
  jacket: "#2b303a", pants: "#252a34", boots: "#12141a", hat: "hair", hair: "#9a948a", buttons: "#d8d2c2", belt: "#1b1e25",
};
/** the assistant: cream blouse, dark trousers, hair tied back */
const ASSISTANT: Outfit = {
  jacket: "#dcd6c6", pants: "#333844", boots: "#23262e", hat: "hair", hair: "#2a2018", buttons: "#bdb5a2", belt: "#2a2d36",
};
/** the pilot: navy service uniform, cap with a dark band, brass buttons */
const PILOT: Outfit = {
  jacket: "#25324a", pants: "#1d2839", boots: "#15181e", hat: "cap", cap: "#25324a", buttons: "#c8a44a", belt: "#141a24",
};
/** the chef: whites, a flat cap, a dark apron line */
const CHEF: Outfit = {
  jacket: "#f1ecdf", pants: "#2d3138", boots: "#1d2026", hat: "cap", cap: "#f6f2e6", buttons: "#a9a292", belt: "#3a3f48",
};

// ---------------- the dog ----------------
/** the one warm body in the film: a tan dog with a red collar, drawn flat in the 600 x 1000 card space.
 *  `pose` is "sit" (seat, bed) or "leap" (airborne) and `u` the airtime amount that stretches the leap. */
const THE_DOG = "#c98a4b", DOG_DARK = "#a8703c", DOG_LIGHT = "#e3b184";
type P2 = [number, number];
const dog = (p: Pen, pose: "sit" | "leap", u = 0, blink = 0) => {
  const ol = 9;
  const leg = (a: P2, b: P2, w: number, col: string) => p.line([a, b], col, w);
  if (pose === "sit") {
    // seated: haunch down, chest up, both front legs straight, head level with the lens
    p.ell(282, 806, 136, 110, THE_DOG, ol);                  // haunch
    p.ell(382, 756, 86, 128, THE_DOG, ol);                   // chest
    p.poly([[352, 700], [404, 676], [432, 700], [392, 760]], DOG_LIGHT, ol); // chest blaze
    leg([386, 792], [392, 946], 30, THE_DOG);                // near front leg
    leg([430, 780], [436, 942], 28, DOG_DARK);               // far front leg
    p.ell(392, 950, 22, 12, THE_DOG, ol);                    // near paw
    p.ell(436, 946, 20, 11, DOG_DARK, ol);                   // far paw
    p.ell(452, 614, 74, 66, THE_DOG, ol);                    // skull
    p.ell(516, 640, 46, 30, DOG_LIGHT, ol);                  // muzzle
    p.ell(560, 632, 12, 10, "#2a2320", 0);                   // nose
    p.ell(404, 646, 26, 58, DOG_DARK, ol, 0, 360, 0.22);     // near ear (hangs)
    p.ell(478, 600, 9, 10, "#2a2320", 0);                    // eye
    if (blink > 0.5) p.stroke([[466, 600], [490, 600]], 5);
    p.stroke([[424, 706], [452, 694]], 11, "#8c2f2f");       // collar
    p.line([[164, 792], [112, 744], [96, 706]], THE_DOG, 22); // tail
  } else {
    // airborne: stretched body, forelegs reaching, hindlegs trailing, ears back
    const lift = 14 * u;
    p.ell(300, 752 - lift, 166, 88, THE_DOG, ol);            // body
    p.ell(462, 690 - lift, 72, 62, THE_DOG, ol);             // skull
    p.ell(524, 712 - lift, 44, 28, DOG_LIGHT, ol);           // muzzle
    p.ell(564, 706 - lift, 11, 10, "#2a2320", 0);
    p.ell(486, 676 - lift, 9, 10, "#2a2320", 0);
    p.ell(414, 650 - lift, 24, 50, DOG_DARK, ol, 0, 360, -0.45); // ear swept back
    p.stroke([[440, 738 - lift], [466, 724 - lift]], 10, "#8c2f2f");
    p.line([[392, 772 - lift], [486, 828 - lift], [516, 878 - lift]], THE_DOG, 28);
    p.line([[418, 758 - lift], [500, 792 - lift], [536, 842 - lift]], DOG_DARK, 25);
    p.line([[176, 772 - lift], [104, 806 - lift], [74, 852 - lift]], THE_DOG, 28);
    p.line([[196, 762 - lift], [128, 780 - lift], [92, 822 - lift]], DOG_DARK, 25);
    p.line([[140, 726 - lift], [76, 690 - lift], [42, 646 - lift]], THE_DOG, 22);
  }
};

/** a serving tray for the chef's hands: plate, napkin, cloche. Drawn in a square card. */
const trayCard = (p: Pen) => {
  p.ell(128, 150, 96, 26, "#e8e2d4", 8);
  p.ell(128, 146, 82, 19, "#cfc8b8", 4);
  p.ell(128, 126, 54, 42, "#f4efe2", 8);         // cloche
  p.arc(128, 126, 54, 42, 180, 360, 8);
  p.dot(128, 84, 7, "#c8a44a");                  // knob
  p.poly([[34, 152], [70, 138], [92, 160], [56, 176]], "#8c2f2f", 5); // napkin
};

// ---------------- set anchors (repeated: world.ts imports this module, so a back-import would cycle) ----------------
const X = { bedroom: 0, helipad: 180, jet: 360, office: 540, car: 720, pool: 900 } as const;

// ---------------- ground heights inside each set ----------------
const FLOOR = { bedroom: 0.12, helipad: 0.5, jet: 0.15, office: 0.15, car: 0.1, pool: 0.4 } as const;
const BED_TOP = 0.86;   // mattress
const SEAT_TOP = 0.8;   // jet cushion

// ---------------- shoot time constants (seconds; S12 is the only shot that animates a body across the frame) ----
const T12 = 1105 / FPS;

// ---------------- cast by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };

export const stage = (id: number, t: number, _b: unknown, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const blink = (seed: number) => lidAt(t, seed);

  switch (id) {
    case 1: {
      // hook: he is already awake, the phone lit in his hand, the room still night-dark
      const x = X.bedroom - 0.95, z = -0.15, y = 0.68;
      out.places.push(person(cam, "him", SUIT, x, y, z, {
        mode: "sit", expr: "neutral", look: 0.25, headTilt: 0.08, blink: blink(3), prop: ["item", "phone", 1],
      }, 0.9));
      break;
    }
    case 2: {
      // setup: the assistant at the rail with the pressed suit
      const y = FLOOR.bedroom;
      out.places.push(person(cam, "assistant", ASSISTANT, X.bedroom + 3.5, y, -4.95, {
        mode: "stand", expr: "smile_closed", look: -0.35, blink: blink(7),
      }, 0.95));
      blob(out, X.bedroom + 3.5, y, -4.95, 0.95);
      break;
    }
    case 3: {
      // the pilot holds the door; he crosses the deck toward the aircraft
      const y = FLOOR.helipad;
      // rotor blur: a flat soft card on the disc plane so the aircraft reads as running, not parked
      out.fx.push({ key: "rotor", cw: 256, ch: 256, draw: (p) => {
        const g = p.g;
        g.globalAlpha = 0.42;
        for (let i = 0; i < 5; i++) p.arc(128, 128, 26 + i * 17, 26 + i * 17, 0, 360, 5, "#fff3df");
        g.globalAlpha = 1;
      }, x: X.helipad, y: 3.58, z: 0.2, w: 10.6, h: 10.6, flat: true, rot: 0 });
      out.places.push(person(cam, "pilot", PILOT, X.helipad + 1.85, y, 1.65, {
        mode: "stand", expr: "neutral", look: -0.5, wave: 0.55, blink: blink(11),
      }, 1));
      blob(out, X.helipad + 1.85, y, 1.65, 1);
      out.places.push(person(cam, "him", SUIT, X.helipad - 0.55, y, 4.3, {
        mode: "stroll", phase: t * 1.1, facing: 1, expr: "neutral", look: 0.3, blink: blink(13),
      }, 0.99));
      blob(out, X.helipad - 0.55, y, 4.3, 0.99);
      break;
    }
    case 4: {
      // he sits in the left seat; the chef works the aisle with the tray
      const y = SEAT_TOP;
      out.places.push(person(cam, "him", SUIT, X.jet - 1.8, 0.62, -0.4, {
        mode: "sit", expr: "stare", look: 0.15, blink: blink(17),
      }, 0.9));
      out.places.push(person(cam, "chef", CHEF, X.jet + 0.05, FLOOR.jet, -1.75, {
        mode: "stand", expr: "smile_closed", look: -0.2, gripDown: true, blink: blink(19),
      }, 1));
      blob(out, X.jet + 0.05, FLOOR.jet, -1.75, 1);
      out.fx.push({ key: "tray", cw: 256, ch: 256, draw: trayCard, x: X.jet + 0.05, y: 1.02, z: -1.72, w: 0.62, h: 0.62 });
      break;
    }
    case 5: {
      // the dog takes the seat beside him (the accent cushion of the middle right seat)
      out.places.push({
        key: "dog|sit", x: X.jet + 1.8, y: 0.82, z: -0.34, scale: 0.78, roll: 0,
        draw: (p) => dog(p, "sit", 0, blink(23)), size: [720, 1200, 1.2],
      });
      break;
    }
    case 6: {
      // he signs the last page standing at the desk, eyes somewhere else entirely
      const y = FLOOR.office;
      out.places.push(person(cam, "him", SUIT, X.office - 0.55, y, -0.75, {
        mode: "stand", expr: "stare", look: 0.85, table: 1, blink: blink(29),
      }, 1));
      blob(out, X.office - 0.55, y, -0.75, 1);
      break;
    }
    case 7:
      // the pen insert: no figure, the desk and the dry barrel carry the beat
      break;
    case 8:
      // the garage: no figure, the car starts itself
      break;
    case 9: {
      // he dives in still dressed: an arc from the deck into the water, pivoting head-first about the card base
      const u = clamp01((t - 27.75) / 2.0);
      const x = X.pool - 0.5;
      const y = 1.15 - 0.8 * u * u;
      const z = -5.6 + 2.6 * u;
      const diver: Place = person(cam, "him", SUIT, x, y, z, {
        mode: "fall", expr: "neutral", look: 0.1, blink: blink(31),
      }, 0.96);
      diver.roll = 1.05 * u;
      out.places.push(diver);
      if (u > 0.72) {
        const k = clamp01((u - 0.72) / 0.28);
        // the entry seen from above: foam ring + radial streaks lying ON the water (flat card), not a fence
        out.fx.push({ key: `splash|${q(k)}`, cw: 256, ch: 256, draw: (p) => {
          const r = 40 + 74 * k;
          p.ell(128, 128, r, r, null, 7, 0, 360, 0);
          p.ell(128, 128, r * 0.62, r * 0.62, "#dff2f8", 0);
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * Math.PI * 2 + 0.3, L = (26 + 54 * k) * (0.7 + 0.3 * ((i * 37) % 5) / 4);
            p.stroke([[128 + Math.cos(a) * r * 0.72, 128 + Math.sin(a) * r * 0.72],
              [128 + Math.cos(a) * (r * 0.72 + L * 0.5), 128 + Math.sin(a) * (r * 0.72 + L * 0.5)]], 8, "#f2fbfd");
          }
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.9;
            p.dot(128 + Math.cos(a) * (r + 12 + 8 * (i % 3)), 128 + Math.sin(a) * (r + 12 + 8 * (i % 3)), 4.5 + 1.5 * k, "#eaf7fc");
          }
        }, x: x + 0.05, y: 0.27, z: z - 0.15, w: 2.3, h: 2.3, flat: true, rot: 0, opacity: 0.85 * k, soft: true });
      }
      break;
    }
    case 10:
      // the drone and the towel: no figure needed
      break;
    case 11: {
      // blackout: back in bed, looking straight up at the crack
      out.places.push(person(cam, "him", SUIT, X.bedroom + 0.6, 0.68, -1.35, {
        mode: "sit", expr: "stare", look: 0.1, headTilt: -0.16, blink: blink(37),
      }, 0.92));
      break;
    }
    case 12: {
      // callback: the dog comes up onto the bed; he opens an arm and makes room
      const k = clamp01((t - T12 - 0.25) / 0.85);
      const hop = Math.sin(Math.PI * k);
      const dx = 0.86 - 0.5 * k;
      const dy = 0.12 + (BED_TOP - 0.12) * k + 0.55 * hop;
      const dz = 1.5 - 2.15 * k;
      out.places.push(person(cam, "him", SUIT, X.bedroom - 0.55, 0.68, -1.15, {
        mode: "sit", expr: k > 0.7 ? "smile_closed" : "neutral", look: 0.35, ask: 0.85, blink: blink(41),
      }, 0.9));
      out.places.push({
        key: `dog|${k > 0.98 ? "sit" : "leap"}|${q(k)}`, x: X.bedroom + dx, y: k > 0.98 ? BED_TOP : dy, z: dz, scale: 0.78, mirror: true,
        draw: (p) => dog(p, k > 0.98 ? "sit" : "leap", hop, blink(43)), size: [720, 1200, 1.2],
      });
      break;
    }
  }
  return out;
};

export { FPS };
