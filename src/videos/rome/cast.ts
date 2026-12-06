// Rome cast: the frontier road as one staged stand-off. Every line gets its figure (or, on the road-only beat, none)
// standing ON the via at a per-lens depth — the dim-sum table/seated staging is gone. story.ts's CAM_PAIR opening
// framing picks the lens, and the stand-off depth is chosen so a ~2.08 m figure fits it:
//   TAP   -> z -3.9   (the callback lens is the tightest, an extreme close-up at the old table distance)
//   RIGHT -> z -2.8   (the lens that used to see only the kerb)
//   other -> z -4.5
// Characters sit 0.9 m either side of that framing's look.x, so each one lands inside the lens instead of off frame.
//   S1  hook        one lone citizen far down the road (a silhouette against the paving)
//   S2  setup       a legionary marching north
//   S3  escalation  the same legionary planted at the standard
//   S5  escalation  the legionary on the road, straight as a thrown spear
//   S6  escalation  a citizen on the road the map keeps swelling
//   S7  escalation  a citizen under the single edict
//   S8  snap        emperor and courtier on opposite sides of the via
//   S9  consequence the courtier and the Germanic king (citizen tunic, darker cloak)
//   S10 action      a citizen walking east
//   S11 consequence the road only — no figure
//   S12 callback    the modern walker
// The only FX left are contact shadows. On the paving (|x| < 4.2 and |z| < 110) they sit at y 0.13 / contact 0.134,
// on the bare ground at 0.018 / 0.022. The figure cards are billboarded by world.ts (no card plane ever faces away).
import * as THREE from "three";
import { Pen, LEGIONARY, CITIZEN, EMPEROR, COURTIER, WALKER, bodyFront, fxShadow, fxContact, type FrontOpts, type Outfit } from "./toon";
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
// OCCLUSION (Rome): every character is a billboarded card standing on the ground at its own (x, z). Nothing is
// seated, so there is no table volume to clear: the only depth rule is the per-lens stand-off below, which keeps
// the whole 2.08 m card inside the frame and clear of the camera's near plane. The card is yawed toward the camera
// by world.ts, and the shadow sits on the paved layer when the figure is on the via.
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

// ---------------- light (fixed warm sun: toward +x across the road) ----------------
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
  return {
    key, x, y, z, scale, tierKey: `${w}`,
    draw: (p) => bodyFront(p, o, f2),
    size: [w, h, k],
  };
};

/** contact shadow under a standing card (multiply, blue-violet): tight pool + soft tail away from the window */
const CONTACT: [number, number, number] = [0.2, 0.21, 0.33];
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y0: number, z: number, sc = 1, k = 1) => {
  const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
  // the via's paved top is y 0.12: a figure standing on it gets its pool lifted off the slabs; off the road the
  // shadow stays just above the bare ground (0.018 / 0.022) so it never z-fights.
  const onVia = Math.abs(x) < 4.2 && Math.abs(z) < 110;
  const shadowY = onVia ? 0.13 : 0.018, contactY = onVia ? 0.134 : 0.022;
  const tc = hexOf(TAIL, k);
  out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y0 + shadowY, z: z + oz * c,
    w: 0.72 * sc, h, flat: true, rot });
  const cc = hexOf(CONTACT, k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y0 + contactY, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- cast by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };

/** story.ts CAM_PAIR, first framing = the lens the shot opens on. `cx` is that framing's look.x: characters are
 *  staged `cx +/- 0.9` so they sit inside the lens rather than at the frame edge. */
type Stand = { lens: "TAP" | "RIGHT" | "WIDE"; cx: number };
const STAND: Record<number, Stand> = {
  1: { lens: "WIDE", cx: -0.15 },   // WIDE
  2: { lens: "WIDE", cx: 0.00 },    // WIDE2
  3: { lens: "RIGHT", cx: 2.15 },   // RIGHT
  4: { lens: "WIDE", cx: -0.14 },   // PROP (no figure staged)
  5: { lens: "WIDE", cx: 0.55 },    // NEAR
  6: { lens: "WIDE", cx: 0.50 },    // TWO
  7: { lens: "WIDE", cx: 0.00 },    // FACES
  8: { lens: "WIDE", cx: 0.02 },    // SILENT
  9: { lens: "RIGHT", cx: 2.15 },   // RIGHT
  10: { lens: "WIDE", cx: 0.00 },   // WIDE2
  11: { lens: "WIDE", cx: 0.16 },   // CUP (no figure staged)
  12: { lens: "TAP", cx: 0.00 },    // TAP
};
/** stand-off depth by lens so the ~2.08 m figure fits (TAP and RIGHT are the tight lenses) */
const Z_STAND = { TAP: -3.9, RIGHT: -2.8, WIDE: -4.5 } as const;
const DX = 0.9;   // lateral stand-off per character, metres
const FIG = 0.99; // card scale: 0.99 x the 2.16 m design plane ≈ the 2.08 m figure

/** the Germanic king of S9: the citizen's wool tunic under a darker, heavier cloak (no helmet, no shield) */
const KING: Outfit = { ...CITIZEN, skin: "#f5c9a0", cloak: "#3A342C" };

/** everything with a face in shot `id` at time t — one figure (or a pair, or deliberately none) per line */
export const stage = (id: number, t: number, _b: unknown, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const stand = STAND[id];
  if (!stand || id === 4 || id === 11) return out; // prop insert / the road only: no figure
  const z = Z_STAND[stand.lens];
  const push = (who: string, o: Outfit, side: -1 | 1, fo: FrontOpts, xAt = stand.cx + side * DX) => {
    out.places.push(person(cam, who, o, xAt, 0, z, fo, FIG));
    blob(out, xAt, 0, z, FIG);
  };
  const blink = (seed: number) => lidAt(t, seed);

  switch (id) {
    case 1:
      // hook: one lone citizen far down the road, a silhouette against the paving
      push("lone", CITIZEN, -1, { mode: "stand", expr: "neutral", blink: blink(3) });
      break;
    case 2:
      // setup: the young legionary walks north under the standard
      push("legionary", LEGIONARY, 1, { mode: "march", phase: t * 1.15, expr: "stern", blink: blink(7) });
      break;
    case 3:
      // escalation: he stops and plants the standard
      push("legionary", LEGIONARY, 1, { mode: "stand", expr: "stern", blink: blink(9) });
      break;
    case 5:
      // escalation: the legionary on the road, straight as a thrown spear
      push("legionary", LEGIONARY, -1, { mode: "stand", expr: "neutral", blink: blink(13) });
      break;
    case 6:
      // escalation: a citizen on the road the map keeps swelling
      push("citizen", CITIZEN, -1, { mode: "march", phase: t * 1.05, expr: "neutral", blink: blink(17) });
      break;
    case 7:
      // escalation: a citizen under the single edict
      push("citizen", CITIZEN, 1, { mode: "stand", expr: "smile", blink: blink(19) });
      break;
    case 8:
      // snap: the split — emperor and courtier on opposite sides of the via
      push("emperor", EMPEROR, -1, { mode: "stand", expr: "neutral", look: 0.45, blink: blink(23) });
      push("courtier", COURTIER, 1, { mode: "stand", expr: "neutral", look: -0.45, blink: blink(29) });
      break;
    case 9:
      // consequence: the west — the courtier opposite the Germanic king (darker cloak)
      push("courtier", COURTIER, -1, { mode: "stand", expr: "neutral", look: 0.4, blink: blink(31) });
      push("king", KING, 1, { mode: "stand", expr: "stern", look: -0.4, blink: blink(37) });
      break;
    case 10:
      // action: a citizen walking east along the road
      push("citizen", CITIZEN, 1, { mode: "stroll", phase: t * 1.3, facing: 1, expr: "smile_closed", blink: blink(41) });
      break;
    case 12:
      // callback: the modern walker on the same stones, centred under the TAP lens (x -0.55, not the -0.90 stand-off)
      push("walker", WALKER, -1, { mode: "stroll", phase: t * 1.4, facing: 1, expr: "neutral", blink: blink(43) }, -0.55);
      break;
  }
  return out;
};

export { FPS };
