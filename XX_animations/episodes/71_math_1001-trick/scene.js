// Episode 71 - Math Bites #36 "The 1001 trick": 472 written twice (472472) / 7 / 11 / 13 = 472, because 7 x 11 x 13 = 1001 and abc abc = abc x 1001. All numbers are asserted in build_audio.py (and here).
const E = TL.events, C = TL.cues;
console.assert(7 * 11 * 13 === 1001 && 472 * 1001 === 472472 && 472472 / 7 === 67496 && 67496 / 11 === 6136 && 6136 / 13 === 472, 'arithmetic');
const caps = buildCaptions([
  { cue: 'm1', text: 'Pick any three-digit number.' }, { cue: 'm2', text: 'Four seven two.' }, { cue: 'm3', text: 'Write it twice.' },
  { cue: 'm4', text: 'Now divide by seven, then eleven, then thirteen.' }, { cue: 'm5', text: 'Wait. What?!' },
  { cue: 'm6', text: 'Because seven times eleven times thirteen is one thousand and one. And writing a number twice multiplies it by one thousand and one.' },
  { cue: 'm7', text: 'Which number did you pick? Comment it, and subscribe!' },
]);
const SX0 = 70, SX1 = 1010, SY0 = 420, SY1 = 1010;
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d));
const cnt = (t, t0, dt, n) => Math.max(0, Math.min(n, Math.floor((t - t0) / dt) + 1));      // typewriter: characters visible
function runsAt(runs, vis, cx, y, size, extra = {}) {                                         // monospace runs laid out for their full width, only the first vis[i] characters drawn
  const w = runs.map(r => measure(r.s, size, 'bold', MONO)); let x = cx - w.reduce((a, b) => a + b, 0) / 2;
  runs.forEach((r, i) => { const s = r.s.slice(0, vis[i] ?? r.s.length); if (s) text(s, x, y, { size, font: MONO, color: r.color, glow: r.glow === false ? null : (r.glow ?? r.color), glowBlur: 16, align: 'left', ...extra }); x += w[i]; });
}
function panel() { ctx.save(); ctx.fillStyle = '#12141a'; roundRect(SX0, SY0, SX1 - SX0, SY1 - SY0, 28); ctx.fill(); ctx.strokeStyle = '#2d3039'; ctx.lineWidth = 6; ctx.stroke(); ctx.restore(); }
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); const g = ctx.createRadialGradient(540, 700, 100, 540, 700, 900); g.addColorStop(0, '#16181f'); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #36', 540, 146, { size: 30, color: Y, alpha: .75 });
  const ex = t >= E.explain;
  if (t < E.d1 - .1) { text('PICK ANY', 540, 265, { size: 62, color: Y, glow: Y, glowBlur: 16, weight: '800' }); text('3-DIGIT NUMBER', 540, 335, { size: 62, color: Y, glow: Y, glowBlur: 16, weight: '800' }); }
  else text(ex ? 'WHY IT WORKS' : 'THE 1001 TRICK', 540, 300, { size: 62, color: Y, glow: Y, glowBlur: 16, weight: '800' });
  panel();
  // ---------- calculator: number, written twice, divided by 7, 11, 13
  const fc = 1 - prog(t, E.explain - .05, E.explain + .25);
  if (fc > 0) {
    ctx.save(); ctx.globalAlpha *= fc;
    const n1 = cnt(t, E.d1, .25, 3), n2 = t >= E.twice ? cnt(t, E.twice, .11, 3) : 0;
    if (n1 === 0 && Math.floor(t * 2.2) % 2 === 0) text('_ _ _', 540, 585, { size: 150, font: MONO, color: '#555a66' });          // blinking cursor before the number is typed
    runsAt([{ s: '472', color: Y }, { s: '472', color: G }], [n1, n2], 540, 585, 150);
    [[E.op7, '÷ 7  = ', '67496'], [E.op11, '÷ 11 = ', '6136'], [E.op13, '÷ 13 = ', '472']].forEach(([t0, a, b], i) => {
      const k = show(t, t0, .3); if (k <= 0) return; ctx.save(); ctx.globalAlpha *= k;
      runsAt([{ s: a, color: '#ffffff', glow: false }, { s: b, color: i === 2 ? Y : B }], [], 540, 745 + i * 115, i === 2 ? 100 : 84); ctx.restore();
    });
    if (t >= E.op13) { ring(790, 745 + 230, E.op13 + .1, t, Y, 230, 1.0, 7); ring(790, 745 + 230, E.op13 + .3, t, G, 170, 1.0, 5); }
    ctx.restore();
  }
  // ---------- why: 7 x 11 x 13 = 1001, and writing it twice multiplies by 1001
  const fe = prog(t, E.explain + .1, E.explain + .4);
  if (fe > 0) {
    ctx.save(); ctx.globalAlpha *= fe;
    runsAt([{ s: '7 × 11 × 13', color: '#ffffff', glow: false }, { s: ' = 1001', color: Y }], [cnt(t, E.eq1, .07, 11), cnt(t, E.eq1b, .09, 7)], 600, 640, 70);
    runsAt([{ s: '472 × 1001', color: '#ffffff', glow: false }, { s: ' = 472472', color: G }], [cnt(t, E.eq2, .08, 10), cnt(t, E.eq2b, .08, 9)], 600, 800, 70);
    if (t >= E.eq2) text('write it twice = × 1001', 600, 925, { size: 44, color: B, glow: B, glowBlur: 12, alpha: show(t, E.eq2 + .3) });
    ctx.restore();
  }
  // ---------- the stickman
  const m5end = C.m5.speech[1], mood = t < E.d1 ? 'idle' : t < E.twice ? 'point' : t < E.wow ? 'think' : t < m5end + .5 ? 'shock' : t < E.prompt ? 'think' : 'cheer';
  funStick(t, 150, 990, { s: .9, mood });
  sayBubble(t, C, 'm2', ['Four seven', 'two.'], 150, 770, { size: 40 }); sayBubble(t, C, 'm5', ['Wait.', 'What?!'], 150, 770, { size: 40 });
  drawCaptions(caps, t, { y: 1165, size: 62, maxW: 940, hi: Y, strokeW: 14 });
  commentPrompt(t, E.prompt + .3, 1330, { title: 'YOUR NUMBER?', chips: [{ label: '123', color: '#2a7fd4', size: 52 }, { label: '777', color: '#2faa3c', size: 52 }, { label: '999', color: '#d63a2f', size: 52 }], chipW: 270 });
  subscribeCTA(t, E.sub, 540, 1590, { click: 1.0 });
}
