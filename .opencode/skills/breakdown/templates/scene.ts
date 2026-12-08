// The breakdown scene: a layered object that comes apart along Y, every part
// labelled with a leader line. Ported from the external breakdown skill this
// pack is modelled on (same geometry, materials, lights and timing) and made
// repo-native:
//
//   * deterministic — `render(t)` is a pure function of t, no clock, no random;
//   * object presets — phone / tablet / watch share one builder, the spec picks;
//   * labels are painted on a 2D overlay canvas, so the frame never depends on
//     DOM layout and a still is exactly what a frame of the video is.
//
// The Stage owns the canvases and the frame; this module owns every pixel.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type BreakdownSpec = {
  title: string;
  subtitle: string;
  labels: [string, string][]; // exactly 6, top layer first; ["", ""] hides one
  time?: string;
  date?: string;
  accent: string;
  object?: "phone" | "tablet" | "watch";
  duration?: number;
  hold?: number;
};

type Preset = { w: number; l: number; r: number; k: number; cameras: boolean; crown: boolean; console?: boolean; distK?: number; elev?: number };

const PRESETS: Record<string, Preset> = {
  phone: { w: 3.6, l: 7.5, r: 0.62, k: 1, cameras: true, crown: false },
  tablet: { w: 5.0, l: 7.0, r: 0.45, k: 0.94, cameras: false, crown: false },
  watch: { w: 3.2, l: 3.8, r: 0.9, k: 0.55, cameras: false, crown: false },
  console: { w: 4.0, l: 4.0, r: 0.26, k: 1.0, cameras: false, crown: false, console: true, distK: 1.42, elev: 47 },
};

const W = 1080, H = 1920;
const DURATION = 4.2;
const T_EX = 0.45, T_EXD = 1.25, T_LB = 1.05;
const LX = 690;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const inOut3 = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export type LabelRow = { name: string; note: string; part: number };

export type BreakdownScene = {
  render: (t: number) => void;
  overlay: (t: number) => void;
  duration: number;
  rows: LabelRow[];
};

/** Build the world on `canvas`; the caller loads the fonts before creating it. */
export function createScene(canvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement, spec: BreakdownSpec): BreakdownScene {
  const P = PRESETS[spec.object ?? "phone"] ?? PRESETS.phone;
  const PW = P.w, PL = P.l, PR = P.r, K = P.k;
  const duration = spec.duration ?? DURATION;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.75;

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-6, 12, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffd9c2, 1.2);
  rim.position.set(8, 4, -6);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1b1e, 0.45));

  const DIST = 46 * (PL / 7.5) * (P.distK ?? 1);
  const camera = new THREE.PerspectiveCamera(26, W / H, 0.5, 200);
  camera.setViewOffset(W, H, 150, 0, W, H);

  // ---------------------------------------------------------------- geometry
  function rrShape(w: number, l: number, r: number, hole?: THREE.Path) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -l / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    s.lineTo(x + w, y + l - r); s.absarc(x + w - r, y + l - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + l); s.absarc(x + r, y + l - r, r, Math.PI / 2, Math.PI);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    if (hole) s.holes.push(hole);
    return s;
  }
  function rrPath(w: number, l: number, r: number) {
    const p = new THREE.Path();
    const x = -w / 2, y = -l / 2;
    p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
    p.lineTo(x + w, y + l - r); p.absarc(x + w - r, y + l - r, r, 0, Math.PI / 2);
    p.lineTo(x + r, y + l); p.absarc(x + r, y + l - r, r, Math.PI / 2, Math.PI);
    p.lineTo(x, y + r); p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    return p;
  }
  function slab(w: number, l: number, r: number, t: number, mat: THREE.Material, bevel = 0.025, hole?: THREE.Path) {
    const g = new THREE.ExtrudeGeometry(rrShape(w, l, r, hole), {
      depth: t, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel * 0.8, bevelSegments: 4, curveSegments: 24,
    });
    g.rotateX(-Math.PI / 2);
    return new THREE.Mesh(g, mat);
  }
  function faceUV(mesh: THREE.Mesh, w: number, l: number) {
    const g = mesh.geometry as THREE.BufferGeometry;
    const p = g.attributes.position;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / w + 0.5; uv[i * 2 + 1] = -p.getZ(i) / l + 0.5; }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  const tex = (cw: number, ch: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    draw(c.getContext("2d")!, cw, ch);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  // ---------------------------------------------------------------- parts
  const parts: THREE.Group[] = [];
  const part = (y1: number) => { const g = new THREE.Group(); g.userData.y1 = y1; scene.add(g); parts.push(g); return g; };
  /** an invisible marker on a part: the leader dots ARE these objects, so a dot
   *  cannot drift from the geometry it labels. Pushed in label order. */
  const anchorObjs: THREE.Object3D[] = [];
  const mark = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    anchorObjs.push(o);
    return o;
  };

  const metal = new THREE.MeshStandardMaterial({ color: 0xa9adb3, metalness: 1, roughness: 0.3 });
  const shieldMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 1, roughness: 0.32 });
  const chipMat = new THREE.MeshStandardMaterial({ color: 0x16181b, metalness: 0.4, roughness: 0.35 });

  // ---------------------------------------------------------------- console
  // A tower sliced horizontally: bottom chassis, board + heatsink + fan + PSU,
  // mid frame, fan shroud and the top shell with its vent ring.
  const buildConsole = () => {
    const black = new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.55, metalness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.6, metalness: 0.2 });
    const accentM = new THREE.MeshStandardMaterial({ color: spec.accent, emissive: spec.accent, emissiveIntensity: 0.35, roughness: 0.5 });
    const addBox = (g: THREE.Group, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w * K, h * K, d * K), m);
      b.position.set(x * K, y * K, z * K);
      g.add(b);
      return b;
    };

    let shellMesh: THREE.Mesh | null = null;
    let fanGroup: THREE.Group | null = null;
    let hsMesh: THREE.Mesh | null = null;
    let apuMesh: THREE.Mesh | null = null;
    let psuMesh: THREE.Mesh | null = null;

    // 0 · bottom chassis with four feet
    const base = part(0);
    {
      base.add(slab(PW, PL, PR, 0.32 * K, black, 0.03));
      for (const [x, z] of [[-1.45, -1.45], [1.45, -1.45], [-1.45, 1.45], [1.45, 1.45]]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * K, 0.22 * K, 0.08 * K, 20), dark);
        foot.position.set(x * K, -0.04 * K, z * K);
        base.add(foot);
      }
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.2 * K, 0.02 * K, 0.4 * K), accentM);
      plate.position.set(0, 0.33 * K, 1.45 * K);
      base.add(plate);
    }

    // 1 · internals: board + APU + RAM, heatsink fins, axial fan, PSU
    const inner = part(1.6 * K);
    {
      const pcbT = tex(560, 500, (x, w, h) => {
        x.fillStyle = "#14301f"; x.fillRect(0, 0, w, h);
        x.strokeStyle = "rgba(214,174,92,.5)"; x.lineWidth = 2;
        for (let i = 0; i < 22; i++) {
          const y = 18 + i * 21;
          x.beginPath(); x.moveTo(12, y); x.lineTo(140 + ((i * 47) % 220), y); x.lineTo(170 + ((i * 47) % 220), y + 12); x.lineTo(w - 12, y + 12); x.stroke();
        }
        x.fillStyle = "rgba(214,174,92,.75)";
        for (let i = 0; i < 30; i++) x.fillRect(24 + ((i * 61) % 500), 24 + ((i * 89) % 440), 7, 7);
      });
      const board = slab(3.5 * K, 3.1 * K, 0.22 * K, 0.06 * K, new THREE.MeshStandardMaterial({ color: 0xffffff, map: pcbT, roughness: 0.6, metalness: 0.3 }), 0.015 * K);
      faceUV(board, 3.5 * K, 3.1 * K);
      board.position.set(0, 0, -0.15 * K);
      inner.add(board);
      // APU + RAM
      const apu = addBox(inner, 1.05, 0.07, 1.05, shieldMat, 1.05, 0.07, -0.95);
      apuMesh = apu;
      addBox(inner, 0.6, 0.05, 0.6, chipMat, 1.05, 0.12, -0.95);
      for (let i = 0; i < 4; i++) {
        addBox(inner, 0.38, 0.05, 0.9, chipMat, 1.45, 0.06, -0.1 + i * 0.5);
        addBox(inner, 0.38, 0.05, 0.9, chipMat, 1.45, 0.06, 1.6);
      }
      // heatsink: base + fins
      const hs = slab(2.2 * K, 1.9 * K, 0.12 * K, 0.06 * K, shieldMat, 0.01 * K);
      hs.position.set(-1.0 * K, 0.07 * K, -0.55 * K);
      inner.add(hs);
      hsMesh = hs;
      for (let i = 0; i < 12; i++) addBox(inner, 0.045, 0.34, 1.7, shieldMat, -1.95 + i * 0.16, 0.26, -0.55);
      // axial fan, sitting above the heatsink like the tower does
      const fan = new THREE.Group();
      fan.position.set(0 * K, 0.62 * K, 0 * K);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x565c66, roughness: 0.55, metalness: 0.25 });
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * K, 0.26 * K, 0.2 * K, 24), bladeMat);
      fan.add(hub);
      for (let i = 0; i < 9; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.95 * K, 0.02 * K, 0.26 * K), bladeMat);
        blade.rotation.y = (i / 9) * Math.PI * 2;
        blade.position.set(Math.cos((i / 9) * Math.PI * 2) * 0.5 * K, 0, Math.sin((i / 9) * Math.PI * 2) * 0.5 * K);
        fan.add(blade);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52 * K, 0.028 * K, 10, 64), dark);
      ring.rotation.x = Math.PI / 2;
      fan.add(ring);
      inner.add(fan);
      fanGroup = fan;
      // PSU
      const psu = addBox(inner, 1.5, 0.42, 0.9, dark, -0.6, 0.23, 1.25);
      psuMesh = psu;
    }

    // 2 · mid frame (a band with an opening)
    const frame = part(3.05 * K);
    frame.add(slab(PW + 0.04, PL + 0.04, PR + 0.02, 0.44 * K, black, 0.03, rrPath(PW - 0.4, PL - 0.4, Math.max(0.05, PR - 0.1))));

    // 3 · fan shroud with the opening above the fan
    const shroud = part(4.4 * K);
    shroud.add(slab(PW - 0.12, PL - 0.12, PR - 0.06, 0.05 * K, dark, 0.01, rrPath(2.0 * K, 2.0 * K, 0.22 * K)));

    // 4 · top shell with the circular vent
    const top = part(5.65 * K);
    const ventT = tex(512, 512, (c, w, h) => {
      c.fillStyle = "#1c1e21"; c.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      for (let ring = 0; ring < 5; ring++) {
        const rr = 40 + ring * 42, n = 8 + ring * 6;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          c.beginPath(); c.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 5.5, 0, Math.PI * 2);
          c.fillStyle = "rgba(8,9,10,.95)"; c.fill();
        }
      }
      c.beginPath(); c.arc(cx, cy, 118, 0, Math.PI * 2); c.strokeStyle = "rgba(120,126,132,.5)"; c.lineWidth = 3; c.stroke();
      c.beginPath(); c.arc(cx, cy, 14, 0, Math.PI * 2); c.fillStyle = "rgba(120,126,132,.6)"; c.fill();
    });
    const shell = slab(PW, PL, PR, 0.16 * K, new THREE.MeshStandardMaterial({ color: 0xffffff, map: ventT, roughness: 0.62, metalness: 0.2 }), 0.02);
    faceUV(shell, PW, PL);
    top.add(shell);
    shellMesh = shell;

    // dots, in label order, on the meshes themselves
    mark(shellMesh!, 0.06 * PW, 0.14 * K, 0.12 * PL);
    mark(fanGroup!, 0, 0.09 * K, 0);
    mark(hsMesh!, -0.55 * K, 0.09 * K, 0.45 * K);
    mark(apuMesh!, 0, 0.06 * K, 0);
    mark(psuMesh!, 0, 0.24 * K, 0);
    mark(base, 0.45 * PW, 0.33 * K, 0.1 * PL);
  };

  if (P.console) {
    buildConsole();
  } else {
  // 0 · back glass (+ magnet ring)
  const back = part(0);
  {
    const m = new THREE.MeshPhysicalMaterial({ color: 0x3b4250, roughness: 0.42, metalness: 0.15, clearcoat: 0.6, clearcoatRoughness: 0.5 });
    back.add(slab(PW, PL, PR, 0.07, m));
    const ringM = new THREE.MeshStandardMaterial({ color: 0xc4c8ce, metalness: 1, roughness: 0.35 });
    const mag = new THREE.Mesh(new THREE.TorusGeometry(1.05 * K, 0.07 * K, 16, 96), ringM);
    mag.rotation.x = Math.PI / 2; mag.scale.z = 0.5;
    mag.position.set(0, 0.11 * K, 0.35 * K);
    back.add(mag);
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.78 * K, 0.78 * K, 0.05 * K, 64), new THREE.MeshStandardMaterial({ color: 0xb87f4e, metalness: 0.9, roughness: 0.4 }));
    coil.position.set(0, 0.1 * K, 0.35 * K);
    back.add(coil);
    const coilC = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * K, 0.3 * K, 0.06 * K, 48), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.6 }));
    coilC.position.set(0, 0.105 * K, 0.35 * K);
    back.add(coilC);
  }

  // 1 · internals (battery, board, chips, cameras)
  const inner = part(1.6 * K);
  {
    const batT = tex(520, 760, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#2a2d33"); g.addColorStop(1, "#1b1d21");
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      x.strokeStyle = "rgba(255,255,255,.08)"; x.lineWidth = 3; x.strokeRect(24, 24, w - 48, h - 48);
      x.fillStyle = "#d9d6d0"; x.font = "600 46px Inter"; x.fillText("Li-ion", 60, 120);
      x.fillStyle = "#9ba0a8"; x.font = "500 30px 'JetBrains Mono'"; x.fillText("3,582 mAh", 60, 172); x.fillText("13.9 Wh  3.88 V", 60, 214);
      x.fillStyle = spec.accent; x.fillRect(60, h - 110, 70, 8);
    });
    const bat = slab(2.7 * K, 3.95 * K, 0.28 * K, 0.16 * K, new THREE.MeshStandardMaterial({ color: 0xffffff, map: batT, roughness: 0.55, metalness: 0.2 }), 0.02 * K);
    faceUV(bat, 2.7 * K, 3.95 * K);
    bat.position.set(0.18 * K, 0, 1.25 * K);
    inner.add(bat);

    const pcbT = tex(600, 480, (x, w, h) => {
      x.fillStyle = "#0f2a22"; x.fillRect(0, 0, w, h);
      x.strokeStyle = "rgba(214,174,92,.55)"; x.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        const y = 20 + i * 17;
        x.beginPath(); x.moveTo(10, y); x.lineTo(150 + ((i * 37) % 200), y); x.lineTo(180 + ((i * 37) % 200), y + 14); x.lineTo(w - 20, y + 14); x.stroke();
      }
      x.fillStyle = "rgba(214,174,92,.8)";
      for (let i = 0; i < 40; i++) x.fillRect(30 + ((i * 53) % 540), 30 + ((i * 97) % 420), 8, 8);
    });
    const pcb = slab(3.05 * K, 2.55 * K, 0.3 * K, 0.06 * K, new THREE.MeshStandardMaterial({ color: 0xffffff, map: pcbT, roughness: 0.6, metalness: 0.3 }), 0.015 * K);
    faceUV(pcb, 3.05 * K, 2.55 * K);
    pcb.position.set(0.05 * K, 0, -2.25 * K);
    inner.add(pcb);

    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w * K, h * K, d * K), m);
      b.position.set(x * K, y * K, z * K);
      inner.add(b);
    };
    box(1.05, 0.08, 0.95, shieldMat, 0.55, 0.11, -2.35);
    box(0.62, 0.05, 0.62, chipMat, 0.55, 0.165, -2.35);
    box(0.55, 0.07, 0.4, shieldMat, -0.6, 0.1, -1.55);
    box(0.38, 0.06, 0.5, chipMat, 0, 0.1, -3.0);
    box(0.7, 0.06, 0.3, shieldMat, 0.6, 0.1, -1.35);
    if (P.cameras) {
      const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x05070a, roughness: 0.05, clearcoat: 1 });
      for (const [x, z] of [[-1.0, -2.25], [-1.0, -1.95], [-1.3, -1.95]]) {
        const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * K, 0.25 * K, 0.18 * K, 40), new THREE.MeshStandardMaterial({ color: 0x6d7178, metalness: 0.9, roughness: 0.3 }));
        cam.position.set((x - 0.1) * K, 0.13 * K, (z - 0.6) * K);
        inner.add(cam);
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * K, 0.17 * K, 0.02 * K, 40), lensMat);
        lens.position.set((x - 0.1) * K, 0.225 * K, (z - 0.6) * K);
        inner.add(lens);
      }
    }
    if (P.crown) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * K, 0.24 * K, 0.18 * K, 32), metal);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(PW / 2 + 0.1 * K, 0.2 * K, 0);
      inner.add(wheel);
    }
  }

  // 2 · frame
  const frame = part(3.05 * K);
  {
    frame.add(slab(PW + 0.06, PL + 0.06, PR + 0.03, 0.4 * K, metal, 0.04 * K, rrPath(PW - 0.22, PL - 0.22, Math.max(0.05, PR - 0.1))));
    if (!P.crown) {
      for (const [z, len] of [[-1.9, 0.45], [-1.25, 0.7], [-0.45, 0.7]] as const) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.08 * K, 0.12 * K, len * K), metal);
        b.position.set(-PW / 2 - 0.07 * K, 0.18 * K, z * K);
        frame.add(b);
      }
    }
  }

  // 3 · display
  const disp = part(4.4 * K);
  {
    const scrT = tex(720, 1500, (x, w, h) => {
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0d1230"); g.addColorStop(0.55, "#3a2470"); g.addColorStop(1, "#ef7d4f");
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      const r = x.createRadialGradient(w * 0.7, h * 0.78, 10, w * 0.7, h * 0.78, w * 0.9);
      r.addColorStop(0, "rgba(255,190,140,.55)"); r.addColorStop(1, "rgba(255,190,140,0)");
      x.fillStyle = r; x.fillRect(0, 0, w, h);
      x.fillStyle = "#fff"; x.textAlign = "center";
      x.font = "500 40px Inter"; x.globalAlpha = 0.85;
      x.fillText(spec.date ?? "", w / 2, 250);
      x.globalAlpha = 1;
      x.font = "700 230px Inter";
      x.fillText(spec.time ?? "", w / 2, 470);
      x.fillStyle = "#000"; x.beginPath(); x.roundRect(w / 2 - 110, 40, 220, 64, 32); x.fill();
    });
    disp.add(slab(PW - 0.12, PL - 0.12, PR - 0.06, 0.05, new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.25, metalness: 0.2 }), 0.01));
    const scr = slab(PW - 0.3, PL - 0.3, Math.max(0.04, PR - 0.15), 0.01, new THREE.MeshStandardMaterial({
      color: 0xffffff, map: scrT, emissive: 0xffffff, emissiveMap: scrT, emissiveIntensity: 0.9, roughness: 0.3,
    }), 0);
    faceUV(scr, PW - 0.3, PL - 0.3);
    scr.position.y = 0.055 * K;
    disp.add(scr);
  }

  // 4 · cover glass
  const glass = part(5.65 * K);
  {
    const gm = new THREE.MeshPhysicalMaterial({ color: 0xdfe9f5, transparent: true, opacity: 0.15, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, depthWrite: false });
    const pane = slab(PW - 0.04, PL - 0.04, PR - 0.02, 0.05, gm, 0.03);
    glass.add(pane);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(pane.geometry, 30), new THREE.LineBasicMaterial({ color: 0xcfd6de, transparent: true, opacity: 0.55 }));
    glass.add(edge);
  }

    mark(glass, 0.42 * PW, 0.05 * K, -0.16 * PL);
    mark(disp, 0.42 * PW, 0.06 * K, -0.09 * PL);
    mark(frame, 0.5 * PW, 0.3 * K, -0.01 * PL);
    mark(inner, 1.35 * K, 0.1 * K, -2.9 * K);
    mark(inner, 1.5 * K, 0.18 * K, 0.4 * K);
    mark(back, 0.42 * PW, 0.08 * K, 0.12 * PL);
  }

  const Y0 = (P.console ? [0, 0.34, 0.72, 1.16, 1.24] : [0, 0.07, 0, 0.38, 0.44]).map((v) => v * K);
  const ORDER = [4, 3, 2, 1, 0];
  const phone = new THREE.Group();
  parts.forEach((p) => { scene.remove(p); phone.add(p); });
  scene.add(phone);

  // ---------------------------------------------------------------- labels
  const rows: LabelRow[] = spec.labels
    .map((lb) => ({ name: lb[0], note: lb[1] ?? "", part: 0 }))
    .filter((r) => r.name);

  const v = new THREE.Vector3();
  const proj = (i: number): [number, number] => {
    anchorObjs[i].getWorldPosition(v);
    v.project(camera);
    return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
  };

  // label column: projected at the exploded pose, then de-overlapped top to bottom
  const RANK: number[] = [];
  const LY: number[] = (() => {
    const pose = () => { phone.updateMatrixWorld(true); camera.updateMatrixWorld(); };
    // freeze the scene at t = 3.4 to measure
    const saved = parts.map((p) => p.position.y);
    parts.forEach((p, i) => { p.position.y = (p.userData.y1 as number); });
    phone.rotation.y = THREE.MathUtils.degToRad(-23);
    phone.rotation.x = 0;
    phone.position.y = 0;
    const dist = DIST * 1.2, el = THREE.MathUtils.degToRad(26);
    camera.position.set(dist * Math.cos(el) * 0.22, 1.2 + dist * Math.sin(el), dist * Math.cos(el));
    camera.lookAt(0, 1.2, 0);
    pose();
    const ys = rows.map((_, i) => proj(i)[1]);
    parts.forEach((p, i) => { p.position.y = saved[i]; });
    const order = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
    const GAP = 150;
    let prev = -1e9;
    const out: number[] = [];
    order.forEach(([, i], k) => { RANK[i] = k; });
    order.forEach(([y, i]) => { const yy = Math.max(y, prev + GAP); out[i] = yy; prev = yy; });
    const over = Math.max(0, prev - 1440);
    return out.map((y) => Math.max(400, y - over));
  })();

  // ---------------------------------------------------------------- animation
  function render(t: number) {
    parts.forEach((p, i) => {
      const k = ORDER.indexOf(i);
      const e = inOut3(clamp((t - T_EX - k * 0.07) / T_EXD, 0, 1));
      p.position.y = (Y0[i] as number) + ((p.userData.y1 as number) - (Y0[i] as number)) * e;
    });
    phone.rotation.y = THREE.MathUtils.degToRad(-33 + 10 * smooth(0, duration, t));
    phone.rotation.x = THREE.MathUtils.degToRad(2 * Math.sin(t * 1.3));
    phone.position.y = 0.05 * Math.sin(t * 1.7);

    const ex = smooth(T_EX, T_EX + T_EXD + 0.3, t);
    const look = new THREE.Vector3(0, 0.4 + 2.5 * ex * (PL / 7.5), 0);
    const dist = DIST + 9 * ex, el = THREE.MathUtils.degToRad((P.elev ?? 34) - 8 * ex);
    camera.position.set(look.x + dist * Math.cos(el) * 0.22, look.y + dist * Math.sin(el), look.z + dist * Math.cos(el));
    camera.lookAt(look.x, look.y, look.z);
    camera.updateMatrixWorld();
    phone.updateMatrixWorld(true);
    renderer.render(scene, camera);
  }

  // ---------------------------------------------------------------- overlay
  const octx = overlayCanvas.getContext("2d")!;
  function overlay(t: number) {
    const c = octx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);

    // header, mono, tracked
    c.font = "500 26px 'JetBrains Mono'";
    c.textBaseline = "alphabetic";
    c.textAlign = "left";
    const title = spec.title.toUpperCase();
    const sub = ` / ${spec.subtitle.toUpperCase()}`;
    c.fillStyle = "#e9e6e1";
    c.fillText(title, 110, 290);
    const tw = c.measureText(title).width;
    c.fillStyle = "#7d828a";
    c.fillText(sub, 110 + tw, 290);

    rows.forEach((r, i) => {
      const a = smooth(T_LB + i * 0.13, T_LB + i * 0.13 + 0.3, t);
      if (a <= 0) return;
      const [ax, ay] = proj(i);
      const ex = LX, ey = LY[i] as number;
      const mx = Math.max(ax + 40, ex - 90);
      const seg0 = Math.hypot(mx - ax, ey - ay);
      const seg1 = ex - mx;
      let rem = a * (seg0 + seg1);
      c.beginPath();
      c.moveTo(ax, ay);
      if (rem <= seg0) {
        const k = seg0 > 0 ? rem / seg0 : 0;
        c.lineTo(ax + (mx - ax) * k, ay + (ey - ay) * k);
      } else {
        c.lineTo(mx, ey);
        rem -= seg0;
        c.lineTo(mx + rem, ey);
      }
      c.strokeStyle = "#c9ccd1"; c.lineWidth = 2; c.globalAlpha = 0.85; c.stroke();
      c.globalAlpha = 1;
      c.beginPath(); c.arc(ax, ay, 6, 0, Math.PI * 2); c.fillStyle = spec.accent; c.fill();

      const la = smooth(T_LB + i * 0.13 + 0.18, T_LB + i * 0.13 + 0.45, t);
      if (la > 0) {
        c.globalAlpha = la;
        const x = LX + 22 + 18 * (1 - la), y = ey - 34;
        c.font = "500 24px 'JetBrains Mono'"; c.fillStyle = spec.accent;
        c.fillText(String((RANK[i] ?? i) + 1).padStart(2, "0"), x, y);
        c.font = "600 31px Inter"; c.fillStyle = "#f3f1ed";
        c.fillText(r.name, x, y + 40);
        c.font = "500 20px 'JetBrains Mono'"; c.fillStyle = "#8b9098";
        c.fillText(r.note, x, y + 72);
        c.globalAlpha = 1;
      }
    });
  }

  return { render, overlay, duration, rows };
}
