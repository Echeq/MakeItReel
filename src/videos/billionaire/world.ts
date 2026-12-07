// Billionaire world: SIX sets laid out along one X axis, each on its own anchor, all on y = 0. The story's 12 shots
// happen in six places, so the world holds every place at once and story.ts only aims the camera at the right anchor
// (SETS below; cameras never see a neighbour: 180 m pitch, ~40 m of set inside each 90 x 90 lot).
// Everything is procedural and flat-shaded from ONE tight palette — boxes, cylinders, cones, quads and planes, no
// textures, no GLB, no downloads. The lights / ink / grade pipeline is untouched: update() still drives
// LIGHTS -> TONE / CHAR exactly like the Rome build did, and the cast/fx staging from cast.ts is still assembled here.
//
// SET GEOMETRY INVENTORY (one merged mesh per material; the mesh name is the material key)
//   A bedroom  x   0: bed (frame + mattress + 2 pillows + accent throw), nightstand + glowing phone screen, bedside
//                     lamp, floor-to-ceiling window wall with mullions, night sky plane + city skyline silhouette and
//                     lit windows, ceiling with a two-segment crack, hanging suit on a rail
//   B helipad  x 180: 30 x 30 rooftop slab, H marking, perimeter railing (28 posts + 8 rails), helicopter (body,
//                     cockpit, tail boom, tail fin, tail rotor, rotor disc, hub, 2 skids + 4 struts), city blocks
//   C jet      x 360: cabin shell (floor, two side walls with 6 lit windows each, ceiling, front bulkhead), 6 seats
//                     (base + cushion + backrest + headrest + 2 armrests), table, service trolley, warm ceiling strip
//   D office   x 540: desk (top + 2 slab legs), chair, 4-sheet document stack, pen (barrel + tip + cap), window wall
//                     with mullions, day sky plane + city blocks, wall clock (rim + face + 2 hands)
//   E car      x 720: garage shell (floor, 2 side walls, back wall, ceiling), garage door with 4 seams and frame,
//                     wall light, low sports car (body, rocker, hood, cabin, roof, splitter, spoiler, 4 wheels + hubs,
//                     headlights + taillights)
//   F pool     x 900: terrace deck in 4 slabs, basin walls, water plane inset 0.15 below the deck, coping edge,
//                     lounger (frame + cushion + angled backrest + accent towel), hovering drone (body, 4 arms,
//                     4 rotor discs, gimbal, hanging towel)
//
// MATERIALS (tight palette, flat colours only):
//   ink #1b1b22 · light #e8e2d4 · stone #b9b2a4 · accent #8c2f2f · night #2f4a63 · water #3a7ca5
//   shellLight / shellStone carry the enclosing walls and ceilings: same palette colours, but these two meshes do
//   NOT cast shadows, so the sun can key an interior through the camera-side "fourth wall" instead of the roof
//   blacking the room out (the furniture still casts). The practicals are self-lit HDR, on NOINK so the ink pass
//   leaves them alone: warm cabin/lamp light, phone screen, night sky behind the bedroom skyline, day sky behind the
//   office skyline. Each material is declared once and the whole set is merged into that one mesh, so the entire
//   world is 12 static meshes (12 draw calls) whatever the piece count.
//
// INSTANCING CHOICE: nothing is instanced. Six sets of boxes/cylinders merge into 10 material meshes, which is fewer
// draw calls than any instanced variant here and keeps the ink pass to 10 objects as well.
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
/** One anchor per set. story.ts aims every camera at one of these instead of carrying magic numbers. */
export const SETS = {
  bedroom: { x: 0, z: 0 },
  helipad: { x: 180, z: 0 },
  jet: { x: 360, z: 0 },
  office: { x: 540, z: 0 },
  car: { x: 720, z: 0 },
  pool: { x: 900, z: 0 },
} as const;
/** the 90 x 90 lot each set sits in (180 m pitch -> 90 m of empty ground between neighbours) */
export const SET_SIZE = 90;

// ---------------- geometry helpers ----------------
/** flat quad facing +y, wound so its normal is up (water, phone screen) */
function quadUp(x0: number, x1: number, z0: number, z1: number, y: number) {
  return quad(V(x0, y, z1), V(x1, y, z1), V(x1, y, z0), V(x0, y, z0), 1, 1);
}
/** translation (+ optional yaw) for a piece authored around the origin */
const at = (x: number, y: number, z: number, ry = 0) => {
  const m = new THREE.Matrix4().makeRotationY(ry);
  m.setPosition(x, y, z);
  return m;
};
/** translation + full Euler rotation (cylinders laid on their side, clock hands, angled cushions) */
const rot = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, "YXZ"));
  m.setPosition(x, y, z);
  return m;
};
/** box with its BASE at y (x/z centred), yaw only — the workhorse for furniture and architecture */
const boxB = (b: Batch, m: THREE.Material, ox: number, x: number, y: number, z: number,
  w: number, h: number, d: number, ry = 0, bottom = false) =>
  b.add(boxGeo(V(-w / 2, 0, -d / 2), V(w / 2, h, d / 2), 0, bottom), m, at(ox + x, y, z, ry));
/** box centred on (x,y,z) with a full Euler rotation — wheels, angled backrests, rotor arms */
const boxR = (b: Batch, m: THREE.Material, ox: number, x: number, y: number, z: number,
  w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) =>
  b.add(boxGeo(V(-w / 2, -h / 2, -d / 2), V(w / 2, h / 2, d / 2), 0, true), m, rot(ox + x, y, z, rx, ry, rz));
/** cylinder centred on (x,y,z); default axis +y */
const cylB = (b: Batch, m: THREE.Material, ox: number, x: number, y: number, z: number,
  r: number, h: number, seg = 12, rx = 0, ry = 0, rz = 0) =>
  b.add(new THREE.CylinderGeometry(r, r, h, seg), m, rot(ox + x, y, z, rx, ry, rz));
/** cone centred on (x,y,z); default apex +y */
const coneB = (b: Batch, m: THREE.Material, ox: number, x: number, y: number, z: number,
  r: number, h: number, seg = 12, rx = 0, ry = 0, rz = 0) =>
  b.add(new THREE.ConeGeometry(r, h, seg), m, rot(ox + x, y, z, rx, ry, rz));
/** vertical plane centred on (x,y,z); ry = 0 faces +z, PI/2 faces +x, -PI/2 faces -x, PI faces -z */
const paneB = (b: Batch, m: THREE.Material, ox: number, x: number, y: number, z: number,
  w: number, h: number, ry = 0) =>
  b.add(new THREE.PlaneGeometry(w, h), m, at(ox + x, y, z, ry));
/** horizontal plane facing down (practical pools of light under a lamp / cabin cove) */
const paneDownB = (b: Batch, m: THREE.Material, ox: number, x: number, y: number, z: number, w: number, d: number) =>
  b.add(new THREE.PlaneGeometry(w, d), m, rot(ox + x, y, z, Math.PI / 2));

// ---------------- materials (declared once -> one merged mesh each) ----------------
type Mats = {
  ink: THREE.Material; light: THREE.Material; stone: THREE.Material; accent: THREE.Material;
  night: THREE.Material; water: THREE.Material; hedge: THREE.Material;
  shellLight: THREE.Material; shellStone: THREE.Material;
  warm: THREE.Material; screen: THREE.Material; skyNight: THREE.Material; skyDay: THREE.Material;
};

/** self-lit material with linear HDR values: > 1 luminance feeds the bloom, < 1 is a painted sky backplate */
const glowMats = new Map<string, THREE.MeshBasicMaterial>();
const glow = (key: string, rgb: [number, number, number]) => {
  let m = glowMats.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    m.color.setRGB(rgb[0], rgb[1], rgb[2]); // linear working space: HDR on purpose
    m.name = key;
    glowMats.set(key, m);
  }
  return m;
};
const palette = (): Mats => ({
  ink: lam("ink", () => ({ color: "#1b1b22" })),
  light: lam("light", () => ({ color: "#e8e2d4" })),
  stone: lam("stone", () => ({ color: "#b9b2a4" })),
  accent: lam("accent", () => ({ color: "#8c2f2f" })),
  night: lam("night", () => ({ color: "#2f4a63" })),
  // self-lit: a two-tone (warm lit / cool shade) material turned the pool green under the sunset key
  water: glow("waterSelf", [0.05, 0.17, 0.26]),
  hedge: lam("hedge", () => ({ color: "#3f5340" })),
  shellLight: lam("shellLight", () => ({ color: "#e8e2d4" })),
  shellStone: lam("shellStone", () => ({ color: "#b9b2a4" })),
  warm: glow("practicalWarm", [2.4, 1.35, 0.55]),      // lamps, cabin cove, garage light, tail lights, city windows
  screen: glow("practicalScreen", [0.9, 1.55, 2.1]),   // the phone, headlights
  skyNight: glow("skyNight", [0.022, 0.032, 0.06]),    // the night behind the bedroom skyline
  skyDay: glow("skyDay", [0.91, 1.0, 1.08]),           // daylight behind the office skyline
});

// ---------------- A. bedroom (x = 0) ----------------
// A 10.4 x 13 m room, 3.4 m high, window wall at z = -7. Camera side is +z, so the bed reads in the lower frame and
// the night city sits behind it.
const buildBedroom = (b: Batch, ox: number, M: Mats) => {
  // shell: floor, two side walls, back wall, ceiling (bottom face included so it is solid from below)
  boxB(b, M.stone, ox, 0, 0, -0.5, 10.4, 0.12, 13);
  boxB(b, M.shellLight, ox, -5.1, 0.12, -0.5, 0.2, 3.28, 13);
  boxB(b, M.shellLight, ox, 5.1, 0.12, -0.5, 0.2, 3.28, 13);
  boxB(b, M.shellLight, ox, 0, 0.12, 5.9, 10.4, 3.28, 0.2);
  boxB(b, M.shellLight, ox, 0, 3.3, -0.5, 10.4, 0.15, 13, 0, true);

  // floor-to-ceiling window wall: sill, head, four mullions, one transom rail (the glass itself is the sky beyond)
  boxB(b, M.stone, ox, 0, 0.12, -7, 10.4, 0.15, 0.26);
  boxB(b, M.stone, ox, 0, 3.08, -7, 10.4, 0.22, 0.26);
  for (const mx of [-5.1, -1.7, 1.7, 5.1]) boxB(b, M.stone, ox, mx, 0.27, -7, 0.14, 2.81, 0.24);
  boxB(b, M.stone, ox, 0, 1.88, -7, 10.4, 0.06, 0.2);

  // outside: one night-sky backplate, nine skyline blocks and a scatter of lit windows
  paneB(b, M.skyNight, ox, 0, 4.0, -22, 44, 16);
  const city: [number, number, number, number][] = [
    // x, width, height, depth
    [-8.6, 2.2, 5.2, 1.6], [-6.1, 2.6, 3.4, 1.4], [-3.3, 1.9, 6.4, 1.5], [-1.2, 2.8, 4.0, 1.8],
    [1.4, 2.1, 7.2, 1.5], [3.7, 2.9, 5.6, 1.6], [6.4, 2.3, 3.8, 1.3], [8.6, 2.0, 6.6, 1.4], [0.2, 1.6, 2.8, 1.2],
  ];
  for (const [x, w, h, d] of city) boxB(b, M.ink, ox, x, 0, -14, w, h, d);
  const dots: [number, number][] = [
    [-8.6, 3.1], [-8.2, 4.2], [-3.3, 4.6], [-2.9, 2.4], [1.4, 5.4], [1.7, 3.2],
    [3.9, 4.0], [3.5, 2.6], [6.4, 2.6], [8.6, 4.8], [8.2, 3.4],
  ];
  for (const [x, y] of dots) paneB(b, M.warm, ox, x, y, -13.18, 0.2, 0.26);

  // bed: frame, mattress, two pillows, a folded accent throw at the foot, headboard
  boxB(b, M.ink, ox, 0, 0.12, 0, 4.0, 0.38, 4.8);
  boxB(b, M.light, ox, 0, 0.5, 0, 3.8, 0.36, 4.6);
  boxB(b, M.stone, ox, 0, 0.12, -2.62, 4.2, 1.6, 0.22);
  boxB(b, M.light, ox, -0.85, 0.86, -2.0, 1.5, 0.16, 0.72);
  boxB(b, M.light, ox, 0.85, 0.86, -2.0, 1.5, 0.16, 0.72);
  boxB(b, M.accent, ox, 0, 0.86, 1.35, 3.82, 0.06, 1.9);

  // nightstand + phone (body + glowing screen) + bedside lamp (base, stem, shade, warm pool underneath)
  boxB(b, M.stone, ox, 2.7, 0.12, -1.9, 1.1, 0.6, 0.9);
  boxB(b, M.ink, ox, 2.45, 0.72, -2.02, 0.36, 0.035, 0.66);
  b.add(quadUp(ox + 2.31, ox + 2.59, -2.29, -1.75, 0.757), M.screen);
  cylB(b, M.ink, ox, 3.0, 0.735, -1.55, 0.1, 0.03, 12);
  cylB(b, M.ink, ox, 3.0, 0.93, -1.55, 0.022, 0.39, 8);
  coneB(b, M.light, ox, 3.0, 1.26, -1.55, 0.24, 0.28, 14);
  paneDownB(b, M.warm, ox, 3.0, 1.11, -1.55, 0.34, 0.34);

  // hanging suit on a rail against the right wall
  cylB(b, M.ink, ox, 4.15, 2.3, -5.7, 0.035, 1.6, 8, 0, 0, Math.PI / 2);
  cylB(b, M.ink, ox, 4.15, 2.37, -5.7, 0.02, 0.14, 6);
  boxR(b, M.ink, ox, 3.97, 2.19, -5.7, 0.42, 0.03, 0.03, 0, 0, 0.45);
  boxR(b, M.ink, ox, 4.33, 2.19, -5.7, 0.42, 0.03, 0.03, 0, 0, -0.45);
  boxB(b, M.accent, ox, 4.15, 1.12, -5.7, 0.78, 0.98, 0.42);
  boxB(b, M.light, ox, 4.15, 1.92, -5.88, 0.2, 0.16, 0.06);
  boxB(b, M.ink, ox, 4.02, 0.28, -5.7, 0.26, 0.86, 0.38);
  boxB(b, M.ink, ox, 4.28, 0.28, -5.7, 0.26, 0.86, 0.38);
  boxB(b, M.ink, ox, 4.02, 0.12, -5.62, 0.3, 0.16, 0.52);
  boxB(b, M.ink, ox, 4.28, 0.12, -5.62, 0.3, 0.16, 0.52);

  // the ceiling crack: eight short ink segments on a broken line (a single straight strip read as a cable),
  // plus two branches — each 4 cm below the slab
  const crack: [number, number, number, number][] = [
    [-0.9, -0.45, 0.7, 0.22], [-0.25, -0.24, 0.62, -0.34], [0.34, -0.44, 0.55, 0.31],
    [0.86, -0.16, 0.5, -0.26], [1.33, 0.02, 0.42, 0.36], [1.72, 0.3, 0.36, -0.28],
  ];
  for (const [x, z, len, ry] of crack) boxB(b, M.ink, ox, x, 3.26, z, len, 0.04, 0.075, ry);
  boxB(b, M.ink, ox, 0.05, 3.26, 0.6, 0.08, 0.04, 0.62, 0.55);
  boxB(b, M.ink, ox, -0.62, 3.26, -0.05, 0.06, 0.04, 0.5, -0.4);
};

// ---------------- B. helipad (x = 180) ----------------
const buildHelipad = (b: Batch, ox: number, M: Mats) => {
  boxB(b, M.stone, ox, 0, 0, 0, 30, 0.5, 30);
  // H marking, 3 cm proud of the deck
  boxB(b, M.ink, ox, -1.55, 0.5, 0, 0.9, 0.03, 4.2);
  boxB(b, M.ink, ox, 1.55, 0.5, 0, 0.9, 0.03, 4.2);
  boxB(b, M.ink, ox, 0, 0.5, 0, 2.2, 0.03, 0.75);

  // perimeter railing: 28 posts (7 per side, corners shared) + a top and a mid rail
  const R = 14.6;
  for (let i = 0; i <= 7; i++) {
    const t = -R + i * (2 * R / 7);
    cylB(b, M.ink, ox, -R, 1.05, t, 0.045, 1.1, 6);
    cylB(b, M.ink, ox, R, 1.05, t, 0.045, 1.1, 6);
    if (i > 0 && i < 7) {
      cylB(b, M.ink, ox, t, 1.05, -R, 0.045, 1.1, 6);
      cylB(b, M.ink, ox, t, 1.05, R, 0.045, 1.1, 6);
    }
  }
  for (const y of [1.08, 1.58]) {
    boxB(b, M.ink, ox, -R, y, 0, 0.07, 0.06, 29.4);
    boxB(b, M.ink, ox, R, y, 0, 0.07, 0.06, 29.4);
    boxB(b, M.ink, ox, 0, y, -R, 29.4, 0.06, 0.07);
    boxB(b, M.ink, ox, 0, y, R, 29.4, 0.06, 0.07);
  }

  // helicopter, NOSE TOWARD +z so the camera side sees the cockpit and the tail boom runs away from the lens
  for (const sx of [-1, 1]) {
    cylB(b, M.ink, ox, sx * 0.95, 1.0, 0, 0.06, 4.8, 8, Math.PI / 2);
    boxB(b, M.ink, ox, sx * 0.95, 1.0, -1.3, 0.07, 0.6, 0.07);
    boxB(b, M.ink, ox, sx * 0.95, 1.0, 1.3, 0.07, 0.6, 0.07);
  }
  boxB(b, M.light, ox, 0, 1.7, 0.2, 2.4, 1.2, 5.0);
  boxB(b, M.night, ox, 0, 1.55, 0.2, 1.5, 0.25, 3.6);
  boxB(b, M.light, ox, 0, 1.75, 3.3, 2.0, 0.95, 1.3);
  paneB(b, M.night, ox, 0, 2.25, 3.96, 1.6, 0.65, 0);
  paneB(b, M.night, ox, 1.21, 2.2, 2.0, 0.95, 0.55, Math.PI / 2);
  paneB(b, M.night, ox, -1.21, 2.2, 2.0, 0.95, 0.55, -Math.PI / 2);
  boxB(b, M.accent, ox, 0, 1.95, 0.2, 2.44, 0.16, 5.02);
  boxB(b, M.light, ox, 0, 2.25, -5.25, 0.5, 0.45, 6.0);
  boxB(b, M.accent, ox, 0, 2.4, -7.7, 0.16, 1.4, 0.9);
  cylB(b, M.ink, ox, 0.3, 3.2, -7.9, 0.9, 0.04, 16, 0, 0, Math.PI / 2);
  cylB(b, M.ink, ox, 0, 3.2, 0, 0.24, 0.6, 10);
  cylB(b, M.stone, ox, 0, 3.55, 0, 5.4, 0.05, 28);

  // the city far behind the roof: low blocks, no detail at this distance
  const blocks: [number, number, number, number][] = [
    [-24, 5, 6, 4], [-18, 4, 11, 5], [-12, 6, 8, 4], [-6, 5, 14, 5], [0, 7, 9, 4],
    [7, 5, 13, 5], [13, 4, 7, 4], [18, 6, 10, 5], [24, 4, 5, 4], [-1, 4, 4, 3],
  ];
  for (const [x, w, h, d] of blocks) boxB(b, M.night, ox, x, 0, -30, w, h, d);
};

// ---------------- C. jet cabin (x = 360) ----------------
const buildJet = (b: Batch, ox: number, M: Mats) => {
  // shell
  boxB(b, M.ink, ox, 0, 0, 0, 8, 0.15, 18);
  boxB(b, M.night, ox, -3.9, 0.15, 0, 0.25, 2.55, 18);
  boxB(b, M.night, ox, 3.9, 0.15, 0, 0.25, 2.55, 18);
  boxB(b, M.shellLight, ox, 0, 2.7, 0, 8, 0.12, 18, 0, true);
  boxB(b, M.night, ox, 0, 0.15, -8.9, 8, 2.55, 0.2);

  // six lit windows per side: bright planes onto the inner wall face
  for (const wz of [-7, -4.2, -1.4, 1.4, 4.2, 7]) {
    paneB(b, M.skyDay, ox, 3.76, 1.95, wz, 1.1, 0.62, -Math.PI / 2);
    paneB(b, M.skyDay, ox, -3.76, 1.95, wz, 1.1, 0.62, Math.PI / 2);
  }

  // six seats: 2 columns x 3 rows, facing +z (the camera side), each base + cushion + backrest + headrest + 2 armrests
  for (const sx of [-1.8, 1.8]) {
    for (const sz of [-5.4, -0.4, 4.6]) {
      boxB(b, M.ink, ox, sx, 0.15, sz, 0.85, 0.45, 0.9);
      boxB(b, M.light, ox, sx, 0.6, sz, 1.2, 0.2, 1.05);
      boxB(b, M.light, ox, sx, 0.8, sz - 0.46, 1.2, 1.15, 0.2);
      boxB(b, M.light, ox, sx, 1.95, sz - 0.47, 0.7, 0.22, 0.18);
      boxB(b, M.ink, ox, sx - 0.67, 0.8, sz - 0.05, 0.14, 0.1, 0.95);
      boxB(b, M.ink, ox, sx + 0.67, 0.8, sz - 0.05, 0.14, 0.1, 0.95);
    }
  }
  // one accent cushion on the middle right seat (the dog's place, S5)
  boxB(b, M.accent, ox, 1.8, 1.15, -0.76, 0.8, 0.5, 0.1);

  // table at the front of the aisle
  boxB(b, M.stone, ox, 0, 1.02, -7.4, 1.6, 0.08, 0.85);
  boxB(b, M.ink, ox, 0, 0.15, -7.4, 0.12, 0.87, 0.12);

  // service trolley at the rear galley
  boxB(b, M.stone, ox, 0, 0.3, 7.4, 1.3, 0.85, 0.8);
  boxB(b, M.light, ox, 0, 1.15, 7.4, 1.4, 0.06, 0.9);
  for (const wx of [-0.5, 0.5]) for (const wz of [7.05, 7.75]) {
    cylB(b, M.ink, ox, wx, 0.21, wz, 0.09, 0.08, 10, 0, 0, Math.PI / 2);
  }

  // warm cabin light: one recessed strip down the ceiling
  paneDownB(b, M.warm, ox, 0, 2.69, 0, 0.5, 14);
};

// ---------------- D. office (x = 540) ----------------
const buildOffice = (b: Batch, ox: number, M: Mats) => {
  // shell
  boxB(b, M.stone, ox, 0, 0, 0, 14, 0.15, 14);
  boxB(b, M.shellLight, ox, -6.9, 0.15, 0, 0.2, 3.15, 14);
  boxB(b, M.shellLight, ox, 6.9, 0.15, 0, 0.2, 3.15, 14);
  boxB(b, M.shellLight, ox, 0, 0.15, 6.9, 14, 3.15, 0.2);
  boxB(b, M.shellLight, ox, 0, 3.3, 0, 14, 0.15, 14, 0, true);

  // window wall at z = -7
  boxB(b, M.stone, ox, 0, 0.15, -7, 14, 0.15, 0.26);
  boxB(b, M.stone, ox, 0, 3.12, -7, 14, 0.2, 0.26);
  for (const mx of [-7, -3.5, 0, 3.5, 7]) boxB(b, M.stone, ox, mx, 0.3, -7, 0.16, 2.82, 0.24);

  // outside: day sky and the city
  paneB(b, M.skyDay, ox, 0, 5, -22, 50, 14);
  const city: [number, number, number, number][] = [
    [-12, 3.2, 5.5, 1.8], [-8.4, 3.8, 9, 2], [-4.4, 3.0, 6.5, 1.6], [-0.8, 4.2, 11, 2.2],
    [3.2, 3.4, 7.5, 1.8], [6.8, 3.0, 4.5, 1.6], [10.2, 3.6, 8.5, 2], [13, 2.6, 6, 1.6],
  ];
  for (const [x, w, h, d] of city) boxB(b, M.night, ox, x, 0, -13.5, w, h, d);

  // desk: pale top + two slab legs (an ink top read as a black void from the room side)
  boxB(b, M.stone, ox, 0, 1.05, -1.0, 5.0, 0.12, 2.2);
  boxB(b, M.ink, ox, -2.2, 0.15, -1.0, 0.14, 0.9, 2.0);
  boxB(b, M.ink, ox, 2.2, 0.15, -1.0, 0.14, 0.9, 2.0);

  // document stack: four thin sheets, slightly staggered
  for (let i = 0; i < 4; i++) {
    boxB(b, M.light, ox, -1.0 + i * 0.02, 1.17 + i * 0.016, -0.85 + (i % 2) * 0.04, 1.5, 0.014, 1.0, i % 2 ? -0.04 : 0.05);
  }

  // pen: barrel, tip, cap
  cylB(b, M.accent, ox, 0.35, 1.205, -0.32, 0.035, 1.0, 10, 0, 0, Math.PI / 2);
  coneB(b, M.ink, ox, -0.24, 1.205, -0.32, 0.035, 0.18, 8, 0, 0, Math.PI / 2);
  cylB(b, M.stone, ox, 0.9, 1.205, -0.32, 0.04, 0.12, 8, 0, 0, Math.PI / 2);

  // chair behind the desk: the camera side of this room is +z, so a chair at z +1.5 sat between the lens
  // and the desk and read as a black slab. It now sits on the far side, where a pulled-out chair belongs.
  boxB(b, M.ink, ox, 0, 0.55, -3.45, 1.15, 0.14, 1.05);
  boxB(b, M.ink, ox, 0, 0.69, -3.95, 1.15, 1.0, 0.16);
  cylB(b, M.ink, ox, 0, 0.34, -3.45, 0.06, 0.42, 8);
  boxB(b, M.ink, ox, 0, 0.15, -3.45, 1.1, 0.06, 0.08);
  boxB(b, M.ink, ox, 0, 0.15, -3.45, 0.08, 0.06, 1.1);

  // wall clock: rim, face, two hands (authored from the centre, rotated about X)
  cylB(b, M.ink, ox, 6.72, 2.6, -3.3, 0.55, 0.12, 24, 0, 0, Math.PI / 2);
  cylB(b, M.light, ox, 6.64, 2.6, -3.3, 0.48, 0.03, 24, 0, 0, Math.PI / 2);
  const hand = (len: number, ang: number) => {
    const g = boxGeo(V(-0.01, 0, -0.02), V(0.01, len, 0.02));
    b.add(g, M.ink, rot(ox + 6.62, 2.6, -3.3, ang, 0, 0));
  };
  hand(0.36, 0.6);
  hand(0.22, -1.9);
};

// ---------------- E. garage + car (x = 720) ----------------
const buildCar = (b: Batch, ox: number, M: Mats) => {
  // shell: floor, two side walls, back wall, ceiling, garage door
  boxB(b, M.stone, ox, 0, 0, 0, 18, 0.1, 22);
  boxB(b, M.shellStone, ox, -9, 0, 0, 0.2, 3.4, 22);
  boxB(b, M.shellStone, ox, 9, 0, 0, 0.2, 3.4, 22);
  boxB(b, M.shellStone, ox, 0, 0, 11, 18, 3.4, 0.2);
  boxB(b, M.shellStone, ox, 0, 3.4, 0, 18, 0.12, 22, 0, true);

  boxB(b, M.stone, ox, 0, 0.1, -10.9, 14, 3.1, 0.24);
  for (const sy of [0.9, 1.6, 2.3, 3.0]) boxB(b, M.ink, ox, 0, sy, -10.76, 14.02, 0.045, 0.04);
  boxB(b, M.ink, ox, -7.05, 0.1, -10.9, 0.2, 3.2, 0.3);
  boxB(b, M.ink, ox, 7.05, 0.1, -10.9, 0.2, 3.2, 0.3);

  // wall light over the door
  boxB(b, M.ink, ox, 0, 2.72, -10.75, 1.2, 0.16, 0.24);
  paneB(b, M.warm, ox, 0, 2.6, -10.62, 1.0, 0.2);

  // low sports car, side-on to the camera, 4.6 m long along x
  boxB(b, M.ink, ox, 0, 0.22, 0.5, 4.2, 0.16, 1.8);            // rocker
  boxB(b, M.accent, ox, 0, 0.35, 0.5, 4.6, 0.6, 1.9);          // body
  boxB(b, M.accent, ox, -1.6, 0.95, 0.5, 1.4, 0.13, 1.75);     // hood
  boxB(b, M.night, ox, 0.05, 0.95, 0.5, 1.9, 0.5, 1.65);       // glass cabin
  boxB(b, M.accent, ox, 0, 1.45, 0.5, 1.5, 0.07, 1.5);         // roof panel
  boxB(b, M.ink, ox, -2.35, 0.22, 0.5, 0.2, 0.12, 1.95);       // front splitter
  boxB(b, M.ink, ox, 2.27, 1.05, 0.5, 0.26, 0.07, 1.9);        // rear wing
  boxB(b, M.ink, ox, 2.2, 0.9, 0.5, 0.1, 0.15, 1.7);

  for (const sx of [-1.55, 1.55]) {
    for (const sz of [0.5 - 0.95, 0.5 + 0.95]) {
      cylB(b, M.ink, ox, sx, 0.52, sz, 0.42, 0.3, 18, Math.PI / 2);
      cylB(b, M.light, ox, sx, 0.52, sz, 0.17, 0.32, 12, Math.PI / 2);
    }
  }
  // headlights (front, -x) and tail lights (rear, +x)
  paneB(b, M.screen, ox, -2.31, 0.68, 0.5 - 0.55, 0.42, 0.12, -Math.PI / 2);
  paneB(b, M.screen, ox, -2.31, 0.68, 0.5 + 0.55, 0.42, 0.12, -Math.PI / 2);
  paneB(b, M.warm, ox, 2.31, 0.72, 0.5 - 0.55, 0.36, 0.1, Math.PI / 2);
  paneB(b, M.warm, ox, 2.31, 0.72, 0.5 + 0.55, 0.36, 0.1, Math.PI / 2);
};

// ---------------- F. pool terrace (x = 900) ----------------
const buildPool = (b: Batch, ox: number, M: Mats) => {
  // deck in four slabs around a 6 x 12 m pool opening
  boxB(b, M.stone, ox, -9.5, 0, 0, 13, 0.4, 32);
  boxB(b, M.stone, ox, 9.5, 0, 0, 13, 0.4, 32);
  boxB(b, M.stone, ox, 0, 0, 11, 6, 0.4, 10);
  boxB(b, M.stone, ox, 0, 0, -11, 6, 0.4, 10);
  // basin walls + water 0.15 below the deck
  boxB(b, M.night, ox, -2.98, 0, 0, 0.08, 0.4, 12);
  boxB(b, M.night, ox, 2.98, 0, 0, 0.08, 0.4, 12);
  boxB(b, M.night, ox, 0, 0, -5.98, 6, 0.4, 0.08);
  boxB(b, M.night, ox, 0, 0, 5.98, 6, 0.4, 0.08);
  b.add(quadUp(ox - 2.94, ox + 2.94, -5.94, 5.94, 0.25), M.water);
  // coping
  boxB(b, M.stone, ox, -3.13, 0.4, 0, 0.34, 0.08, 12.7);
  boxB(b, M.stone, ox, 3.13, 0.4, 0, 0.34, 0.08, 12.7);
  boxB(b, M.stone, ox, 0, 0.4, -6.13, 6.6, 0.08, 0.34);
  boxB(b, M.stone, ox, 0, 0.4, 6.13, 6.6, 0.08, 0.34);

  // lounger to the right of the pool: frame, cushion, angled backrest, accent towel
  boxB(b, M.ink, ox, 7.5, 0.4, 0.3, 0.95, 0.12, 2.6);
  boxB(b, M.light, ox, 7.5, 0.52, 0.55, 0.9, 0.14, 1.6);
  boxR(b, M.light, ox, 7.5, 0.95, -0.75, 0.9, 0.14, 1.2, 0.75);
  boxB(b, M.accent, ox, 7.5, 0.66, 0.85, 0.55, 0.03, 0.7);

  // far terrace edge: a low parapet, a clipped hedge on top of it and a skyline behind, so the sunset sky
  // has a horizon instead of running straight into the water
  boxB(b, M.stone, ox, 0, 0.4, -15.6, 30, 0.95, 0.35);
  boxB(b, M.hedge, ox, 0, 1.35, -15.7, 30, 1.25, 0.55);
  const skyline: [number, number, number, number][] = [
    [-22, 6, 7, 4], [-15, 5, 11, 4], [-9, 7, 6, 5], [-2, 6, 14, 4], [5, 8, 9, 5],
    [12, 5, 12, 4], [18, 6, 7, 4], [24, 5, 10, 4],
  ];
  for (const [x, w, h, d] of skyline) boxB(b, M.night, ox, x, 0, -26, w, h, d);

  // drone hovering over the left deck: body, crossed arms, 4 rotor discs, gimbal, towel
  boxB(b, M.ink, ox, -5.0, 3.2, 8.0, 0.55, 0.2, 0.55);
  boxB(b, M.ink, ox, -5.0, 3.26, 8.0, 2.2, 0.05, 0.06, Math.PI / 4);
  boxB(b, M.ink, ox, -5.0, 3.26, 8.0, 2.2, 0.05, 0.06, -Math.PI / 4);
  for (const dx of [-0.78, 0.78]) for (const dz of [-0.78, 0.78]) {
    cylB(b, M.ink, ox, -5.0 + dx, 3.32, 8.0 + dz, 0.42, 0.02, 14);
  }
  cylB(b, M.ink, ox, -5.0, 3.05, 8.0, 0.1, 0.16, 8);
  cylB(b, M.ink, ox, -5.0, 3.12, 8.0, 0.03, 0.3, 6);
  boxB(b, M.accent, ox, -5.0, 2.55, 8.0, 0.45, 0.6, 0.05);
  boxB(b, M.light, ox, -5.0, 2.55, 8.03, 0.45, 0.08, 0.02);
};

// ---------------- world ----------------
export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight;
  /** haze: near/far come from the light preset (day has no fog, golden has a warm 50-380 m falloff) */
  private fog = new THREE.Fog("#D9D3C3", 60, 160);
  /** the sky behind the sets; untone() pre-inverts the Neutral tone map so the preset lands on screen as written */
  private sky = new THREE.Color();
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

    // ONE merged batch: every material becomes one mesh (name = material key), so the world is 10 objects.
    const b = new Batch();
    const M = palette();
    buildBedroom(b, SETS.bedroom.x, M);
    buildHelipad(b, SETS.helipad.x, M);
    buildJet(b, SETS.jet.x, M);
    buildOffice(b, SETS.office.x, M);
    buildCar(b, SETS.car.x, M);
    buildPool(b, SETS.pool.x, M);
    b.build(R, true);

    // practicals / sky backplates are self-lit: no ink outline, no shadow, no shadow receive. The shell (walls +
    // ceilings) receives shadows but does not cast them, so a camera-side key can light an interior.
    for (const o of R.children) {
      const m = o as THREE.Mesh;
      if (!m.isMesh) continue;
      if (m.name === "shellLight" || m.name === "shellStone") {
        m.castShadow = false;
        m.receiveShadow = true;
      }
      if (m.name.startsWith("practical") || m.name.startsWith("sky")) {
        m.layers.set(NOINK);
        m.castShadow = false;
        m.receiveShadow = false;
      }
    }
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, _st: WorldState = bridgeState(id, t);
    this.t = t;
    const L = LIGHTS[lightAt(f)];
    // ---- camera: story.ts owns the framing; the scene only sizes the frustum (far covers one set + its sky) ----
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
    // ---- air: the preset's sky and haze. blackout -> dark sky, the self-lit practicals keep the interiors warm ----
    this.fog.color.set(L.fog); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = untone(L.top, this.sky);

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
