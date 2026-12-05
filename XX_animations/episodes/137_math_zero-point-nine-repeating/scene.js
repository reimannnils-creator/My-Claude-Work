// Episode 137 (neon style) - is 0.999... = 1? 1/3 = 0.333..., times 3 = 3/3 = 0.999... = 1; the gap 1 - 0.99..9 = 10^-n shrinks until the dots merge.
const E = TL.events, C = TL.cues;
const caps = buildWordCaps([
  { cue: 'z0', text: 'Is zero point nine nine nine, repeating, equal to one?' },
  { cue: 'z1', text: 'One third is zero point three three three, repeating.' },
  { cue: 'z2', text: 'Multiply by three. Three thirds is zero point nine nine nine, repeating.' },
  { cue: 'z3', text: 'But three thirds is exactly one.' },
  { cue: 'z4', text: 'There is no gap between them. The difference is zero.' },
  { cue: 'z5', text: 'Did that convince you? Comment yes or no!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
// phase 0: the question (moves up and dims when the proof starts)
function question(t) {
  const up = ease.inOut(prog(t, E.r1 - .15, E.r1 + .45)), gone = show(t, E.line - .1, .4);
  const y = lerp(800, 600, up), sc = lerp(1, .5, up), a = (1 - .45 * up) * (1 - gone);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, y); ctx.scale(sc, sc);
  withPop(t, E.q, -230, 0, () => nText('0.999…', 0, 0, { size: 118, color: NEON.cyan, glowBlur: 34 }), .5);
  if (t >= E.eq) withPop(t, E.eq, 110, 0, () => nText('=?', 0, 0, { size: 96, color: NEON.dim, glow: null }), .4);
  if (t >= E.eq + .25) withPop(t, E.eq + .25, 310, 0, () => nText('1', 0, 0, { size: 138, color: NEON.mag, glowBlur: 36 }), .4);
  ctx.restore();
}
// phase 1: the proof rows
function proof(t) {
  const gone = 1 - show(t, E.line - .1, .4); if (gone <= 0) return;
  ctx.save(); ctx.globalAlpha *= gone;
  if (t >= E.r1) withPop(t, E.r1, 540, 770, () => { nText('1/3', -250, 0, { size: 104, color: NEON.lime, glowBlur: 30 }); nText('=', -55, 0, { size: 90, color: NEON.dim, glow: null }); nText('0.333…', 245, 0, { size: 104, color: NEON.lime, glowBlur: 30 }); }, .5);
  if (t >= E.x3) withPop(t, E.x3, 540, 885, () => { nText('× 3', 0, 0, { size: 78, color: NEON.gold, glowBlur: 30 }); }, .4);
  if (t >= E.x3) { const k = show(t, E.x3, .5); for (const ax of [300, 780]) { nLine(ax, 838, ax, 932, NEON.gold, 5, k); nLine(ax, 934, ax - 16, 912, NEON.gold, 5, k); nLine(ax, 934, ax + 16, 912, NEON.gold, 5, k); } }
  if (t >= E.r2) withPop(t, E.r2, 540, 1010, () => { nText('3/3', -250, 0, { size: 104, color: NEON.cyan, glowBlur: 30 }); nText('=', -55, 0, { size: 90, color: NEON.dim, glow: null }); if (t >= E.nines) nText('0.999…', 245, 0, { size: 104, color: NEON.cyan, glowBlur: 30, alpha: show(t, E.nines, .3) }); }, .5);
  if (t >= E.r3) {
    const k = show(t, E.r3, .5);
    ctx.save(); ctx.globalAlpha *= k; ctx.translate(540, 1150);
    nText('3/3', -250, 0, { size: 104, color: NEON.cyan, glowBlur: 30 }); nText('=', -55, 0, { size: 90, color: NEON.dim, glow: null }); nText('1', 245, 0, { size: 118, color: NEON.mag, glowBlur: 34 });
    ctx.restore();
    if (t >= E.one) nBurst(540 + 245, 1150, E.one, t, NEON.mag, 150);
  }
  ctx.restore();
}
// phase 2: the gap 1 - 0.99..9 = 10^-n, to scale, until the dots merge
const GAPS = ['0.1', '0.01', '0.001', '0.0001', '0.00001', '0.000001'];
function gapLine(t) {
  const a = show(t, E.line, .5); if (a <= 0) return;
  const y = 860, x1 = 900, px_ = k => x1 - 640 * Math.pow(10, -k);   // 640 px for a gap of 0.1, to scale
  const s = t >= E.gap0 ? Math.min(GAPS.length - 1, Math.floor((t - E.gap0) / .34)) : 0, fr = ease.out(prog(t, E.gap0 + .34 * s, E.gap0 + .34 * s + .25));
  const px = lerp(px_(Math.max(0, s - 1)), px_(s), s === 0 ? 1 : fr), join = prog(t, E.zero - .2, E.zero + .1), cx = lerp(px, x1, join);
  ctx.save(); ctx.globalAlpha *= a;
  nLine(120, y, x1 + 60, y, 'rgba(220,230,255,.55)', 4);
  nDot(x1, y, 17, NEON.mag); nText('1', x1, y + 74, { size: 66, color: NEON.mag, glowBlur: 26 });
  nDot(cx, y, 15, NEON.cyan);
  if (join <= 0) {
    nText('0.' + '9'.repeat(s + 1), px - 6, y - 70, { size: 50, color: NEON.cyan, glow: null, weight: '700', align: s < 2 ? 'center' : 'right' });
    if (t >= E.gap0) {
      nLine(px, y + 58, x1, y + 58, NEON.gold, 5); nLine(px, y + 44, px, y + 72, NEON.gold, 5); nLine(x1, y + 44, x1, y + 72, NEON.gold, 5);
      nText('gap = ' + GAPS[s], 540, 640, { size: 76, color: NEON.gold, glowBlur: 28 });
    }
  } else {
    nText('0.999… = 1', 540, 640, { size: 116, color: NEON.white, glowColor: NEON.mag, glowBlur: 40, alpha: join });
  }
  if (t >= E.diff) withPop(t, E.diff, 540, 1090, () => { nText('1 − 0.999…', -120, 0, { size: 70, color: NEON.gold, glowBlur: 26 }); nText('= 0', 200, 0, { size: 96, color: NEON.lime, glowBlur: 34, alpha: show(t, E.zero - .1, .3) }); }, .4);
  if (t >= E.zero) nBurst(x1, y, E.zero, t, NEON.lime, 200);
  ctx.restore();
}
function draw(t) {
  nBg(t);
  text('MATH BITES', W / 2, 108, { size: 30, font: NFONT, color: NEON.cyan, alpha: .55, weight: '600' });
  question(t); proof(t); gapLine(t);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1330, () => nPill('YES OR NO?', 0, 0, 600, 120, NEON.mag, 1, 50), .45);
  nHook(t, [[{ s: 'Is ' }, { s: '0.999…', c: NEON.cyan }], [{ s: 'really ' }, { s: 'equal', c: NEON.mag }, { s: ' to 1?' }]], .1, { size: 80 });
  nBloom(.55);
  drawWordCaps(caps, t, { y: 1480, size: 100, hi: NEON.cyan });
  nWatermark(t);
}
