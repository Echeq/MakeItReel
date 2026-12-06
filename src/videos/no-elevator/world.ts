// no-elevator world: ONE Spanish apartment-building STAIRWELL ("caja de escaleras") as a three.js scene.
// A vertical shaft (x ±1.75, z ±3.4, floor height 2.8 m, ceiling 8.4 m) with two stacked parallel flights:
//   flight A (right band x 0.15..1.75) rises 0→2.8 along −z (front landing → back landing),
//   flight B (left band x −1.75..−0.15) rises 2.8→5.6 along +z (back landing → front landing).
// 14 steps per flight, 0.2 m rise / 0.3 m tread. Landings: back (z −3.4..−2.2) at y 2.8, front (z 2.0..3.4)
// at y 5.6; ground landing (front) at y 0. Apartment doors "1º" (back wall, y 2.8) and "2º" (front wall, y 5.6),
// the ground-floor PORTAL entrance door + name plaque on the front wall (THE callback prop), metal railings
// (posts + slanted handrails along the flight inner edges and the landing open edges), and right-wall windows
// with warm daylight (bright NOINK glow cards + soft light-shaft cards). Everything is posed per frame from the
// story timeline (story.ts). No Kenney assets (offline): the shaft is built from boxes and painted Canvas2D
// textures (paint.ts) with the pack's two-tone shading.
import * as THREE from "three";
import { Batch, V, boxGeo, quad, lam, type Kit } from "./build";
import { rep, stairwallTex, marbleTex, treadTex, portalDoorTex, plaqueTex, aptDoorTex, shaftTex } from "./paint";
import { LIGHTS } from "./lights";
import { TONE, CHAR } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, type CamInfo, type Stage } from "./cast";
import { FPS, SHOTS, camAt, bridgeState, lightAt, type WorldState } from "./story";

// ---------------- assets ----------------
/** offline test: no Kenney GLBs are loaded; the shaft is fully procedural */
const emptyKit: Kit = {};
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) kitP = Promise.resolve(emptyKit);
  return kitP;
};

// ---------------- shaft constants (story.ts cameras and cast.ts spots are framed against these) ----------------
export const SHAFT = { x0: -1.75, x1: 1.75, z0: -3.4, z1: 3.4, h: 8.4, fh: 2.8 };
export const FLIGHT = { xa: 0.15, xb: 1.75, zTop: 2.0, zBot: -2.2, rise: 0.2, tread: 0.3, n: 14 };
export const PORTAL = { x0: -0.55, x1: 0.55, y0: 0, y1: 2.1 }; // opening in the front wall (z = z1), ground floor

// ---------------- geometry helpers ----------------
/** horizontal quad facing up at height y covering x0..x1, z0..z1 (z0 < z1) */
function quadUp(x0: number, x1: number, z0: number, z1: number, y: number, u: number, v: number) {
  return quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), u, v);
}
const M = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);

type Mats = Record<string, THREE.Material>;

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight;
  private fog = new THREE.Fog("#e6d8c2", 60, 400);
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(_kit: Kit) {
    const R = this.root, M0: Mats = {};
    // ---- light rig: fixed warm daylight through the right-wall windows (lights.ts day values carry the two-tone colours) ----
    this.hemi = new THREE.HemisphereLight("#ffe6c4", "#6f5c4a", 0.55);
    this.sun = new THREE.DirectionalLight("#ffe9c8", 3.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    R.add(this.hemi, this.sun, this.sun.target);

    // ---- static shaft ----
    const b = new Batch();
    const { x0, x1, z0, z1, h, fh } = SHAFT;
    const wall = lam("stairWall", () => ({ map: rep(stairwallTex(), 1, 1) }));
    M0.wall = wall;
    M0.floor = lam("stairMarble", () => ({ map: marbleTex() }));
    M0.tread = lam("stairTread", () => ({ map: rep(treadTex(), 1, 1) }));
    M0.treadFill = lam("stairTreadFill", () => ({ color: "#a06a44" }));
    M0.rail = lam("stairRail", () => ({ color: "#3d474c" }));
    M0.trim = lam("stairTrim", () => ({ color: "#f4efe2" }));
    M0.wood = lam("stairWood", () => ({ color: "#7a5230" }));
    M0.ceiling = lam("stairCeiling", () => ({ color: "#efe7d6" }));
    M0.portal = lam("portalDoor", () => ({ map: rep(portalDoorTex(), 1, 1) }));
    M0.plaque = lam("plaque", () => ({ map: rep(plaqueTex(), 1, 1) }));
    M0.door1 = lam("aptDoor1", () => ({ map: rep(aptDoorTex("1º"), 1, 1) }));
    M0.door2 = lam("aptDoor2", () => ({ map: rep(aptDoorTex("2º"), 1, 1) }));

    // floor (marble, 1 m tiles) + ceiling (winding reversed: visible from below)
    b.add(quadUp(x0, x1, z0, z1, 0, (x1 - x0) / 1, (z1 - z0) / 1), M0.floor);
    b.add(boxGeo(V(x0, h, z0), V(x1, h + 0.15, z1), 0, true), M0.ceiling);

    // ---- walls (v = height/2: one plaster tile per 2 m, the dado band lands every 2 m) ----
    // back wall (z = z0, faces +z) around the "1º" door opening (x -1.05..-0.15, y 2.8..4.8)
    b.add(quad(V(-1.05, 0, z0), V(x0, 0, z0), V(x0, h, z0), V(-1.05, h, z0), 0.7 / 2, h / 2), wall);
    b.add(quad(V(-0.15, 0, z0), V(-1.05, 0, z0), V(-1.05, fh, z0), V(-0.15, fh, z0), 0.9 / 2, fh / 2), wall);
    b.add(quad(V(-0.15, 4.8, z0), V(-1.05, 4.8, z0), V(-1.05, h, z0), V(-0.15, h, z0), 0.9 / 2, (h - 4.8) / 2), wall);
    b.add(quad(V(x1, 0, z0), V(-0.15, 0, z0), V(-0.15, h, z0), V(x1, h, z0), (x1 + 0.15) / 2, h / 2), wall);
    // front wall (z = z1, faces -z) around the PORTAL opening (x -0.55..0.55, y 0..2.1) and the "2º" door
    // opening (x -1.45..-0.75, y 5.6..7.6)
    b.add(quad(V(-1.45, 0, z1), V(x0, 0, z1), V(x0, h, z1), V(-1.45, h, z1), 0.3 / 2, h / 2), wall);
    b.add(quad(V(-0.75, 0, z1), V(-1.45, 0, z1), V(-1.45, 5.6, z1), V(-0.75, 5.6, z1), 0.7 / 2, 5.6 / 2), wall);
    b.add(quad(V(-0.75, 7.6, z1), V(-1.45, 7.6, z1), V(-1.45, h, z1), V(-0.75, h, z1), 0.7 / 2, (h - 7.6) / 2), wall);
    b.add(quad(V(-0.55, 0, z1), V(-0.75, 0, z1), V(-0.75, h, z1), V(-0.55, h, z1), 0.2 / 2, h / 2), wall);
    b.add(quad(V(0.55, PORTAL.y1, z1), V(-0.55, PORTAL.y1, z1), V(-0.55, h, z1), V(0.55, h, z1), 1.1 / 2, (h - PORTAL.y1) / 2), wall);
    b.add(quad(V(x1, 0, z1), V(0.55, 0, z1), V(0.55, h, z1), V(x1, h, z1), (x1 - 0.55) / 2, h / 2), wall);
    // right wall (x = x1, faces -x) with two window openings (z -0.7..0.3; y 1.2..2.1 and 4.0..4.9)
    b.add(quad(V(x1, 0, z0), V(x1, 0, -0.7), V(x1, h, -0.7), V(x1, h, z0), 2.7 / 2, h / 2), wall);
    b.add(quad(V(x1, 0, 0.3), V(x1, 0, z1), V(x1, h, z1), V(x1, h, 0.3), 3.1 / 2, h / 2), wall);
    b.add(quad(V(x1, 0, -0.7), V(x1, 0, 0.3), V(x1, 1.2, 0.3), V(x1, 1.2, -0.7), 1 / 2, 1.2 / 2), wall);
    b.add(quad(V(x1, 2.1, -0.7), V(x1, 2.1, 0.3), V(x1, 4.0, 0.3), V(x1, 4.0, -0.7), 1 / 2, 1.9 / 2), wall);
    b.add(quad(V(x1, 4.9, -0.7), V(x1, 4.9, 0.3), V(x1, h, 0.3), V(x1, h, -0.7), 1 / 2, (h - 4.9) / 2), wall);
    // left wall (x = x0, faces +x)
    b.add(quad(V(x0, 0, z1), V(x0, 0, z0), V(x0, h, z0), V(x0, h, z1), (z1 - z0) / 2, h / 2), wall);

    // ---- landings: back (y 2.8, z z0..-2.2) and front (y 5.6, z 2.0..z1); marble tops, 1 m tiles ----
    b.add(boxGeo(V(x0, fh - 0.16, z0), V(x1, fh, -2.2), 1, true), M0.floor);
    b.add(boxGeo(V(x0, 5.6 - 0.16, 2.0), V(x1, 5.6, z1), 1, true), M0.floor);

    // ---- flights: 14 steps, rise 0.2 / tread 0.3; filler box + tread slab (nosing at the front edge) ----
    // flight A: right band, rises 0→2.8 along -z (front landing -> back landing)
    for (let i = 0; i < FLIGHT.n; i++) {
      const zA = 2.0 - FLIGHT.tread * i, top = FLIGHT.rise * (i + 1);
      b.add(boxGeo(V(FLIGHT.xa, 0, zA - FLIGHT.tread), V(FLIGHT.xb, top - 0.04, zA)), M0.treadFill);
      b.add(boxGeo(V(FLIGHT.xa, top - 0.04, zA - FLIGHT.tread), V(FLIGHT.xb, top, zA), 0), M0.tread);
    }
    // flight B: left band, rises 2.8→5.6 along +z (back landing -> front landing)
    for (let j = 0; j < FLIGHT.n; j++) {
      const zB = -2.2 + FLIGHT.tread * j, top = fh + FLIGHT.rise * (j + 1);
      b.add(boxGeo(V(x0, fh, zB), V(-FLIGHT.xa, top - 0.04, zB + FLIGHT.tread)), M0.treadFill);
      b.add(boxGeo(V(x0, top - 0.04, zB), V(-FLIGHT.xa, top, zB + FLIGHT.tread), 0), M0.tread);
    }

    // ---- railings (metal) ----
    // slanted handrail helper: a 0.06 x 0.06 x L box rotated about x by theta, placed at the midpoint
    const railBox = (x: number, y0: number, z0r: number, y1: number, z1r: number, yMid: number) => {
      const L = Math.hypot(z1r - z0r, y1 - y0), theta = Math.atan2(y1 - y0, z1r - z0r);
      const m = M(x, yMid, (z0r + z1r) / 2).multiply(new THREE.Matrix4().makeRotationX(-theta));
      b.add(boxGeo(V(-0.03, -0.03, -L / 2), V(0.03, 0.03, L / 2)), M0.rail, m);
    };
    // flight A handrail (inner edge x 0.19): tread top +1.0 at both ends
    railBox(0.19, 1.05, 1.85, 3.85, -2.35, 2.45);
    railBox(0.19, 0.53, 1.85, 3.33, -2.35, 1.93); // mid rail
    for (let i = 0; i < FLIGHT.n; i += 2) { // posts every 2 steps
      const zP = 2.0 - FLIGHT.tread * i - FLIGHT.tread / 2, top = FLIGHT.rise * (i + 1);
      const railY = 1.05 + (2.0 - zP) * (FLIGHT.rise / FLIGHT.tread);
      b.add(boxGeo(V(0.17, top, zP - 0.02), V(0.21, railY, zP + 0.02)), M0.rail);
    }
    // flight B handrail (inner edge x -0.19)
    railBox(-0.19, 4.0, -2.35, 6.4, 1.85, 5.2);
    railBox(-0.19, 3.48, -2.35, 5.88, 1.85, 4.68);
    for (let j = 0; j < FLIGHT.n; j += 2) {
      const zP = -2.2 + FLIGHT.tread * j + FLIGHT.tread / 2, top = fh + FLIGHT.rise * (j + 1);
      const railY = 4.0 + (zP + 2.35) * (FLIGHT.rise / FLIGHT.tread);
      b.add(boxGeo(V(-0.21, top, zP - 0.02), V(-0.17, railY, zP + 0.02)), M0.rail);
    }
    // landing guardrails over the open centre gap (x -0.15..0.15): back landing (y 2.8, edge z -2.2)
    for (const yL of [fh, 5.6]) {
      const edgeZ = yL === fh ? -2.2 : 2.0;
      b.add(boxGeo(V(-0.15, yL + 1.0, edgeZ - 0.03), V(0.15, yL + 1.06, edgeZ + 0.03)), M0.rail);
      b.add(boxGeo(V(-0.15, yL + 0.5, edgeZ - 0.03), V(0.15, yL + 0.56, edgeZ + 0.03)), M0.rail);
      for (const px of [-0.15, 0.15])
        b.add(boxGeo(V(px - 0.02, yL, edgeZ - 0.02), V(px + 0.02, yL + 1.03, edgeZ + 0.02)), M0.rail);
    }

    // ---- the PORTAL entrance door (the callback prop): dark double door + frame + name plaque ----
    b.add(boxGeo(V(PORTAL.x0, PORTAL.y0, z1 - 0.07), V(PORTAL.x1, PORTAL.y1, z1), 0), M0.portal);
    b.add(boxGeo(V(PORTAL.x0 - 0.07, 0, z1 - 0.08), V(PORTAL.x0, PORTAL.y1 + 0.1, z1 + 0.02)), M0.wood);
    b.add(boxGeo(V(PORTAL.x1, 0, z1 - 0.08), V(PORTAL.x1 + 0.07, PORTAL.y1 + 0.1, z1 + 0.02)), M0.wood);
    b.add(boxGeo(V(PORTAL.x0 - 0.07, PORTAL.y1, z1 - 0.08), V(PORTAL.x1 + 0.07, PORTAL.y1 + 0.1, z1 + 0.02)), M0.wood);
    b.add(boxGeo(V(-0.45, 2.28, z1 - 0.04), V(0.45, 2.64, z1 + 0.01), 0), M0.plaque);

    // ---- apartment doors with their number plates ("1º" back wall at the y-2.8 landing, "2º" front wall y 5.6) ----
    b.add(boxGeo(V(-1.05, fh, z0), V(-0.15, 4.8, z0 + 0.07), 0), M0.door1);
    b.add(boxGeo(V(-1.12, fh, z0 - 0.02), V(-1.05, 4.87, z0 + 0.08)), M0.wood);
    b.add(boxGeo(V(-0.15, fh, z0 - 0.02), V(-0.08, 4.87, z0 + 0.08)), M0.wood);
    b.add(boxGeo(V(-1.12, 4.8, z0 - 0.02), V(-0.08, 4.87, z0 + 0.08)), M0.wood);
    b.add(boxGeo(V(-1.45, 5.6, z1 - 0.07), V(-0.75, 7.6, z1), 0), M0.door2);
    b.add(boxGeo(V(-1.52, 5.6, z1 - 0.08), V(-1.45, 7.67, z1 + 0.02)), M0.wood);
    b.add(boxGeo(V(-0.75, 5.6, z1 - 0.08), V(-0.68, 7.67, z1 + 0.02)), M0.wood);
    b.add(boxGeo(V(-1.52, 7.6, z1 - 0.08), V(-0.68, 7.67, z1 + 0.02)), M0.wood);

    // ---- windows: frames + mullions (trim), glass + daylight glow cards (NOINK) ----
    const WIN = { z0w: -0.7, z1w: 0.3, bands: [[1.2, 2.1], [4.0, 4.9]] as const };
    for (const [yw0, yw1] of WIN.bands) {
      const ft = 0.05;
      b.add(boxGeo(V(x1 - 0.01, yw0 - ft, WIN.z0w - ft), V(x1 + 0.06, yw0, WIN.z1w + ft)), M0.trim);
      b.add(boxGeo(V(x1 - 0.01, yw1, WIN.z0w - ft), V(x1 + 0.06, yw1 + ft, WIN.z1w + ft)), M0.trim);
      b.add(boxGeo(V(x1 - 0.01, yw0, WIN.z0w - ft), V(x1 + 0.06, yw1, WIN.z0w)), M0.trim);
      b.add(boxGeo(V(x1 - 0.01, yw0, WIN.z1w), V(x1 + 0.06, yw1, WIN.z1w + ft)), M0.trim);
      b.add(boxGeo(V(x1 - 0.01, (yw0 + yw1) / 2 - 0.02, WIN.z0w), V(x1 + 0.04, (yw0 + yw1) / 2 + 0.02, WIN.z1w)), M0.trim);
      b.add(boxGeo(V(x1 - 0.01, yw0, (WIN.z0w + WIN.z1w) / 2 - 0.02), V(x1 + 0.04, yw1, (WIN.z0w + WIN.z1w) / 2 + 0.02)), M0.trim);
    }
    b.build(R);

    // daylight through the windows: bright NOINK cards outside the glass (bloom picks them up), the glass
    // panes, and soft light-shaft cards crossing the well
    const glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.75, 2.0), fog: false, depthWrite: false });
    const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 2.35, 2.6), fog: false, depthWrite: false });
    const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTex(), transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (const [yw0, yw1] of WIN.bands) {
      const yMid = (yw0 + yw1) / 2;
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN.z1w - WIN.z0w, yw1 - yw0), glassMat);
      glass.position.set(x1 - 0.005, yMid, (WIN.z0w + WIN.z1w) / 2);
      glass.rotation.y = -Math.PI / 2;
      glass.layers.set(NOINK);
      R.add(glass);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.3), glowMat);
      glow.position.set(x1 + 0.14, yMid, (WIN.z0w + WIN.z1w) / 2);
      glow.rotation.y = -Math.PI / 2;
      glow.layers.set(NOINK);
      R.add(glow);
      // light shaft: a slanted sheet from the window down-left into the well (bright end at the glass)
      const tilt = -0.62, d = new THREE.Vector2(-Math.sin(tilt), Math.cos(tilt)); // long-axis direction (up-right)
      const geo = new THREE.PlaneGeometry(1.1, 3.4).applyMatrix4(
        M(x1 - 0.2 - d.x * 1.7, yMid - d.y * 1.7, (WIN.z0w + WIN.z1w) / 2)
          .multiply(new THREE.Matrix4().makeRotationZ(tilt))
          .multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
      const shaft = new THREE.Mesh(geo, shaftMat);
      shaft.layers.set(NOINK);
      R.add(shaft);
    }
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], _st: WorldState = bridgeState(id, t);
    const L = LIGHTS[lightAt(f)];
    // ---- camera ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.15; cam.far = 200; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    cam.layers.enable(NOINK);
    const focus = V(...c.look);
    // ---- light rig: fixed sun through the right-wall windows, two-tone uniforms from the preset ----
    const sunDir = new THREE.Vector3(0.72, 0.5, 0.2).normalize(); // toward the sun (outside the right wall)
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    this.sun.position.copy(focus).addScaledVector(sunDir, 40); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 5; sc.far = 90; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(0.02, 0.015, 0.0); TONE.uSat.value = 1.06;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    // ---- no fog indoors (the shaft walls enclose every lens) ----
    this.fog.near = 400; this.fog.far = 800;
    scene.fog = this.fog; scene.background = null;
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
