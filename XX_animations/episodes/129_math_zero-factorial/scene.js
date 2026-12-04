// Episode 129 (neon style) - What does 0! = 1 really mean? Arrangements: 3! = 6, 2! = 2, 1! = 1, nothing = exactly one (empty) arrangement.
const E = TL.events, C = TL.cues;
console.assert(6 === 3 * 2 * 1, '3!');
const caps = buildWordCaps([
  { cue: 'a0', text: 'What does zero factorial really mean?' },
  { cue: 'a1', text: 'Factorial counts the ways to arrange things.' },
  { cue: 'a2', text: 'Three things can be arranged in six ways.' },
  { cue: 'a3', text: 'Two things, two ways. One thing, one way.' },
  { cue: 'a4', text: 'And nothing? There is exactly one way to arrange nothing: do nothing.' },
  { cue: 'a5', text: 'So zero factorial is one.' },
], 3, 14);
const OC = [NEON.cyan, NEON.mag, NEON.gold], OL = ['A', 'B', 'C'];
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const row = (order, cx, y, r, sp, k = 1) => order.forEach((o, i) => nOrb(cx + (i - (order.length - 1) / 2) * sp, y, r, OC[o], OL[o], k));

function sceneA(t) {   // the big question: 0! = ?
  const p = popIn(t, E.zero, .8);
  ctx.save(); ctx.translate(W / 2, 860); ctx.scale(p.k, p.k); ctx.globalAlpha *= p.a;
  nText('0!', 0, 0, { size: 400, color: NEON.cyan, glowColor: NEON.cyan, glowBlur: 60 });
  ctx.restore();
  nBurst(W / 2, 860, E.zero + .4, t, NEON.cyan, 460);
  withPop(t, E.q, W / 2, 1160, () => nText('= ?', 0, 0, { size: 190, color: NEON.mag, glowBlur: 50 }), .5);
}
const PERM = [[0, 1, 2], [1, 0, 2], [1, 2, 0], [2, 1, 0]];
function sceneB(t) {   // factorial = ways to arrange: three orbs swap places
  const sw = [E.orbs + .6, E.sw1, E.sw2, E.sw3].map((a, i) => i === 0 ? 1e9 : a);
  const slot = (orb, tt) => {          // position of one orb: interpolates through the permutation sequence
    let pos = PERM[0].indexOf(orb), arc = 0;
    for (let s = 1; s < PERM.length; s++) {
      const k = prog(tt, sw[s], sw[s] + .55), a = PERM[s - 1].indexOf(orb), b = PERM[s].indexOf(orb);
      if (k > 0) { pos = lerp(a, b, ease.inOut(k)); arc = Math.sin(Math.PI * k) * (a === b ? 0 : (b > a ? -1 : 1)) * 70; } else break;
      if (k >= 1) { pos = b; arc = 0; }
    }
    return [pos, arc];
  };
  const pop = popIn(t, E.orbs, .6);
  [0, 1, 2].forEach(o => { const [pos, arc] = slot(o, t); nOrb(330 + pos * 210, 800 + arc, 72 * pop.k, OC[o], OL[o], pop.a); });
  if (t >= E.lab) withPop(t, E.lab, W / 2, 1090, () => {
    nRuns([{ s: 'n!', c: NEON.lime }, { s: '  =  ways to arrange', c: NEON.white }], 0, 0, 62);
    nRuns([{ s: 'n things', c: NEON.white }], 0, 92, 62);
  }, .5);
}
const P6 = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
function sceneC(t) {   // all 6 arrangements of 3 things
  [E.g0, E.g1, E.g2, E.g3, E.g4, E.g5].forEach((tt, i) => {
    const cx = i % 2 ? 760 : 320, y = 590 + Math.floor(i / 2) * 175;
    withPop(t, tt, cx, y, () => { row(P6[i], 0, 0, 44, 110); text(String(i + 1), -205, 3, { size: 40, font: NMONO, color: NEON.dim }); }, .35);
  });
  if (t >= E.f6) withPop(t, E.f6, W / 2, 1200, () => nRuns([{ s: '3!', c: NEON.gold }, { s: ' = 3×2×1 = ' }, { s: '6', c: NEON.cyan }], 0, 0, 84), .5);
}
function sceneD(t) {   // 2 things -> 2 ways, 1 thing -> 1 way
  [[0, 1], [1, 0]].forEach((o, i) => withPop(t, E.two + i * .22, W / 2, 590 + i * 140, () => row(o, 0, 0, 52, 130), .35));
  withPop(t, E.two_r, W / 2, 890, () => nRuns([{ s: '2!', c: NEON.gold }, { s: ' = ' }, { s: '2', c: NEON.cyan }], 0, 0, 100), .45);
  withPop(t, E.one, W / 2, 1050, () => row([0], 0, 0, 52, 0), .35);
  withPop(t, E.one_r, W / 2, 1210, () => nRuns([{ s: '1!', c: NEON.gold }, { s: ' = ' }, { s: '1', c: NEON.cyan }], 0, 0, 100), .45);
}
function sceneE(t) {   // nothing: the empty arrangement counts as exactly one way
  const filled = ease.out(prog(t, E.dn, E.dn + .6)), pulse = 1 + .018 * Math.sin((t - E.frame) * 4);
  withPop(t, E.frame, W / 2, 780, () => {
    ctx.scale(pulse, pulse);
    ctx.save(); ctx.globalAlpha *= filled * .22; ctx.fillStyle = NEON.lime; roundRect(-230, -130, 460, 260, 40); ctx.fill(); ctx.restore();
    nRect(-230, -130, 460, 260, 40, filled > .5 ? NEON.lime : NEON.violet, 7, 1, filled > .5 ? null : [26, 20]);
    text('(nothing)', 0, 4, { size: 54, font: NFONT, color: NEON.dim, alpha: 1 - filled });
    if (filled > 0) nText('1 way', 0, 4, { size: 96, color: NEON.lime, glowBlur: 36, alpha: filled });
  }, .5);
  if (t >= E.way) nText('exactly one way:', W / 2, 1010, { size: 58, color: NEON.white, glow: null, alpha: show(t, E.way) });
  if (t >= E.dn) nText('do nothing', W / 2, 1100, { size: 84, color: NEON.lime, glowBlur: 36, alpha: show(t, E.dn) });
  withPop(t, E.res, W / 2, 1260, () => nRuns([{ s: '0!', c: NEON.cyan }, { s: ' = ' }, { s: '1', c: NEON.mag }], 0, 0, 130), .5);
}
function sceneF(t) {   // result + call to action
  withPop(t, E.fin, W / 2, 820, () => nRuns([{ s: '0!', c: NEON.cyan }, { s: ' = ' }, { s: '1', c: NEON.mag }], 0, 0, 240), .6);
  nBurst(W / 2, 820, E.fin + .1, t, NEON.cyan, 360); nBurst(W / 2, 820, E.fin1, t, NEON.mag, 300);
  if (t >= E.fin1) nText('one way to arrange nothing', W / 2, 1010, { size: 48, color: NEON.dim, glow: null, alpha: show(t, E.fin1) });
  withPop(t, E.cta, W / 2, 1180, () => nPill('FOLLOW FOR MORE MATH', 0, 0, 760, 120, NEON.mag, 1, 46), .45);
}
function draw(t) {
  nBg(t);
  text('MATH BITES', W / 2, 108, { size: 30, font: NFONT, color: NEON.cyan, alpha: .55, weight: '600' });
  drawScenes(t, [[sceneA, -1, C.a1.start + .3], [sceneB, C.a1.start, C.a2.start + .3], [sceneC, C.a2.start, C.a3.start + .3], [sceneD, C.a3.start, C.a4.start + .3], [sceneE, C.a4.start, C.a5.start + .15], [sceneF, C.a5.start, TL.total + 1]], .3);
  nHook(t, [[{ s: 'What does ' }, { s: '0! = 1', c: NEON.cyan }], [{ s: 'really mean?' }]], .1);
  nBloom(.55);
  drawWordCaps(caps, t, { y: 1480, size: 100, hi: NEON.cyan });
  nWatermark(t);
}
