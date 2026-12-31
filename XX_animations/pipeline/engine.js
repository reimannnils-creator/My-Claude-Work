// XX_animations shared canvas engine.
// 1080x1920 (9:16) by default; an episode may ship format.json {"w":1920,"h":1080} (render.js injects window.FORMAT). Every frame is a pure function of time t -> frames are
// deterministic and the renderer can step through the video at any fps.
const W = (window.FORMAT && window.FORMAT.w) || 1080, H = (window.FORMAT && window.FORMAT.h) || 1920;
const cv = document.getElementById('c');
cv.width = W; cv.height = H;
const ctx = cv.getContext('2d');
const TL = window.TIMELINE;
const cue = id => {
  const c = TL.cues[id];
  if (!c) throw new Error('unknown cue ' + id);
  return c;
};

const FONT = '"DejaVu Sans", "Liberation Sans", Arial, sans-serif';
const MONO = '"DejaVu Sans Mono", "Liberation Mono", monospace';

// ------------------------------------------------------------------ math helpers
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const rad = d => d * Math.PI / 180;
const ease = {
  inOut: k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2,
  out: k => 1 - Math.pow(1 - k, 3),
  in: k => k * k * k,
  outBack: k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
  outBounce: k => {
    const n = 7.5625, d = 2.75;
    if (k < 1 / d) return n * k * k;
    if (k < 2 / d) return n * (k -= 1.5 / d) * k + .75;
    if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + .9375;
    return n * (k -= 2.625 / d) * k + .984375;
  },
  outElastic: k => k === 0 || k === 1 ? k : Math.pow(2, -10 * k) * Math.sin((k * 10 - .75) * (2 * Math.PI) / 3) + 1,
};
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ drawing helpers
function text(s, x, y, o = {}) {
  ctx.save();
  ctx.font = `${o.weight || 'bold'} ${o.size || 60}px ${o.font || FONT}`;
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = o.base || 'middle';
  ctx.globalAlpha *= o.alpha ?? 1;
  if (o.rot) { ctx.translate(x, y); ctx.rotate(o.rot); x = 0; y = 0; }
  if (o.glow) { ctx.shadowColor = o.glow; ctx.shadowBlur = o.glowBlur || 28; }
  if (o.stroke) {
    ctx.lineWidth = o.strokeW || 10; ctx.strokeStyle = o.stroke; ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y);
  }
  if (o.shadow) { ctx.fillStyle = o.shadow; ctx.fillText(s, x + (o.shadowDx ?? 5), y + (o.shadowDy ?? 5)); }
  ctx.fillStyle = o.color || '#fff';
  ctx.fillText(s, x, y);
  ctx.restore();
}
const measure = (s, size, weight = 'bold', font = FONT) => {
  ctx.save(); ctx.font = `${weight} ${size}px ${font}`;
  const w = ctx.measureText(s).width; ctx.restore(); return w;
};
function glowLine(pts, color, lw, glow = 18) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = glow;
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
  ctx.restore();
}
function glowCircle(x, y, r, color, glow = 30, fill = true, lw = 8) {
  ctx.save();
  ctx.shadowColor = color; ctx.shadowBlur = glow;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = color; ctx.fill(); } else { ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ------------------------------------------------------------------ pixel sprites
// rows: array of equal-length strings, pal: char -> css colour ('.' = transparent)
function makeSprite(rows, pal) {
  const h = rows.length, w = rows[0].length;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch !== '.' && pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); }
  }));
  return c;
}
function drawPixels(img, x, y, w, h, alpha = 1) {
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha *= alpha;
  ctx.drawImage(img, x, y, w, h); ctx.restore();
}

// ------------------------------------------------------------------ captions
// Karaoke style: one phrase at a time, the spoken word is highlighted.
// Phrase boundaries are snapped to real pauses detected in the voice clip.
function buildCaptions(items) {
  const out = [];
  for (const it of items) {
    const c = cue(it.cue);
    const [s0, s1] = c.speech;
    const splitLong = (s, max = 24) => {
      const w = s.split(/\s+/);
      if (s.length <= max || w.length < 3) return [s];
      const half = Math.ceil(w.length / 2);
      return [...splitLong(w.slice(0, half).join(' '), max), ...splitLong(w.slice(half).join(' '), max)];
    };
    const chunks = it.text.match(/[^,.;:!?…]+[,.;:!?…]*\s*/g).map(x => x.trim()).filter(Boolean).flatMap(x => splitLong(x));
    const weights = chunks.map(ch => ch.replace(/[^\w]/g, '').length + 2);
    const total = weights.reduce((a, b) => a + b, 0);
    let acc = 0;
    const bounds = [s0];
    for (let i = 0; i < chunks.length - 1; i++) {
      acc += weights[i];
      let b = s0 + (s1 - s0) * acc / total;
      let best = null;
      for (const [pa, pb] of c.pauses) {
        const mid = (pa + pb) / 2;
        if (Math.abs(mid - b) < 0.45 && (best === null || Math.abs(mid - b) < Math.abs(best - b))) best = mid;
      }
      if (best !== null) b = best;
      bounds.push(Math.max(b, bounds[bounds.length - 1] + 0.12));
    }
    bounds.push(s1 + 0.12);
    chunks.forEach((ch, i) => {
      const words = ch.split(/\s+/);
      const wl = words.map(w => w.length + 1);
      const wt = wl.reduce((a, b) => a + b, 0);
      let wa = 0;
      const ws = words.map((w, k) => {
        const a = lerp(bounds[i], bounds[i + 1], wa / wt); wa += wl[k];
        return { w, t0: a, t1: lerp(bounds[i], bounds[i + 1], wa / wt) };
      });
      out.push({ t0: bounds[i], t1: i === chunks.length - 1 ? s1 + .35 : bounds[i + 1], words: ws, color: it.color, tag: it.tag });
    });
  }
  return out;
}
function drawCaptions(caps, t, o = {}) {
  const cap = caps.find(c => t >= c.t0 && t < c.t1);
  if (!cap) return;
  const size = o.size || 76, maxW = o.maxW || 900, y0 = o.y || 1180;
  const fadeIn = ease.outBack(prog(t, cap.t0, cap.t0 + .14));
  const lines = []; let line = [], lw = 0;
  const sp = measure(' ', size);
  for (const w of cap.words) {
    const ww = measure(w.w, size);
    if (line.length && lw + sp + ww > maxW) { lines.push({ ws: line, w: lw }); line = []; lw = 0; }
    line.push({ ...w, ww }); lw += (line.length > 1 ? sp : 0) + ww;
  }
  lines.push({ ws: line, w: lw });
  ctx.save();
  ctx.translate(W / 2, y0); ctx.scale(lerp(.85, 1, fadeIn), lerp(.85, 1, fadeIn)); ctx.globalAlpha *= clamp(fadeIn * 1.5);
  const lh = size * 1.18;
  lines.forEach((ln, li) => {
    let x = -ln.w / 2;
    const y = (li - (lines.length - 1) / 2) * lh;
    for (const w of ln.ws) {
      const active = t >= w.t0 && t < w.t1;
      text(w.w, x, y, {
        size, align: 'left', color: active ? (o.hi || '#FFD60A') : (cap.color || '#fff'),
        stroke: o.stroke || '#000', strokeW: o.strokeW || 16,
      });
      x += w.ww + sp;
    }
  });
  ctx.restore();
}

// ------------------------------------------------------------------ stickman
// Angles are degrees measured from "hanging straight down"; positive = toward
// the facing direction. y is the ground line under the feet.
const L = { thigh: 42, shin: 42, torso: 78, neck: 6, head: 27, up: 36, fore: 34 };
function stickJoints(o) {
  const s = o.s || 1, d = o.dir || 1, p = Object.assign({
    lean: 0, tilt: 0, air: 0, armF: [8, 8], armB: [-8, 8], legF: [4, 0], legB: [-4, 0],
  }, o.pose || {});
  const dirv = (a, len) => [Math.sin(rad(a)) * d * len * s, Math.cos(rad(a)) * len * s];
  const legDrop = leg => L.thigh * Math.cos(rad(leg[0])) + L.shin * Math.cos(rad(leg[0] + leg[1]));
  const hipY = o.y - Math.max(legDrop(p.legF), legDrop(p.legB)) * s - p.air * s;
  const hip = [o.x, hipY];
  const tv = [Math.sin(rad(p.lean)) * d * L.torso * s, -Math.cos(rad(p.lean)) * L.torso * s];
  const sh = [hip[0] + tv[0], hip[1] + tv[1]];
  const nv = [Math.sin(rad(p.lean)) * d * (L.neck + L.head) * s, -Math.cos(rad(p.lean)) * (L.neck + L.head) * s];
  const hd = [sh[0] + nv[0], sh[1] + nv[1]];
  const limb = (from, a, len1, len2) => {
    const k = dirv(a[0], len1), m = [from[0] + k[0], from[1] + k[1]];
    const k2 = dirv(a[0] + a[1], len2), e = [m[0] + k2[0], m[1] + k2[1]];
    return [from, m, e];
  };
  return {
    s, d, p, hip, sh, hd,
    legB: limb(hip, p.legB, L.thigh, L.shin), legF: limb(hip, p.legF, L.thigh, L.shin),
    armB: limb(sh, p.armB, L.up, L.fore), armF: limb(sh, p.armF, L.up, L.fore),
    headTop: hd[1] - L.head * s,
  };
}
function drawStick(o) {
  const J = stickJoints(o), { s, d, p, hip, sh, hd, legB, legF, armB, armF } = J;
  const col = o.color || '#fff', lw = (o.lw || 9) * s, ol = o.outline || null, olw = (o.outlineW || 5) * s;
  const polys = [armB, legB, [hip, sh], legF, armF];
  const pass = (color, width) => {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const poly of polys) { ctx.beginPath(); poly.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(hd[0], hd[1], L.head * s, 0, Math.PI * 2);
    if (color === col && o.headFill) { ctx.fillStyle = o.headFill; ctx.fill(); }
    ctx.stroke();
    ctx.restore();
  };
  ctx.save();
  if (o.glow) { ctx.shadowColor = col; ctx.shadowBlur = o.glow; }
  if (ol) pass(ol, lw + olw * 2);
  pass(col, lw);
  ctx.restore();
  if (o.behind) o.behind({ hand: armF[2], handB: armB[2] });
  // face
  const f = Object.assign({ eyes: 'dot', mouth: 'smile', look: 0 }, o.face || {});
  const fc = o.faceColor || (o.headFill ? '#111' : col);
  const ex = [hd[0] + d * 7 * s + f.look * s, hd[0] + d * 19 * s + f.look * s], ey = hd[1] - 6 * s;
  ctx.save(); ctx.fillStyle = fc; ctx.strokeStyle = fc; ctx.lineWidth = 3.5 * s; ctx.lineCap = 'round';
  for (const x of ex) {
    if (f.eyes === 'dot') { ctx.beginPath(); ctx.arc(x, ey, 3.6 * s, 0, 7); ctx.fill(); }
    else if (f.eyes === 'wide') {
      ctx.beginPath(); ctx.arc(x, ey, 7.5 * s, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + d * 2 * s + f.look * .3 * s, ey, 3 * s, 0, 7); ctx.fillStyle = fc; ctx.fill();
    } else if (f.eyes === 'happy') { ctx.beginPath(); ctx.arc(x, ey + 3 * s, 5 * s, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else if (f.eyes === 'flat') { ctx.beginPath(); ctx.moveTo(x - 5 * s, ey); ctx.lineTo(x + 5 * s, ey); ctx.stroke(); }
    else if (f.eyes === 'x') { const r = 4.5 * s; ctx.beginPath(); ctx.moveTo(x - r, ey - r); ctx.lineTo(x + r, ey + r); ctx.moveTo(x + r, ey - r); ctx.lineTo(x - r, ey + r); ctx.stroke(); }
  }
  const mx = hd[0] + d * 13 * s + f.look * s, my = hd[1] + 11 * s;
  if (f.mouth === 'smile') { ctx.beginPath(); ctx.arc(mx, my - 3 * s, 8 * s, rad(20), rad(160)); ctx.stroke(); }
  else if (f.mouth === 'big') { ctx.beginPath(); ctx.arc(mx, my - 5 * s, 11 * s, 0, Math.PI); ctx.closePath(); ctx.fillStyle = fc; ctx.fill(); }
  else if (f.mouth === 'open') { ctx.beginPath(); ctx.ellipse(mx, my + 1 * s, 6 * s, 8 * s, 0, 0, 7); ctx.fill(); }
  else if (f.mouth === 'o') { ctx.beginPath(); ctx.arc(mx, my, 5 * s, 0, 7); ctx.stroke(); }
  else if (f.mouth === 'flat') { ctx.beginPath(); ctx.moveTo(mx - 8 * s, my); ctx.lineTo(mx + 8 * s, my); ctx.stroke(); }
  else if (f.mouth === 'frown') { ctx.beginPath(); ctx.arc(mx, my + 9 * s, 8 * s, rad(200), rad(340)); ctx.stroke(); }
  ctx.restore();
  if (o.item) o.item({ hand: armF[2], elbow: armF[1], handAngle: p.armF[0] + p.armF[1], d, s, head: hd, shoulder: sh, hip });
  return J;
}

// ------------------------------------------------------------------ frame loop
window.__frame = t => {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
  draw(Math.min(t, TL.total));
};
