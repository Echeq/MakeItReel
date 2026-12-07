// The shot compositor: the engine's main.js as a factory.
//
// Same behaviour as the source engine (shot lookup, whip transitions with
// horizontal motion blur, vignette, animated grain, 1-2 word captions), with
// SHOTS/WORDS/FPS passed in instead of read from window globals. `shots` is the
// per-reel shot list (start/end/tr/draw); `words` is the voice's word timings.
// @ts-nocheck
import { W, H, INK, clamp, backOut, easeIn, easeOut, rng, text } from "./kit.js";

const WHIP = 0.2; // whip half-length in seconds (6 frames at 30 fps)

/** word chunks for the caption line: 1-2 words, <= 13 chars, break on punctuation or line change */
export function chunkWords(words) {
  const ch = [];
  let cur = null;
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const brk = !cur || cur.words.length >= 2 || (cur.text + " " + w.w).length > 13 ||
      /[.,?!]$/.test(prev ? prev.w : "") || (prev && prev.line !== w.line);
    if (brk) { cur = { words: [w], text: w.w, s: w.s, e: w.e }; ch.push(cur); }
    else { cur.words.push(w); cur.text += " " + w.w; cur.e = w.e; }
  });
  ch.forEach((c, i) => { const n = ch[i + 1]; c.e = n && n.s - c.e < 0.5 ? n.s : c.e + 0.25; });
  return ch;
}

/** caption text: lowercase, no punctuation (hyphens become spaces; letters, digits and % stay) */
export const capText = (s) => s.toLowerCase().replace(/[-\u2013\u2014]/g, " ")
  .replace(/[^\p{L}\p{N}% ]/gu, "").replace(/\s+/g, " ").trim();

export function makeRenderer({ canvas, shots, words, fps = 30 }) {
  const out = canvas.getContext("2d");
  const buf = document.createElement("canvas");
  buf.width = W; buf.height = H;
  const bctx = buf.getContext("2d");

  const duration = shots[shots.length - 1].end;
  const totalFrames = Math.round(duration * fps);
  const spans = shots.map((s, i) => [s.start, i === shots.length - 1 ? duration : s.end]);

  // grain tiles (4 phases, deterministic)
  const grains = [];
  for (let k = 0; k < 4; k++) {
    const g = document.createElement("canvas");
    g.width = g.height = 256;
    const gc = g.getContext("2d");
    const id = gc.createImageData(256, 256);
    const R = rng(k + 11);
    for (let i = 0; i < id.data.length; i += 4) {
      const v = 128 + (R() - 0.5) * 120;
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
      id.data[i + 3] = 255;
    }
    gc.putImageData(id, 0, 0);
    grains.push(g);
  }

  const CHUNKS = chunkWords(words);

  function drawCaption(ctx, t) {
    const c = CHUNKS.find((c) => t >= c.s && t < c.e);
    if (!c) return;
    const k = clamp((t - c.s) / 0.1);
    const sc = 0.82 + 0.18 * backOut(k);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(540, 1345);
    ctx.scale(sc, sc);
    ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
    text(ctx, capText(c.text), 0, 0, 70, "#fff", "#111", 13, "Poppins", 700);
    ctx.shadowColor = "transparent";
    text(ctx, capText(c.text), 0, 0, 70, "#fff", "#111", 0, "Poppins", 700);
    ctx.restore();
  }

  function renderShot(ctx, i, t) {
    const s = shots[i];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.filter = "none";
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.save();
    try { s.draw(ctx, t - s.start, t, s); }
    catch (e) { console.error("shot " + i + " failed: " + (e && e.message)); }
    ctx.restore();
  }

  function blit(src, dx, blur) {
    const n = blur > 2 ? 9 : 1;
    out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
    for (let k = 0; k < n; k++) {
      const off = n > 1 ? (k / (n - 1) - 0.5) * blur : 0;
      out.globalAlpha = 1 / (k + 1);
      const x = dx + off;
      out.drawImage(src, x, 0);
      if (x > 0) out.drawImage(src, x - W, 0);
      if (x < 0) out.drawImage(src, x + W, 0);
    }
    out.restore();
  }

  function renderFrame(f) {
    const t = Math.min(f / fps, duration - 1e-3);
    let i = shots.findIndex((s) => t >= s.start && t < s.end);
    if (i < 0) i = shots.length - 1;
    const s = shots[i];
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.fillStyle = "#000"; out.fillRect(0, 0, W, H);
    let dx = 0, blur = 0;
    if (s.tr === "whip" && i < shots.length - 1 && t > s.end - WHIP) {
      const p = easeIn((t - (s.end - WHIP)) / WHIP);
      dx = -p * 420; blur = p * 260;
    }
    const prev = shots[i - 1];
    if (prev && prev.tr === "whip" && t < s.start + WHIP) {
      const p = 1 - easeOut((t - s.start) / WHIP);
      dx = p * 420; blur = p * 260;
    }
    renderShot(bctx, i, t);
    blit(buf, dx, blur);
    // grade: vignette + grain
    out.save(); out.setTransform(1, 0, 0, 1, 0, 0);
    const g = out.createRadialGradient(540, 900, 500, 540, 960, 1250);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(10,5,20,.32)");
    out.fillStyle = g; out.fillRect(0, 0, W, H);
    out.globalCompositeOperation = "overlay";
    out.globalAlpha = 0.07;
    const gr = grains[f % 4];
    const pat = out.createPattern(gr, "repeat");
    out.fillStyle = pat;
    out.translate((f * 37) % 256, (f * 91) % 256);
    out.fillRect(-256, -256, W + 512, H + 512);
    out.restore();
    drawCaption(out, t);
  }

  return { renderFrame, totalFrames, duration, spans, chunks: CHUNKS };
}
