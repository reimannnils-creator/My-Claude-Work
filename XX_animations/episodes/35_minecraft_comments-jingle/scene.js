// Episode 35 - jingle "Animating your strange com-ments." (1920x1080, Minecraft style, with post-processing).
// Three lines on three heights, matching the pitch of the voice: "Animating your" higher + lighter (rises in), "strange" in the middle (slams in,
// wobbles), "com-ments." lower + bigger (two syllables drop in with an impact). Post: chromatic aberration pulses on the hits, bloom, vignette, film grain.
// Pure function of t; all times come from timeline.json (TL.events).
const E = TL.events;
const LINES = [
  { s: 'Animating your', k: 15, y: 280, x: 905, col: '#ffffff', glow: 'rgba(255,255,255,', a: E.l1a, b: E.l1b },
  { s: 'strange', k: 22, y: 535, x: 960, col: '#ffff55', glow: 'rgba(255,255,85,', a: E.l2a, b: E.l2b },
  { s: 'com-ments.', k: 27, y: 830, x: 1015, col: '#55ff55', glow: 'rgba(85,255,85,', a: E.l3a, b: E.l3b },
];
const SPLIT = 4;                                                   // "com-" | "ments."

// ------------------------------------------------------------------ background: deepslate wall, torches, floating comment bubbles
const BR = rng(35);
const BUB = Array.from({ length: 16 }, () => ({ x: BR() * W, ph: BR(), sp: 14 + BR() * 26, sz: 46 + BR() * 70, a: .08 + BR() * .14, sw: BR() * 6.28 }));
const EMB = Array.from({ length: 34 }, () => ({ x: BR() * W, ph: BR(), sp: 40 + BR() * 70, sz: 4 + BR() * 6, sw: BR() * 6.28 }));
function commentBubble(x, y, s, a) {                                // pixel speech bubble with three dots
  ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#fff'; const u = s / 10;
  ctx.fillRect(x - 5 * u, y - 4 * u, 10 * u, 7 * u); ctx.fillRect(x - 4 * u, y - 5 * u, 8 * u, 9 * u); ctx.fillRect(x - 4 * u, y + 3 * u, 3 * u, 2 * u); ctx.fillRect(x - 4 * u, y + 5 * u, 2 * u, u);
  ctx.fillStyle = '#000'; for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 2.6 * u - u * .6, y - u * .6, 1.4 * u, 1.4 * u); ctx.restore();
}
function background(t) {
  ctx.fillStyle = '#05050a'; ctx.fillRect(0, 0, W, H);
  const T = 120, drift = (t * 10) % T, tile = tex('deepslate', 120); ctx.imageSmoothingEnabled = false;
  for (let r = -1; r < H / T + 1; r++) for (let c = -1; c < W / T + 2; c++) ctx.drawImage(tile, c * T - drift * .5, r * T - drift * .25, T + 1, T + 1);
  ctx.fillStyle = 'rgba(2,2,10,.74)'; ctx.fillRect(0, 0, W, H);
  for (const b of BUB) { const y = H + 100 - ((t * b.sp + b.ph * (H + 200)) % (H + 200)); commentBubble(b.x + Math.sin(t * .8 + b.sw) * 30, y, b.sz, b.a); }
  // torches left and right with flickering light
  for (const [x, sd] of [[190, 1], [1730, 2]]) {
    const fl = .85 + .15 * Math.sin(t * 17 + sd * 3) * Math.sin(t * 7.3 + sd);
    const g = ctx.createRadialGradient(x, 470, 10, x, 470, 520); g.addColorStop(0, `rgba(255,170,60,${(.34 * fl).toFixed(3)})`); g.addColorStop(1, 'rgba(255,120,20,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('torch', 128), x - 90, 470 - 130, 180, 360);
  }
  // embers
  ctx.fillStyle = '#ffb347'; for (const e of EMB) { const y = H + 20 - ((t * e.sp + e.ph * (H + 40)) % (H + 40)); ctx.globalAlpha = .55 * (.5 + .5 * Math.sin(t * 5 + e.sw)); ctx.fillRect(e.x + Math.sin(t + e.sw) * 40, y, e.sz, e.sz); } ctx.globalAlpha = 1;
  // cobblestone floor row
  for (let c = 0; c < W / 96 + 1; c++) { ctx.drawImage(tex('cobble', 96), c * 96, H - 70, 97, 97); } ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H - 70, W, 70);
}

// ------------------------------------------------------------------ the three lines
function letters(L) {                                              // x position / width of every character
  const w = [...L.s].map(ch => mcWidth(ch, L.k)), tot = w.reduce((p, c) => p + c, 0); let cx = L.x - tot / 2; return [...L.s].map((ch, i) => { const o = { ch, x: cx + w[i] / 2, w: w[i] }; cx += w[i]; return o; });
}
function drawLetter(ch, x, y, k, col, sc = 1, rot = 0, alpha = 1) {
  if (alpha <= 0 || sc <= 0) return; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc); mcText(ch, 0, 0, { k, color: col, outline: true, alpha }); ctx.restore();
}
function lineGlow(L, t0, t) {                                       // soft coloured light behind a line once it has appeared
  const a = ease.out(prog(t, t0, t0 + .5)); if (a <= 0) return; const g = ctx.createRadialGradient(L.x, L.y, 10, L.x, L.y, 520); g.addColorStop(0, L.glow + ((L.col === '#ffffff' ? .14 : .26) * a).toFixed(3) + ')'); g.addColorStop(1, L.glow + '0)');
  ctx.save(); ctx.scale(1, .45); ctx.translate(0, L.y * (1 / .45 - 1)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H / .45); ctx.restore();
}
function line1(t) {                                                // higher: letters float up into place
  const L = LINES[0], ls = letters(L), n = ls.length; lineGlow(L, L.a, t);
  ls.forEach((o, i) => {
    const t0 = L.a + (L.b - L.a) * i / n * .92, p = prog(t, t0, t0 + .32); if (p <= 0) return;
    const rise = (1 - ease.outBack(p)) * 120, bob = Math.sin(t * 3 + i * .55) * 5 - ease.out(prog(t, L.b, L.b + 1)) * 0;
    drawLetter(o.ch, o.x, L.y + rise + bob, L.k, L.col, .6 + .4 * ease.outBack(p), 0, ease.out(p));
  });
}
function line2(t) {                                                // normal: slams in as one block, then wobbles ("strange")
  const L = LINES[1], ls = letters(L); lineGlow(L, L.a, t);
  ls.forEach((o, i) => {
    const t0 = L.a - .05 + i * .035, p = prog(t, t0, t0 + .22); if (p <= 0) return;
    const sc = 1 + 1.1 * (1 - ease.outBack(p)), wob = Math.sin(t * 9 + i * 1.1) * 7 * (1 - ease.out(prog(t, L.b, L.b + .8)) * .65), rot = Math.sin(t * 7 + i) * .04;
    drawLetter(o.ch, o.x, L.y + wob, L.k, L.col, sc, rot, ease.out(p * 1.6));
  });
}
function line3(t) {                                                // lower: two syllables drop in with an impact each
  const L = LINES[2], ls = letters(L); lineGlow(L, E.com, t);
  ls.forEach((o, i) => {
    const t0 = i < SPLIT ? E.com : E.ments, p = prog(t, t0, t0 + .5); if (p <= 0) return;
    const fall = -(1 - ease.outBounce(p)) * 620, land = prog(t, t0 + .3, t0 + .5), breathe = Math.sin(t * 2.2 + i * .4) * 3 * ease.out(prog(t, E.finale, E.finale + .6));
    drawLetter(o.ch, o.x, L.y + fall + breathe, L.k, L.col, 1 + .08 * Math.sin(land * Math.PI), 0, Math.min(1, p * 4));
  });
  for (const [t0, x0, x1] of [[E.com, ls[0].x - ls[0].w, ls[SPLIT - 1].x + ls[SPLIT - 1].w], [E.ments, ls[SPLIT].x - ls[SPLIT].w, ls[ls.length - 1].x + ls[ls.length - 1].w]]) {
    if (t < t0 + .28 || t > t0 + 1.1) continue; const a = prog(t, t0 + .28, t0 + 1.1);                // dust puffs along the landing line
    const r = rng(Math.round(t0 * 100)); for (let j = 0; j < 12; j++) { const px = lerp(x0, x1, r()), dir = r() < .5 ? -1 : 1, d = a * (40 + r() * 90) * dir, up = a * (30 + r() * 70), s = 10 + r() * 16;
      ctx.save(); ctx.globalAlpha = (1 - a) * .55; ctx.fillStyle = '#9aa0ab'; ctx.fillRect(px + d, L.y + 130 - up, s, s); ctx.restore(); }
  }
}

// ------------------------------------------------------------------ post-processing
const _S = canvasOf(W, H), _R = canvasOf(W, H), _G = canvasOf(W, H), _B = canvasOf(W, H), _N = canvasOf(256, 256);
(() => { const g = _N.getContext('2d'), im = g.createImageData(256, 256), r = rng(9); for (let i = 0; i < 256 * 256; i++) { const v = Math.floor(r() * 255); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); })();
function post(t) {
  _S.getContext('2d').drawImage(cv, 0, 0);
  const split = (c, col) => { const g = c.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.drawImage(_S, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; };
  split(_R, '#ff0000'); split(_G, '#00ff00'); split(_B, '#0000ff');
  const hit = [E.l2a, E.com, E.ments].reduce((p, h) => p + (t >= h - .03 ? Math.exp(-(t - h) * 11) : 0), 0), d = 1.3 + 9 * hit;      // chromatic aberration, pulses on the three hits
  ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(_R, -d, -d * .3); ctx.drawImage(_G, 0, 0); ctx.drawImage(_B, d, d * .3);
  ctx.filter = 'blur(14px) brightness(1.15)'; ctx.globalAlpha = .38; ctx.drawImage(_S, 0, 0);             // bloom
  ctx.filter = 'blur(46px) brightness(1.25)'; ctx.globalAlpha = .30; ctx.drawImage(_S, 0, 0);
  ctx.restore(); ctx.filter = 'none'; ctx.globalAlpha = 1;
  const f = Math.max(0, 1 - (t - E.finale) * 5); if (t >= E.finale && f > 0) { ctx.fillStyle = `rgba(255,255,255,${(.32 * f).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }   // flash on the resolve
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, W * .62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.72)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);   // vignette
  const fr = Math.floor(t * 30), ox = (fr * 97) % 256, oy = (fr * 57) % 256; ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .13;   // film grain
  for (let x = -ox; x < W; x += 256) for (let y = -oy; y < H; y += 256) ctx.drawImage(_N, x, y); ctx.restore();
  const fade = Math.min(prog(t, 0, .25), 1 - prog(t, E.end - .35, E.end)); if (fade < 1) { ctx.fillStyle = `rgba(0,0,0,${(1 - fade).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
}

function draw(t) {
  const push = 1 + .045 * ease.inOut(prog(t, 0, E.end)), shk = shakeOf(t, [[E.l2a, 7, 10], [E.com, 16, 7], [E.ments, 20, 7]]);
  ctx.save(); ctx.translate(W / 2 + shk[0], H / 2 + shk[1]); ctx.scale(push, push); ctx.translate(-W / 2, -H / 2);
  background(t); line1(t); line2(t); line3(t);
  if (t > E.finale) { sparkles(LINES[2].x, LINES[2].y, t, 3, 14, 520, '#ffffff'); sparkles(LINES[1].x, LINES[1].y, t, 4, 8, 330, '#ffff55'); sparkles(LINES[0].x, LINES[0].y, t, 5, 8, 400, '#ffffff'); }
  ctx.restore();
  post(t);
}
