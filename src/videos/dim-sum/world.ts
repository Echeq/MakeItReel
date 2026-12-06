// dim-sum world: ONE warm Cantonese dim-sum restaurant ("yum cha" hall) as a three.js scene.
// Room x -3.6..3.6, z -4.8..4.0, h 3.05. HERO round table at (0, 0.75, 0) r 0.62 with a lazy-susan disc, a
// BACKGROUND round table at (2.05, 0.75, -3.85) r 0.55, chairs, warm plaster walls with a dark-red wainscot,
// painted menu frames (SIGN-TEXT AUTO-FIT), three hanging lamps (NOINK glow cards + bloom), terracotta floor
// tiles, a window/street slit on the left wall, the dressed hero table (teapot, cups, stacked bamboo steamers
// with steam wisps, two bao plates, napkin/soy, chopstick rest) and the trolley with stacked baskets.
// Everything is procedural (boxes, cylinders, painted Canvas2D textures from paint.ts) — no downloads.
// POSITIONS THE STORY/CAMERAS ARE FRAMED AGAINST (story.ts documents the same set):
//   hero table (0, 0.75, 0) r 0.62 · narrator seat (0, 0, -0.98) · friends (-1.28 / +1.30, 0, -0.42)
//   bao A (0.30, 0.86, 0.30) · bao B (-0.30, 0.86, 0.34) · rest (0.02, 0.805, 0.405)
//   pot (-0.33, 0.772, -0.20) · narrator cup (-0.05, 0.78, -0.36) · trolley (2.2, 0, 0.55) · waiter (2.72, 0, -0.35)
// Cards/actors never cross the table/chair volumes (cast.ts OCCLUSION CONTRACT: seated planes sit beyond the
// table's far rim z -0.62; the friends' planes sit outside the table's xz radius; the waiter clears the trolley).
import * as THREE from "three";
import { Batch, V, boxGeo, quad, lam, type Kit } from "./build";
import { rep, dimFloorTex, dimWallTex, dimWainscotTex, dimTableTex, dimBambooTex, dimLidTex, dimMenuTex, dimStreetTex, dimGlowTex, dimSteamTex } from "./paint";
import { LIGHTS } from "./lights";
import { TONE, CHAR } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, type CamInfo, type Stage } from "./cast";
import { FPS, SHOTS, camAt, bridgeState, lightAt, chopA, chopB, potTilt, steamK, POT_AT, WAITER_P, BAO_A, BAO_B, REST, POT_P, CUP_P, type WorldState } from "./story";

// ---------------- assets ----------------
const emptyKit: Kit = {};
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) kitP = Promise.resolve(emptyKit);
  return kitP;
};

// ---------------- room + furniture constants (story.ts cameras are framed against these) ----------------
export const ROOM = { x0: -3.6, x1: 3.6, z0: -4.8, z1: 4.0, h: 3.05 };
export const HERO = { x: 0, y: 0.75, z: 0, r: 0.62 };
export const TABLE2 = { x: 2.05, y: 0.75, z: -3.85, r: 0.55 };
export const TROLLEY = { x: 2.2, z: 0.55 };
export { BAO_A, BAO_B, REST };
export const POT = POT_P;
export const CUP_N = CUP_P;
/** solid volumes the character cards must clear (conservative xz AABBs; cardFootprint() checks against these) */
export const SOLIDS: { x0: number; x1: number; z0: number; z1: number; name: string }[] = [
  { name: "heroTable", x0: HERO.x - HERO.r - 0.05, x1: HERO.x + HERO.r + 0.05, z0: HERO.z - HERO.r - 0.05, z1: HERO.z + HERO.r + 0.05 },
  { name: "table2", x0: TABLE2.x - TABLE2.r - 0.1, x1: TABLE2.x + TABLE2.r + 0.1, z0: TABLE2.z - TABLE2.r - 0.1, z1: TABLE2.z + TABLE2.r + 0.1 },
  { name: "trolley", x0: TROLLEY.x - 0.42, x1: TROLLEY.x + 0.42, z0: TROLLEY.z - 0.34, z1: TROLLEY.z + 0.34 },
];

// ---------------- geometry helpers ----------------
function quadUp(x0: number, x1: number, z0: number, z1: number, y: number, u: number, v: number) {
  return quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
}
const M = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
const cyl = (rT: number, rB: number, h: number, seg = 24, open = false) => new THREE.CylinderGeometry(rT, rB, h, seg, 1, open);

type Mats = Record<string, THREE.Material>;

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight;
  private fog = new THREE.Fog("#3a2418", 60, 400);
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();
  // animated props
  private pot = new THREE.Group();
  private stream: THREE.Mesh;
  private drops: THREE.Mesh[] = [];
  private streamLip!: THREE.Mesh;
  private streamCore!: THREE.Mesh;
  private potEuler = new THREE.Euler(0, 0, 0, "XYZ");
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private tmpD = new THREE.Vector3();
  private chopA = new THREE.Group();
  private chopB = new THREE.Group();
  private steam: { mesh: THREE.Mesh; x: number; z: number; y0: number; ph: number; sc: number }[] = [];
  private susan: THREE.Mesh;
  private lampGlow: THREE.Mesh[] = [];
  private t = 0;

  constructor(_kit: Kit) {
    const R = this.root, M0: Mats = {};
    // ---- light rig: warm late-afternoon key through the left-wall window slit + warm ceiling bounce ----
    this.hemi = new THREE.HemisphereLight("#ffe2b8", "#5a3a26", 0.72);
    this.sun = new THREE.DirectionalLight("#ffd7a0", 2.55);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    R.add(this.hemi, this.sun, this.sun.target);

    // ---- static architecture ----
    const b = new Batch();
    const { x0, x1, z0, z1, h } = ROOM;
    M0.floor = lam("dimFloor", () => ({ map: rep(dimFloorTex(), 1, 1) }));
    M0.wall = lam("dimWall", () => ({ map: rep(dimWallTex(), 1, 1) }));
    M0.wains = lam("dimWains", () => ({ map: rep(dimWainscotTex(), 1, 1) }));
    M0.trim = lam("dimTrim", () => ({ color: "#e7c78e" }));
    M0.ceil = lam("dimCeil", () => ({ color: "#4a2c1e" }));
    M0.beam = lam("dimBeam", () => ({ color: "#3a2016" }));
    M0.wood = lam("dimWood", () => ({ color: "#7a4526" }));
    M0.dark = lam("dimDark", () => ({ color: "#4a2418" }));
    M0.tableTop = lam("dimTableTop", () => ({ map: rep(dimTableTex(), 1, 1) }));
    M0.lacquer = lam("dimLacquer", () => ({ color: "#8a3f2c" }));
    M0.cream = lam("dimCream", () => ({ color: "#f0e2c4" }));
    M0.bamboo = lam("dimBamboo", () => ({ map: rep(dimBambooTex(), 1, 1), side: THREE.DoubleSide }));
    M0.lid = lam("dimLid", () => ({ map: rep(dimLidTex(), 1, 1), side: THREE.DoubleSide }));
    M0.steel = lam("dimSteel", () => ({ color: "#b9bec4" }));
    M0.menu1 = lam("dimMenu1", () => ({ map: dimMenuTex("DIM SUM", ["HAR GOW · SIU MAI", "BAO · CHEUNG FUN", "TÉ · YUM CHA"]) }));
    M0.menu2 = lam("dimMenu2", () => ({ map: dimMenuTex("YUM CHA", ["CESTAS AL VAPOR", "TÉ DE JAZMÍN", "DULCES DE COCO"]) }));

    // floor + ceiling
    b.add(quadUp(x0, x1, z0, z1, 0, (x1 - x0) / 1.35, (z1 - z0) / 1.35), M0.floor);
    b.add(boxGeo(V(x0, h, z0), V(x1, h + 0.14, z1), 0, true), M0.ceil);
    // ceiling beams across x
    for (const zb of [-3.4, -0.6, 2.2]) b.add(boxGeo(V(x0, h - 0.20, zb - 0.09), V(x1, h, zb + 0.09)), M0.beam);
    // walls
    b.add(quad(V(x0, 0, z0), V(x1, 0, z0), V(x1, h, z0), V(x0, h, z0), (x1 - x0) / 2, h / 2), M0.wall);          // back
    b.add(quad(V(x1, 0, z0), V(x1, 0, z1), V(x1, h, z1), V(x1, h, z0), (z1 - z0) / 2, h / 2), M0.wall);          // right
    b.add(quad(V(x0, 0, z1), V(x0, 0, z0), V(x0, h, z0), V(x0, h, z1), (z1 - z0) / 2, h / 2), M0.wall);          // left
    b.add(quad(V(x1, 0, z1), V(x0, 0, z1), V(x0, h, z1), V(x1, h, z1), (x1 - x0) / 2, h / 2), M0.wall);          // front (behind camera)
    // wainscot band (0..0.95) + chair rail on three walls
    const wain = (a: THREE.Vector3, bb: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u: number) => b.add(quad(a, bb, c, d, u, 1), M0.wains);
    wain(V(x0, 0, z0 + 0.012), V(x1, 0, z0 + 0.012), V(x1, 0.95, z0 + 0.012), V(x0, 0.95, z0 + 0.012), (x1 - x0) / 1.1);
    wain(V(x1 - 0.012, 0, z0), V(x1 - 0.012, 0, z1), V(x1 - 0.012, 0.95, z1), V(x1 - 0.012, 0.95, z0), (z1 - z0) / 1.1);
    wain(V(x0 + 0.012, 0, z1), V(x0 + 0.012, 0, z0), V(x0 + 0.012, 0.95, z0), V(x0 + 0.012, 0.95, z1), (z1 - z0) / 1.1);
    b.add(boxGeo(V(x0, 0.95, z0), V(x1, 1.0, z0 + 0.05)), M0.trim);
    b.add(boxGeo(V(x1 - 0.05, 0.95, z0), V(x1, 1.0, z1)), M0.trim);
    b.add(boxGeo(V(x0, 0.95, z0), V(x0 + 0.05, 1.0, z1)), M0.trim);

    // menu frames: two on the back wall, one on the right wall (painted, auto-fitted text)
    const frame = (x: number, y: number, z: number, w: number, hh: number, mat: THREE.Material, ry = 0) => {
      const g = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), mat);
      panel.position.set(0, 0, 0.055);
      const border = new THREE.Mesh(boxGeo(V(-w / 2 - 0.05, -hh / 2 - 0.05, -0.03), V(w / 2 + 0.05, hh / 2 + 0.05, 0.02)), M0.wood);
      g.add(panel, border);
      g.position.set(x, y, z); g.rotation.y = ry;
      R.add(g);
    };
    frame(-1.55, 1.95, z0 + 0.04, 1.02, 0.80, M0.menu1);
    frame(0.95, 1.95, z0 + 0.04, 1.02, 0.80, M0.menu2);
    frame(x1 - 0.04, 1.85, -2.35, 0.92, 0.72, M0.menu2, -Math.PI / 2);
    frame(x1 - 0.04, 1.85, -0.55, 0.92, 0.72, M0.menu1, -Math.PI / 2);

    // window slit on the left wall: frames + (NOINK) street painting in front of the plaster
    {
      const zc = -1.0, wz = 1.4, wy0 = 1.28, wy1 = 2.32, wf = 0.06;
      b.add(boxGeo(V(x0 + 0.02, wy0 - wf, zc - wz / 2 - wf), V(x0 + 0.10, wy0, zc + wz / 2 + wf)), M0.trim);
      b.add(boxGeo(V(x0 + 0.02, wy1, zc - wz / 2 - wf), V(x0 + 0.10, wy1 + wf, zc + wz / 2 + wf)), M0.trim);
      b.add(boxGeo(V(x0 + 0.02, wy0, zc - wz / 2 - wf), V(x0 + 0.10, wy1, zc - wz / 2)), M0.trim);
      b.add(boxGeo(V(x0 + 0.02, wy0, zc + wz / 2), V(x0 + 0.10, wy1, zc + wz / 2 + wf)), M0.trim);
      b.add(boxGeo(V(x0 + 0.02, (wy0 + wy1) / 2 - 0.025, zc - wz / 2), V(x0 + 0.08, (wy0 + wy1) / 2 + 0.025, zc + wz / 2)), M0.trim);
      // sill
      b.add(boxGeo(V(x0 + 0.02, wy0 - 0.05, zc - wz / 2 - 0.10), V(x0 + 0.16, wy0, zc + wz / 2 + 0.10)), M0.cream);
    }

    // ---- hero + background tables ----
    b.build(R);

    // NOINK extras (street, lamp glow) and furniture that needs its own materials
    const street = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.04), new THREE.MeshBasicMaterial({ map: dimStreetTex(), fog: false }));
    street.position.set(ROOM.x0 + 0.03, 1.8, -1.0);
    street.rotation.y = Math.PI / 2;
    street.layers.set(NOINK);
    R.add(street);

    // tables (one mesh group each: pedestal, foot, top, lazy susan)
    const table = (cx: number, cz: number, r: number) => {
      const g = new THREE.Group();
      const top = new THREE.Mesh(cyl(r, r, 0.055, 40), M0.tableTop); top.position.y = 0.75 - 0.0275; top.castShadow = true; top.receiveShadow = true;
      const su = new THREE.Mesh(cyl(r * 0.5, r * 0.5, 0.022, 36), M0.cream); su.position.y = 0.773;
      const ped = new THREE.Mesh(cyl(0.10, 0.12, 0.70, 16), M0.wood); ped.position.y = 0.36;
      const foot = new THREE.Mesh(cyl(0.30, 0.32, 0.05, 24), M0.dark); foot.position.y = 0.025;
      g.add(top, su, ped, foot);
      g.position.set(cx, 0, cz);
      R.add(g);
      return { g, su };
    };
    const t1 = table(HERO.x, HERO.z, HERO.r);
    table(TABLE2.x, TABLE2.z, TABLE2.r);
    this.susan = t1.su;

    // chairs (empty seats only; the seated characters' own chairs are hidden by the table/cards)
    const chair = (cx: number, cz: number, ry: number) => {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(boxGeo(V(-0.21, 0.42, -0.21), V(0.21, 0.47, 0.21)), M0.wood); seat.castShadow = true;
      g.add(seat);
      for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]] as const) {
        const leg = new THREE.Mesh(boxGeo(V(lx - 0.022, 0, lz - 0.022), V(lx + 0.022, 0.42, lz + 0.022)), M0.dark); g.add(leg);
      }
      const back = new THREE.Mesh(boxGeo(V(-0.21, 0.47, 0.17), V(0.21, 0.98, 0.21)), M0.wood); back.castShadow = true;
      g.add(back);
      const rail = new THREE.Mesh(boxGeo(V(-0.23, 0.94, 0.15), V(0.23, 1.0, 0.23)), M0.dark); g.add(rail);
      g.position.set(cx, 0, cz); g.rotation.y = ry; R.add(g);
    };
    chair(-1.45, 1.35, -0.5); chair(2.95, 1.55, 1.9);
    chair(1.45, -3.55, -1.5); chair(2.75, -3.9, 1.6);
    chair(1.8, -4.3, 0.2);

    // ---- hanging lamps ----
    const lamps: [number, number][] = [[HERO.x, HERO.z], [TABLE2.x, TABLE2.z], [2.5, 1.35]];
    const shadeMat = lam("dimShade", () => ({ color: "#8a2f28", side: THREE.DoubleSide }));
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.5, 1.5), fog: false });
    for (const [lx, lz] of lamps) {
      const cord = new THREE.Mesh(cyl(0.008, 0.008, 0.34, 6), M0.dark); cord.position.set(lx, ROOM.h - 0.17, lz); R.add(cord);
      const shade = new THREE.Mesh(cyl(0.055, 0.24, 0.26, 24, true), shadeMat); shade.position.set(lx, 2.56, lz); R.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), bulbMat); bulb.position.set(lx, 2.45, lz); bulb.layers.set(NOINK); R.add(bulb);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.05), new THREE.MeshBasicMaterial({ map: dimGlowTex(), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      glow.rotation.x = Math.PI / 2; glow.position.set(lx, 2.40, lz); glow.layers.set(NOINK); R.add(glow); this.lampGlow.push(glow);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: dimGlowTex(), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(lx, 0.762, lz); pool.layers.set(NOINK); R.add(pool);
    }

    // ---- hero table dressing ----
    // tea pot (tiltable group: body, spout, handle, lid)
    {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 12), M0.cream); body.scale.y = 0.82; body.position.y = 0.085;
      const band = new THREE.Mesh(cyl(0.090, 0.098, 0.045, 20), M0.lacquer); band.position.y = 0.095;
      const lid = new THREE.Mesh(cyl(0.045, 0.055, 0.03, 16), M0.cream); lid.position.y = 0.175;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), M0.lacquer); knob.position.y = 0.198;
      const spout = new THREE.Mesh(cyl(0.016, 0.026, 0.17, 12), M0.cream); spout.rotation.z = -0.95; spout.position.set(0.14, 0.10, 0);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 16, Math.PI * 1.2), M0.cream); handle.rotation.y = Math.PI / 2; handle.rotation.z = 0.4; handle.position.set(-0.10, 0.11, 0);
      [body, band, lid, knob, spout, handle].forEach((m) => { m.castShadow = true; this.pot.add(m); });
      this.pot.position.set(POT.x, POT.y, POT.z);
      this.pot.rotation.y = 2.19; // spout turned toward the narrator's cup (left + down-table)
      R.add(this.pot);
    }
    // pour stream (thin warm line spout -> cup, NOINK; visible only while the pot tilts)
    // pour jet: a thin tapered cone from the spout lip to the cup mouth + three falling droplets (pale amber)
    // pour stream: UNLIT primitives only (MeshBasicMaterial, no textures, no lighting, no card). A painted
    // camera-facing card on layer NOINK rendered NOTHING here even with a correct transform (the CanvasTexture
    // sampled empty — verified by A/B: identical plane with a solid colour renders, with the painted map it does
    // not). Unlit thin geometry cannot fail that way: a tapered cylinder from the spout lip to the cup mouth,
    // a short fatter lip piece, and three beads travelling down the line.
    // two-tone tea: a dark amber body with a bright core (a flat pale jet merged into the cream teapot; a dark
    // body alone vanished into the brown table — the pair reads as liquid at both ends).
    const jetMat = new THREE.MeshBasicMaterial({ color: "#a85f18", transparent: true, opacity: 0.92, depthWrite: false, fog: false });
    const coreMat = new THREE.MeshBasicMaterial({ color: "#ffcf8a", transparent: true, opacity: 0.95, depthWrite: false, fog: false });
    this.stream = new THREE.Mesh(cyl(0.010, 0.008, 1, 10), jetMat);
    this.stream.layers.set(NOINK); this.stream.visible = false; R.add(this.stream);
    this.streamCore = new THREE.Mesh(cyl(0.0045, 0.0035, 1, 8), coreMat);
    this.streamCore.layers.set(NOINK); this.streamCore.visible = false; R.add(this.streamCore);
    this.streamLip = new THREE.Mesh(cyl(0.013, 0.010, 1, 10), jetMat);
    this.streamLip.layers.set(NOINK); this.streamLip.visible = false; R.add(this.streamLip);
    const dropMat = new THREE.MeshBasicMaterial({ color: "#f0ac52", transparent: true, opacity: 0.98, depthWrite: false, fog: false });
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.010, 10, 8), dropMat);
      d.layers.set(NOINK); d.visible = false; R.add(d); this.drops.push(d);
    }

    // cups: narrator (far), friends (left/right); cream cup + amber tea surface
    const cupMat = lam("dimCup", () => ({ color: "#f4ead4", side: THREE.DoubleSide }));
    const teaMat = new THREE.MeshBasicMaterial({ color: "#8a4418", fog: false });
    const cup = (cx: number, cz: number) => {
      const g = new THREE.Group();
      const shell = new THREE.Mesh(cyl(0.047, 0.038, 0.072, 18, true), cupMat); shell.position.y = 0.036;
      const tea = new THREE.Mesh(new THREE.CircleGeometry(0.040, 16), teaMat); tea.rotation.x = -Math.PI / 2; tea.position.y = 0.06;
      const saucer = new THREE.Mesh(cyl(0.075, 0.075, 0.012, 20), cupMat); saucer.position.y = 0.006;
      g.add(shell, tea, saucer); g.position.set(cx, HERO.y + 0.028, cz); R.add(g);
    };
    cup(CUP_N.x, CUP_N.z); cup(-0.48, -0.26); cup(0.52, -0.24);

    // stacked bamboo steamers on the hero table (3) and the background table (2)
    const steamer = (cx: number, cy: number, cz: number, n: number, r: number) => {
      for (let i = 0; i < n; i++) {
        const y = cy + 0.045 + i * 0.085;
        const side = new THREE.Mesh(cyl(r, r, 0.085, 28, true), M0.bamboo); side.position.set(cx, y, cz); side.castShadow = true; side.receiveShadow = true; R.add(side);
        const rim = new THREE.Mesh(cyl(r + 0.012, r + 0.012, 0.016, 28), M0.lid); rim.position.set(cx, y - 0.043, cz); R.add(rim);
      }
      const lid = new THREE.Mesh(cyl(r + 0.014, r + 0.005, 0.03, 28), M0.lid); lid.position.set(cx, cy + 0.045 + n * 0.085, cz); R.add(lid);
      const knob = new THREE.Mesh(cyl(0.035, 0.035, 0.02, 12), M0.wood); knob.position.set(cx, cy + 0.07 + n * 0.085, cz); R.add(knob);
    };
    steamer(-0.34, 0.773, 0.02, 3, 0.155);
    steamer(TABLE2.x - 0.1, TABLE2.y + 0.023, TABLE2.z + 0.1, 2, 0.14);

    // two bao plates (A = the narrator's, B = the rule insert), napkins, soy bottle, chopstick rest
    const bao = (cx: number, cz: number) => {
      const plate = new THREE.Mesh(cyl(0.105, 0.10, 0.016, 24), cupMat); plate.position.set(cx, HERO.y + 0.03, cz); plate.receiveShadow = true; R.add(plate);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 12), M0.cream); bun.scale.y = 0.72; bun.position.set(cx, HERO.y + 0.075, cz); bun.castShadow = true; R.add(bun);
      const pleat = new THREE.Mesh(cyl(0.016, 0.010, 0.022, 8), M0.dark); pleat.position.set(cx, HERO.y + 0.128, cz); R.add(pleat);
    };
    bao(BAO_A.x, BAO_A.z); bao(BAO_B.x, BAO_B.z);
    {
      const nap = new THREE.Mesh(boxGeo(V(0.44, 0.774, 0.06), V(0.56, 0.786, 0.18)), M0.cream); R.add(nap);
      const soy = new THREE.Mesh(cyl(0.022, 0.026, 0.11, 10), M0.dark); soy.position.set(0.54, 0.83, -0.06); R.add(soy);
      const rest = new THREE.Mesh(boxGeo(V(REST.x - 0.055, REST.y - 0.012, REST.z - 0.018), V(REST.x + 0.055, REST.y, REST.z + 0.018)), M0.lacquer); R.add(rest);
    }

    // chopstick groups: origin at the TIPS, sticks extend +y (story.ts chopA/chopB drive position + rotation)
    const stickMat = lam("dimStick", () => ({ color: "#c9a06a" }));
    const makeChop = (g: THREE.Group) => {
      for (const off of [-0.011, 0.011]) {
        const s = new THREE.Mesh(boxGeo(V(off - 0.0024, 0, -0.0024), V(off + 0.0024, 0.40, 0.0024)), stickMat);
        s.castShadow = true; g.add(s);
      }
      R.add(g);
    };
    makeChop(this.chopA); makeChop(this.chopB);

    // trolley (stainless frame + shelves + wheels) with stacked baskets
    {
      const tx = TROLLEY.x, tz = TROLLEY.z, tw = 0.72, td = 0.52, ty = 0.22, ty2 = 0.95;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const)
        b.add(boxGeo(V(tx + sx * tw / 2 - 0.018, 0.12, tz + sz * td / 2 - 0.018), V(tx + sx * tw / 2 + 0.018, ty2 + 0.06, tz + sz * td / 2 + 0.018)), M0.steel);
      b.add(boxGeo(V(tx - tw / 2, ty - 0.02, tz - td / 2), V(tx + tw / 2, ty + 0.02, tz + td / 2)), M0.steel);
      b.add(boxGeo(V(tx - tw / 2, ty2, tz - td / 2), V(tx + tw / 2, ty2 + 0.035, tz + td / 2)), M0.steel);
      b.add(boxGeo(V(tx - tw / 2, ty2 + 0.62, tz + td / 2 - 0.03), V(tx + tw / 2, ty2 + 0.68, tz + td / 2 + 0.03)), M0.steel);
      for (const [wx, wz] of [[-0.26, -0.18], [0.26, -0.18], [-0.26, 0.18], [0.26, 0.18]] as const) {
        const w = new THREE.Mesh(cyl(0.075, 0.075, 0.035, 12), M0.dark); w.rotation.z = Math.PI / 2; w.position.set(tx + wx, 0.075, tz + wz); R.add(w);
      }
      // baskets: 3 on the top shelf, 2 below
      for (let i = 0; i < 3; i++) {
        const y = ty2 + 0.10 + i * 0.09;
        const side = new THREE.Mesh(cyl(0.20, 0.20, 0.088, 26, true), M0.bamboo); side.position.set(tx - 0.06, y, tz); side.castShadow = true; R.add(side);
        const rim = new THREE.Mesh(cyl(0.21, 0.21, 0.016, 26), M0.lid); rim.position.set(tx - 0.06, y - 0.044, tz); R.add(rim);
      }
      const l1 = new THREE.Mesh(cyl(0.205, 0.205, 0.028, 26), M0.lid); l1.position.set(tx - 0.06, ty2 + 0.37, tz); R.add(l1);
      for (let i = 0; i < 2; i++) {
        const side = new THREE.Mesh(cyl(0.20, 0.20, 0.09, 26, true), M0.bamboo); side.position.set(tx + 0.05, ty + 0.09 + i * 0.095, tz + 0.02); R.add(side);
      }
    }
    b.build(R);

    // ---- steam wisps (NOINK soft cards; rising loop, opacity from steamK) ----
    const steamMat = new THREE.MeshBasicMaterial({ map: dimSteamTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, opacity: 0.55 });
    const steamSpots: [number, number, number, number][] = [
      [-0.36, 0.02, 1.10, 0.9], [-0.36, 0.02, 1.28, 0.65], [BAO_A.x, BAO_A.z, 0.92, 0.55], [BAO_B.x, BAO_B.z, 0.92, 0.55],
      [POT.x, POT.z, 0.98, 0.45], [CUP_N.x, CUP_N.z, 0.86, 0.5], [-0.48, -0.26, 0.86, 0.4], [0.52, -0.24, 0.86, 0.4],
    ];
    steamSpots.forEach(([x, z, y0, sc], i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.24 * sc, 0.52 * sc), steamMat.clone());
      m.position.set(x, y0, z); m.layers.set(NOINK); R.add(m);
      this.steam.push({ mesh: m, x, z, y0, ph: i * 0.37, sc });
    });
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], _st: WorldState = bridgeState(id, t);
    this.t = t;
    const L = LIGHTS[lightAt(f)];
    // ---- camera ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.15; cam.far = 200; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    cam.layers.enable(NOINK);
    const focus = V(...c.look);
    // ---- light rig: warm key from the left window + amber bounce ----
    const sunDir = new THREE.Vector3(0.82, 0.46, 0.28).normalize();
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    this.sun.position.copy(focus).addScaledVector(sunDir, 40); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -7; sc.right = 7; sc.top = 7; sc.bottom = -7; sc.near = 5; sc.far = 90; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(0.10, 0.06, 0.02); TONE.uSat.value = 1.08;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    this.fog.near = 400; this.fog.far = 800;
    scene.fog = this.fog; scene.background = null;

    // ---- animated props ----
    // POUR STAGING: the pot pivots on its own base, so the authored full tip (31 deg) swings the spout lip down to
    // y 0.845 — exactly the cup-rim height, with no head to fall from. Capping the pose at 19.5 deg keeps the lip
    // ~5 cm above the rim, so the water is a real falling jet instead of a horizontal sliver at the rim.
    const tilt = Math.min(potTilt(id, t), 0.62);
    const pa = POT_AT(id, t);
    this.pot.position.set(pa.x, pa.y, pa.z);
    this.pot.rotation.y = pa.ry;
    this.pot.rotation.z = -0.55 * tilt;
    // stream: spout lip -> cup mouth, from the SAME single sources (POT_AT + the pot's own Euler, CUP_P).
    // Unlit primitives only: a tapered cylinder + a fat lip piece + three travelling beads. Visible only while
    // the pot is actually tipped over the cup (tilt > 0.5; the on-table warm pot at id 2 tops out at 0.25).
    {
      this.potEuler.set(0, pa.ry, -0.55 * tilt, "XYZ");
      // spout LIP in pot-local space: the spout mesh (cyl 0.17 at (0.14,0.10), rotation.z -0.95) has its outer
      // tip at (0.209, 0.149) — anchoring at the mesh centre started the jet INSIDE the cream spout, which is why
      // the old stream read as absent even when it was drawn.
      const a = this.tmpA.set(0.209, 0.149, 0).applyEuler(this.potEuler).add(this.tmpB.set(pa.x, pa.y, pa.z));
      const b = this.tmpB.set(CUP_P.x, 0.836, CUP_P.z);
      const dir = this.tmpD.copy(b).sub(a);
      const len = dir.length();
      dir.multiplyScalar(1 / Math.max(len, 1e-4));
      const on = tilt > 0.5;
      this.stream.visible = on; this.streamCore.visible = on; this.streamLip.visible = on;
      if (on) {
        this.stream.position.copy(a).addScaledVector(dir, len * 0.5);
        this.stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        this.stream.scale.set(1, len, 1);
        this.streamCore.position.copy(this.stream.position);
        this.streamCore.quaternion.copy(this.stream.quaternion);
        this.streamCore.scale.set(1, len, 1);
        this.streamLip.position.copy(a).addScaledVector(dir, 0.03);
        this.streamLip.quaternion.copy(this.stream.quaternion);
        this.streamLip.scale.set(1, 0.06, 1);
        this.drops.forEach((d, i) => {
          const u = (t * 1.7 + i / 3) % 1;
          d.visible = true;
          d.position.copy(a).addScaledVector(dir, 0.06 + 0.88 * u);
          d.scale.setScalar(0.85 + 0.25 * Math.sin(t * 9 + i));
        });
      } else this.drops.forEach((d) => (d.visible = false));
    }
    this.susan.rotation.y = t * 0.05;

    const ca = chopA(id, t), cb = chopB(t);
    this.chopA.visible = ca.show;
    this.chopA.position.set(ca.x, ca.y, ca.z);
    this.chopA.rotation.set(ca.rx, 0, ca.rz);
    this.chopB.visible = id >= 4;
    this.chopB.position.set(cb.x, cb.y, cb.z);
    this.chopB.rotation.set(cb.rx, 0, cb.rz);

    // the consequence beat is the COLD cup: no steam anywhere in shot 9 (the earlier cuts keep their wisps, and
    // the closing wide is untouched), so "el té se enfría" reads as steam-gone, not as another hot pour.
    const sk = id === 9 ? 0 : steamK(t);
    for (const w of this.steam) {
      const u = ((t * 0.22 + w.ph) % 1);
      w.mesh.position.y = w.y0 + 0.34 * u;
      w.mesh.position.x = w.x + Math.sin(t * 0.9 + w.ph * 6.28) * 0.035;
      w.mesh.position.z = w.z + Math.cos(t * 0.7 + w.ph * 6.28) * 0.03;
      const fade = Math.min(1, u * 5) * (1 - smoothU((u - 0.55) / 0.45));
      (w.mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 * fade * sk;
    }
    for (let i = 0; i < this.lampGlow.length; i++) (this.lampGlow[i].material as THREE.MeshBasicMaterial).opacity = 0.52 + 0.03 * Math.sin(t * 2.1 + i);

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg: Stage = stage(id, t, _st, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let ai = 0;
    const used: Actor[] = [];
    for (const p of stg.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [600, 1000, 1];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of stg.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e = this.fx(fi++);
      e.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e.use(p.solid ? false : !!p.soft);
      if (p.soft) (e.soft as THREE.MeshBasicMaterial).opacity = p.opacity ?? 1;
      e.mesh.visible = true;
      e.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e.mesh.quaternion.copy(cam.quaternion); e.mesh.rotateZ(p.rot ?? 0); }
      e.mesh.scale.set(p.w, p.h, 1);
      fused.push(e);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e of fused) e.bind();
    return focus;
  }
}
const smoothU = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
