// Episode 31 - "Math! 1/3 + 1/3 + 1/3 = 0.9999?" (Math Bites #17). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the long division 1 / 3 (every remainder is 1), the truncated decimals 0.33..3 x 3 = 0.99..9
// and their gap 1 - 0.99..9 = 10^-n (exact BigInt arithmetic).
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 't1', text: 'Is zero point nine nine nine, forever, really the same as one?' },
  { cue: 't2', text: "Let's see. One third plus one third plus one third makes one." },
  { cue: 't3', text: 'But one third is zero point three three three, forever. So three of them make zero point nine nine nine.' },
  { cue: 't4', text: 'So which one is right? Divide one by three. The remainder is always one, so the threes never stop.' },
  { cue: 't5', text: 'Cut it off anywhere, and it falls short: by one tenth, one hundredth, one thousandth.' },
  { cue: 't6', text: 'But the nines never stop. There is no gap left. Zero point nine nine nine, forever, is exactly one.' },
  { cue: 't7', text: 'Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const DIV = (() => { const rows = []; let r = 1; for (let i = 0; i < 9; i++) { const cur = r * 10, q = Math.floor(cur / 3), nr = cur - q * 3; rows.push({ cur, q, nr }); r = nr; } return rows; })();
const TRUNC = [1, 2, 3, 4, 5].map(n => { const ten = 10n ** BigInt(n), threes = (ten - 1n) / 3n, nines = threes * 3n, gap = ten - nines; return { n, threes: String(threes).padStart(n, '0'), nines: String(nines).padStart(n, '0'), gapNum: gap, den: ten }; });
console.assert(DIV.every(d => d.cur === 10 && d.q === 3 && d.nr === 1) && TRUNC.every(t => t.gapNum === 1n && t.nines === '9'.repeat(t.n) && t.threes === '3'.repeat(t.n)));
const COLS = [B, G, Y, R];

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 345, { size: 50, color: col, glow: col, glowBlur: 14 }); ctx.restore(); } }
function monoRow(parts, x, y, size) { const cw = size * .602; let cx = x; for (const p of parts) for (const ch of p.s) { if (ch !== ' ') text(ch, cx + cw / 2, y, { size, color: p.col || '#fff', font: MONO, alpha: p.a ?? 1, glow: p.glow || null, glowBlur: 12 }); cx += cw; } }
function pie(x, y, r, k, col, a0 = -Math.PI / 2) {                      // circle with a k/3 wedge filled
  ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, a0, a0 + k * 2 * Math.PI / 3); ctx.closePath(); ctx.fill(); ctx.restore();
}

// ------------------------------------------------------------------ scene A: three thirds make one
function sceneA(t) {
  header(t, 'THREE THIRDS', Y, -1, 99);
  for (let i = 0; i < 3; i++) {
    const t0 = E.pies[i]; withPop(t, t0, [230, 540, 850][i], 560, () => { pie(0, 0, 105, 1, COLS[i], -Math.PI / 2 + i * 2 * Math.PI / 3); }, .45);
    withPop(t, t0 + .1, [230, 540, 850][i], 735, () => text('1/3', 0, 0, { size: 54, color: COLS[i], font: MONO }), .4);
    if (i < 2) withPop(t, t0 + .3, [385, 695][i], 560, () => text('+', 0, 0, { size: 100, color: '#fff', font: MONO }), .3);
  }
  if (t >= E.one) {
    withPop(t, E.one, 360, 960, () => { for (let i = 0; i < 3; i++) pie(0, 0, 130, 1, COLS[i], -Math.PI / 2 + i * 2 * Math.PI / 3); ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 130, 0, 7); ctx.stroke(); }, .6);
    withPop(t, E.one + .15, 740, 960, () => textRuns([{ s: '= ', color: '#fff' }, { s: '1', color: G }], 0, 0, 150, MONO), .6);
    ring(360, 960, E.one + .1, t, G, 220, 1, 6);
  }
}

// ------------------------------------------------------------------ scene B: as decimals
function sceneB(t) {
  header(t, 'AS DECIMALS', Y, C.t3.start, 99);
  const S = 84, X0 = 190, rows = [E.dec1, E.dec2, E.dec3], ry = i => 590 + i * 92;
  const l0 = show(t, E.line0, .4); if (l0 > 0) { ctx.save(); ctx.globalAlpha *= l0; monoRow([{ s: '1/3 = 0.', col: '#fff' }, { s: '3333', col: B, glow: B }, { s: '…', col: '#fff' }], 290, 470, 64); ctx.restore(); }
  rows.forEach((t0, i) => { const a = show(t, t0, .4); if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a; monoRow([{ s: i ? '+ ' : '  ', col: '#fff' }, { s: '0.', col: '#fff' }, { s: '3333', col: B, glow: B }], X0, ry(i), S); ctx.restore(); });
  const la = show(t, E.dec3 + .3, .4); if (la > 0) { ctx.save(); ctx.globalAlpha *= la; ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(X0, 828); ctx.lineTo(X0 + 8 * S * .602 + 20, 828); ctx.stroke(); ctx.restore(); }
  for (let k = 0; k < 4; k++) { const t0 = E.sum9 + k * .14, a = ease.outBack(prog(t, t0, t0 + .3)); if (a <= 0) continue; ctx.save(); ctx.translate(X0 + (4 + k) * S * .602 + S * .301, 920); ctx.scale(a, a); text('9', 0, 0, { size: S, color: Y, font: MONO, glow: Y, glowBlur: 16 }); ctx.restore(); }
  if (t >= E.sum9) monoRow([{ s: '  0.', col: '#fff' }], X0, 920, S);
  if (t >= E.q) withPop(t, E.q, 850, 920, () => textRuns([{ s: '= 1', color: '#fff' }, { s: ' ?', color: R }], 0, 0, 84, MONO), .5);
}

// ------------------------------------------------------------------ scene C: long division
function sceneC(t) {
  header(t, 'WHICH ONE IS RIGHT?', Y, C.t4.start, 99);
  const shown = Math.floor((t - E.rows0) / E.row_dt) + 1, n = clamp(shown, 0, 9);
  const a0 = show(t, E.div0, .5); if (a0 > 0) { ctx.save(); ctx.globalAlpha *= a0; monoRow([{ s: '1 ÷ 3 = 0.', col: '#fff' }, { s: '3'.repeat(n), col: B, glow: B }, { s: n > 0 ? '…' : '', col: '#fff' }], 150, 450, 84); ctx.restore(); }
  DIV.forEach((d, i) => {
    const a = show(t, E.rows0 + i * E.row_dt, .35); if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a;
    monoRow([{ s: `${d.cur} = ${d.q} × 3 + `, col: '#fff' }, { s: String(d.nr), col: Y, glow: Y }], 190, 550 + i * 56, 44);
    ctx.restore();
  });
  const la = show(t, E.rows0 + 9 * E.row_dt - .2, .5); if (la > 0) { ctx.save(); ctx.globalAlpha *= la; text('always remainder 1  →  the threes never stop', 540, 1075, { size: 36, color: Y }); ctx.restore(); }
}

// ------------------------------------------------------------------ scene D: every finite copy falls short
function sceneD(t) {
  header(t, 'CUT IT OFF ANYWHERE', Y, C.t5.start, 99);
  const T0 = E.trunc, G0 = [E.gap1, E.gap2, E.gap3, E.gap4, E.gap5];
  TRUNC.forEach((o, i) => {
    const a = show(t, T0[i], .45); if (a <= 0) return; const y = 500 + i * 120; ctx.save(); ctx.globalAlpha *= a;
    monoRow([{ s: '0.', col: '#fff' }, { s: o.threes, col: B }, { s: ' × 3 = ', col: '#fff' }, { s: '0.', col: '#fff' }, { s: o.nines, col: Y }], 60, y, 56);
    ctx.restore();
    const g = show(t, G0[i], .45); if (g <= 0) return; ctx.save(); ctx.globalAlpha *= g;
    const gv = 1 / Math.pow(10, o.n), w = Math.max(gv * 700, 1.2);
    ctx.fillStyle = R; ctx.shadowColor = R; ctx.shadowBlur = 10; ctx.fillRect(60, y + 46, w, 18); ctx.shadowBlur = 0;
    text('short by ' + gv.toFixed(o.n), 60 + w + 18, y + 55, { size: 38, color: R, align: 'left', font: MONO });
    ctx.restore();
  });
}

// ------------------------------------------------------------------ scene E: the endless version
function sceneE(t) {
  header(t, 'THE NINES NEVER STOP', Y, E.endless - .1, 99);
  const a = show(t, E.endless, .6); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; monoRow([{ s: '0.', col: '#fff' }, { s: '9999999999', col: Y, glow: Y }, { s: '…', col: '#fff' }], 150, 560, 70); ctx.restore(); }
  const b = show(t, E.nogap, .6); if (b > 0) { ctx.save(); ctx.globalAlpha *= b; textRuns([{ s: '1 − 0.999… = ', color: '#fff' }, { s: '0', color: G }], 540, 740, 56, MONO); ctx.restore(); }
  if (t >= E.eq) { withPop(t, E.eq, 540, 930, () => textRuns([{ s: '0.999… = ', color: Y }, { s: '1', color: G }], 0, 0, 120, MONO), .6); ring(540, 930, E.eq + .1, t, G, 260, 1, 7); }
  followPill(t, E.follow, 540, 1080);
}

// ------------------------------------------------------------------ main: the question stays on screen from start to end
function headline(t) {
  const m = ease.inOut(prog(t, C.t2.start - .1, C.t2.start + .5)), y = lerp(700, 235, m), size = lerp(120, 62, m), al = show(t, .1, .5), done = t >= E.eq;
  ctx.save(); ctx.globalAlpha *= al; textRuns([{ s: '0.999… = 1 ', color: Y }, { s: done ? '!' : '?', color: done ? G : R }], 540, y, size, MONO); ctx.restore();
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #17', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [sceneA, C.t2.start, C.t3.start + .5], [sceneB, C.t3.start, C.t4.start + .5], [sceneC, C.t4.start, C.t5.start + .5],
    [sceneD, C.t5.start, C.t6.start + .5], [sceneE, C.t6.start, TL.total + 1],
  ]);
  headline(t);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
