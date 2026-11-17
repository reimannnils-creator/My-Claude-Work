// Episode 64 - funny Math short (Math Bites #35): "Why are manhole covers round?" - a square lid (side s) has diagonal s*sqrt(2) > s, so it can be tilted through its own opening;
// a circle is equally wide in every direction. Photos generated with Claude Hub (rights: channel owner). The stickman tests it and falls in.
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'd1', text: 'Why are manhole covers round?' }, { cue: 'd2', text: 'Because squares are scared of circles?' },
  { cue: 'd3', text: 'A square cover has a problem. Its diagonal is longer than its sides.' }, { cue: 'd4', text: 'Tilt it, and it slips straight through the hole.' },
  { cue: 'd5', text: 'Whoaaa! Help!' }, { cue: 'd6', text: 'A circle is equally wide in every direction. It can never fall in.' },
  { cue: 'd7', text: 'What else should be round? Comment your idea, and subscribe!' },
]);
console.assert(Math.abs(Math.hypot(1, 1) - Math.SQRT2) < 1e-12 && Math.SQRT2 > 1, 'diagonal > side');
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
const CX = 540, CY = 715, HS = 420, SX0 = 70, SX1 = 1010, SY0 = 420, SY1 = 1010;
const cracks = (() => { const r = rng(9); return Array.from({ length: 16 }, () => [SX0 + 30 + r() * (SX1 - SX0 - 60), SY0 + 20 + r() * (SY1 - SY0 - 40), r() * 6.28, 30 + r() * 70]); })();
function stage(t) {
  ctx.save(); ctx.fillStyle = '#26282d'; roundRect(SX0, SY0, SX1 - SX0, SY1 - SY0, 28); ctx.fill(); ctx.strokeStyle = '#4a4d55'; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 3; for (const [x, y, a, l] of cracks) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); } ctx.restore();
}
function hole(shape) { ctx.save(); ctx.fillStyle = '#030303'; ctx.shadowColor = '#000'; ctx.shadowBlur = 30; if (shape === 'sq') { ctx.fillRect(CX - HS / 2, CY - HS / 2, HS, HS); } else { ctx.beginPath(); ctx.arc(CX, CY, HS / 2, 0, 7); ctx.fill(); } ctx.restore(); }
function clipHole(fn, shape = 'sq') { ctx.save(); ctx.beginPath(); if (shape === 'sq') ctx.rect(CX - HS / 2, CY - HS / 2, HS, HS); else ctx.arc(CX, CY, HS / 2, 0, 7); ctx.clip(); fn(); ctx.restore(); }
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(540, 700, 100, 540, 700, 900); g.addColorStop(0, '#16181f'); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #35', 540, 146, { size: 30, color: Y, alpha: .75 });
  const ph = t >= E.round ? 3 : t >= E.sq ? 2 : 1, askT = t >= E.prompt;
  if (ph === 1) { text('WHY ARE MANHOLE', 540, 265, { size: 62, color: Y, glow: Y, glowBlur: 16, weight: '800' }); text('COVERS ROUND?', 540, 335, { size: 62, color: Y, glow: Y, glowBlur: 16, weight: '800' }); }
  else text(ph === 2 ? 'WHY NOT SQUARE?' : 'THE CIRCLE TRICK', 540, 300, { size: 62, color: Y, glow: Y, glowBlur: 16, weight: '800' });
  stage(t);
  const intro = ease.outBack(clamp(t / .5 + .35));
  // ---------- phase 1: the round cover, the stickman and his silly idea
  if (ph === 1) { glowBehind(CX, CY, 360, '#8aa0c0', .25); photo('manhole_round', CX, CY, 540 * intro, {}); funStick(t, 170, 990, { s: 1.0, mood: t >= C.d2.speech[0] ? 'think' : 'idle' }); sayBubble(t, C, 'd2', ['Squares are', 'scared of circles?'], 170, 768, { size: 42 }); }
  // ---------- phase 2: square cover on a square hole; the stickman steps on it, it tilts and he falls in
  if (ph === 2) {
    hole('sq');
    const walk = prog(t, E.tilt - .9, E.tilt), tl = ease.inOut(prog(t, E.tilt, E.tilt + .55)), fall = prog(t, E.fall, E.fall + .8), sx = lerp(170, CX, ease.inOut(walk));
    const cover = (dy, sy) => photo('manhole_square', CX, CY + dy, HS, { sy, shadow: false });
    if (t < E.fall) { cover(0, 1 - .9 * tl); if (t < E.tilt + .55) funStick(t, sx, CY - 190 * (1 - .9 * tl) + 12 + (walk < 1 ? 275 * (1 - walk) : 0), { s: .95, mood: walk < 1 ? 'idle' : 'point' }); }
    else { clipHole(() => { cover(HS * 1.1 * fall * fall, .1); funStick(t, CX, CY - 190 + 12 + HS * 1.1 * fall * fall, { s: .95, mood: 'shock' }); }); }
    if (t >= E.scream) { clipHole(() => funStick(t, CX, CY + HS / 2 + 60 - 30 * Math.abs(Math.sin(t * 5)), { s: 1.15, mood: 'cheer' })); sayBubble(t, C, 'd5', ['Whoaaa!', 'Help!'], CX, CY - 140, { size: 44 }); }
    // diagonal marker while the narrator explains
    if (t >= E.sq && t < E.tilt) { const a = show(t, E.sq + .2, .5); ctx.save(); ctx.globalAlpha *= a; photo('manhole_square', CX, CY, HS, {}); ctx.restore(); }
    const d = show(t, E.diag, .5); if (d > 0 && t < E.tilt + .2) { ctx.save(); ctx.globalAlpha *= d; ctx.strokeStyle = Y; ctx.lineWidth = 8; ctx.shadowColor = Y; ctx.shadowBlur = 14; ctx.setLineDash([24, 12]); ctx.beginPath(); ctx.moveTo(CX - HS / 2, CY - HS / 2); ctx.lineTo(CX + HS / 2, CY + HS / 2); ctx.stroke(); ctx.restore(); }
    const lab = show(t, E.sq + .6); if (lab > 0 && t < E.tilt + .2) { ctx.save(); ctx.globalAlpha *= lab; textRuns([{ s: 'side 1', color: '#fff' }, { s: '   diagonal 1.41', color: Y }], 540, 1058, 46, MONO); ctx.restore(); }
  }
  // ---------- phase 3: the circle is equally wide everywhere
  if (ph === 3) {
    hole('ci'); const a = t * 1.3, nx = Math.cos(a), ny = Math.sin(a), r = HS / 2;
    photo('manhole_round', CX, CY, HS, { rot: t * .25, shadow: false });
    ctx.save(); ctx.beginPath(); ctx.rect(SX0, SY0, SX1 - SX0, SY1 - SY0); ctx.clip(); ctx.strokeStyle = Y; ctx.lineWidth = 7; ctx.shadowColor = Y; ctx.shadowBlur = 14; for (const sgn of [1, -1]) { const px = CX + nx * r * sgn, py = CY + ny * r * sgn; ctx.beginPath(); ctx.moveTo(px - ny * 300, py + nx * 300); ctx.lineTo(px + ny * 300, py - nx * 300); ctx.stroke(); } ctx.restore();
    const lab = show(t, E.same); text('width = always 1', 540, 1058, { size: 50, color: Y, font: MONO, alpha: lab });
    if (t >= E.round + .5) funStick(t, 900, 990, { s: 1.0, mood: 'cheer' });
  }
  drawCaptions(caps, t, { y: 1165, size: 62, maxW: 940, hi: Y, strokeW: 14 });
  commentPrompt(t, E.prompt + .3, 1330, { title: 'WHAT SHOULD BE ROUND?', chips: [{ label: 'TVs', color: '#2a7fd4', size: 46 }, { label: 'BOOKS', color: '#2faa3c', size: 44 }, { label: 'BEDS', color: '#d63a2f', size: 46 }], chipW: 270 });
  subscribeCTA(t, E.sub, 540, 1590, { click: 1.1 });
}
