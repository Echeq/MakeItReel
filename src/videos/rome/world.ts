// Roman frontier world: ONE straight stone road (the via) running north between two colonnades, a triumphal arch
// closing the south end, a frontier wall and three low ridges on the horizon. Everything is procedural and
// flat-shaded — boxes, cylinders, quads and cones, no textures, no GLB, no downloads. The lights / ink / grade
// pipeline is untouched: update() still drives LIGHTS -> TONE / CHAR exactly like the dim-sum build did, and the
// cast/fx staging from cast.ts is still assembled here.
//
// GEOMETRY INVENTORY (every mesh carries a `name`; the ink pass and the per-frame culling can address all of them)
//   ground              240 x 240 dry-grass plate (#9AA36B) at y 0
//   groundGrid          4 m checker of slightly darker flat quads (#8F9763) 4 mm above it (scale reference)
//   viaSlabs            ONE InstancedMesh: 97 rows x 5 columns = 485 slabs (1.4 x 0.12 x 2.2, 0.06 joints, top 0.12)
//   viaKerbInner/Outer  two darker kerb strips each side (x +/-3.78 and +/-4.16), 220 m long
//   colonnadeShaft      2 rows x 14 columns (r 0.42, h 6.2, 12 segments) at x +/-6.5, z -65..65 every 10 m
//   colonnadeCapital    0.9 x 0.45 x 0.9 block on every intact shaft; for the broken ones it lies on the ground
//   colonnadeArchitrave continuous 0.8 x 0.5 x 140 box resting on the capitals (z -70..70)
//   archStone           triumphal arch at z +78: two 3.2 x 7 x 2.2 piers 5.5 m apart, a 12 x 1.6 x 2.2 lintel,
//                       a 9 x 1.4 x 1.9 attic block
//   archBand            0.3 m darker band at the springing line (y 6.7..7.0)
//   frontierWall        8 x (10 x 3.2 x 1.2) segments at z -95 with a 4 m gate gap at x 0
//   frontierTowers      2 x (3 x 5 x 3) towers either side of the gate
//   hillRidge           3 six-sided cones (scaled wide and flat) at z -150/-156/-164, heights 18 / 22 / 27
//   signumPole/Bar/Banner  3 m pole (r 0.05) + 2.4 m crossbar at 2.2 m + 1.6 x 1.2 banner (#8C2F2F) at (2.5, 0, 2)
//
// INSTANCING CHOICE: the road is ONE InstancedMesh sharing ONE slab BoxGeometry — 485 instances in a single draw
// call, not 12-slab merged segments. The joint width, the row pitch and the column count stay plain data, and the
// geometry stays a single box, so the paved run can be retuned by editing the constants below.
//
// The constants below are exported: later story/re-frame work frames the camera against this set instead of
// re-deriving the layout. All of it sits on integer-ish coordinates.
import * as THREE from "three";
import { Batch, V, boxGeo, quad, lam, type Kit } from "./build";
import { LIGHTS } from "./lights";
import { TONE, CHAR, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, type Stage } from "./cast";
import { FPS, camAt, bridgeState, lightAt, type WorldState } from "./story";

// ---------------- assets ----------------
const emptyKit: Kit = {};
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) kitP = Promise.resolve(emptyKit);
  return kitP;
};

// ---------------- layout constants ----------------
export const GROUND = { size: 240, cell: 4, y: 0 };
export const VIA = { z0: -110, z1: 110, top: 0.12, slabW: 1.4, slabL: 2.2, gap: 0.06, cols: 5 };
export const COLONNADE = { x: 6.5, z0: -65, z1: 65, dz: 10, n: 14, r: 0.42, h: 6.2, capTop: 6.65 };
export const ARCH = { z: 78, pierW: 3.2, pierH: 7, pierD: 2.2, gap: 5.5, lintelH: 1.6, atticH: 1.4 };
export const WALL = { z: -95, seg: 8, segW: 10, h: 3.2, d: 1.2, gate: 4 };
export const SIGNUM = { x: 2.5, z: 2, poleH: 3, bar: 2.4, barY: 2.2, bannerW: 1.6, bannerH: 1.2 };

// ---------------- geometry helpers ----------------
/** flat quad facing +y, wound so its normal is up (the grid patches) */
function quadUp(x0: number, x1: number, z0: number, z1: number, y: number) {
  return quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), 1, 1);
}
/** translation (+ optional yaw) for a piece authored around the origin */
const at = (x: number, y: number, z: number, ry = 0) => {
  const m = new THREE.Matrix4().makeRotationY(ry);
  m.setPosition(x, y, z);
  return m;
};
const cyl = (rT: number, rB: number, h: number, seg: number) => new THREE.CylinderGeometry(rT, rB, h, seg);

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight;
  /** cream haze: 60-160 m (ink pass reads near/far from here for its fog tint) */
  private fog = new THREE.Fog("#D9D3C3", 60, 160);
  /** the same cream behind the world; untone() pre-inverts the Neutral tone map so the sky lands on #D9D3C3 */
  private sky = untone("#D9D3C3");
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();
  private t = 0;

  constructor(_kit: Kit) {
    const R = this.root;
    // ---- light rig (unchanged): warm key + warm ground bounce, the sun is the only shadow caster ----
    this.hemi = new THREE.HemisphereLight("#ffe2b8", "#5a3a26", 0.72);
    this.sun = new THREE.DirectionalLight("#ffd7a0", 2.55);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    R.add(this.hemi, this.sun, this.sun.target);

    // two batches: the flat ground shell (receives shadows, casts none) and the standing architecture
    const flat = new Batch();
    const solid = new Batch();

    // ---- ground + 4 m scale grid ----
    const groundMat = lam("ground", () => ({ color: "#9AA36B" }));
    const gridMat = lam("groundGrid", () => ({ color: "#8F9763" }));
    const half = GROUND.size / 2;
    flat.add(quadUp(-half, half, -half, half, GROUND.y), groundMat);
    const cells = GROUND.size / GROUND.cell;
    for (let i = 0; i < cells; i++) {
      for (let j = 0; j < cells; j++) {
        if ((i + j) & 1) continue; // checker: every other 4 m cell, slightly darker
        const x0 = -half + i * GROUND.cell, z0 = -half + j * GROUND.cell;
        flat.add(quadUp(x0 + 0.04, x0 + GROUND.cell - 0.04, z0 + 0.04, z0 + GROUND.cell - 0.04, 0.004), gridMat);
      }
    }

    // ---- the via: 5 columns x 97 rows of slabs, one InstancedMesh (one draw call) ----
    const slabMat = lam("viaStone", () => ({ color: "#B9B2A4" }));
    const pitch = VIA.slabL + VIA.gap; // 2.26 m
    const step = VIA.slabW + VIA.gap; // 1.46 m
    const rows = Math.floor((VIA.z1 - VIA.z0) / pitch); // 97 -> 219.2 m of paving
    const via = new THREE.InstancedMesh(new THREE.BoxGeometry(VIA.slabW, VIA.top, VIA.slabL), slabMat, rows * VIA.cols);
    via.name = "viaSlabs";
    const m4 = new THREE.Matrix4();
    let n = 0;
    for (let r = 0; r < rows; r++) {
      const z = VIA.z0 + VIA.slabL / 2 + r * pitch; // z -108.9 .. 108.1
      for (let c = 0; c < VIA.cols; c++) {
        const x = (c - (VIA.cols - 1) / 2) * step; // x -2.92 .. 2.92, outer edges +/-3.62
        m4.makeTranslation(x, VIA.top / 2, z);
        via.setMatrixAt(n++, m4);
      }
    }
    via.count = n;
    via.instanceMatrix.needsUpdate = true;
    via.castShadow = true;
    via.receiveShadow = true;
    via.computeBoundingSphere();
    R.add(via);

    // ---- kerbs: two darker strips each side of the paving ----
    const kerbMat = lam("viaKerbInner", () => ({ color: "#8B8578" }));
    const kerbOuterMat = lam("viaKerbOuter", () => ({ color: "#767165" }));
    for (const sx of [-1, 1]) {
      solid.add(boxGeo(V(-0.16, 0, VIA.z0), V(0.16, 0.16, VIA.z1)), kerbMat, at(sx * 3.78, 0, 0));
      solid.add(boxGeo(V(-0.18, 0, VIA.z0), V(0.18, 0.12, VIA.z1)), kerbOuterMat, at(sx * 4.16, 0, 0));
    }

    // ---- colonnade: 2 rows x 14 shafts at x +/-6.5, z -65..65 every 10 m, capitals + one continuous architrave ----
    const shaftMat = lam("colonnadeShaft", () => ({ color: "#D8D2C4" }));
    const capMat = lam("colonnadeCapital", () => ({ color: "#DCD6C8" }));
    const architraveMat = lam("colonnadeArchitrave", () => ({ color: "#CFC8B8" }));
    // broken shafts (4 of 28): the stump keeps its height, the capital is pulled down beside it
    const broken: [number, number, number][] = [
      [-1, -15, 2.4], [-1, 45, 3.1], [1, -45, 3.1], [1, 25, 2.4],
    ];
    for (const sx of [-1, 1] as const) {
      for (let i = 0; i < COLONNADE.n; i++) {
        const z = COLONNADE.z0 + i * COLONNADE.dz; // -65, -55, ... 65
        const x = sx * COLONNADE.x;
        const hit = broken.find(([bs, bz]) => bs === sx && bz === z);
        const h = hit ? hit[2] : COLONNADE.h;
        solid.add(cyl(COLONNADE.r, COLONNADE.r * 1.03, h, 12), shaftMat, at(x, h / 2, z));
        if (hit) {
          solid.add(boxGeo(V(-0.45, -0.225, -0.45), V(0.45, 0.225, 0.45)), capMat, at(x + sx * 1.15, 0.225, z + 0.95, sx * 0.28));
        } else {
          solid.add(boxGeo(V(-0.45, 0, -0.45), V(0.45, 0.45, 0.45)), capMat, at(x, COLONNADE.h, z));
        }
      }
      // architrave resting on the capitals (0.8 x 0.5 x 140, z -70..70)
      solid.add(boxGeo(V(-0.4, 0, -70), V(0.4, 0.5, 70)), architraveMat, at(sx * COLONNADE.x, COLONNADE.capTop, 0));
    }

    // ---- triumphal arch at z = +78 ----
    const archMat = lam("archStone", () => ({ color: "#CFC7B6" }));
    const bandMat = lam("archBand", () => ({ color: "#9E978A" }));
    const pierOff = ARCH.gap / 2 + ARCH.pierW / 2; // 4.35 -> 5.5 m opening
    for (const sx of [-1, 1]) {
      solid.add(boxGeo(V(-ARCH.pierW / 2, 0, -ARCH.pierD / 2), V(ARCH.pierW / 2, ARCH.pierH, ARCH.pierD / 2)), archMat, at(sx * pierOff, 0, ARCH.z));
    }
    solid.add(boxGeo(V(-6, 0, -ARCH.pierD / 2), V(6, ARCH.lintelH, ARCH.pierD / 2)), archMat, at(0, ARCH.pierH, ARCH.z));
    solid.add(boxGeo(V(-4.5, 0, -0.95), V(4.5, ARCH.atticH, 0.95)), archMat, at(0, ARCH.pierH + ARCH.lintelH, ARCH.z));
    solid.add(boxGeo(V(-6.05, 0, -ARCH.pierD / 2 - 0.02), V(6.05, 0.3, ARCH.pierD / 2 + 0.02)), bandMat, at(0, ARCH.pierH - 0.3, ARCH.z));

    // ---- frontier wall at z = -95: 4 segments each side of a 4 m gate, a tower each side ----
    const wallMat = lam("frontierWall", () => ({ color: "#A8A290" }));
    const towerMat = lam("frontierTowers", () => ({ color: "#9F9987" }));
    for (const sx of [-1, 1]) {
      for (let k = 0; k < WALL.seg / 2; k++) {
        const cx = WALL.gate / 2 + WALL.segW / 2 + k * WALL.segW; // 7, 17, 27, 37 -> x 2..42
        solid.add(boxGeo(V(-WALL.segW / 2, 0, -WALL.d / 2), V(WALL.segW / 2, WALL.h, WALL.d / 2)), wallMat, at(sx * cx, 0, WALL.z));
      }
      solid.add(boxGeo(V(-1.5, 0, -1.5), V(1.5, 5, 1.5)), towerMat, at(sx * 3.5, 0, WALL.z - 0.2));
    }

    // ---- distant ridges: three six-sided cones, scaled wide and flat, sunk 4 m so no base floats ----
    const hillMat = lam("hillRidge", () => ({ color: "#8C9482" }));
    const ridges: [number, number, number, number, number, number][] = [
      // x, z, radius, height, scaleX, scaleZ
      [-62, -150, 30, 18, 2.0, 0.9],
      [24, -156, 34, 22, 2.2, 0.9],
      [96, -164, 30, 27, 1.8, 0.85],
    ];
    for (const [x, z, r, h, sx, sz] of ridges) {
      const m = new THREE.Matrix4().makeScale(sx, 1, sz);
      m.setPosition(x, h / 2 - 4, z);
      solid.add(new THREE.ConeGeometry(r, h, 6), hillMat, m);
    }

    // ---- signum / standard planted on the road at (2.5, 0, 2) ----
    const poleMat = lam("signumPole", () => ({ color: "#6E5B44" }));
    const barMat = lam("signumBar", () => ({ color: "#C9B98A" }));
    const bannerMat = lam("signumBanner", () => ({ color: "#8C2F2F", side: THREE.DoubleSide }));
    solid.add(cyl(0.05, 0.06, SIGNUM.poleH, 10), poleMat, at(SIGNUM.x, SIGNUM.poleH / 2, SIGNUM.z - 0.02));
    solid.add(new THREE.CylinderGeometry(0.03, 0.03, SIGNUM.bar, 8).rotateZ(Math.PI / 2), barMat, at(SIGNUM.x, SIGNUM.barY, SIGNUM.z - 0.02));
    solid.add(new THREE.PlaneGeometry(SIGNUM.bannerW, SIGNUM.bannerH), bannerMat,
      at(SIGNUM.x, SIGNUM.barY - SIGNUM.bannerH / 2, SIGNUM.z + 0.02));

    flat.build(R, false);
    solid.build(R, true);
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, _st: WorldState = bridgeState(id, t);
    this.t = t;
    const L = LIGHTS[lightAt(f)];
    // ---- camera: story.ts owns the framing; the scene only sizes the frustum (far covers the ridges) ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.15; cam.far = 300; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    cam.layers.enable(NOINK);
    const focus = V(...c.look);
    // ---- light rig (unchanged): warm key from up-right + amber bounce ----
    const sunDir = new THREE.Vector3(0.82, 0.46, 0.28).normalize();
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    this.sun.position.copy(focus).addScaledVector(sunDir, 40); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 5; sc.far = 90; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(0.10, 0.06, 0.02); TONE.uSat.value = 1.08;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    // ---- air: cream haze 60-160 m, and the same cream as the sky behind it ----
    this.fog.near = 60; this.fog.far = 160;
    scene.fog = this.fog; scene.background = this.sky;

    // ---- cast + effects (cast.ts staging, unchanged contract) ----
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
