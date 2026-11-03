// Episode 45 - "Math! 0.1 + 0.2 is not 0.3" (Math Bites #23). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the real double result, the binary expansion of 1/10 (exact, by repeated doubling of a rational), and the exact decimal values of the doubles (BigInt).
const E = TL.events, C = TL.cues;
const caps = buildCaptions([
  { cue: 'b1', text: 'Ask a computer: zero point one plus zero point two.' }, { cue: 'b2', text: 'It answers zero point three, and then a four, far behind the decimal point.' },
  { cue: 'b3', text: 'Because zero point one never ends in binary. It repeats forever, just like one third in decimals.' },
  { cue: 'b4', text: 'The computer has to cut it off. Two tiny errors add up.' }, { cue: 'b5', text: 'So never compare decimals with equals. Follow for more.' },
]);
const SUM = 0.1 + 0.2, SUMS = String(SUM);
console.assert(SUMS === '0.30000000000000004' && SUM !== 0.3, '0.1 + 0.2 = 0.30000000000000004 in double precision');
function bitsOfOneTenth(n) { let num = 1n, out = ''; for (let i = 0; i < n; i++) { num *= 2n; if (num >= 10n) { out += '1'; num -= 10n; } else out += '0'; } return out; }
const BITS = bitsOfOneTenth(60), GROUPS = BITS.match(/.{4}/g);
console.assert(BITS.startsWith('0001100110011001'), '1/10 = 0.0001 1001 1001 ... (binary)');
function exactDec(x, digits) {                                                  // exact decimal expansion of a double (x < 1), `digits` places, truncated
  const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, x); const b = dv.getBigUint64(0), e = Number((b >> 52n) & 0x7ffn), m = (b & ((1n << 52n) - 1n)) | (1n << 52n), k = BigInt(1075 - e);
  return '0.' + ((m * 10n ** BigInt(digits)) >> k).toString().padStart(digits, '0');
}
const D = { a: exactDec(0.1, 22), b: exactDec(0.2, 22), s: exactDec(SUM, 22), c: exactDec(0.3, 22) };
console.assert(D.a.startsWith('0.1000000000000000055511') && D.c.startsWith('0.2999999999999999888977') && D.s.startsWith('0.3000000000000000444089'), 'exact double values');
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 330, { size: 62, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }
function monoRow(parts, x, y, size) { const cw = size * .602; let cx = x; for (const p of parts) for (const ch of p.s) { if (ch !== ' ') text(ch, cx + cw / 2, y, { size, color: p.col || '#fff', font: MONO, alpha: p.a ?? 1, glow: p.glow || null, glowBlur: 12 }); cx += cw; } }

function sceneA(t) {
  header(t, 'ASK A COMPUTER', Y, -1, 99);
  withPop(t, E.n1, 540, 620, () => text('0.1', 0, 0, { size: 170, color: B, font: MONO, glow: B, glowBlur: 24 }), .5);
  withPop(t, E.n2, 540, 810, () => textRuns([{ s: '+ ', color: '#fff' }, { s: '0.2', color: G }], 0, 0, 170, MONO), .5);
  withPop(t, E.eq, 540, 1000, () => textRuns([{ s: '= ', color: '#fff' }, { s: '?', color: Y }], 0, 0, 150, MONO), .5);
}
function sceneB(t) {
  header(t, 'THE ANSWER', Y, E.ans - .2, 99);
  const nz = Math.floor(prog(t, E.zeros0, E.zeros1) * 15), parts = [{ s: '0.3', col: '#fff' }, { s: '0'.repeat(nz), col: '#fff' }]; if (t >= E.ans - .1) { const a = show(t, E.ans);
    ctx.save(); ctx.globalAlpha *= a; const size = 66, w = SUMS.length * size * .602; monoRow([{ s: '0.3', col: '#fff' }, { s: '0'.repeat(nz), col: '#fff' }], 540 - w / 2, 640, size);
    if (t >= E.four) { const k = ease.outBack(prog(t, E.four, E.four + .3)); ctx.save(); ctx.translate(540 - w / 2 + 18.5 * size * .602, 640); ctx.scale(k, k); text('4', 0, 0, { size, color: R, font: MONO, glow: R, glowBlur: 20 }); ctx.restore(); ring(540 - w / 2 + 18.5 * size * .602, 640, E.four, t, R, 100, 1, 6); }
    ctx.restore(); void parts; }
  const c = show(t, E.check); if (c > 0) { ctx.save(); ctx.globalAlpha *= c; textRuns([{ s: '0.1 + 0.2 == 0.3', color: '#fff' }], 540, 860, 56, MONO); withPop(t, E.check + .2, 540, 980, () => text('false', 0, 0, { size: 110, color: R, font: MONO, glow: R, glowBlur: 24 }), .5); ctx.restore(); }
}
function sceneC(t) {
  header(t, '1/10 IN BINARY', Y, E.bits0 - .2, 99);
  const n = Math.floor(prog(t, E.bits0, E.bits1) * 52), size = 46, cw = size * .602, rows = 3, per = 20;
  for (let r = 0; r < rows; r++) { let s = '', cols = []; for (let i = r * per; i < Math.min(52, (r + 1) * per); i++) { if (i >= n) break; const g = Math.floor(i / 4), rep = i >= 4; s = ''; cols.push([BITS[i], i]); }
    const x0 = 540 - (per + 4) * cw / 2; let cx = x0 + (r === 0 ? 0 : 0); cols.forEach(([ch, i], k) => { if (i > 0 && i % 4 === 0) cx += cw; text(ch, cx + cw / 2, 520 + r * 82, { size, color: i < 4 ? '#fff' : (t >= E.repeat ? B : '#fff'), font: MONO, glow: t >= E.repeat && i >= 4 ? B : null, glowBlur: 10 }); cx += cw; }); void s; }
  if (t >= E.bits1 - .5) { const a = show(t, E.bits1 - .5); ctx.save(); ctx.globalAlpha *= a; line(540 - 270, 790, 540 + 270, 790, R, 6, 10); text('cut off after 52 bits', 540, 840, { size: 40, color: R }); ctx.restore(); }
  const th = show(t, E.third); if (th > 0) { ctx.save(); ctx.globalAlpha *= th; text('just like', 540, 930, { size: 38, color: '#aaa' }); textRuns([{ s: '1/3 = 0.', color: '#fff' }, { s: '333333…', color: B }], 540, 1010, 70, MONO); ctx.restore(); }
}
function sceneD(t) {
  header(t, 'WHAT IT STORES', Y, E.d1 - .2, 99);
  const rows = [[E.d1, '0.1', D.a, B], [E.d2, '0.2', D.b, G], [E.d3, '0.1+0.2', D.s, R], [E.d4, '0.3', D.c, Y]];
  rows.forEach(([t0, lab, v, col], i) => { const a = show(t, t0); if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a; text(lab, 60, 480 + i * 150, { size: 46, color: col, font: MONO, align: 'left' }); monoRow([{ s: v.slice(0, 19), col: '#fff' }, { s: v.slice(19), col: col, glow: col }], 60, 540 + i * 150, 42); ctx.restore(); });
  const g = show(t, E.d4 + .5); if (g > 0) { ctx.save(); ctx.globalAlpha *= g; text('not the same number', 540, 1110, { size: 50, color: R, glow: R, glowBlur: 14 }); ctx.restore(); }
}
function sceneE(t) {
  header(t, 'IN CODE', Y, E.e0 - .1, 99);
  const a = show(t, E.e0); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: 'if (a == b)', color: '#fff' }], 540, 560, 74, MONO); if (t >= E.cross) { const k = prog(t, E.cross, E.cross + .3); line(540 - 330, 560, lerp(540 - 330, 540 + 330, k), 560, R, 10, 12); } ctx.restore(); }
  const f = show(t, E.fix); if (f > 0) { ctx.save(); ctx.globalAlpha *= f; textRuns([{ s: 'if (|a − b| < ε)', color: G }], 540, 760, 74, MONO); text('compare with a tolerance', 540, 850, { size: 42, color: '#aaa' }); ctx.restore(); }
  followPill(t, E.follow, 540, 1040);
}
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 }); text('MATH BITES #23', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [[sceneA, -1, E.ans - .2 + .5], [sceneB, E.ans - .4, E.bits0 + .1], [sceneC, E.bits0 - .3, E.d1 + .2], [sceneD, E.d1 - .2, E.e0 + .2], [sceneE, E.e0 - .2, TL.total + 1]]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
