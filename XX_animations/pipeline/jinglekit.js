// "Animating your strange com-ments." intro for the comment shorts (any canvas size). Load after engine.js + mckit.js; needs textures deepslate, cobble, torch, font.
//   JT                event times of the jingle (identical to episodes/35_minecraft_comments-jingle/timeline.json events; audio: A.add_jingle)
//   drawJingle(t)     draws the whole intro for 0 <= t <= JT.end (background, three lines, post-processing, fade out at the end)
//   jingleFadeIn(t)   black overlay that fades out right after the jingle: call it LAST in draw(t) of the episode
//   commentCard(t, o) YouTube-style comment card: o = {t0, t1, handle, lines, ago, y, h}
const JT = { l1a: .38, l1b: 1.30, l2a: 1.37, l2b: 2.02, l3a: 2.11, l3b: 2.68, com: 2.11, ments: 2.46, finale: 2.68, end: 4.28 };
const win = (t, a, b, fi = .5, fo = .5) => prog(t, a, a + fi) * (1 - prog(t, b - fo, b));   // fade in at a, out at b (same as mathkit.js)
const _JR = rng(35), _JW = W, _JH = H, _VERT = H > W;
const _BUB = Array.from({ length: 16 }, () => ({ x: _JR() * _JW, ph: _JR(), sp: 14 + _JR() * 26, sz: 46 + _JR() * 70, a: .08 + _JR() * .14, sw: _JR() * 6.28 }));
const _EMB = Array.from({ length: 34 }, () => ({ x: _JR() * _JW, ph: _JR(), sp: 40 + _JR() * 70, sz: 4 + _JR() * 6, sw: _JR() * 6.28 }));
const _fit = (s, kmax) => Math.min(kmax, Math.floor((_JW * .88) / mcWidth(s, 1)));
const JLINES = _VERT ? [
  { s: 'Animating your', k: _fit('Animating your', 14), y: H * .36, x: W * .5 - 20, col: '#ffffff', glow: 'rgba(255,255,255,', a: JT.l1a, b: JT.l1b },
  { s: 'strange', k: _fit('strange', 20), y: H * .47, x: W * .5, col: '#ffff55', glow: 'rgba(255,255,85,', a: JT.l2a, b: JT.l2b },
  { s: 'com-ments.', k: _fit('com-ments.', 18), y: H * .59, x: W * .5 + 14, col: '#55ff55', glow: 'rgba(85,255,85,', a: JT.l3a, b: JT.l3b },
] : [
  { s: 'Animating your', k: 17, y: H * .27, x: W * .484, col: '#ffffff', glow: 'rgba(255,255,255,', a: JT.l1a, b: JT.l1b },
  { s: 'strange', k: 22, y: H * .5, x: W * .5, col: '#ffff55', glow: 'rgba(255,255,85,', a: JT.l2a, b: JT.l2b },
  { s: 'com-ments.', k: 26, y: H * .745, x: W * .516, col: '#55ff55', glow: 'rgba(85,255,85,', a: JT.l3a, b: JT.l3b },
];
const _SPLIT = 4;
function _commentBubble(x, y, s, a) {
  ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#fff'; const u = s / 10;
  ctx.fillRect(x - 5 * u, y - 4 * u, 10 * u, 7 * u); ctx.fillRect(x - 4 * u, y - 5 * u, 8 * u, 9 * u); ctx.fillRect(x - 4 * u, y + 3 * u, 3 * u, 2 * u); ctx.fillRect(x - 4 * u, y + 5 * u, 2 * u, u);
  ctx.fillStyle = '#000'; for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 2.6 * u - u * .6, y - u * .6, 1.4 * u, 1.4 * u); ctx.restore();
}
function _jBackground(t) {
  ctx.fillStyle = '#05050a'; ctx.fillRect(0, 0, W, H);
  const T = 120, drift = (t * 10) % T, tile = tex('deepslate', 120); ctx.imageSmoothingEnabled = false;
  for (let r = -1; r < H / T + 1; r++) for (let c = -1; c < W / T + 2; c++) ctx.drawImage(tile, c * T - drift * .5, r * T - drift * .25, T + 1, T + 1);
  ctx.fillStyle = 'rgba(2,2,10,.74)'; ctx.fillRect(0, 0, W, H);
  for (const b of _BUB) { const y = H + 100 - ((t * b.sp + b.ph * (H + 200)) % (H + 200)); _commentBubble(b.x + Math.sin(t * .8 + b.sw) * 30, y, b.sz, b.a); }
  const ty = _VERT ? H * .47 : H * .43;
  for (const [x, sd] of [[_VERT ? 80 : 190, 1], [_VERT ? W - 80 : W - 190, 2]]) {
    const fl = .85 + .15 * Math.sin(t * 17 + sd * 3) * Math.sin(t * 7.3 + sd);
    const g = ctx.createRadialGradient(x, ty, 10, x, ty, 520); g.addColorStop(0, `rgba(255,170,60,${(.34 * fl).toFixed(3)})`); g.addColorStop(1, 'rgba(255,120,20,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('torch', 128), x - 90, ty - 130, 180, 360);
  }
  ctx.fillStyle = '#ffb347'; for (const e of _EMB) { const y = H + 20 - ((t * e.sp + e.ph * (H + 40)) % (H + 40)); ctx.globalAlpha = .55 * (.5 + .5 * Math.sin(t * 5 + e.sw)); ctx.fillRect(e.x + Math.sin(t + e.sw) * 40, y, e.sz, e.sz); } ctx.globalAlpha = 1;
  for (let c = 0; c < W / 96 + 1; c++) ctx.drawImage(tex('cobble', 96), c * 96, H - 70, 97, 97); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H - 70, W, 70);
}
function _jLetters(L) { const w = [...L.s].map(ch => mcWidth(ch, L.k)), tot = w.reduce((p, c) => p + c, 0); let cx = L.x - tot / 2; return [...L.s].map((ch, i) => { const o = { ch, x: cx + w[i] / 2, w: w[i] }; cx += w[i]; return o; }); }
function _jLetter(ch, x, y, k, col, sc = 1, rot = 0, alpha = 1) { if (alpha <= 0 || sc <= 0) return; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc); mcText(ch, 0, 0, { k, color: col, outline: true, alpha }); ctx.restore(); }
function _jGlow(L, t0, t) {
  const a = ease.out(prog(t, t0, t0 + .5)); if (a <= 0) return; const g = ctx.createRadialGradient(L.x, L.y, 10, L.x, L.y, 520); g.addColorStop(0, L.glow + ((L.col === '#ffffff' ? .14 : .26) * a).toFixed(3) + ')'); g.addColorStop(1, L.glow + '0)');
  ctx.save(); ctx.scale(1, .45); ctx.translate(0, L.y * (1 / .45 - 1)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H / .45); ctx.restore();
}
function _jLine1(t) {
  const L = JLINES[0], ls = _jLetters(L), n = ls.length; _jGlow(L, L.a, t);
  ls.forEach((o, i) => { const t0 = L.a + (L.b - L.a) * i / n * .92, p = prog(t, t0, t0 + .24); if (p <= 0) return; _jLetter(o.ch, o.x, L.y + (1 - ease.outBack(p)) * 120 + Math.sin(t * 3 + i * .55) * 5, L.k, L.col, .6 + .4 * ease.outBack(p), 0, ease.out(p)); });
}
function _jLine2(t) {
  const L = JLINES[1], ls = _jLetters(L); _jGlow(L, L.a, t);
  ls.forEach((o, i) => { const t0 = L.a - .05 + i * .025, p = prog(t, t0, t0 + .18); if (p <= 0) return; _jLetter(o.ch, o.x, L.y + Math.sin(t * 9 + i * 1.1) * 7 * (1 - ease.out(prog(t, L.b, L.b + .8)) * .65), L.k, L.col, 1 + 1.1 * (1 - ease.outBack(p)), Math.sin(t * 7 + i) * .04, ease.out(p * 1.6)); });
}
function _jLine3(t) {
  const L = JLINES[2], ls = _jLetters(L); _jGlow(L, JT.com, t);
  ls.forEach((o, i) => {
    const t0 = i < _SPLIT ? JT.com : JT.ments, p = prog(t, t0, t0 + .4); if (p <= 0) return;
    const land = prog(t, t0 + .24, t0 + .4), breathe = Math.sin(t * 2.2 + i * .4) * 3 * ease.out(prog(t, JT.finale, JT.finale + .6));
    _jLetter(o.ch, o.x, L.y - (1 - ease.outBounce(p)) * 560 + breathe, L.k, L.col, 1 + .08 * Math.sin(land * Math.PI), 0, Math.min(1, p * 4));
  });
  for (const [t0, a0, a1] of [[JT.com, 0, _SPLIT - 1], [JT.ments, _SPLIT, ls.length - 1]]) {
    if (t < t0 + .22 || t > t0 + .9) continue; const a = prog(t, t0 + .22, t0 + .9), x0 = ls[a0].x - ls[a0].w, x1 = ls[a1].x + ls[a1].w;
    const r = rng(Math.round(t0 * 100)); for (let j = 0; j < 12; j++) { const px = lerp(x0, x1, r()), dir = r() < .5 ? -1 : 1, d = a * (40 + r() * 90) * dir, up = a * (30 + r() * 70), s = 10 + r() * 16; ctx.save(); ctx.globalAlpha = (1 - a) * .55; ctx.fillStyle = '#9aa0ab'; ctx.fillRect(px + d, L.y + 90 - up, s, s); ctx.restore(); }
  }
}
const _JS = canvasOf(W, H), _JRc = canvasOf(W, H), _JG = canvasOf(W, H), _JB = canvasOf(W, H), _JN = canvasOf(256, 256);
(() => { const g = _JN.getContext('2d'), im = g.createImageData(256, 256), r = rng(9); for (let i = 0; i < 256 * 256; i++) { const v = Math.floor(r() * 255); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); })();
function _jPost(t) {
  _JS.getContext('2d').drawImage(cv, 0, 0);
  const split = (c, col) => { const g = c.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.drawImage(_JS, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; };
  split(_JRc, '#ff0000'); split(_JG, '#00ff00'); split(_JB, '#0000ff');
  const hit = [JT.l2a, JT.com, JT.ments].reduce((p, h) => p + (t >= h - .03 ? Math.exp(-(t - h) * 11) : 0), 0), d = (1.3 + 9 * hit) * (_VERT ? .7 : 1);
  ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(_JRc, -d, -d * .3); ctx.drawImage(_JG, 0, 0); ctx.drawImage(_JB, d, d * .3);
  ctx.filter = 'blur(14px) brightness(1.15)'; ctx.globalAlpha = .38; ctx.drawImage(_JS, 0, 0);
  ctx.filter = 'blur(46px) brightness(1.25)'; ctx.globalAlpha = .30; ctx.drawImage(_JS, 0, 0);
  ctx.restore(); ctx.filter = 'none'; ctx.globalAlpha = 1;
  const f = Math.max(0, 1 - (t - JT.finale) * 5); if (t >= JT.finale && f > 0) { ctx.fillStyle = `rgba(255,255,255,${(.32 * f).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .62); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.72)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  const fr = Math.floor(t * 30), ox = (fr * 97) % 256, oy = (fr * 57) % 256; ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .13;
  for (let x = -ox; x < W; x += 256) for (let y = -oy; y < H; y += 256) ctx.drawImage(_JN, x, y); ctx.restore();
  const fade = Math.min(prog(t, 0, .25), 1 - prog(t, JT.end - .35, JT.end)); if (fade < 1) { ctx.fillStyle = `rgba(0,0,0,${(1 - fade).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
}
function drawJingle(t) {
  const push = 1 + .045 * ease.inOut(prog(t, 0, JT.end)), shk = shakeOf(t, [[JT.l2a, 7, 10], [JT.com, 16, 7], [JT.ments, 20, 7]]);
  ctx.save(); ctx.translate(W / 2 + shk[0], H / 2 + shk[1]); ctx.scale(push, push); ctx.translate(-W / 2, -H / 2);
  _jBackground(t); _jLine1(t); _jLine2(t); _jLine3(t);
  if (t > JT.finale) { const L = JLINES; sparkles(L[2].x, L[2].y, t, 3, 14, W * .27, '#ffffff'); sparkles(L[1].x, L[1].y, t, 4, 8, W * .17, '#ffff55'); sparkles(L[0].x, L[0].y, t, 5, 8, W * .2, '#ffffff'); }
  ctx.restore();
  _jPost(t);
}
function jingleFadeIn(t) { const a = 1 - prog(t, JT.end, JT.end + .35); if (a > 0) { ctx.fillStyle = `rgba(0,0,0,${a.toFixed(3)})`; ctx.fillRect(0, 0, W, H); } }

// ------------------------------------------------------------------ comment card (YouTube dark style, no emoji)
function commentCard(t, o) {
  const x = 70, w = W - 140, y = o.y ?? 225, lines = o.lines, size = o.size ?? 46, h = o.h ?? (150 + lines.length * (size * 1.25) + 90);
  if (t < o.t0 || t > o.t1 + .45) return;
  const kin = ease.outBack(prog(t, o.t0, o.t0 + .4)), kout = ease.in(prog(t, o.t1, o.t1 + .4));
  ctx.save(); ctx.translate(W / 2, y + h / 2); ctx.scale(kin * (1 - kout * .4), kin * (1 - kout * .4)); ctx.globalAlpha *= 1 - kout; ctx.translate(-W / 2, -(y + h / 2));
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 10; ctx.fillStyle = '#212121'; roundRect(x, y, w, h, 28); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#3d3d3d'; ctx.lineWidth = 3; ctx.stroke();
  const hue = [...o.handle].reduce((p, c) => p + c.charCodeAt(0), 0) % 360; ctx.fillStyle = `hsl(${hue},55%,45%)`; ctx.beginPath(); ctx.arc(x + 84, y + 84, 48, 0, 7); ctx.fill();
  text(o.handle.replace('@', '')[0].toUpperCase(), x + 84, y + 88, { size: 52, color: '#fff' });
  text(o.handle, x + 156, y + 66, { size: 38, align: 'left', color: '#fff' });
  text(o.ago || '2 days ago', x + 156, y + 112, { size: 28, align: 'left', color: '#aaaaaa', weight: '600' });
  lines.forEach((l, i) => text(l, x + 44, y + 190 + i * size * 1.25, { size, align: 'left', color: '#f1f1f1', weight: '600' }));
  text('Reply', x + 44, y + h - 46, { size: 32, align: 'left', color: '#d0d0d0', weight: '600' });
  ctx.restore();
}
