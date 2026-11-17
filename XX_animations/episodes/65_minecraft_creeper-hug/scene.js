// Episode 65 - funny Minecraft short: "Why do creepers explode? Because nobody gives them a hug." Stickman hugs a creeper (boom), then a thunderstorm: lightning makes a
// charged creeper that explodes twice as strong (power 6 vs 3). Creeper = original entity texture as 3D box model. Ends with a question (yes/no) and a subscribe button.
const E = TL.events, C = TL.cues;
const GY = 1180, CXC = 840;
const caps = buildCaptions([
  { cue: 'e1', text: 'Why do creepers explode? Because nobody gives them a hug.' }, { cue: 'e2', text: 'Come here, buddy!' }, { cue: 'e3', text: 'Aww. That did not go well.' },
  { cue: 'e4', text: 'I regret everything.' }, { cue: 'e5', text: 'In a thunderstorm it gets worse. A charged creeper explodes twice as strong.' },
  { cue: 'e6', text: 'Noted. Never hugging again.' }, { cue: 'e7', text: 'Would you hug a creeper? Comment yes or no, and subscribe!' },
]);
const CREEPER = sw => [
  { x0: -4, y0: 0, z0: 2, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: 4, a: sw } }, { x0: 0, y0: 0, z0: 2, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: 4, a: -sw } },
  { x0: -4, y0: 0, z0: -6, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: -4, a: -sw } }, { x0: 0, y0: 0, z0: -6, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: -4, a: sw } },
  { x0: -4, y0: 6, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 }, { x0: -4, y0: 18, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
];
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('');
const rain = Array.from({ length: 90 }, (_, i) => { const r = rng(40 + i); return { x: r() * 1200 - 60, y: r() * 1900, sp: 1400 + r() * 700, l: 40 + r() * 50 }; });
const stormK = t => ease.inOut(prog(t, E.storm, E.storm + .9));
function sky(t) {
  const k = stormK(t), g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, mix('#4f9cff', '#232a38', k)); g.addColorStop(1, mix('#bfe3ff', '#59647a', k)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = `rgba(${Math.round(lerp(255, 70, k))},${Math.round(lerp(255, 78, k))},${Math.round(lerp(255, 92, k))},.9)`;
  for (const [x, y, w] of [[60, 420, 260], [640, 340, 320], [380, 600, 200]]) { const xx = (x + t * 8) % (W + 300) - 150; ctx.fillRect(xx, y, w, 42); ctx.fillRect(xx + 40, y - 34, w * .55, 36); }
  ctx.imageSmoothingEnabled = false; if (!sky.tg) sky.tg = tint(IMG.grass, '#79c05a');
  for (let c = 0; c < 13; c++) { ctx.drawImage(sky.tg, c * 90, GY, 91, 91); for (let r = 1; r < 9; r++) ctx.drawImage(tex('dirt', 90), c * 90, GY + r * 90, 91, 91); }
  if (k > 0) { ctx.fillStyle = `rgba(10,14,28,${.28 * k})`; ctx.fillRect(0, 0, W, H); }
}
function crater(x, rx) { ctx.fillStyle = '#2a1d12'; ctx.beginPath(); ctx.ellipse(x, GY + 14, rx, rx * .22, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#1a120b'; ctx.beginPath(); ctx.ellipse(x, GY + 18, rx * .7, rx * .14, 0, 0, 7); ctx.fill(); }
function rainFx(t) { const k = stormK(t); if (k <= 0) return; ctx.save(); ctx.strokeStyle = `rgba(190,210,255,${.55 * k})`; ctx.lineWidth = 3; for (const d of rain) { const y = (d.y + t * d.sp) % (GY + 100), x = d.x - y * .25; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - d.l * .25, y + d.l); ctx.stroke(); } ctx.restore(); }
function bolt(t) {
  const a = t - E.bolt; if (a < 0 || a > .35) return; const r = rng(Math.floor(a * 30) + 3), pts = [[900, 0]]; for (let i = 1; i <= 9; i++) pts.push([900 + (r() - .5) * 110, i * (GY - 400) / 9]);
  ctx.save(); ctx.lineJoin = 'round'; ctx.shadowColor = '#9fd0ff'; ctx.shadowBlur = 40; for (const [c, w] of [['#9fd0ff', 22], ['#ffffff', 9]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); } ctx.restore();
}
function creeper(t, x, o = {}) {
  const sw = o.walk ? Math.sin(t * 11) * .6 : 0, sh = o.swell || 0, sc = 1 + .45 * sh, flash = sh > 0 ? (Math.floor(t * 8) % 2 ? .65 * sh : 0) : 0, bump = o.bump || 0;
  ctx.save(); if (o.charged) { const a = .35 + .15 * Math.sin(t * 14); glowBehind(x, GY - 200, 380, '#5fb4ff', a); ctx.filter = 'hue-rotate(72deg) saturate(1.6) brightness(1.35)'; }
  drawBoxes(x + bump, GY + 6, 16, CREEPER(sw), { img: IMG.creeper, yaw: -40, pitch: 8, scale: sc, flash, outline: .35 }); ctx.restore();
}
function sayMC(t, id, lines, hx, topY) { const s = C[id].speech; if (t >= s[0] - .05 && t < s[1] + .4) bubble(lines, hx, topY, ease.outBack(prog(t, s[0] - .05, s[0] + .13)) * (1 - prog(t, s[1] + .28, s[1] + .4))); }
function draw(t) {
  const shk = shakeOf(t, [[E.boom1, 22, 6], [E.bolt, 9, 9], [E.boom2, 42, 5]]); ctx.save(); ctx.translate(shk[0], shk[1]);
  sky(t);
  if (t >= E.boom1) crater(CXC, 150); if (t >= E.boom2) crater(900, 300);
  // ---- creepers
  if (t < E.boom1) { const sw = t >= E.hug ? ease.in(prog(t, E.hug, E.boom1)) : 0; creeper(t, CXC, { swell: sw, bump: t < E.run ? Math.sin(t * 3) * 3 : 0 }); }
  const walkT = prog(t, E.storm + .2, E.bolt - .1);
  if (t >= E.storm + .2 && t < E.boom2) { const x = lerp(1400, 900, ease.out(walkT)), sw = t >= E.hiss2 ? ease.in(prog(t, E.hiss2, E.boom2)) : 0; creeper(t, x, { walk: walkT < 1, charged: t >= E.bolt, swell: sw }); }
  bolt(t); rainFx(t);
  // ---- stickman
  const burnt = t >= E.boom1, run = prog(t, E.run, E.hug);
  let x = SXPOS(t), pose = { lean: 1 + Math.sin(t * 2), armF: [100, 6], armB: [100, 6], legF: [4, 0], legB: [-4, 0] }, face = { eyes: 'dot', mouth: 'big', look: 3 };
  if (t >= E.run && t < E.hug) { const sw = Math.sin(t * 10) * 24; pose = { lean: 6, armF: [100, 6], armB: [100, 6], legF: [sw, 14], legB: [-sw, 14] }; face = { eyes: 'happy', mouth: 'big', look: 4 }; }
  if (t >= E.hug && !burnt) { pose = { lean: 8, armF: [95, 0], armB: [95, 0], legF: [4, 0], legB: [-4, 0] }; face = { eyes: 'happy', mouth: 'smile', look: 4 }; }
  if (burnt) { pose = { lean: -2, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }; face = { eyes: t >= E.storm ? 'wide' : 'flat', mouth: t >= E.storm ? 'o' : 'frown', look: 0 }; if (t >= E.boom2 && t < E.boom2 + 1) face = { eyes: 'x', mouth: 'o', look: 0 }; }
  whiteStick(Object.assign({ x, y: GY, s: 1.7, dir: 1, pose, face, faceColor: burnt ? '#fff' : '#111' }, burnt ? { color: '#3a3a3a', headFill: '#3a3a3a' } : {}));
  if (burnt) for (let k = 0; k < 5; k++) { const ph = ((t - E.boom1) * 0.7 + k * .21) % 1; ctx.fillStyle = `rgba(70,70,75,${(1 - ph) * .7})`; ctx.fillRect(x - 30 + k * 16 + Math.sin(ph * 6 + k) * 10, GY - 400 - ph * 150, 22, 22); }
  // ---- explosions
  const src = [tex('dirt', 60), tex('grass', 60)];
  if (t >= E.boom1 && t < E.boom1 + 1.9) blast(CXC, GY - 120, E.boom1, t, src, 9);
  if (t >= E.boom2 && t < E.boom2 + 1.9) { blast(900, GY - 150, E.boom2, t, src, 9); blast(800, GY - 220, E.boom2 + .05, t, src, 14); blast(990, GY - 120, E.boom2 + .1, t, src, 21); }
  ctx.restore();
  const f1 = Math.max(0, 1 - (t - E.boom1) / .3) * (t >= E.boom1 ? 1 : 0), f2 = Math.max(0, 1 - (t - E.boom2) / .45) * (t >= E.boom2 ? 1 : 0), f3 = Math.max(0, 1 - (t - E.bolt) / .25) * (t >= E.bolt ? 1 : 0);
  if (f1 + f2 + f3 > 0) { ctx.fillStyle = `rgba(255,255,255,${Math.min(.8, .6 * f1 + .75 * f2 + .7 * f3)})`; ctx.fillRect(0, 0, W, H); }
  // ---- texts
  if (t < E.run + .3) { const a = 1 - prog(t, E.run - .2, E.run + .3); ctx.save(); ctx.globalAlpha *= a; mcText('WHY DO CREEPERS', 540, 280, { k: 8, color: '#ffffff', outline: true }); mcText('EXPLODE?', 540, 380, { k: 10, color: '#ffff55', outline: true }); ctx.restore(); }
  if (t >= E.boom2 + .25 && t < E.prompt) { const k = ease.outBack(prog(t, E.boom2 + .25, E.boom2 + .6)); ctx.save(); ctx.translate(540, 520); ctx.scale(k, k); mcText('TWICE AS STRONG!', 0, 0, { k: 8, color: '#ffff55', outline: true }); ctx.restore(); }
  sayMC(t, 'e2', ['Come here,', 'buddy!'], x, GY - 370); sayMC(t, 'e4', ['I regret', 'everything.'], x, GY - 370); sayMC(t, 'e6', ['Noted. Never', 'hugging again.'], x, GY - 370);
  drawCaptions(caps, t, { y: 1440, size: 56, maxW: 960, hi: '#ffff55', strokeW: 12 });
  commentPrompt(t, E.prompt + .3, 470, { title: 'HUG A CREEPER?', chips: [{ label: 'YES', color: '#2faa3c', size: 52 }, { label: 'NO WAY', color: '#d63a2f', size: 46 }], chipW: 330 });
  subscribeCTA(t, E.sub, 540, 1600, { click: 1.1 });
}
function SXPOS(t) { if (t < E.run) return 250; if (t < E.hug) return lerp(250, 615, ease.inOut(prog(t, E.run, E.hug))); if (t < E.boom1) return 615; return lerp(615, 400, ease.out(prog(t, E.boom1, E.boom1 + .5))); }
