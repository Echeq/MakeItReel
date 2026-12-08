// pez-espada · thirteen shots, one per spoken line.
//
// An explainer in the shot language of the pack: each line owns a set drawn in
// code (dawn sea, underwater, deep water, surface, dock, night sea, market,
// kitchen), a camera and an action. The fish is the star; the rig appears only
// where the line needs a person (scale, the slab, the griddle).
//
// Timing comes from the manifest; `lt` is seconds inside the shot, so the action
// starts on frame 1. Faces stay above y 1250, captions own y 1250-1420.
// @ts-nocheck
import {
  W, H, INK, PAL, clamp, lerp, inv, ease, easeOut, easeIn, backOut, kf, rng, shake,
  path, rrect, fillStroke, circle, ellipse, line, shadeShape, drawCloud, puff, burst, star5,
  sweat, text, drawStick, applyCam,
} from "../../../.opencode/skills/stickman-2d/templates/shotkit/kit.js";

// ---------------- palette ----------------
const SEA_TOP = "#7fd0e8", SEA_BOT = "#0d5f86";
const DEEP_TOP = "#0b2236", DEEP_BOT = "#050d16";
const SKY_DAWN = ["#ffd9a0", "#ffb27a"];
const SKY_DAY = ["#6cc4ef", "#cdeefb"];
const SKY_DUSK = ["#8a6a9e", "#f0a06a"];
const STEEL = "#2f4356", BELLY = "#dfe7ea", FIN = "#243748";
const SILVER = "#9fb8c4", WARM = "#ffd76a";
const NARRATOR = { cols: PAL.red, hat: "bandana", hatCol: "#d8312b", dotCol: "#fff" };

const handheld = (t, a = 3) => shake(t * 0.35, a, 1, 2);

// ---------------- the fish ----------------
/** a swordfish. (x,y) is the body centre, `len` the total length incl. the bill, `flip` faces it left. */
function swordfish(ctx, o) {
  const L = o.len, L2 = L * (o.flip === -1 ? -1 : 1);
  const bodyR = 0.30 * L, bodyH = 0.115 * L, belly = o.belly || BELLY, back = o.back || STEEL;
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.ang || 0);
  // tail: two curved lobes
  path(ctx, [[-0.30 * L2, -0.02 * L], [-0.44 * L2, -0.13 * L], [-0.40 * L2, 0], [-0.44 * L2, 0.13 * L], [-0.30 * L2, 0.02 * L]]);
  fillStroke(ctx, FIN, L * 0.012);
  // dorsal fin (sickle)
  path(ctx, [[-0.06 * L2, -0.10 * L], [0.02 * L2, -0.22 * L], [0.10 * L2, -0.10 * L]]);
  fillStroke(ctx, FIN, L * 0.01);
  // anal fin
  path(ctx, [[-0.14 * L2, 0.09 * L], [-0.06 * L2, 0.19 * L], [0.0 * L2, 0.09 * L]]);
  fillStroke(ctx, FIN, L * 0.01);
  // body
  ellipse(ctx, 0, 0, bodyR, bodyH); fillStroke(ctx, back, L * 0.012);
  // belly
  ctx.save(); ellipse(ctx, 0, 0, bodyR, bodyH); ctx.clip();
  ctx.fillStyle = belly; ctx.fillRect(-bodyR, bodyH * 0.22, bodyR * 2, bodyH);
  ctx.restore();
  ellipse(ctx, 0, 0, bodyR, bodyH); ctx.lineWidth = L * 0.012; ctx.strokeStyle = INK; ctx.stroke();
  // gill line
  ctx.beginPath(); ctx.moveTo(0.12 * L2, -bodyH * 0.85); ctx.quadraticCurveTo(0.06 * L2, 0, 0.12 * L2, bodyH * 0.85);
  ctx.lineWidth = L * 0.008; ctx.strokeStyle = INK; ctx.stroke();
  // pectoral fin
  path(ctx, [[0.10 * L2, 0.02 * L], [0.02 * L2, 0.10 * L], [0.14 * L2, 0.06 * L]]);
  fillStroke(ctx, FIN, L * 0.008);
  // the rostrum: a long flat bill, no edge (or the clean cut face where it was)
  if (o.noBill) {
    ellipse(ctx, 0.29 * L2, 0, 0.022 * L, 0.052 * L); fillStroke(ctx, "#e9dfd2", L * 0.008);
    ellipse(ctx, 0.29 * L2, 0, 0.011 * L, 0.026 * L); fillStroke(ctx, "#d9a8a8", L * 0.005);
  } else {
    path(ctx, [[0.28 * L2, -0.045 * L], [0.60 * L2, -0.012 * L], [0.60 * L2, 0.012 * L], [0.28 * L2, 0.045 * L]]);
    fillStroke(ctx, o.bill || "#4a5f72", L * 0.011);
  }
  // eye
  const ex = 0.19 * L2, ey = -0.028 * L, er = 0.036 * L;
  circle(ctx, ex, ey, er); fillStroke(ctx, o.eyeCol || "#f6f2ea", L * 0.008);
  circle(ctx, ex + 0.004 * L2, ey, er * 0.45); ctx.fillStyle = INK; ctx.fill();
  if (o.glow) {
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, o.glow);
    g.addColorStop(0, "rgba(255,190,90,.55)"); g.addColorStop(0.5, "rgba(255,140,60,.22)"); g.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = g; circle(ctx, ex, ey, o.glow); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

/** a small fish for schools */
function smallFish(ctx, x, y, s, ang, col = SILVER, flip = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(flip, 1);
  path(ctx, [[-0.5 * s, 0], [-0.85 * s, -0.35 * s], [-0.72 * s, 0], [-0.85 * s, 0.35 * s]]); fillStroke(ctx, col, s * 0.12);
  ellipse(ctx, 0, 0, 0.5 * s, 0.22 * s); fillStroke(ctx, col, s * 0.12);
  circle(ctx, 0.3 * s, -0.04 * s, 0.05 * s); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
}

// ---------------- sets ----------------
function skySea(ctx, cam, o = {}) {
  applyCam(ctx, cam, 0.15);
  const top = o.top || SKY_DAWN[0], bot = o.bot || SKY_DAWN[1];
  const g = ctx.createLinearGradient(0, -400, 0, o.horizon || 980);
  g.addColorStop(0, top); g.addColorStop(1, bot);
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3000);
  if (o.sun !== false) {
    const sy = o.sunY ?? 520;
    ctx.save(); ctx.globalAlpha = o.sunA ?? 0.9;
    circle(ctx, 760, sy, 78); fillStroke(ctx, o.sunCol || "#ffe9a8", 0);
    ctx.globalAlpha = (o.sunA ?? 0.9) * 0.35;
    circle(ctx, 760, sy, 130); ctx.fillStyle = o.sunCol || "#ffe9a8"; ctx.fill();
    ctx.restore();
  }
  // sea
  const sea = ctx.createLinearGradient(0, o.horizon || 980, 0, 2100);
  sea.addColorStop(0, o.seaTop || SEA_TOP); sea.addColorStop(1, o.seaBot || SEA_BOT);
  ctx.fillStyle = sea; ctx.fillRect(-1600, o.horizon || 980, 4400, 2200);
  ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.fillRect(-1600, (o.horizon || 980) - 3, 4400, 5);
  // wave lines, drifting
  const R = rng(o.seed || 5);
  for (let i = 0; i < 12; i++) {
    const y = (o.horizon || 980) + 40 + i * 74, w = 120 + R() * 190;
    const x = ((R() * 1200 + (o.t || 0) * (14 + i * 3)) % 1400) - 160;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.3, y - 8, x + w * 0.55, y);
    ctx.quadraticCurveTo(x + w * 0.8, y + 8, x + w, y);
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineCap = "round"; ctx.stroke();
  }
}
function shafts(ctx, t, o = {}) {
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const x = 160 + i * 300 + Math.sin(t * 0.6 + i) * 26;
    const g = ctx.createLinearGradient(0, -200, 0, 1400);
    g.addColorStop(0, "rgba(200,240,255,.12)"); g.addColorStop(1, "rgba(150,220,255,0)");
    ctx.fillStyle = g;
    path(ctx, [[x, -200], [x + 70, -200], [x + 190, 1500], [x + 10, 1500]]); ctx.fill();
  }
  ctx.restore();
}
function bubbles(ctx, x, y, n, t, seed = 3, s = 1) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const p = ((t * 0.35 + R()) % 1);
    const bx = x + (R() - 0.5) * 120 * s + Math.sin(t * 1.4 + i) * 10;
    const by = y - p * 520 * s;
    circle(ctx, bx, by, (3 + R() * 6) * s); ctx.strokeStyle = "rgba(220,245,255,.7)"; ctx.lineWidth = 2.5 * s; ctx.stroke();
  }
}
function gull(ctx, x, y, s, t, flip = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip * s, s);
  const w = Math.sin(t * 3.2) * 0.35;
  ctx.beginPath(); ctx.moveTo(-1, 0.1); ctx.quadraticCurveTo(-0.5, -0.5 - w, 0, 0); ctx.quadraticCurveTo(0.5, -0.5 - w, 1, 0.1);
  ctx.lineWidth = 0.16; ctx.strokeStyle = INK; ctx.lineCap = "round"; ctx.stroke();
  ctx.restore();
}
function boat(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  // hull
  path(ctx, [[-1.1, -0.1], [1.1, -0.1], [0.8, 0.35], [-0.8, 0.35]]); fillStroke(ctx, "#2a3f8f", 0.035);
  ctx.fillStyle = "#1f2f6a"; ctx.fillRect(-1.05, -0.16, 2.1, 0.1);
  // cabin
  rrect(ctx, -0.35, -0.6, 0.7, 0.5, 0.06); fillStroke(ctx, "#e9e3d6", 0.03);
  rrect(ctx, -0.22, -0.52, 0.44, 0.2, 0.03); fillStroke(ctx, "#9fd8f4", 0.02);
  // mast + lamp
  line(ctx, 0.1, -0.6, 0.1, -1.25, 0.05);
  circle(ctx, 0.1, -1.3, 0.09); fillStroke(ctx, WARM, 0.02);
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(0.1, -1.3, 0, 0.1, -1.3, 1.6);
  g.addColorStop(0, "rgba(255,214,120,.5)"); g.addColorStop(1, "rgba(255,200,90,0)");
  ctx.fillStyle = g; circle(ctx, 0.1, -1.3, 1.6); ctx.fill(); ctx.restore();
  // longline going out
  ctx.beginPath(); ctx.moveTo(-1.0, -0.12);
  ctx.quadraticCurveTo(-2.4, 0.1, -3.6, 0.6);
  ctx.lineWidth = 0.02; ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const k = 0.2 + i * 0.16, px = lerp(-1.0, -3.6, k), py = lerp(-0.12, 0.6, k) - 0.1;
    line(ctx, px, py, px, py + 0.18, 0.018, "rgba(255,255,255,.55)");
    ctx.beginPath(); ctx.arc(px, py + 0.24, 0.035, 0.2, Math.PI - 0.2);
    ctx.lineWidth = 0.018; ctx.strokeStyle = "rgba(230,240,250,.75)"; ctx.stroke();
  }
  // reflection
  ctx.save(); ctx.globalAlpha = 0.25;
  ctx.beginPath(); ctx.ellipse(0.1, 0.42, 0.16, 0.5, 0, 0, Math.PI * 2); ctx.fillStyle = WARM; ctx.fill();
  ctx.restore();
  ctx.restore();
}
function tiles(ctx, cam, o = {}) {
  applyCam(ctx, cam, 0.3);
  const g = ctx.createLinearGradient(0, -300, 0, 1200);
  g.addColorStop(0, o.top || "#eef3f4"); g.addColorStop(1, o.bot || "#cfdadd");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3400);
  ctx.strokeStyle = o.line || "rgba(120,150,160,.28)"; ctx.lineWidth = 3;
  for (let x = -400; x < 1600; x += 150) line(ctx, x, -200, x, 1200, 3, o.line || "rgba(120,150,160,.28)");
  for (let y = -200; y < 1200; y += 150) line(ctx, -400, y, 1600, y, 3, o.line || "rgba(120,150,160,.28)");
}
function steel(ctx, x, y, w, h) {
  rrect(ctx, x, y, w, h, 12); fillStroke(ctx, "#c8d2d6", 7);
  rrect(ctx, x + 10, y + 10, w - 20, h - 20, 8); ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fill();
  line(ctx, x + 16, y + 16, x + w - 16, y + 16, 5, "rgba(255,255,255,.6)");
}
function steam(ctx, x, y, t, n = 4, s = 1) {
  for (let i = 0; i < n; i++) {
    const p = (t * 0.5 + i / n) % 1;
    puff(ctx, x + Math.sin(t * 1.6 + i) * 26 * s, y - p * 240 * s, (26 + 18 * s) * (0.6 + p), 0, "#f7fbfd", 7 + i, 0.5 * (1 - p));
  }
}

// ---------------- 0 · dawn sea ----------------
function s0(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.02 + 0.035 * lt };
  skySea(ctx, cam, { horizon: 980, t, sunY: 640, sunCol: "#ffe3a0" });
  applyCam(ctx, cam, 0.6);
  // ripples where the fish breaks the surface
  const ripple = (k) => { ctx.beginPath(); ctx.ellipse(660, 996 + k * 10, 90 + k * 60, 12 + k * 6, 0, 0, Math.PI * 2); ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 4; ctx.stroke(); };
  ripple(0); ripple(1); ripple(2);
  applyCam(ctx, cam, 1);
  // the bill + the dorsal fin above the waterline
  path(ctx, [[560, 1000], [800, 972], [800, 984], [560, 1010]]); fillStroke(ctx, "#4a5f72", 8);
  path(ctx, [[600, 1004], [648, 930], [700, 1002]]); fillStroke(ctx, FIN, 8);
  // the body hinted under the water
  ctx.save(); ctx.globalAlpha = 0.35;
  ellipse(ctx, 640, 1030, 120, 46); fillStroke(ctx, STEEL, 6);
  ctx.restore();
}

// ---------------- 1 · the rostrum ----------------
function s1(ctx, lt, t) {
  const cam = { x: 540 - lt * 40, y: 980, z: 1.06 + 0.02 * lt };
  applyCam(ctx, cam, 0.1);
  const g = ctx.createLinearGradient(0, -400, 0, 2100);
  g.addColorStop(0, "#3fa3c8"); g.addColorStop(1, "#0a3f5e");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 4000);
  shafts(ctx, t);
  applyCam(ctx, cam, 1);
  swordfish(ctx, { x: 540 + Math.sin(t * 1.2) * 8, y: 880, len: 820, ang: -0.04 + Math.sin(t * 1.6) * 0.02, flip: -1 });
  bubbles(ctx, 900, 1100, 9, t, 11, 0.8);
  // the bill is the subject: a soft highlight along it
  ctx.save(); ctx.globalAlpha = 0.35;
  line(ctx, 700, 900, 200, 940, 6, "rgba(255,255,255,.6)");
  ctx.restore();
}

// ---------------- 2 · the slash ----------------
function s2(ctx, lt, t) {
  const cam = { x: 560, y: 960, z: 1.1 };
  applyCam(ctx, cam, 0.1);
  const g = ctx.createLinearGradient(0, -400, 0, 2100);
  g.addColorStop(0, "#2f93bb"); g.addColorStop(1, "#083a56");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 4000);
  applyCam(ctx, cam, 1);
  // the arc of the bill: three motion trails
  const sw = Math.sin(clamp(lt / 0.5) * Math.PI);
  swordfish(ctx, { x: 600, y: 950 + Math.sin(t * 2) * 6, len: 700, ang: -0.16 - sw * 0.2, flip: -1 });
  // the arc leaves the bill tip (bill tip is ~0.6 * len ahead of the body centre)
  ctx.save(); ctx.globalAlpha = 0.55;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(180, 1010, 300 + i * 52, -0.9 + sw * 0.35, 0.35 + sw * 0.35);
    ctx.lineWidth = 7; ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.stroke();
  }
  ctx.restore();
  // spray
  for (let i = 0; i < 10; i++) {
    const a = -0.6 + i * 0.16, d = 120 + ((i * 37) % 90) + sw * 120;
    circle(ctx, 470 + Math.cos(a) * d, 980 + Math.sin(a) * d, 5 + (i % 3) * 2);
    ctx.fillStyle = "rgba(230,248,255,.8)"; ctx.fill();
  }
}

// ---------------- 3 · the school ----------------
function s3(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.04 };
  applyCam(ctx, cam, 0.1);
  const g = ctx.createLinearGradient(0, -400, 0, 2100);
  g.addColorStop(0, "#57b4d4"); g.addColorStop(1, "#0b4a68");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 4000);
  shafts(ctx, t);
  // the school, scattering away from the bill
  applyCam(ctx, cam, 1);
  // the school, scattering away from the bill (which reaches x ~ 280)
  const R = rng(21);
  for (let i = 0; i < 10; i++) {
    const bx = 90 + R() * 470, by = 640 + R() * 420;
    const run = clamp((lt - 0.1) / 1.2) * (150 + i * 14);
    smallFish(ctx, bx - run, by - run * 0.3, 52 + R() * 18, -0.3 - R() * 0.35, i % 3 ? SILVER : "#c8dbe4", 1);
  }
  swordfish(ctx, { x: 700, y: 940 + Math.sin(t * 1.8) * 5, len: 760, ang: -0.1, flip: -1 });
  // stun rings on the bill tip
  ctx.save(); ctx.globalAlpha = 0.6;
  for (let i = 0; i < 3; i++) {
    const r = 60 + i * 40 + (lt * 90) % 40;
    ctx.beginPath(); ctx.arc(250, 970, r, 0, Math.PI * 2);
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(255,240,180,.55)"; ctx.stroke();
  }
  ctx.restore();
}

// ---------------- 4 · the warm eye ----------------
function s4(ctx, lt, t) {
  const cam = { x: 600, y: 980, z: 1.16 };
  applyCam(ctx, cam, 0.12);
  const g = ctx.createLinearGradient(0, -400, 0, 2100);
  g.addColorStop(0, DEEP_TOP); g.addColorStop(1, DEEP_BOT);
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 4000);
  applyCam(ctx, cam, 1);
  swordfish(ctx, { x: 620, y: 940, len: 900, ang: -0.06, flip: -1, back: "#1d2c3c", belly: "#33475a", glow: 220 });
  bubbles(ctx, 760, 1240, 6, t, 4, 0.7);
}

// ---------------- 5 · where others cannot see ----------------
function s5(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.04 + 0.02 * lt };
  applyCam(ctx, cam, 0.12);
  const g = ctx.createLinearGradient(0, -400, 0, 2100);
  g.addColorStop(0, "#081a2a"); g.addColorStop(1, "#02070c");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 4000);
  applyCam(ctx, cam, 1);
  swordfish(ctx, { x: 640, y: 900 + Math.sin(t * 1.6) * 6, len: 720, ang: -0.08, flip: -1, back: "#16232f", belly: "#22323f", glow: 170 });
  // only the eye lights anything: a warm wedge from the eye forward along the bill
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const lg = ctx.createLinearGradient(160, 960, 560, 960);
  lg.addColorStop(0, "rgba(255,180,90,.34)"); lg.addColorStop(0.75, "rgba(255,150,60,.10)"); lg.addColorStop(1, "rgba(255,140,50,0)");
  ctx.fillStyle = lg; path(ctx, [[540, 880], [40, 800], [40, 1180], [540, 980]]); ctx.fill();
  ctx.restore();
  for (let i = 0; i < 6; i++) {
    const p = (t * 0.2 + i / 6) % 1;
    circle(ctx, 380 + i * 20, 1180 - p * 300, 3 + (i % 3)); ctx.fillStyle = "rgba(255,200,120,.5)"; ctx.fill();
  }
}

// ---------------- 6 · the fin out of the water ----------------
function s6(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.03 + 0.03 * lt };
  skySea(ctx, cam, { horizon: 1010, t, top: SKY_DAY[0], bot: SKY_DAY[1], sunY: 420, sunCol: "#fff6c8" });
  applyCam(ctx, cam, 1);
  ctx.save(); ctx.globalAlpha = 0.55;
  ellipse(ctx, 620, 1050, 190, 60); fillStroke(ctx, STEEL, 6);
  ctx.restore();
  // the back and the dorsal fin break the line
  path(ctx, [[430, 1012], [560, 986], [700, 1004], [820, 1014]]); fillStroke(ctx, STEEL, 8);
  path(ctx, [[600, 1000], [648, 900], [706, 998]]); fillStroke(ctx, FIN, 9);
  const ripple = (k) => { ctx.beginPath(); ctx.ellipse(650, 1016 + k * 12, 120 + k * 70, 14 + k * 7, 0, 0, Math.PI * 2); ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 4; ctx.stroke(); };
  ripple(0); ripple(1);
  gull(ctx, 300, 420, 60, t, 1);
  gull(ctx, 900, 300, 44, t + 1, -1);
}

// ---------------- 7 · sunbathing ----------------
function s7(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.02 };
  skySea(ctx, cam, { horizon: 1050, t, top: SKY_DAY[0], bot: SKY_DAY[1], sunY: 340, sunCol: "#fff8d0" });
  applyCam(ctx, cam, 1);
  // the fish lying flat on the surface, back and tail awash
  swordfish(ctx, { x: 560, y: 1064, len: 880, ang: -0.02, flip: -1, back: "#3b5166", belly: "#cfe0e6" });
  // the water plane over the submerged half + a sheen on the wet back
  ctx.save(); ctx.globalAlpha = 0.55;
  const wg = ctx.createLinearGradient(0, 1064, 0, 1240);
  wg.addColorStop(0, "rgba(60,150,185,.55)"); wg.addColorStop(1, "rgba(10,80,120,.85)");
  ctx.fillStyle = wg; ctx.fillRect(-1600, 1064, 4400, 900);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.35;
  ctx.beginPath(); ctx.ellipse(560, 1040, 230, 16, 0, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.restore();
  gull(ctx, 820, 620, 56, t, -1);
}

// ---------------- 8 · longer than a person ----------------
function s8(ctx, lt, t) {
  const cam = { x: 540, y: 1000, z: 1.02 };
  applyCam(ctx, cam, 0.2);
  const g = ctx.createLinearGradient(0, -300, 0, 1200);
  g.addColorStop(0, "#cfe6ee"); g.addColorStop(1, "#9fc4d2");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3400);
  applyCam(ctx, cam, 0.4);
  // dock planks
  ctx.fillStyle = "#b98a58"; ctx.fillRect(-1600, 1240, 4400, 900);
  for (let i = 0; i < 9; i++) line(ctx, -1600, 1250 + i * 74, 1600, 1250 + i * 74, 4, "rgba(70,40,20,.25)");
  ctx.fillStyle = "rgba(255,240,210,.35)"; ctx.fillRect(-1600, 1240, 4400, 8);
  applyCam(ctx, cam, 0.7);
  // the fish laid out, bill included: ~700 px of fish
  swordfish(ctx, { x: 560, y: 1190, len: 700, ang: 0, flip: -1, back: "#34506a", belly: "#e3ecef" });
  // the measure line above it
  line(ctx, 210, 800, 910, 800, 6, "#3a4a55");
  line(ctx, 210, 770, 210, 830, 6, "#3a4a55");
  line(ctx, 910, 770, 910, 830, 6, "#3a4a55");
  for (let x = 240; x < 910; x += 48) line(ctx, x, 788, x, 812, 3, "#3a4a55");
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 260, y: 1240, s: 430, ...NARRATOR,
    face: { mouth: "o", eyes: "wide", look: [0.4, -0.3], browUp: 0.5 },
    arms: { L: [0.4, -0.3], R: [2.4, 0.1] },
    legs: { L: [0.14, -0.05], R: [0.2, -0.05] },
  });
}

// ---------------- 9 · the night boats ----------------
function s9(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.03 };
  applyCam(ctx, cam, 0.15);
  const g = ctx.createLinearGradient(0, -400, 0, 1000);
  g.addColorStop(0, "#0b1730"); g.addColorStop(1, "#213a5c");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3000);
  const R = rng(9);
  for (let i = 0; i < 40; i++) {
    circle(ctx, -300 + R() * 1700, -200 + R() * 900, 1 + R() * 2.4); ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.fill();
  }
  circle(ctx, 260, 300, 54); fillStroke(ctx, "#f3ecc8", 0);
  circle(ctx, 284, 286, 44); ctx.fillStyle = "#0b1730"; ctx.fill();
  const sea = ctx.createLinearGradient(0, 1000, 0, 2100);
  sea.addColorStop(0, "#1d4a63"); sea.addColorStop(1, "#071c2c");
  ctx.fillStyle = sea; ctx.fillRect(-1600, 1000, 4400, 1200);
  applyCam(ctx, cam, 1);
  boat(ctx, 660, 980, 190, t);
  // a second boat far away
  ctx.save(); ctx.globalAlpha = 0.5; boat(ctx, 220, 940, 90, t + 2); ctx.restore();
  // the fish under the lights
  ctx.save(); ctx.globalAlpha = 0.9;
  swordfish(ctx, { x: 560, y: 1330, len: 420, ang: 0.05, flip: -1, back: "#24405a", belly: "#7d99a8", glow: 90 });
  ctx.restore();
}

// ---------------- 10 · the market ----------------
function s10(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.03 + 0.02 * lt };
  tiles(ctx, cam, { top: "#e8f0f2", bot: "#c2d0d4" });
  applyCam(ctx, cam, 0.5);
  steel(ctx, 180, 900, 720, 220);
  // ice bed
  const R = rng(31);
  for (let i = 0; i < 16; i++) {
    const ex = 210 + R() * 660, ey = 900 + R() * 60;
    path(ctx, [[ex, ey - 18], [ex + 26, ey - 6], [ex + 20, ey + 16], [ex - 8, ey + 12]]);
    fillStroke(ctx, i % 2 ? "#eaf7fb" : "#d2eef7", 3);
  }
  // the fish, bill gone (clean cut), and the bill itself lying on the ice
  swordfish(ctx, { x: 560, y: 900, len: 520, ang: -0.02, flip: -1, back: "#3d5568", belly: "#e6eef0", noBill: true });
  ctx.save(); ctx.translate(300, 940); ctx.rotate(-0.12);
  path(ctx, [[-110, -10], [110, -4], [110, 4], [-110, 10]]); fillStroke(ctx, "#4a5f72", 6);
  ellipse(ctx, -110, 0, 10, 12); fillStroke(ctx, "#e9dfd2", 4);
  ctx.restore();
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 760, y: 1180, s: 470, ...NARRATOR,
    face: { mouth: "flat", eyes: "normal", look: [-0.5, 0.1] },
    arms: { L: [0.5, -0.4], R: [0.9, -1.4] },
    legs: { L: [0.16, -0.05], R: [0.1, -0.04] },
    prop: (c, k, p, ang, side) => {
      if (side < 0) return;
      const [px, py] = p;
      c.save(); c.translate(px, py); c.rotate(-0.5);
      path(c, [[-0.05, 0], [0.12, -0.03], [0.13, 0.03], [-0.05, 0.05]]); fillStroke(c, "#d8dde2", 0.012);
      c.restore();
    },
  });
  // apron
  path(ctx, [[700, 1000], [820, 1000], [840, 1180], [680, 1180]]); fillStroke(ctx, "#f2ecdc", 6);
}

// ---------------- 11 · the griddle ----------------
function s11(ctx, lt, t) {
  const cam = { x: 540, y: 990, z: 1.05 };
  tiles(ctx, cam, { top: "#f2e9dc", bot: "#d6c4ac", line: "rgba(150,120,90,.22)" });
  applyCam(ctx, cam, 0.5);
  // counter + griddle
  ctx.fillStyle = "#c9a273"; ctx.fillRect(-1600, 1180, 4400, 900);
  ctx.fillStyle = "rgba(255,244,220,.4)"; ctx.fillRect(-1600, 1180, 4400, 8);
  rrect(ctx, 220, 980, 620, 200, 18); fillStroke(ctx, "#3a3540", 9);
  rrect(ctx, 244, 1002, 572, 156, 12); fillStroke(ctx, "#4c4550", 5);
  // fillet + grill marks
  ellipse(ctx, 520, 1070, 180, 66); fillStroke(ctx, "#f0d9c4", 7);
  ellipse(ctx, 520, 1070, 160, 52); fillStroke(ctx, "#e7c9ad", 5);
  for (let i = 0; i < 4; i++) line(ctx, 400 + i * 70, 1030, 380 + i * 70, 1110, 8, "rgba(120,70,40,.55)");
  steam(ctx, 520, 1000, t, 5, 1);
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 830, y: 1190, s: 470, ...NARRATOR,
    face: { mouth: "smile", eyes: "happy", look: [-0.5, 0.2] },
    arms: { L: [0.4, -0.6], R: [1.3, -1.1] },
    legs: { L: [0.12, -0.04], R: [0.18, -0.05] },
    prop: (c, k, p, ang, side) => {
      if (side < 0) return;
      const [px, py] = p;
      c.save(); c.translate(px, py); c.rotate(-0.5);
      line(c, 0, 0, 0, 0.2, 0.03, "#c8b27a");
      rrect(c, -0.055, 0.18, 0.11, 0.09, 0.015); fillStroke(c, "#d8dde2", 0.012);
      c.restore();
    },
  });
  path(ctx, [[760, 1010], [900, 1010], [920, 1190], [740, 1190]]); fillStroke(ctx, "#f2ecdc", 6);
}

// ---------------- 12 · back to the sea ----------------
function s12(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.02 + 0.02 * lt };
  skySea(ctx, cam, { horizon: 1000, t, top: SKY_DUSK[0], bot: SKY_DUSK[1], sunY: 860, sunA: 0.75, sunCol: "#ffcf9e" });
  applyCam(ctx, cam, 0.55);
  // the fish leaving, small
  swordfish(ctx, { x: 600 - lt * 90, y: 1120, len: 300, ang: 0.12, flip: -1 });
  const ripple = (k) => { ctx.beginPath(); ctx.ellipse(600 - lt * 90, 1010 + k * 10, 60 + k * 50, 10 + k * 5, 0, 0, Math.PI * 2); ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 3; ctx.stroke(); };
  ripple(0); ripple(1);
}

export const SHOT_DRAWS = [s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12];
export const SHOT_TR = ["whip", "whip", "whip", "whip", "cut", "whip", "cut", "whip", "whip", "whip", "whip", "cut", "cut"];
