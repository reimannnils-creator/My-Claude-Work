// Episode 137 (clean look v2) - is 0.999... = 1?  two infinite decimals -> unit bar in thirds -> 1/3 = 0.333..., x3: digits flip 3 -> 9, bar fills -> 3/3 = 1
// -> the gap shrinks to zero (dots merge, zeros stream, "= 0"). Colours: white, gold, green = 1 / true.
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'z0', text: 'Is zero point nine nine nine, repeating, equal to one?' },
  { cue: 'z1', text: 'One third is zero point three three three, repeating.' },
  { cue: 'z2', text: 'Multiply by three. Three thirds is zero point nine nine nine, repeating.' },
  { cue: 'z3', text: 'But three thirds is exactly one.' },
  { cue: 'z4', text: 'There is no gap between them. The difference is zero.' },
  { cue: 'z5', text: 'Did that convince you? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const sceneA = t => 1 - show(t, E.s1, .35);                     // question rows, gone when the proof starts
const sceneB = t => show(t, E.s1 + .1, .4) * (1 - show(t, E.line, .35));
// ------------------------------------------------------------------ scene A: two infinite decimals
function question(t) {
  const a = sceneA(t); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  cStream(t, E.a0, '0.', '9', 110, 800, 108, { rate: 8, max: 11, color: CL.gold, prefixColor: CL.white });
  if (t >= E.eq) withPop(t, E.eq, 540, 930, () => cText('=?', 0, 0, { size: 96, color: CL.gray }), .4);
  if (t >= E.r2) cStream(t, E.r2, '1.', '0', 110, 1060, 108, { rate: 8, max: 11, color: CL.gray, prefixColor: CL.green });
  ctx.restore();
}
// ------------------------------------------------------------------ scene B: the unit bar and the equation row
const BX = 140, BW = 800, BY = 760, BH = 120;
function bar(t) {
  const a = sceneB(t); if (a <= 0) return;
  const gap = lerp(25, 0, ease.inOut(prog(t, E.close, E.close + .5))), cw = (BW - 2 * gap) / 3, fills = [E.cell1, E.cell2, E.cell3], whole = prog(t, E.close, E.close + .5);
  ctx.save(); ctx.globalAlpha *= a;
  for (let i = 0; i < 3; i++) {
    const x = BX + i * (cw + gap), f = ease.out(prog(t, fills[i], fills[i] + .3));
    cRect(x, BY, cw, BH, 14 * (1 - whole * .6), 'rgba(255,255,255,.04)', whole > .98 ? null : CL.white, 4);
    if (f > 0) { ctx.save(); ctx.globalAlpha *= f; cRect(x, BY, cw, BH, 14 * (1 - whole * .6), CL.gold, null); ctx.restore(); if (t >= fills[i] && t < fills[i] + .5) cSparks(x + cw / 2, BY + BH / 2, fills[i], t, CL.gold, 8, 120, i + 1); }
    if (i === 0 && f > 0) cText(t < E.flipN ? '1/3' : '1/3', x + cw / 2, BY + BH / 2 + 3, { size: 64, color: '#000', alpha: f * (1 - whole) });
  }
  if (whole > .98) { cRect(BX - 3, BY - 3, BW + 6, BH + 6, 18, null, CL.green, 7); }
  if (whole > 0) cText('1', BX + BW / 2, BY + BH / 2 + 4, { size: 110, color: '#000', alpha: whole });
  if (t >= E.close + .45) { cSparks(BX + BW / 2, BY + BH / 2, E.close + .45, t, CL.green, 20, 360, 9); cRing(BX + BW / 2, BY + BH / 2, E.close + .45, t, CL.green, 340); }
  if (t >= E.x3) withPop(t, E.x3, 540, 690, () => cText('× 3', 0, 0, { size: 96, color: CL.gold, glow: CL.gold, glowBlur: 24 }), .4);
  ctx.restore();
}
function eqRow(t) {                                              // N/3 = 0.d d d ...  (N flips 1 -> 3, every digit flips 3 -> 9)
  const a = sceneB(t); if (a <= 0 || t < E.cell1) return;
  const size = 84, cw = measure('0', size, 'bold', CMONO), y = 1010, x0 = 110, rate = 8, max = 11, n = Math.min(max, Math.floor((t - E.d3) * rate) + 1);
  const flipChar = (ch0, ch1, x, tf, col) => {                  // old char slides up and out, the new one rolls in from below
    const u = ease.inOut(prog(t, tf, tf + .25));
    ctx.save(); ctx.beginPath(); ctx.rect(x - cw * .6, y - size * .6, cw * 1.2, size * 1.2); ctx.clip();
    cMono(ch0, x, y - u * size * .9, { size, color: col, alpha: 1 - u }); cMono(ch1, x, y + (1 - u) * size * .9, { size, color: col, alpha: u }); ctx.restore();
  };
  ctx.save(); ctx.globalAlpha *= a * show(t, E.cell1, .3);
  const edge = 960, fade = x => clamp((edge - x) / 120);
  flipChar('1', '3', x0 + cw * .5, E.flipN, CL.white);
  cMono('/3 = 0.', x0 + cw * 4.0, y, { size, color: CL.white });
  let x = x0 + cw * 7;
  for (let i = 0; i < n; i++) {
    const age = t - (E.d3 + i / rate), u = ease.outBack(clamp(age * 7)), cx = x + cw / 2;
    ctx.save(); ctx.globalAlpha *= fade(x) * clamp(age * 9); ctx.translate(0, (1 - u) * -size * .3);
    flipChar('3', '9', cx, E.nines + .07 * i, CL.gold); ctx.restore();
    x += cw;
  }
  if (n >= 1) cMono('…', x + cw / 2, y, { size, color: CL.gold, alpha: (.55 + .45 * Math.sin(t * 7)) * fade(x) });
  ctx.restore();
}
function finalEq(t) {
  if (t < E.eqf) return;
  const a = sceneB(t), k = ease.outBack(prog(t, E.eqf, E.eqf + .4)); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a * clamp(k); ctx.translate(540, 1190); ctx.scale(k, k);
  cMono('0.999…', -250, 0, { size: 108, color: CL.gold }); cMono('=', 20, 0, { size: 100, color: CL.gray }); cMono('1', 190, 0, { size: 132, color: CL.green });
  ctx.restore();
}
// ------------------------------------------------------------------ scene C: the gap shrinks to zero
const GAPS = ['0.1', '0.01', '0.001', '0.0001', '0.00001', '0.000001'];
function gapScene(t) {
  const a = show(t, E.line + .1, .4); if (a <= 0) return;
  const y = 860, x1 = 900, px_ = k => x1 - 640 * Math.pow(10, -k);      // 640 px for a gap of 0.1, to scale
  const s = t >= E.gap0 ? Math.min(GAPS.length - 1, Math.floor((t - E.gap0) / .3)) : 0, fr = ease.out(prog(t, E.gap0 + .3 * s, E.gap0 + .3 * s + .22));
  const px = lerp(px_(Math.max(0, s - 1)), px_(s), s === 0 ? 1 : fr), join = prog(t, E.zero - .15, E.zero + .1), cx = lerp(px, x1, join);
  ctx.save(); ctx.globalAlpha *= a;
  cLine(120, y, x1 + 60, y, 'rgba(255,255,255,.35)', 4);
  cDot(x1, y, 17, CL.green); cText('1', x1, y + 74, { size: 66, color: CL.green });
  cDot(cx, y, 15, CL.white);
  if (join <= 0) {
    cMono('0.' + '9'.repeat(s + 1), px - 6, y - 70, { size: 48, color: CL.white, align: s < 2 ? 'center' : 'right' });
    if (t >= E.gap0) {
      cLine(px, y + 58, x1, y + 58, CL.gold, 5); cLine(px, y + 44, px, y + 72, CL.gold, 5); cLine(x1, y + 44, x1, y + 72, CL.gold, 5);
      cMono('gap = ' + GAPS[s], 540, 660, { size: 72, color: CL.gold });
    }
  } else cMono('0.999… = 1', 540, 660, { size: 108, color: CL.white, alpha: join });
  if (t >= E.diff) {
    const k = show(t, E.diff, .4);
    cMono('1 − 0.999…', 540, 1040, { size: 66, color: CL.white, alpha: k });
    if (t < E.zero) cStream(t, E.diff + .2, '= 0.', '0', 150, 1150, 84, { rate: 9, max: 10, color: CL.gold, prefixColor: CL.white });
    else withPop(t, E.zero, 540, 1150, () => cMono('= 0', 0, 0, { size: 150, color: CL.green }), .4);
  }
  if (t >= E.zero) { cSparks(x1, y, E.zero, t, CL.green, 22, 300, 4); cRing(x1, y, E.zero, t, CL.green, 220); }
  ctx.restore();
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => { question(t); bar(t); eqRow(t); finalEq(t); gapScene(t); }, 960, .04);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1345, () => cPill('YES OR NO?', 0, 0, 620, 120, CL.gold, 50), .45);
  cHook(t, [[{ s: 'Is ' }, { s: '0.999…', c: CL.gold }], [{ s: 'really ' }, { s: 'equal', c: CL.gold }, { s: ' to 1?' }]], .1, { size: 80 });
  cDrawCaps(caps, t, { y: 1490, size: 100 });
  cWatermark();
}
