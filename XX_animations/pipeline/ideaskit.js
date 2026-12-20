// ideaskit.js - format "Animating your Minecraft ideas" (inspired by the comment-card style of GarrettTheCarrot, own implementation).
// Intro title card -> one comment card + 2-3 s gag per idea (cut = black spiky burst) -> outro "drop your ideas".
// Usage in scene.js: const draw = ideasShow({ intro:'a0', outro:'z0', title:[...], ideas:[{cue,name,text,bg,gag(u,t,K)}], outroLines:[...], capsText:{cue:text}});
// Needs engine.js + mckit.js. Pure function of t.
const IK = {};
IK.px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
IK.circle = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
IK.stick = (o = {}) => whiteStick({
  x: o.x ?? 540, y: o.y ?? 1254, s: o.s ?? 2.0, dir: o.dir ?? 1, faceColor: '#111',
  pose: Object.assign({ lean: 0, armF: [40, 30], armB: [-30, 20], legF: [6, 0], legB: [-6, 0] }, o.pose || {}),
  face: Object.assign({ eyes: 'dot', mouth: 'smile', look: 0 }, o.face || {}), item: o.item,
});
IK.shadow = (x, y = 1350, w = 150, a = .16) => { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, w, 22, 0, 0, 7); ctx.fill(); ctx.restore(); };
IK.item = (name, x, y, size = 120, rot = 0, a = 1) => { ctx.save(); ctx.globalAlpha *= a; ctx.imageSmoothingEnabled = false; ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(tex(name, size), -size / 2, -size / 2, size, size); ctx.restore(); };
IK.gift = (x, y, s, c1 = '#d62828', c2 = '#ffd60a', rot = 0) => {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  IK.px(-s / 2, -s / 2, s, s, c1); IK.px(-s / 2, -s / 2, s, s * .16, 'rgba(255,255,255,.25)');
  IK.px(-s * .09, -s / 2, s * .18, s, c2); IK.px(-s / 2, -s * .09, s, s * .18, c2);
  IK.px(-s * .26, -s / 2 - s * .16, s * .24, s * .16, c2); IK.px(s * .02, -s / 2 - s * .16, s * .24, s * .16, c2);
  ctx.strokeStyle = '#000'; ctx.lineWidth = 4; ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
};
IK.heart = (x, y, s, full = 1) => {
  const P = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  for (let j = 0; j < P.length; j++) for (let i = 0; i < 7; i++) if (P[j][i] === 'X') IK.px(x + i * s, y + j * s, s + 1, s + 1, full ? (j < 1 || i < 2 && j < 3 ? '#ff7070' : '#d41f1f') : '#4a4a4a');
  ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
};
IK.creeper = (cx, cy, size) => {
  const P = ['GGGGGGGG', 'GGGGGGGG', 'GKKGGKKG', 'GKKGGKKG', 'GGGKKGGG', 'GGKKKKGG', 'GGKKKKGG', 'GGKGGKGG'], u = size / 8, r = rng(5);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { ctx.fillStyle = P[j][i] === 'K' ? '#0b1a0b' : ['#4fc23a', '#3fa82f', '#58cf44'][Math.floor(r() * 3)]; ctx.fillRect(cx - size / 2 + i * u, cy - size / 2 + j * u, u + 1, u + 1); }
};
IK.pig = (x, y, s, dir = 1, antlers = false) => {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  IK.px(-s * .5, -s * .35, s, s * .6, '#f4a9b5'); IK.px(-s * .45, s * .25, s * .18, s * .22, '#d98a98'); IK.px(s * .25, s * .25, s * .18, s * .22, '#d98a98');
  IK.px(s * .4, -s * .45, s * .5, s * .5, '#f4a9b5'); IK.px(s * .78, -s * .3, s * .2, s * .24, '#e68a9c');
  IK.px(s * .58, -s * .33, s * .07, s * .08, '#000'); IK.px(s * .72, -s * .33, s * .07, s * .08, '#000');
  if (antlers) { ctx.strokeStyle = '#6b3f1d'; ctx.lineWidth = s * .06; ctx.lineCap = 'round'; for (const dx of [.5, .75]) { ctx.beginPath(); ctx.moveTo(s * dx, -s * .45); ctx.lineTo(s * (dx - .06), -s * .8); ctx.lineTo(s * (dx + .08), -s * 1.0); ctx.moveTo(s * (dx - .06), -s * .7); ctx.lineTo(s * (dx - .2), -s * .85); ctx.stroke(); } }
  ctx.restore();
};
IK.tree = (x, y, s) => {
  IK.px(x - s * .09, y - s * .22, s * .18, s * .22, '#6b4423');
  [['#1f7a2e', .62, .2], ['#27913a', .5, .5], ['#2fa845', .36, .78]].forEach(([c, w, yy]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - s * w / 1, y - s * yy + s * .32); ctx.lineTo(x + s * w, y - s * yy + s * .32); ctx.lineTo(x, y - s * (yy + .38) + s * .32); ctx.closePath(); ctx.fill(); });
  IK.px(x - s * .05, y - s * 1.36, s * .1, s * .1, '#ffd60a');
};
IK.bubble = (x, y, txt, k = 6, a = 1) => {
  const w = mcWidth(txt, k) + 50, h = 8 * k + 40;
  ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 6;
  roundRect(x - w / 2, y - h / 2, w, h, 22); ctx.fill(); ctx.stroke();
  mcText(txt, x, y, { k, color: '#111', shadow: false }); ctx.restore();
};
IK.pop = (u, t0, d = .3) => ease.outBack(prog(u, t0, t0 + d));
IK.bob = (u, f = 6, a = 8) => Math.sin(u * f) * a;

function ideasShow(cfg) {
  const C = TL.cues, ids = cfg.ideas.map(x => x.cue);
  const T = ids.map(id => C[id].speech[0] - .1), TO = C[cfg.outro].speech[0] - .1, TI = C[cfg.intro].speech[0];
  const reacts = cfg.ideas.filter(x => x.react).map(x => x.react);
  const caps = buildCaptions([{ cue: cfg.intro, text: cfg.capsText[cfg.intro] }, ...cfg.ideas.flatMap(x => [{ cue: x.cue, text: cfg.capsText[x.cue] }, ...(x.react ? [{ cue: x.react, text: cfg.capsText[x.react], color: '#ffe14d' }] : [])]), { cue: cfg.outro, text: cfg.capsText[cfg.outro] }]);
  const star = (cx, cy, R, seed) => {
    const r = rng(seed), n = 22; ctx.fillStyle = '#000'; ctx.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, rr = i % 2 ? R * (.38 + r() * .12) : R * (.9 + r() * .2); ctx[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  };
  const burst = (t, t0, seed) => {
    const a = t - (t0 - .2); if (a < 0 || a > .45) return;
    const k = a < .2 ? ease.in(a / .2) : 1 - ease.out((a - .2) / .25);
    star(540, 960, 1700 * k, seed);
  };
  const card = (u, i, idea) => {
    const k = ease.outBack(prog(u, 0, .3)), y = 330 - (1 - k) * 330;
    ctx.save(); ctx.translate(540, y); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 7;
    roundRect(-450, -90, 900, 180, 34); ctx.fill(); ctx.stroke();
    IK.circle(-370, -20, 46, idea.col || ['#7c4dff', '#ff7043', '#26a69a', '#ec407a', '#5c6bc0', '#8d6e63'][i % 6]);
    ctx.fillStyle = '#fff'; ctx.font = '800 48px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((idea.name.replace('@', '')[0] || '?').toUpperCase(), -370, -18);
    ctx.textAlign = 'left'; ctx.fillStyle = '#777'; ctx.font = '600 34px sans-serif'; ctx.fillText(idea.name, -300, -58);
    ctx.fillStyle = '#111'; ctx.font = '700 52px sans-serif';
    const words = idea.text.split(' '), lines = []; let cur = '';
    for (const w of words) { if (ctx.measureText(cur + ' ' + w).width > 720 && cur) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
    lines.push(cur); lines.slice(0, 2).forEach((l, j) => ctx.fillText(l, -300, -2 + j * 58));
    ctx.restore();
  };
  const intro = t => {
    const u = t, k = ease.outBack(prog(u, 0, .4));
    if (cfg.introBg) cfg.introBg(t); else { ctx.fillStyle = '#bfe6ff'; ctx.fillRect(0, 0, W, H); IK.px(0, 1300, W, 700, '#7ed957'); IK.px(0, 1300, W, 30, '#5bbf3a'); }
    ctx.save(); ctx.translate(540, 400); ctx.scale(k, k);
    if (cfg.titleDraw) cfg.titleDraw(t, k); else cfg.title.forEach((l, i) => mcText(l[0], 0, -140 + i * 150, { k: l[1], color: l[2], outline: true }));
    ctx.restore();
    if (cfg.introAfter) cfg.introAfter(t); if (!cfg.introBg) IK.shadow(540); IK.stick(Object.assign({ pose: { armF: [150 + Math.sin(t * 9) * 25, 20], armB: [-30, 20] }, face: { eyes: 'happy', mouth: 'big' }, y: 1254 - Math.abs(Math.sin(t * 5)) * 20 }, cfg.introHero || {}));
  };
  const outro = (t, u) => {
    if (cfg.outroBg) cfg.outroBg(t); else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
    if (cfg.outroDraw) { cfg.outroDraw(t, u, TO); return; }
    const k = ease.outBack(prog(u, 0, .35));
    ctx.save(); ctx.translate(540, 480); ctx.scale(k, k);
    cfg.outroLines.forEach((l, i) => mcText(l[0], 0, -120 + i * 140, { k: l[1], color: l[2], outline: true }));
    ctx.restore();
    if (!cfg.outroBg) IK.shadow(540); IK.stick(Object.assign({ pose: { armF: [60, 90], armB: [-20, 20] }, face: { eyes: 'wide', mouth: 'o' }, y: 1254 }, cfg.outroHero || {}));
    IK.bubble(540, 770, '?', 10, prog(u, 1.0, 1.3));
    followButton(t, TO + 1.2, 1500, cfg.followLabel || 'FOLLOW + COMMENT!');
  };
  return function draw(t) {
    ctx.imageSmoothingEnabled = false;
    if (t < T[0]) intro(t);
    else if (t >= TO) outro(t, t - TO);
    else {
      let i = 0; for (let k = 0; k < T.length; k++) if (t >= T[k]) i = k;
      const u = t - T[i], idea = cfg.ideas[i];
      if (!idea.bg3d) { ctx.fillStyle = idea.bg || '#ffffff'; ctx.fillRect(0, 0, W, H); if (idea.floor !== false) IK.px(0, 1352, W, 600, idea.floorCol || '#f1f1f1'); }
      idea.gag(u, t, IK, idea.react ? C[idea.react].speech[0] - T[i] : 99);
      card(u, i, idea);
    }
    for (let k = 0; k < T.length; k++) burst(t, T[k], 11 + k);
    burst(t, TO, 99);
    drawCaptions(caps, t, { y: 1640, size: 76, maxW: 940 });
    mcText('XX_ANIMATIONS', 540, 1845, { k: 4, color: '#9a9a9a', alpha: .55, shadow: false });
  };
}
