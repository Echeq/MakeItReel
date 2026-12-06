// quake60 world: ONE warm home interior (living room + bedroom nook) as a three.js scene. Floor, walls, a window
// with daylight (bright NOINK glow + a directional sun through the glass), procedural furniture (table, shelf,
// bed, nightstand, rug, lamp, picture frame), the mochila (go-bag) on the table and the shoes by the bed. Everything
// is posed per frame from the story timeline (story.ts). No Kenney assets (offline test): loadKit() resolves to an
// empty kit; the room is built from boxes and painted Canvas2D textures (paint.ts) with the pack's two-tone shading.
import * as THREE from "three";
import { Batch, V, boxGeo, quad, lam, type Kit } from "./build";
import { ctex, rep, planksHD, beam } from "./paint";
import { LIGHTS } from "./lights";
import { TONE, CHAR } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, type CamInfo, type Stage } from "./cast";
import { FPS, SHOTS, camAt, bridgeState, lightAt, BLACKOUT0, BEAM0, SNAP_T, type QuakeState } from "./story";

// ---------------- assets ----------------
/** offline test: no Kenney GLBs are loaded; the room is fully procedural */
const emptyKit: Kit = {};
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) kitP = Promise.resolve(emptyKit);
  return kitP;
};

// ---------------- room constants (story.ts cameras are framed against these) ----------------
export const ROOM = { x0: -4.2, x1: 4.2, z0: -5.2, z1: 5.2, h: 3.0 };
const WIN = { x0: -1.4, x1: 1.4, y0: 0.9, y1: 2.3 }; // opening in the back wall (z = z0)
export const TABLE = { x: 2.4, z: -2.6, top: 0.78 };
export const BAG: [number, number, number] = [2.5, TABLE.top, -2.7]; // the mochila on the table
export const LAMP: [number, number] = [-3.2, -3.9];

// ---------------- painted interior textures ----------------
/** warm cream wall: soft mottling, a faint plaster texture and a darker skirting band at the bottom (0.8 m tile) */
const wallTex = () => ctex("homeWall", 512, 512, (g) => {
  g.fillStyle = "#e8dcc6"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? "255,250,240" : "150,130,105"},0.05)`;
    g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 512, 30 + Math.random() * 60, 14 + Math.random() * 30, Math.random() * 3, 0, 7); g.fill();
  }
  for (let i = 0; i < 240; i++) {
    g.fillStyle = `rgba(120,100,80,${0.03 + Math.random() * 0.04})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // skirting band across the bottom of every tile (the wall quads tile at 1 tile per 2 m of height)
  g.fillStyle = "#b09878"; g.fillRect(0, 486, 512, 26);
  g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(0, 486, 512, 4);
});
const rugTex = () => ctex("homeRug", 512, 360, (g) => {
  g.fillStyle = "#8f5a44"; g.fillRect(0, 0, 512, 360);
  g.strokeStyle = "rgba(240,225,200,0.85)"; g.lineWidth = 12; g.strokeRect(26, 26, 460, 308);
  g.strokeStyle = "rgba(60,35,30,0.5)"; g.lineWidth = 4; g.strokeRect(44, 44, 424, 272);
  for (let i = 0; i < 220; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? "220,190,160" : "90,45,35"},0.14)`;
    g.beginPath(); g.ellipse(Math.random() * 512, Math.random() * 360, 8 + Math.random() * 16, 5 + Math.random() * 10, Math.random() * 3, 0, 7); g.fill();
  }
});
/** the go-bag: dark red canvas with a flap, straps and a buckle painted on */
const bagTex = () => ctex("mochila", 384, 384, (g) => {
  g.fillStyle = "#8c3b2e"; g.fillRect(0, 0, 384, 384);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? "160,80,60" : "60,25,20"},0.12)`;
    g.beginPath(); g.ellipse(Math.random() * 384, Math.random() * 384, 10 + Math.random() * 22, 6 + Math.random() * 14, Math.random() * 3, 0, 7); g.fill();
  }
  g.fillStyle = "#6e2b21"; g.fillRect(0, 130, 384, 46);      // flap
  g.fillStyle = "rgba(255,240,220,0.2)"; g.fillRect(0, 130, 384, 8);
  g.fillStyle = "#d8c9a8"; g.fillRect(168, 176, 48, 30);     // buckle
  g.fillStyle = "#5a241c"; g.fillRect(60, 40, 26, 100); g.fillRect(298, 40, 26, 100); // straps
});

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
  private fog = new THREE.Fog("#e8dcc6", 60, 400);
  private lamp: THREE.Group;
  private lampGlow: THREE.Sprite;
  private glowMat: THREE.MeshBasicMaterial;
  private glassMat: THREE.MeshBasicMaterial;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(_kit: Kit) {
    const R = this.root, M0: Mats = {};
    // ---- light rig: fixed warm interior sun through the window (light.ts day values carry the two-tone colours) ----
    this.hemi = new THREE.HemisphereLight("#ffe4c0", "#6b5646", 0.55);
    this.sun = new THREE.DirectionalLight("#ffe7c4", 3.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    R.add(this.hemi, this.sun, this.sun.target);

    // ---- static room ----
    const b = new Batch();
    const { x0, x1, z0, z1, h } = ROOM;
    const wall = lam("homeWall", () => ({ map: rep(wallTex(), 1, 1) }));
    M0.wall = wall;
    M0.floor = lam("homeFloor", () => ({ map: planksHD() }));
    M0.ceiling = lam("homeCeiling", () => ({ color: "#f2ead9" }));
    M0.wood = lam("homeWood", () => ({ map: beam() }));
    M0.woodDark = lam("homeWoodDark", () => ({ color: "#6e4a30" }));
    M0.mattress = lam("homeMattress", () => ({ color: "#efe7d6" }));
    M0.blanket = lam("homeBlanket", () => ({ color: "#4f7ba8" }));
    M0.pillow = lam("homePillow", () => ({ color: "#f7f2e8" }));
    M0.bag = lam("mochila", () => ({ map: rep(bagTex(), 1, 1) }));
    M0.shoe = lam("homeShoe", () => ({ color: "#4a3426" }));
    M0.trim = lam("homeTrim", () => ({ color: "#f4efe2" }));
    M0.rug = lam("homeRug", () => ({ map: rugTex() }));
    M0.lampShade = lam("homeLamp", () => ({ color: "#e2c98f" }));
    M0.frame = lam("homeFrame", () => ({ color: "#7a5a3a" }));
    M0.photo = lam("homePhoto", () => ({ color: "#cfdde8" }));

    const W = wall;
    // floor (2 m planks tile) + ceiling (winding reversed: visible from below)
    b.add(quadUp(x0, x1, z0, z1, 0, (x1 - x0) / 2, (z1 - z0) / 2), M0.floor);
    b.add(quad(V(x0, h, z0), V(x1, h, z0), V(x1, h, z1), V(x0, h, z1), (x1 - x0) / 4, (z1 - z0) / 4), M0.ceiling);
    // side walls (x = +-), front wall (z = z1, faces -z); v = 1: one tile per full height, skirting only at the floor
    b.add(quad(V(x0, 0, z1), V(x0, 0, z0), V(x0, h, z0), V(x0, h, z1), (z1 - z0) / 2, 1), W);
    b.add(quad(V(x1, 0, z0), V(x1, 0, z1), V(x1, h, z1), V(x1, h, z0), (z1 - z0) / 2, 1), W);
    b.add(quad(V(x1, 0, z1), V(x0, 0, z1), V(x0, h, z1), V(x1, h, z1), (x1 - x0) / 2, 1), W);
    // back wall around the window opening (faces +z)
    b.add(quad(V(x0, 0, z0), V(WIN.x0, 0, z0), V(WIN.x0, h, z0), V(x0, h, z0), (WIN.x0 - x0) / 2, 1), W);
    b.add(quad(V(WIN.x1, 0, z0), V(x1, 0, z0), V(x1, h, z0), V(WIN.x1, h, z0), (x1 - WIN.x1) / 2, 1), W);
    b.add(quad(V(WIN.x0, 0, z0), V(WIN.x1, 0, z0), V(WIN.x1, WIN.y0, z0), V(WIN.x0, WIN.y0, z0), 1.4, WIN.y0 / 2), W);
    b.add(quad(V(WIN.x0, WIN.y1, z0), V(WIN.x1, WIN.y1, z0), V(WIN.x1, h, z0), V(WIN.x0, h, z0), 1.4, (h - WIN.y1) / 2), W);
    // window frame + cross mullions
    const ft = 0.09; // frame thickness
    for (const [bx0, by0, bx1, by1] of [
      [WIN.x0 - ft, WIN.y0 - ft, WIN.x1 + ft, WIN.y0], [WIN.x0 - ft, WIN.y1, WIN.x1 + ft, WIN.y1 + ft],
      [WIN.x0 - ft, WIN.y0, WIN.x0, WIN.y1], [WIN.x1, WIN.y0, WIN.x1 + ft, WIN.y1],
    ] as const)
      b.add(boxGeo(V(bx0, by0, z0), V(bx1, by1, z0 + 0.06)), M0.trim);
    b.add(boxGeo(V((WIN.x0 + WIN.x1) / 2 - 0.03, WIN.y0, z0), V((WIN.x0 + WIN.x1) / 2 + 0.03, WIN.y1, z0 + 0.05)), M0.trim);
    b.add(boxGeo(V(WIN.x0, (WIN.y0 + WIN.y1) / 2 - 0.03, z0), V(WIN.x1, (WIN.y0 + WIN.y1) / 2 + 0.03, z0 + 0.05)), M0.trim);
    // skirting boards
    b.add(boxGeo(V(x0, 0, z0), V(x1, 0.12, z0 + 0.05)), M0.trim);
    b.add(boxGeo(V(x0, 0, z1 - 0.05), V(x1, 0.12, z1)), M0.trim);
    b.add(boxGeo(V(x0, 0, z0), V(x0 + 0.05, 0.12, z1)), M0.trim);
    b.add(boxGeo(V(x1 - 0.05, 0, z0), V(x1, 0.12, z1)), M0.trim);

    // rug under the living-room centre
    b.add(quadUp(0.9, 3.5, -2.9, -0.7, 0.012, 1, 1), M0.rug);

    // table: top + 4 legs
    const T = TABLE, tw = 0.75, td = 0.45; // half extents
    b.add(boxGeo(V(T.x - tw, T.top - 0.05, T.z - td), V(T.x + tw, T.top, T.z + td)), M0.wood);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      b.add(boxGeo(V(T.x + sx * (tw - 0.09) - 0.04, 0, T.z + sz * (td - 0.07) - 0.04), V(T.x + sx * (tw - 0.09) + 0.04, T.top - 0.05, T.z + sz * (td - 0.07) + 0.04)), M0.woodDark);

    // shelf on the right wall (two boards + brackets)
    for (const y of [1.2, 1.7]) {
      b.add(boxGeo(V(x1 - 0.32, y, -1.9), V(x1, y + 0.05, -0.7)), M0.wood);
      for (const z of [-1.75, -0.85]) b.add(boxGeo(V(x1 - 0.26, y - 0.14, z - 0.03), V(x1 - 0.04, y, z + 0.03)), M0.woodDark);
    }
    // a few small props on the shelf (boxes read as jars / books under the ink)
    for (const [bx, bz, w2, d2, h2, y, mat] of [
      [x1 - 0.22, -1.6, 0.12, 0.12, 0.3, 1.25, M0.trim], [x1 - 0.22, -1.3, 0.1, 0.1, 0.26, 1.25, M0.blanket],
      [x1 - 0.22, -1.05, 0.16, 0.1, 0.22, 1.25, M0.shoe], [x1 - 0.22, -1.5, 0.12, 0.12, 0.28, 1.75, M0.mattress],
    ] as const)
      b.add(boxGeo(V(bx - w2 / 2, y, bz - d2 / 2), V(bx + w2 / 2, y + h2, bz + d2 / 2)), mat);

    // bed (bedroom nook, along the left wall): frame, mattress, blanket, pillow, headboard
    const bx0 = -3.9, bx1 = -1.4, bz0 = 1.0, bz1 = 4.4;
    b.add(boxGeo(V(bx0, 0.18, bz0), V(bx1, 0.45, bz1)), M0.woodDark);
    for (const [lx, lz] of [[bx0 + 0.08, bz0 + 0.08], [bx1 - 0.08, bz0 + 0.08], [bx0 + 0.08, bz1 - 0.08], [bx1 - 0.08, bz1 - 0.08]] as const)
      b.add(boxGeo(V(lx - 0.05, 0, lz - 0.05), V(lx + 0.05, 0.18, lz + 0.05)), M0.woodDark);
    b.add(boxGeo(V(bx0 + 0.03, 0.45, bz0 + 0.03), V(bx1 - 0.03, 0.72, bz1 - 0.03)), M0.mattress);
    // blanket tucked 5 cm INSIDE the mattress footprint: its front/side faces must never be coplanar with the
    // mattress faces (they z-fight — the blue sheet flickered frame to frame in the render)
    b.add(boxGeo(V(bx0 + 0.08, 0.6, bz0 + 0.08), V(bx1 - 0.08, 0.78, bz1 - 0.85)), M0.blanket);
    b.add(boxGeo(V(bx0 + 0.2, 0.72, bz1 - 0.75), V(bx0 + 1.05, 0.92, bz1 - 0.15)), M0.pillow);
    b.add(boxGeo(V(bx0, 0, bz1), V(bx1, 0.95, bz1 + 0.15)), M0.woodDark); // headboard
    // nightstand + drawer knob
    b.add(boxGeo(V(bx1 + 0.25, 0, 4.0), V(bx1 + 0.95, 0.62, 4.7)), M0.wood);
    b.add(boxGeo(V(bx1 + 0.3, 0.62, 4.05), V(bx1 + 0.9, 0.67, 4.65)), M0.woodDark);
    b.add(boxGeo(V(bx1 + 0.55, 0.3, 3.97), V(bx1 + 0.7, 0.42, 4.0)), M0.trim);

    // mochila on the table: canvas body + flap + straps (painted albedo)
    const [gx, gy, gz] = BAG;
    b.add(boxGeo(V(gx - 0.26, gy, gz - 0.18), V(gx + 0.26, gy + 0.34, gz + 0.18)), M0.bag);
    b.add(boxGeo(V(gx - 0.28, gy + 0.2, gz - 0.19), V(gx + 0.28, gy + 0.3, gz + 0.19)), M0.woodDark);
    for (const sx of [-1, 1]) b.add(boxGeo(V(gx + sx * 0.16 - 0.03, gy + 0.3, gz - 0.02), V(gx + sx * 0.16 + 0.03, gy + 0.46, gz + 0.02)), M0.shoe);

    // shoes by the bed (the callback beat): dark upper on a cream sole so they read as shoes, not boxes
    for (const [sx0, sz0] of [[-1.0, 2.5], [-0.6, 2.6]] as const) {
      b.add(boxGeo(V(sx0, 0, sz0), V(sx0 + 0.3, 0.05, sz0 + 0.3)), M0.trim);                      // cream sole
      b.add(boxGeo(V(sx0 + 0.02, 0.05, sz0 + 0.02), V(sx0 + 0.28, 0.14, sz0 + 0.26)), M0.shoe);   // dark upper
    }

    // framed picture on the back wall (right of the window)
    b.add(boxGeo(V(2.3, 1.35, z0 + 0.02), V(3.1, 2.15, z0 + 0.08)), M0.frame);
    b.add(quad(V(2.38, 1.43, z0 + 0.085), V(3.02, 1.43, z0 + 0.085), V(3.02, 2.07, z0 + 0.085), V(2.38, 2.07, z0 + 0.085)), M0.photo);

    // lamp in the far corner: pole + shade (group so the quake can wobble it)
    this.lamp = new THREE.Group();
    const lb = new Batch();
    lb.add(new THREE.CylinderGeometry(0.025, 0.045, 1.45, 10).translate(0, 0.725, 0), M0.woodDark);
    lb.add(new THREE.CylinderGeometry(0.16, 0.22, 0.34, 14, 1, true).translate(0, 1.62, 0), M0.lampShade);
    lb.add(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 14).translate(0, 0.015, 0), M0.woodDark);
    lb.build(this.lamp, true);
    this.lamp.position.set(LAMP[0], 0, LAMP[1]);
    this.lamp.traverse((o) => { const mm = o as THREE.Mesh; if (mm.isMesh) { mm.castShadow = true; mm.receiveShadow = true; } });
    R.add(this.lamp);

    b.build(R);

    // daylight through the window: a bright NOINK card outside the glass (bloom picks it up), plus the glass itself
    // (both materials kept: world.ts dims them during the blackout beat)
    this.glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 2.35, 2.6), fog: false, depthWrite: false });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.4), this.glowMat);
    glow.position.set(0, 1.7, z0 - 0.55);
    glow.layers.set(NOINK);
    R.add(glow);
    this.glassMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.75, 2.0), fog: false, depthWrite: false });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0), this.glassMat);
    glass.position.set((WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, z0 + 0.005);
    glass.layers.set(NOINK);
    R.add(glass);
    // warm lamp bulb sprite (bloom practical for the evening feel; small, dim next to the window card)
    this.lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({ color: new THREE.Color(2.4, 1.6, 0.7), fog: false, depthWrite: false, transparent: true, opacity: 0.9 }));
    this.lampGlow.scale.setScalar(0.34);
    this.lampGlow.position.set(0, 1.6, 0);
    this.lampGlow.layers.set(NOINK);
    this.lamp.add(this.lampGlow);
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], st: QuakeState = bridgeState(id, t);
    const beamOn = t >= BEAM0 && t < SNAP_T;
    const dark = lightAt(f) === "blackout";
    const L = LIGHTS[lightAt(f)];
    // ---- camera ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.15; cam.far = 200; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    cam.layers.enable(NOINK);
    const focus = V(...c.look);
    // ---- light rig: fixed sun through the window, two-tone uniforms from the preset ----
    const sunDir = new THREE.Vector3(0.35, 0.62, -0.7).normalize(); // toward the sun (outside the window)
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
    // flashlight beam ON: the beam "reveals" — warm bounce lights the subject again while the room stays dark
    if (beamOn) {
      this.hemi.intensity = Math.max(L.hemiI, 0.42);
      this.hemi.color.set("#ffdfb0");
      CHAR.uCharTint.value.set(1.0, 0.95, 0.86);
    }
    // ---- no fog indoors (the room walls enclose every lens) ----
    this.fog.near = 400; this.fog.far = 800;
    // blackout: the window goes dark too (its NOINK glow card is unlit-by-design, so dim it explicitly)
    if (beamOn) { this.glowMat.color.setRGB(0.5, 0.52, 0.55); this.glassMat.color.setRGB(0.36, 0.38, 0.42); }
    else if (dark) { this.glowMat.color.setRGB(0.14, 0.16, 0.2); this.glassMat.color.setRGB(0.1, 0.11, 0.14); }
    else { this.glowMat.color.setRGB(2.1, 2.35, 2.6); this.glassMat.color.setRGB(1.5, 1.75, 2.0); }
    scene.fog = this.fog; scene.background = null;
    // ---- quake wobble: the lamp sways and its bulb flickers while the ground moves ----
    this.lamp.rotation.z = 0.06 * st.shake * Math.sin(t * 26);
    this.lamp.rotation.x = 0.05 * st.shake * Math.sin(t * 21 + 1.3);
    (this.lampGlow.material as THREE.SpriteMaterial).opacity = 0.9 - 0.5 * st.shake * (0.5 + 0.5 * Math.sin(t * 31));
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const stg: Stage = stage(id, t, st, { pos: cam.position, right });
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
