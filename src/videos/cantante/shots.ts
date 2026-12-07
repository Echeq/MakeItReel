// cantante · thirteen shots, one per spoken line.
//
// This is the authoring surface of the stickman-2d pack: a shot list in the
// language of the stick-figure engine (flat sets drawn in code, one rig with a
// big white head, ink outlines, camera moves, whip cuts). Each shot owns a set,
// a camera and an action; the narration decides what happens, never a walk cycle.
//
// Timing comes from the manifest (shot i starts where line i starts); the draw
// function gets `lt` (seconds inside the shot) so the action starts on frame 1.
// Faces live above y 1200, the caption band is y 1250-1420, the safe area is
// x 100..980.
// @ts-nocheck
import {
  W, H, INK, PAL, POSE, clamp, lerp, inv, ease, easeOut, easeIn, backOut, kf, rng, shake,
  path, rrect, fillStroke, circle, ellipse, line, shadeShape, drawCloud, puff, burst, star5,
  sweat, text, drawStick, ik, sparkle, applyCam,
} from "../../../.opencode/skills/stickman-2d/templates/shotkit/kit.js";

// ---------------- palette ----------------
const CREAM = ["#f8eedb", "#e7d2ac"];
const WOOD = ["#cb8f52", "#a4682f"];
const NIGHT = ["#2e3a60", "#181e34"];
const TEAL = "#2f9ec4";
const RED = "#d8312b";
const MUSTARD = "#f2b52a";
const GREEN = "#3fa35b";
const PURPLE = "#7a4bc4";
const GLASS = "#bfe6f8";

const SINGER = { cols: PAL.red, hat: "bandana", hatCol: RED, dotCol: "#fff" };
const C = (a, b) => Object.assign({}, a, b);
const handheld = (t, a = 4) => shake(t * 0.35, a, 1, 2);

/** singing mouth: open on the beat, closed between phrases */
const singMouth = (t, rate = 7.2) => (Math.sin(t * rate) > -0.15 ? "o" : "smile");

// ---------------- props drawn in the card space ----------------
/** a handheld microphone at the hand (unit space of drawStick) */
const mic = (ctx, k, p, ang, side) => {
  if (side < 0) return;
  const [px, py] = p;
  ctx.save(); ctx.translate(px, py); ctx.rotate(-0.55);
  ctx.beginPath(); ctx.roundRect(-0.022, 0.0, 0.044, 0.11, 0.02); ctx.fillStyle = "#3a3540"; ctx.fill();
  ctx.beginPath(); ctx.roundRect(-0.026, 0.06, 0.052, 0.02, 0.008); ctx.fillStyle = "#6b6470"; ctx.fill();
  circle(ctx, 0, -0.012, 0.048); fillStroke(ctx, "#cdc7bd", 0.013);
  ctx.save(); circle(ctx, 0, -0.012, 0.048); ctx.clip();
  ctx.fillStyle = "#8d8790"; for (let i = -2; i <= 2; i++) ctx.fillRect(i * 0.02 - 0.004, -0.07, 0.008, 0.12);
  ctx.restore();
  circle(ctx, 0, -0.012, 0.048); ctx.lineWidth = 0.013; ctx.strokeStyle = INK; ctx.stroke();
  ctx.restore();
};
/** a water bottle at the hand */
const bottleProp = (ctx, k, p, ang, side) => {
  if (side < 0) return;
  const [px, py] = p;
  ctx.save(); ctx.translate(px, py); ctx.rotate(-0.9); ctx.scale(0.55, 0.55);
  ctx.beginPath(); ctx.roundRect(-0.045, -0.1, 0.09, 0.2, 0.03); fillStroke(ctx, "#bfe6f8", 0.012);
  ctx.beginPath(); ctx.roundRect(-0.02, -0.14, 0.04, 0.05, 0.012); fillStroke(ctx, "#e8f6fc", 0.011);
  ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(-0.032, -0.06, 0.014, 0.12);
  ctx.restore();
};
/** one floating music note */
const note = (ctx, x, y, s, rot = 0, a = 1) => {
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(rot);
  ellipse(ctx, 0, 0, 0.19 * s, 0.14 * s); ctx.fillStyle = INK; ctx.fill();
  line(ctx, 0.17 * s, -0.05 * s, 0.17 * s, -0.85 * s, 0.075 * s);
  ctx.beginPath(); ctx.moveTo(0.17 * s, -0.85 * s); ctx.quadraticCurveTo(0.5 * s, -0.75 * s, 0.44 * s, -0.5 * s);
  ctx.lineWidth = 0.075 * s; ctx.strokeStyle = INK; ctx.lineCap = "round"; ctx.stroke();
  ctx.restore();
};

// ---------------- shared set dressing ----------------
/** flat wall with a skirting board and one soft vertical light band */
function wall(ctx, cam, o = {}) {
  applyCam(ctx, cam, 0.18);
  const g = ctx.createLinearGradient(0, -200, 0, 1250);
  g.addColorStop(0, o.top || CREAM[0]); g.addColorStop(1, o.bot || CREAM[1]);
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 4200);
  if (o.band !== false) {
    ctx.save(); ctx.globalAlpha = o.bandAlpha ?? 0.35;
    const b = ctx.createLinearGradient(700, 0, 980, 0);
    b.addColorStop(0, "rgba(255,255,255,0)"); b.addColorStop(0.5, "rgba(255,255,255,.85)"); b.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = b; ctx.fillRect(620, -1600, 460, 3600); ctx.restore();
  }
  ctx.fillStyle = o.skirt || "rgba(120,80,40,.18)"; ctx.fillRect(-1600, 1176, 4400, 26);
}
/** wood floor from `y` down, planks converging a little for depth */
function floor(ctx, cam, y = 1200, o = {}) {
  applyCam(ctx, cam, 0.45);
  const g = ctx.createLinearGradient(0, y, 0, 2100);
  g.addColorStop(0, o.top || WOOD[0]); g.addColorStop(1, o.bot || WOOD[1]);
  ctx.fillStyle = g; ctx.fillRect(-2400, y, 5600, 2400);
  ctx.fillStyle = "rgba(255,230,190,.45)"; ctx.fillRect(-2400, y, 5600, 8);
  for (let i = -6; i <= 8; i++) {
    line(ctx, 540 + i * 190, y + 10, 540 + i * 300, 2200, 4, "rgba(70,34,10,.16)");
  }
}
/** framed picture on the wall */
function frame(ctx, x, y, w, h, col = TEAL, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  rrect(ctx, -w / 2, -h / 2, w, h, 14); fillStroke(ctx, "#fdf8ee", 8);
  rrect(ctx, -w / 2 + 18, -h / 2 + 18, w - 36, h - 36, 8); fillStroke(ctx, col, 6);
  circle(ctx, w * 0.18, -h * 0.18, 26); fillStroke(ctx, MUSTARD, 5);
  path(ctx, [[-w * 0.3, h * 0.22], [-w * 0.02, -h * 0.1], [w * 0.28, h * 0.22]]); fillStroke(ctx, GREEN, 5);
  ctx.restore();
}
/** a window with a night sky, a moon and a skyline */
function nightWindow(ctx, x, y, w, h, t) {
  rrect(ctx, x - w / 2 - 16, y - h / 2 - 16, w + 32, h + 32, 16); fillStroke(ctx, "#fdf8ee", 8);
  ctx.save(); rrect(ctx, x - w / 2, y - h / 2, w, h, 8); ctx.clip();
  const g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
  g.addColorStop(0, "#1b2340"); g.addColorStop(1, "#3a4874");
  ctx.fillStyle = g; ctx.fillRect(x - w / 2, y - h / 2, w, h);
  circle(ctx, x + w * 0.24, y - h * 0.22, 42); fillStroke(ctx, "#f5efc9", 0);
  circle(ctx, x + w * 0.32, y - h * 0.27, 38); ctx.fillStyle = "#1b2340"; ctx.fill();
  const R = rng(7);
  for (let i = 0; i < 14; i++) {
    const sx = x - w / 2 + R() * w, sy = y - h / 2 + R() * h * 0.6;
    circle(ctx, sx, sy, 2 + R() * 3); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.fill();
  }
  for (let i = 0; i < 5; i++) {
    const bw = 60 + R() * 80, bh = 70 + R() * 150, bx = x - w / 2 + i * (w / 5);
    ctx.fillStyle = "rgba(12,16,30,.9)"; ctx.fillRect(bx, y + h / 2 - bh, bw, bh);
    for (let k = 0; k < 4; k++) if (R() > 0.5) { ctx.fillStyle = "rgba(255,214,120,.8)"; ctx.fillRect(bx + 12 + (k % 2) * 30, y + h / 2 - bh + 16 + Math.floor(k / 2) * 34, 12, 16); }
  }
  ctx.restore();
  rrect(ctx, x - w / 2, y - h / 2, w, h, 8); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
  line(ctx, x - w / 2, y, x + w / 2, y, 7);
}
/** a wall poster: paper sheet, a head silhouette and two lines of "print" */
function poster(ctx, x, y, w, h, col, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  rrect(ctx, -w / 2, -h / 2, w, h, 6); fillStroke(ctx, "#fdf8ee", 6);
  rrect(ctx, -w / 2 + 14, -h / 2 + 14, w - 28, h * 0.52, 4); fillStroke(ctx, col, 4);
  circle(ctx, 0, -h * 0.18, w * 0.16); fillStroke(ctx, "#fdf8ee", 4);
  ctx.fillStyle = INK; for (let i = 0; i < 2; i++) ctx.fillRect(-w * 0.3, h * 0.16 + i * 18, w * 0.6, 7);
  ctx.restore();
}
/** a light cone from a lamp to the floor */
function cone(ctx, x, yTop, yBot, wTop, wBot, col = "rgba(255,240,190,.45)") {
  ctx.save();
  const g = ctx.createLinearGradient(0, yTop, 0, yBot);
  g.addColorStop(0, col); g.addColorStop(1, "rgba(255,238,180,0)");
  ctx.fillStyle = g;
  path(ctx, [[x - wTop / 2, yTop], [x + wTop / 2, yTop], [x + wBot / 2, yBot], [x - wBot / 2, yBot]]); ctx.fill();
  ctx.restore();
}
/** rows of silhouetted heads; `sing` makes them open their mouths */
function crowd(ctx, y0, rows, perRow, t, col = "#241b26", sing = true, gap = null) {
  const R = rng(41);
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * 74, s = 250 - r * 34;
    for (let i = 0; i < perRow; i++) {
      const x = -80 + i * (1160 / (perRow - 1)) + (R() - 0.5) * 40 + Math.sin(t * 5 + i + r) * 6;
      if (gap && x > gap[0] && x < gap[1]) continue;
      drawStick(ctx, {
        x, y, s, sil: col, shadow: false, bob: -Math.abs(Math.sin(t * 5.4 + i * 1.7 + r)) * 0.008,
        arms: { L: [2.2 + Math.sin(t * 4 + i) * 0.5, 0.2], R: [2.2 + Math.cos(t * 4 + i) * 0.5, 0.2] },
        face: { mouth: sing ? (Math.sin(t * 6 + i) > 0 ? "o" : "smile") : "smile" },
      });
    }
  }
}

// ---------------- 0 · bedroom, singing to nobody ----------------
function s0(ctx, lt, t) {
  const cam = { x: 540 + handheld(t, 3)[0] * 0.5, y: 980, z: 1.02 + 0.035 * lt };
  applyCam(ctx, cam, 0.2);
  const g = ctx.createLinearGradient(0, -400, 0, 1200);
  g.addColorStop(0, NIGHT[0]); g.addColorStop(1, NIGHT[1]);
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3600);
  applyCam(ctx, cam, 0.3);
  nightWindow(ctx, 790, 620, 380, 420, t);
  floor(ctx, cam, 1210, { top: "#7a4a2a", bot: "#4a2a18" });
  applyCam(ctx, cam, 0.6);
  // bed on the right
  rrect(ctx, 690, 980, 520, 220, 26); fillStroke(ctx, "#4b5a96", 8);
  rrect(ctx, 700, 940, 500, 70, 22); fillStroke(ctx, "#e8e2d4", 8);
  rrect(ctx, 700, 916, 150, 60, 18); fillStroke(ctx, "#fdf8ee", 7);
  // lamp on a crate
  rrect(ctx, 200, 1010, 120, 150, 10); fillStroke(ctx, "#8a5527", 7);
  line(ctx, 260, 1010, 260, 940, 8);
  path(ctx, [[222, 940], [298, 940], [282, 890], [238, 890]]); fillStroke(ctx, MUSTARD, 7);
  cone(ctx, 260, 950, 1190, 90, 420, "rgba(255,226,150,.5)");
  applyCam(ctx, cam, 1);

  drawStick(ctx, {
    x: 470, y: 1190, s: 560, ...SINGER, bob: Math.sin(t * 3.4) * 0.006,
    face: { mouth: singMouth(t), eyes: "happy", look: [0.1, -0.2] },
    arms: { L: [2.3, 0.4], R: { ik: [0.03, -0.6] } }, prop: mic,
    legs: { L: [0.08, -0.03], R: [0.14, -0.05] },
  });
  // notes drift up
  for (let i = 0; i < 3; i++) {
    const p = (lt * 0.6 + i / 3) % 1;
    note(ctx, 520 + i * 70 + Math.sin(t * 2 + i) * 20, 900 - p * 300, 26, (i - 1) * 0.2, 0.85 - p * 0.7);
  }
}

// ---------------- 1 · the street, posters on every wall ----------------
function s1(ctx, lt, t) {
  const cam = { x: 540 + lt * 26, y: 980 - lt * 6, z: 1.03 + 0.02 * lt };
  wall(ctx, cam, { top: "#ffe9c4", bot: "#f0c58d" });
  applyCam(ctx, cam, 0.35);
  poster(ctx, 250, 700, 190, 260, TEAL, -0.05);
  poster(ctx, 470, 660, 190, 260, RED, 0.04);
  poster(ctx, 700, 715, 190, 260, PURPLE, -0.03);
  poster(ctx, 930, 670, 190, 260, GREEN, 0.05);
  floor(ctx, cam, 1215);
  applyCam(ctx, cam, 1);
  const bob = Math.abs(Math.sin(t * 9)) * 26;
  drawStick(ctx, {
    x: 520, y: 1220 - bob, s: 600, ...SINGER, lean: 0.12,
    face: { mouth: "grin", eyes: "happy", look: [0.7, -0.1] },
    arms: { L: [1.1, -1.5], R: [2.4, -1.2] },
    legs: { L: [0.75, -0.6], R: [0.25, -0.9] },
  });
  // speed lines
  for (let i = 0; i < 5; i++) line(ctx, 900 + i * 40, 420 + i * 120, 1180 + i * 30, 400 + i * 120, 6, "rgba(255,255,255,.55)");
}

// ---------------- 2 · busking by the fountain ----------------
function s2(ctx, lt, t) {
  const cam = { x: 540 + handheld(t, 3)[0], y: 980, z: 1.05 - 0.02 * lt };
  applyCam(ctx, cam, 0.15);
  const g = ctx.createLinearGradient(0, -400, 0, 900);
  g.addColorStop(0, GLASS); g.addColorStop(1, "#f6efd9");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3400);
  applyCam(ctx, cam, 0.3);
  drawCloud(ctx, 250, 520, 90, 3);
  drawCloud(ctx, 840, 420, 70, 8);
  // fountain
  rrect(ctx, 210, 950, 660, 70, 18); fillStroke(ctx, "#d9d2c4", 8);
  rrect(ctx, 250, 1010, 580, 210, 22); fillStroke(ctx, "#c4bcae", 8);
  ctx.save(); rrect(ctx, 270, 1010, 540, 130, 16); ctx.clip();
  ctx.fillStyle = "#7fd0e8"; ctx.fillRect(270, 1010, 540, 130);
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.ellipse(360 + i * 90, 1120 + Math.sin(t * 2 + i) * 6, 40, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,.5)"; ctx.fill();
  }
  ctx.restore();
  rrect(ctx, 500, 830, 80, 140, 10); fillStroke(ctx, "#d9d2c4", 8);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.32, L = 70 + 30 * Math.sin(t * 3 + i);
    line(ctx, 540, 840, 540 + Math.cos(a) * L * 1.4, 840 + Math.sin(a) * L, 7, "rgba(120,205,235,.9)");
  }
  floor(ctx, cam, 1220);
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 800, y: 1210, s: 560, ...SINGER, bob: Math.sin(t * 3.2) * 0.005,
    face: { mouth: singMouth(t, 8), eyes: "happy", look: [-0.4, -0.1] },
    arms: { L: [2.4, 0.3], R: { ik: [0.03, -0.6] } }, prop: mic,
  });
  // the hat with coins at his feet
  ellipse(ctx, 300, 1240, 110, 34); fillStroke(ctx, "#3a3540", 8);
  ellipse(ctx, 300, 1226, 110, 34); fillStroke(ctx, "#4a4450", 7);
  for (const [dx, dy] of [[-30, -6], [10, -12], [44, -2]]) star5(ctx, 300 + dx, 1226 + dy, 13, 0.3, "#f2c53a");
  for (let i = 0; i < 2; i++) {
    const p = (lt * 0.8 + i / 2) % 1;
    note(ctx, 690 - p * 60, 860 - p * 260, 24, -0.2, 0.85 - p * 0.7);
  }
}

// ---------------- 3 · the bar door ----------------
function s3(ctx, lt, t) {
  const open = ease(clamp(lt / 1.15));
  const cam = { x: 540, y: 980, z: 1.06 + 0.03 * lt };
  wall(ctx, cam, { top: "#3a2f3a", bot: "#241d28", band: false, skirt: "rgba(0,0,0,.35)" });
  applyCam(ctx, cam, 0.4);
  // warm light spilling out as the door opens
  ctx.save(); ctx.globalAlpha = 0.25 + open * 0.55;
  const g = ctx.createRadialGradient(540, 760, 40, 540, 760, 620);
  g.addColorStop(0, "rgba(255,224,150,.95)"); g.addColorStop(1, "rgba(255,200,110,0)");
  ctx.fillStyle = g; ctx.fillRect(-400, 100, 2000, 1700); ctx.restore();
  floor(ctx, cam, 1240, { top: "#5a4030", bot: "#2a1c14" });
  applyCam(ctx, cam, 0.7);
  // door frame
  rrect(ctx, 330, 380, 420, 820, 10); fillStroke(ctx, "#1c1620", 10);
  // the opening (dark bar interior)
  rrect(ctx, 354, 404, 372, 772, 6); fillStroke(ctx, "#120e16", 6);
  // the door leaf, hinged on its left edge: it narrows as it swings in (flat 2D hinge)
  const leaf = 330 * Math.max(0.08, Math.cos(open * 1.2));
  ctx.save(); ctx.translate(354, 404);
  rrect(ctx, 0, 0, leaf, 772, 6); fillStroke(ctx, "#2f6f9e", 8);
  if (leaf > 150) {
    rrect(ctx, 34, 70, leaf - 68, 280, 8); fillStroke(ctx, "#3f86b8", 5);
    rrect(ctx, 34, 430, leaf - 68, 280, 8); fillStroke(ctx, "#3f86b8", 5);
  }
  if (leaf > 60) { circle(ctx, leaf - 34, 400, 15); fillStroke(ctx, "#e8d9a8", 5); }
  ctx.restore();
  // neon sign over the door
  rrect(ctx, 400, 250, 280, 92, 18); fillStroke(ctx, "#241d2a", 8);
  text(ctx, "BAR", 540, 298, 62, "#ffd75e", "#3a1e10", 8, "Poppins", 700);
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 700, y: 1230, s: 580, ...SINGER, lean: -0.06 + open * 0.05,
    face: { mouth: "smile", eyes: "normal", look: [-0.5, -0.2] },
    arms: { L: [0.8, -1.9], R: [1.2, -0.5] },
    legs: { L: [0.2, -0.06], R: [0.06, -0.03] },
  });
}

// ---------------- 4 · first stage: one light, one mic ----------------
function s4(ctx, lt, t) {
  const cam = { x: 540, y: 1000, z: 1.02 + 0.05 * lt };
  applyCam(ctx, cam, 0.18);
  const g = ctx.createLinearGradient(0, -300, 0, 1300);
  g.addColorStop(0, "#241a2a"); g.addColorStop(1, "#140f18");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3600);
  applyCam(ctx, cam, 0.5);
  // back wall of the bar with bottle shelves
  rrect(ctx, 180, 620, 720, 260, 10); fillStroke(ctx, "#3a2a22", 8);
  for (let i = 0; i < 7; i++) {
    rrect(ctx, 220 + i * 96, 660, 46, 150, 8); fillStroke(ctx, [TEAL, MUSTARD, GREEN, RED, PURPLE][i % 5], 5);
    rrect(ctx, 234 + i * 96, 640, 18, 24, 4); fillStroke(ctx, "#e8dcc4", 4);
  }
  line(ctx, 180, 840, 900, 840, 10);
  cone(ctx, 540, 300, 1260, 120, 760, "rgba(255,240,190,.5)");
  floor(ctx, cam, 1215, { top: "#6b3f24", bot: "#351e12" });
  // three patrons, silhouettes, seated at the left
  for (let i = 0; i < 3; i++) {
    drawStick(ctx, { x: 210 + i * 90, y: 1215, s: 330, sil: "#1b1420", shadow: false, bob: Math.sin(t * 2 + i) * 0.003, face: { mouth: "smile", eyes: "happy" } });
    rrect(ctx, 150 + i * 90, 1150, 120, 60, 8); fillStroke(ctx, "#2a1e18", 5);
  }
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 620, y: 1210, s: 480, ...SINGER, bob: Math.sin(t * 3.6) * 0.005,
    face: { mouth: singMouth(t, 6.4), eyes: "normal", look: [0, -0.3], brow: true, browAng: 0.12 },
    arms: { L: [0.6, -1.6], R: { ik: [0.03, -0.6] } }, prop: mic,
    legs: { L: [0.1, -0.04], R: [0.16, -0.06] },
  });
  // mic stand
  line(ctx, 560, 1206, 560, 980, 9, "#3a3540");
  circle(ctx, 560, 1206, 26); fillStroke(ctx, "#3a3540", 6);
}

// ---------------- 5 · the tour bus ----------------
function s5(ctx, lt, t) {
  const cam = { x: 540 + handheld(t, 2)[0] * 0.6, y: 980, z: 1.03 };
  applyCam(ctx, cam, 0.2);
  // full-bleed cabin: ceiling, wall and floor, then the window band on top
  const bg = ctx.createLinearGradient(0, -200, 0, 1400);
  bg.addColorStop(0, "#f2ece0"); bg.addColorStop(1, "#d9d0c0");
  ctx.fillStyle = bg; ctx.fillRect(-1200, -1200, 3500, 3600);
  ctx.fillStyle = "#cfc5b2"; ctx.fillRect(-1200, 300, 3500, 90);
  rrect(ctx, -200, 400, 1480, 920, 40); fillStroke(ctx, "#e9e3d6", 10);
  ctx.save(); rrect(ctx, -180, 420, 1440, 880, 34); ctx.clip();
  // window band with a moving skyline
  rrect(ctx, -180, 470, 1440, 380, 10); fillStroke(ctx, GLASS, 7);
  ctx.save(); rrect(ctx, -180, 470, 1440, 380, 10); ctx.clip();
  const g = ctx.createLinearGradient(0, 470, 0, 850); g.addColorStop(0, "#9fd8f4"); g.addColorStop(1, "#e6f4fb");
  ctx.fillStyle = g; ctx.fillRect(-180, 470, 1440, 380);
  const scroll = (t * 320) % 300;
  for (let i = -1; i < 8; i++) {
    const bx = -180 + i * 300 - scroll;
    const bh = 120 + ((i * 37) % 5) * 44;
    ctx.fillStyle = "rgba(70,110,150,.35)"; ctx.fillRect(bx, 850 - bh, 180, bh);
    ctx.fillStyle = "rgba(255,255,255,.5)"; for (let k = 0; k < 3; k++) ctx.fillRect(bx + 20 + k * 50, 850 - bh + 24, 26, 30);
  }
  ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(-180, 470, 1440, 380);
  ctx.restore();
  ctx.restore();
  // seat back at the left, seat base
  rrect(ctx, -200, 900, 520, 420, 30); fillStroke(ctx, "#2f6f9e", 9);
  rrect(ctx, -200, 1080, 520, 240, 26); fillStroke(ctx, "#3f86b8", 8);
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 420, y: 1180, s: 470, ...SINGER, bob: Math.sin(t * 2.2) * 0.004,
    face: { mouth: "smile", eyes: "normal", look: [0.6, -0.1], brow: true, browUp: 0.4 },
    arms: { L: [0.4, -1.9], R: [0.9, -1.4] },
    legs: { L: [0.3, -0.5], R: [0.35, -0.6] },
  });
  // headphone-less, a small case on the seat
  rrect(ctx, 700, 1150, 240, 90, 12); fillStroke(ctx, "#4a4450", 7);
  line(ctx, 760, 1150, 760, 1120, 7);
}

// ---------------- 6 · the stadium gate ----------------
function s6(ctx, lt, t) {
  const cam = { x: 540, y: 1020 - lt * 12, z: 1.02 + 0.03 * lt };
  applyCam(ctx, cam, 0.15);
  const g = ctx.createLinearGradient(0, -400, 0, 1300);
  g.addColorStop(0, "#1a2244"); g.addColorStop(1, "#3a2c4a");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3600);
  applyCam(ctx, cam, 0.35);
  // floodlights
  for (const lx of [180, 900]) {
    line(ctx, lx, 120, lx, 360, 12, "#2a2a36");
    rrect(ctx, lx - 60, 90, 120, 70, 12); fillStroke(ctx, "#3a3a48", 7);
    ctx.save(); ctx.globalAlpha = 0.55;
    const lg = ctx.createLinearGradient(0, 140, 0, 1300);
    lg.addColorStop(0, "rgba(255,248,210,.9)"); lg.addColorStop(1, "rgba(255,240,190,0)");
    ctx.fillStyle = lg; path(ctx, [[lx - 40, 150], [lx + 40, 150], [lx + 420, 1300], [lx - 420, 1300]]); ctx.fill();
    ctx.restore();
  }
  applyCam(ctx, cam, 0.5);
  // the gate: bars and a chained join
  for (let i = 0; i < 9; i++) {
    const gx = 180 + i * 90;
    line(ctx, gx, 620, gx, 1240, 16, "#3a3a4a");
    circle(ctx, gx, 610, 14); fillStroke(ctx, "#4a4a5c", 5);
  }
  line(ctx, 160, 660, 940, 660, 18, "#3a3a4a");
  line(ctx, 160, 1180, 940, 1180, 18, "#3a3a4a");
  ctx.save(); ctx.strokeStyle = "#c8b26a"; ctx.lineWidth = 9;
  ctx.beginPath(); for (let i = 0; i < 5; i++) ctx.ellipse(540 + (i - 2) * 26, 1180 + (i % 2 ? 8 : -8), 20, 12, 0.3, 0, Math.PI * 2);
  ctx.stroke(); ctx.restore();
  floor(ctx, cam, 1240, { top: "#2a2438", bot: "#14101e" });
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 520, y: 1245, s: 520, ...SINGER, bob: Math.sin(t * 2.6) * 0.004,
    face: { mouth: "o", eyes: "wide", look: [0, -0.5], browUp: 0.6 },
    arms: { L: [2.6, 0.3], R: [2.2, 0.2] },
    legs: { L: [0.12, -0.04], R: [0.2, -0.06] },
  });
}

// ---------------- 7 · the hall calls him an idol ----------------
function s7(ctx, lt, t) {
  const cam = { x: 540 + handheld(t, 5)[0], y: 990, z: 1.06 + 0.05 * lt };
  applyCam(ctx, cam, 0.12);
  const g = ctx.createLinearGradient(0, -400, 0, 1400);
  g.addColorStop(0, "#120c1c"); g.addColorStop(1, "#2a1030");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3600);
  applyCam(ctx, cam, 0.4);
  cone(ctx, 380, 160, 1300, 90, 640, "rgba(190,220,255,.45)");
  cone(ctx, 760, 160, 1300, 90, 640, "rgba(255,190,220,.35)");
  applyCam(ctx, cam, 0.6);
  crowd(ctx, 1130, 3, 8, t, "#1a1020", true);
  floor(ctx, cam, 1250, { top: "#2a1830", bot: "#120a18" });
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 540, y: 1240, s: 560, ...SINGER, bob: Math.sin(t * 4.4) * 0.006,
    face: { mouth: "grin", eyes: "happy", look: [0, -0.2] },
    arms: { L: [2.7, 0.35], R: [2.7, -0.35] },
    legs: { L: [0.18, -0.05], R: [0.24, -0.08] },
  });
  // sparks in the beams
  const R = rng(19);
  for (let i = 0; i < 18; i++) {
    const a = R() * 6.28, rr = 120 + R() * 520, x = 540 + Math.cos(a) * rr, y = 500 + Math.sin(a) * rr * 0.7 + (t * 20) % 60;
    circle(ctx, x, y, 3 + R() * 3); ctx.fillStyle = "rgba(255,240,200,.75)"; ctx.fill();
  }
}

// ---------------- 8 · the voice cracks (close) ----------------
function s8(ctx, lt, t) {
  const cam = { x: 540 + handheld(t, 4)[0], y: 940, z: 1.22 };
  applyCam(ctx, cam, 0.2);
  const g = ctx.createRadialGradient(540, 700, 100, 540, 900, 1100);
  g.addColorStop(0, "#3a2a3a"); g.addColorStop(1, "#140e16");
  ctx.fillStyle = g; ctx.fillRect(-1200, -1200, 3400, 3600);
  applyCam(ctx, cam, 1);
  // a crack across the frame, the moment the note breaks
  ctx.save(); ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 12);
  ctx.strokeStyle = "#ffe9b0"; ctx.lineWidth = 9; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(300, -40);
  for (let i = 0; i < 9; i++) ctx.lineTo(300 + i * 62 + (i % 2 ? 26 : -18), 60 + i * 92);
  ctx.stroke(); ctx.restore();
  drawStick(ctx, {
    x: 540, y: 1500, s: 1250, ...SINGER, bob: Math.sin(t * 2.4) * 0.004,
    face: { mouth: "o", eyes: "squint", look: [0, 0.1], browAng: -0.35, browUp: 0.2 },
    arms: { L: [0.7, -1.4], R: { ik: [0.05, -0.58] } }, prop: bottleProp,
  });
  // two drops off the chin
  for (let i = 0; i < 2; i++) {
    const p = (lt * 1.3 + i * 0.5) % 1;
    sweat(ctx, 470 + i * 40, 640 + p * 90, 16, 0.85 - p * 0.5);
  }
}

// ---------------- 9 · the dressing room ----------------
function s9(ctx, lt, t) {
  const cam = { x: 540, y: 1000, z: 1.03 + 0.02 * lt };
  wall(ctx, cam, { top: "#e8dcc4", bot: "#c9b997", band: false });
  applyCam(ctx, cam, 0.35);
  // mirror with bulbs
  rrect(ctx, 250, 520, 580, 420, 18); fillStroke(ctx, "#3a3540", 10);
  rrect(ctx, 274, 544, 532, 372, 10); fillStroke(ctx, "#b9c6cf", 6);
  ctx.save(); rrect(ctx, 274, 544, 532, 372, 10); ctx.clip();
  const mg = ctx.createLinearGradient(0, 544, 0, 916); mg.addColorStop(0, "#d8e4ea"); mg.addColorStop(1, "#a8b6c2");
  ctx.fillStyle = mg; ctx.fillRect(274, 544, 532, 372);
  ctx.fillStyle = "rgba(255,255,255,.35)"; path(ctx, [[300, 916], [420, 544], [520, 544], [400, 916]]); ctx.fill();
  ctx.restore();
  for (let i = 0; i < 7; i++) {
    const x = 262 + i * 92;
    circle(ctx, x, 500, 20); fillStroke(ctx, i % 2 ? "#ffe9a8" : "#fff6d8", 6);
    circle(ctx, x, 500, 34); ctx.fillStyle = "rgba(255,236,160,.28)"; ctx.fill();
  }
  floor(ctx, cam, 1210, { top: "#9a7a5a", bot: "#6a4a30" });
  applyCam(ctx, cam, 0.7);
  // bench
  rrect(ctx, 620, 1120, 420, 60, 14); fillStroke(ctx, "#8a5a32", 8);
  for (const bx of [660, 980]) { rrect(ctx, bx, 1170, 30, 90, 6); fillStroke(ctx, "#6a4526", 6); }
  // jacket on a rail
  line(ctx, 140, 700, 140, 1180, 10, "#5a4a3a");
  path(ctx, [[90, 760], [190, 760], [210, 980], [70, 980]]); fillStroke(ctx, RED, 8);
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 620, y: 1200, s: 470, ...SINGER, lean: 0.04,
    face: { mouth: "frown", eyes: "squint", look: [0, 0.5], browAng: 0.3 },
    arms: { L: [0.45, -0.6], R: [0.5, -0.65] },
    legs: { L: [0.2, -0.5], R: [0.24, -0.5] },
  });
}

// ---------------- 10 · back to the bar ----------------
function s10(ctx, lt, t) {
  const cam = { x: 540, y: 980, z: 1.02 + 0.04 * lt };
  applyCam(ctx, cam, 0.2);
  const g = ctx.createLinearGradient(0, -400, 0, 1200);
  g.addColorStop(0, "#2a2436"); g.addColorStop(1, "#171220");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3600);
  applyCam(ctx, cam, 0.45);
  // same door, warm light, a puddle with a reflection
  ctx.save(); ctx.globalAlpha = 0.8;
  const lg = ctx.createRadialGradient(540, 700, 40, 540, 700, 560);
  lg.addColorStop(0, "rgba(255,220,150,.8)"); lg.addColorStop(1, "rgba(255,200,120,0)");
  ctx.fillStyle = lg; ctx.fillRect(-300, 100, 1700, 1500); ctx.restore();
  rrect(ctx, 350, 380, 380, 840, 10); fillStroke(ctx, "#1c1620", 10);
  rrect(ctx, 372, 402, 336, 796, 6); fillStroke(ctx, "#f4d9a0", 6);
  circle(ctx, 640, 800, 15); fillStroke(ctx, "#e8d9a8", 5);
  rrect(ctx, 410, 250, 260, 86, 16); fillStroke(ctx, "#241d2a", 8);
  text(ctx, "BAR", 540, 296, 58, "#ffd75e", "#3a1e10", 7, "Poppins", 700);
  floor(ctx, cam, 1240, { top: "#3a2c3a", bot: "#1c1420" });
  // puddle
  ellipse(ctx, 560, 1180, 260, 50); ctx.fillStyle = "rgba(120,170,205,.35)"; ctx.fill();
  ellipse(ctx, 520, 1174, 120, 18); ctx.fillStyle = "rgba(255,226,160,.35)"; ctx.fill();
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 760, y: 1250, s: 540, ...SINGER,
    face: { mouth: "smile", eyes: "normal", look: [-0.6, -0.1] },
    arms: { L: [0.6, -1.5], R: [0.9, -1.2] },
    legs: { L: [0.24, -0.08], R: [0.1, -0.04] },
  });
}

// ---------------- 11 · the same song, no fear (close) ----------------
function s11(ctx, lt, t) {
  const cam = { x: 540 + handheld(t, 3)[0], y: 1000, z: 1.16 };
  applyCam(ctx, cam, 0.2);
  const g = ctx.createRadialGradient(540, 620, 80, 540, 900, 1100);
  g.addColorStop(0, "#2a2030"); g.addColorStop(1, "#140f18");
  ctx.fillStyle = g; ctx.fillRect(-1200, -1200, 3400, 3600);
  applyCam(ctx, cam, 0.8);
  cone(ctx, 540, -100, 1200, 260, 900, "rgba(255,236,180,.42)");
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 540, y: 1500, s: 1180, ...SINGER, bob: Math.sin(t * 3) * 0.005,
    face: { mouth: singMouth(t, 5.2), eyes: "happy", look: [0, -0.1] },
    arms: { L: [0.5, -1.3], R: { ik: [0.03, -0.6] } }, prop: mic,
  });
  for (let i = 0; i < 2; i++) {
    const p = (lt * 0.5 + i / 2) % 1;
    note(ctx, 760 + i * 60, 700 - p * 220, 26, 0.15, 0.8 - p * 0.6);
  }
}

// ---------------- 12 · the bar sings it back ----------------
function s12(ctx, lt, t) {
  const cam = { x: 540, y: 990, z: 1.04 + 0.03 * lt };
  applyCam(ctx, cam, 0.15);
  const g = ctx.createLinearGradient(0, -400, 0, 1300);
  g.addColorStop(0, "#2a1e2a"); g.addColorStop(1, "#160f18");
  ctx.fillStyle = g; ctx.fillRect(-1600, -1600, 4400, 3600);
  applyCam(ctx, cam, 0.4);
  cone(ctx, 540, 220, 1240, 100, 700, "rgba(255,238,180,.42)");
  // shelves behind the bar
  rrect(ctx, 120, 470, 840, 180, 10); fillStroke(ctx, "#3a2a22", 8);
  for (let i = 0; i < 8; i++) rrect(ctx, 170 + i * 98, 500, 40, 116, 8), fillStroke(ctx, [TEAL, MUSTARD, GREEN, RED, PURPLE][i % 5], 5);
  floor(ctx, cam, 1250, { top: "#5a3620", bot: "#2a170e" });
  applyCam(ctx, cam, 0.7);
  crowd(ctx, 1240, 2, 7, t, "#1b1220", true, [330, 760]);
  applyCam(ctx, cam, 1);
  drawStick(ctx, {
    x: 540, y: 1250, s: 500, ...SINGER, bob: Math.sin(t * 3.8) * 0.006,
    face: { mouth: singMouth(t, 6.8), eyes: "happy", look: [0, -0.1] },
    arms: { L: [2.5, 0.3], R: { ik: [0.03, -0.6] } }, prop: mic,
  });
}

export const SHOT_DRAWS = [s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12];
// a whip out of the travelling shots, a hard cut inside a close pair
export const SHOT_TR = ["whip", "whip", "whip", "whip", "whip", "whip", "whip", "whip", "cut", "whip", "whip", "whip", "cut"];
