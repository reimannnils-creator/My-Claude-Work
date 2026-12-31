// Episode 63 - funny Math short (Math Bites #34): "Socks in the dark" - with two colours, any 3 socks contain a matching pair (pigeonhole principle, checked below).
// Photos generated with Claude Hub (gpt_image_2) and cut out - rights: channel owner. Hook in the first frame, stickman reacts, question + subscribe at the end.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'c1', text: 'It is dark. Your drawer has red socks and blue socks.' }, { cue: 'c2', text: 'Wait, which one is which?' },
  { cue: 'c3', text: 'How many socks must you grab to be sure you have a matching pair?' }, { cue: 'c4', text: 'Uhh... all of them?' },
  { cue: 'c5', text: 'Just three! Two colors, three socks, so two of them must match.' }, { cue: 'c6', text: 'Wow! So why can I never find my sock?' },
  { cue: 'c7', text: 'Because the washing machine eats them. How many socks did you lose? Comment, and subscribe!' },
]);
{ let ok = true; for (const a of 'RB') for (const b of 'RB') for (const c of 'RB') ok = ok && (a === b || a === c || b === c); console.assert(ok, 'every 3 socks contain a pair'); console.assert('RB'[0] !== 'RB'[1], '2 socks can differ'); }
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
const DRAWER = [['sock_red', 270, 925, 1.35, 150], ['sock_blue', 560, 950, 1.75, 140], ['sock_red', 800, 915, 1.5, 150], ['sock_blue', 380, 1005, 1.65, 140], ['sock_red', 640, 1010, 1.3, 140], ['sock_blue', 830, 1000, 1.7, 135]];
const SLOT = [[210, 620], [540, 620], [870, 620]];
function bg() { ctx.fillStyle = '#02040a'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(540, 950, 60, 540, 950, 760); g.addColorStop(0, 'rgba(60,80,130,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
function drawer() {
  ctx.save(); ctx.fillStyle = '#3b2a1a'; roundRect(120, 850, 840, 230, 24); ctx.fill(); ctx.fillStyle = '#120c06'; roundRect(145, 870, 790, 190, 16); ctx.fill(); ctx.restore();
  for (const [n, x, y, rot, w] of DRAWER) photo(n, x, y, w, { rot, filter: 'brightness(.38) saturate(.75)', shadow: false });
  ctx.fillStyle = '#5a412a'; roundRect(420, 1075, 240, 26, 12); ctx.fill();                                    // handle
}
function slots(t) {
  const col = i => i === 0 ? 'sock_red' : i === 1 ? 'sock_blue' : (Math.floor(t * 2.2) % 2 ? 'sock_red' : 'sock_blue');
  const T = [E.g1, E.g2, E.g3], k0 = prog(t, E.ask, E.ask + .4);
  SLOT.forEach(([x, y], i) => {
    ctx.save(); ctx.globalAlpha *= k0; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 5; ctx.setLineDash([18, 12]); roundRect(x - 115, y - 150, 230, 300, 26); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - 85, y - 120, 26, 0, 7); ctx.fill(); text(String(i + 1), x - 85, y - 118, { size: 34, color: '#111', weight: '800' }); ctx.restore();
    if (t >= T[i]) { const k = ease.out(prog(t, T[i], T[i] + .3)), n = col(i), fx = lerp(540, x, k), fy = lerp(950, y, k); photo(n, fx, fy, 135 * (n === 'sock_blue' ? .93 : 1), { rot: lerp(1.5, 0, k) }); }
  });
  if (t >= E.match) {
    const m = Math.floor(t * 2.2) % 2 ? 0 : 1; const pulse = 1 + .04 * Math.sin((t - E.match) * 10);
    for (const i of [m, 2]) { const [x, y] = SLOT[i]; ctx.save(); ctx.strokeStyle = '#7CFF6B'; ctx.lineWidth = 10; ctx.shadowColor = '#7CFF6B'; ctx.shadowBlur = 20; roundRect(x - 118 * pulse, y - 153 * pulse, 236 * pulse, 306 * pulse, 28); ctx.stroke(); ctx.restore(); }
    withPop(t, E.match, 540, 815, () => text('MATCH!', 0, 0, { size: 92, color: G, stroke: '#000', strokeW: 16, glow: G, glowBlur: 24, weight: '900', rot: -.05 }), .4);
  }
}
function machine(t) {
  const k = ease.outBack(prog(t, E.wash, E.wash + .5)); if (k <= 0) return; const eat = [E.wash + 1.0, E.wash + 1.7, E.wash + 2.4], cnt = eat.filter(x => t >= x + .5).length;
  const sh = eat.some(x => t >= x + .45 && t < x + .8) ? Math.sin(t * 60) * 7 : 0;
  ctx.save(); ctx.translate(540 + sh, 640); ctx.scale(k, k);
  ctx.fillStyle = '#d6dce6'; roundRect(-190, -240, 380, 480, 30); ctx.fill(); ctx.fillStyle = '#aab3c2'; roundRect(-190, -240, 380, 90, 30); ctx.fill();
  ctx.fillStyle = '#5a6577'; for (const x of [-120, -70]) { ctx.beginPath(); ctx.arc(x, -195, 20, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#1b2230'; ctx.beginPath(); ctx.arc(0, 40, 135, 0, 7); ctx.fill(); ctx.strokeStyle = '#8a95a8'; ctx.lineWidth = 16; ctx.stroke();
  const gl = ctx.createRadialGradient(-30, 10, 10, 0, 40, 120); gl.addColorStop(0, 'rgba(120,180,255,.55)'); gl.addColorStop(1, 'rgba(20,40,90,.9)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 40, 118, 0, 7); ctx.fill();
  const open = eat.some(x => t >= x + .3 && t < x + .9) ? 1 : 0;                                          // hungry face in the drum: eyes + mouth
  ctx.fillStyle = '#fff'; for (const x of [-42, 42]) { ctx.beginPath(); ctx.arc(x, 5, 22, 0, 7); ctx.fill(); } ctx.fillStyle = '#000'; for (const x of [-38, 46]) { ctx.beginPath(); ctx.arc(x, 8 + open * 4, 9, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, 85, 46, 14 + open * 22, 0, 0, 7); ctx.fill(); ctx.restore();
  eat.forEach((x0, i) => { const a = prog(t, x0, x0 + .5); if (a > 0 && a < 1) { const px = lerp(i % 2 ? 900 : 180, 540, ease.in(a)), py = lerp(1000, 690, a) - Math.sin(a * Math.PI) * 220; photo(i % 2 ? 'sock_blue' : 'sock_red', px, py, 120 * (1 - a * .75), { rot: a * 7 }); } });
  if (cnt > 0) text('SOCKS EATEN: ' + cnt, 540, 930, { size: 52, color: '#fff', font: MONO, glow: R, glowBlur: 12 });
  if (cnt >= 1) { const b = t - (eat[cnt - 1] + .5); if (b < .9) { ctx.save(); ctx.globalAlpha *= 1 - b / .9; text('BURP!', 540 + 190, 450 - b * 60, { size: 70, color: Y, stroke: '#000', strokeW: 12, weight: '900', rot: .15 }); ctx.restore(); } }
}
function draw(t) {
  bg();
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #34', 540, 146, { size: 30, color: Y, alpha: .75 });
  const wash = t >= E.wash, askT = t >= E.prompt, three = t >= E.three;
  const title = wash ? 'WHERE DO THEY GO?' : three ? 'ANSWER: 3 SOCKS' : t >= E.ask ? 'GRAB HOW MANY?' : 'SOCKS IN THE DARK';
  text(title, 540, 300, { size: 62, color: three && !wash ? G : Y, glow: three && !wash ? G : Y, glowBlur: 16, weight: '800' });
  if (t < E.ask + .3) { const a = 1 - prog(t, E.ask, E.ask + .3); ctx.save(); ctx.globalAlpha *= a;
    photo('sock_red', 320, 600 + Math.sin(t * 2) * 10, 175, { rot: -.25 }); photo('sock_blue', 760, 600 + Math.sin(t * 2 + 1) * 10, 165, { rot: .25 });
    text('RED', 320, 820, { size: 46, color: '#ff5a4f', weight: '800' }); text('BLUE', 760, 820, { size: 46, color: '#5aa9ff', weight: '800' }); text('?', 540, 610, { size: 170, color: '#fff', weight: '900', glow: '#fff', glowBlur: 24 }); ctx.restore(); }
  ctx.save(); ctx.globalAlpha *= wash ? .12 : 1; drawer(); if (t >= E.ask) slots(t); ctx.restore();
  machine(t);
  if (!askT) {
    const mood = t >= E.wow ? 'shock' : t >= E.three ? 'cheer' : t >= E.ask ? 'think' : 'idle';
    funStick(t, 190, 1650, { s: 1.15, mood });
    sayBubble(t, C, 'c2', ['Which one is', 'which?'], 190, 1406, { size: 44 }); sayBubble(t, C, 'c4', ['Uhh... all', 'of them?'], 190, 1406, { size: 44 }); sayBubble(t, C, 'c6', ['Why can\'t I find', 'my sock?'], 190, 1406, { size: 44 });
  }
  drawCaptions(caps, t, { y: 1120, size: 62, maxW: 940, hi: Y, strokeW: 14 });
  commentPrompt(t, E.prompt + .2, 1330, { title: 'SOCKS YOU LOST?', chips: [{ label: '1 - 5', color: '#2faa3c', size: 44 }, { label: '5 - 10', color: '#e0b100', size: 44, dark: true }, { label: 'MORE!', color: '#d63a2f', size: 44 }], chipW: 270 });
  subscribeCTA(t, E.sub, 540, 1590, { click: 1.1 });
}
