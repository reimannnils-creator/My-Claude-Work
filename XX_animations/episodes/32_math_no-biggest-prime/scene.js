// Episode 32 - "The shortest proof that there is no biggest prime" (Math Bites #18). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the first primes, the product 2 x 3 x 5 x 7 x 11 x 13 + 1 = 30031, its remainders (all 1),
// and the factorisation 30031 = 59 x 509 (both prime, neither on the list).
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'e1', text: 'Is there a biggest prime? Here is the shortest proof that there is not.' },
  { cue: 'e2', text: 'Suppose the primes run out. Say the full list is two, three, five, seven, eleven, thirteen.' },
  { cue: 'e3', text: 'Multiply them all, and add one.' },
  { cue: 'e4', text: 'This new number leaves a remainder of one for every prime on the list.' },
  { cue: 'e5', text: 'So it is prime, or it has a prime factor that is not on the list. Either way, the list was incomplete.' },
  { cue: 'e6', text: 'Thirty thousand thirty-one is fifty-nine times five hundred nine. Two brand-new primes.' },
  { cue: 'e7', text: 'There is no biggest prime. Follow for more.' },
]);

// ------------------------------------------------------------------ the maths
const isPrime = n => { if (n < 2) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const LIST = [2, 3, 5, 7, 11, 13];
const PROD = LIST.reduce((a, b) => a * b, 1), N = PROD + 1;
const REM = LIST.map(p => N % p);
const FACT = (() => { for (let i = 2; i * i <= N; i++) if (N % i === 0) return [i, N / i]; return [N]; })();
console.assert(PROD === 30030 && N === 30031 && REM.every(r => r === 1) && FACT.length === 2 && FACT[0] === 59 && FACT[1] === 509 && FACT.every(isPrime) && FACT.every(f => !LIST.includes(f)));
const FIRST = []; for (let i = 2; FIRST.length < 25; i++) if (isPrime(i)) FIRST.push(i);
const COLS = [B, G, Y, R];

// ------------------------------------------------------------------ helpers
const show = (t, t0, d = .45) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b, size = 60) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 320, { size, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }

// ------------------------------------------------------------------ scene 1: the first primes, then a question
function scene1(t) {
  header(t, 'THE BIGGEST PRIME?', Y, -1, 99);
  FIRST.forEach((p, i) => {
    const t0 = E.ticks0 + i * E.tick_dt, a = ease.outBack(prog(t, t0, t0 + .3)); if (a <= 0) return;
    const x = 240 + (i % 5) * 150, y = 480 + Math.floor(i / 5) * 100;
    ctx.save(); ctx.translate(x, y); ctx.scale(a, a); text(String(p), 0, 0, { size: 60, color: COLS[i % 4], font: MONO, glow: COLS[i % 4], glowBlur: 12 }); ctx.restore();
  });
  if (t >= E.q) withPop(t, E.q + .1, 540, 1040, () => textRuns([{ s: '… ', color: '#fff' }, { s: '?', color: Y }], 0, 0, 120, MONO), .6);
}

// ------------------------------------------------------------------ scene 2: assume a complete list, multiply, add one, remainders
function scene2(t) {
  header(t, 'ASSUME THIS LIST IS ALL', Y, E.assume - .1, E.prod - .2, 56);
  header(t, 'MULTIPLY AND ADD ONE', G, E.prod - .1, E.rem0 - .2, 56);
  header(t, 'DIVIDE BY EACH PRIME', R, E.rem0 - .1, 99, 56);
  LIST.forEach((p, i) => {
    const t0 = E.list0 + i * E.list_dt, a = ease.outBack(prog(t, t0, t0 + .35)); if (a <= 0) return; const x = 165 + i * 150 + 65;
    ctx.save(); ctx.translate(x, 470); ctx.scale(a, a); ctx.strokeStyle = COLS[i % 4]; ctx.lineWidth = 6; ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.shadowColor = COLS[i % 4]; ctx.shadowBlur = 12; roundRect(-62, -52, 124, 104, 20); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0; text(String(p), 0, 3, { size: 54, color: '#fff', font: MONO }); ctx.restore();
  });
  const a1 = show(t, E.prod, .5); if (a1 > 0) { ctx.save(); ctx.globalAlpha *= a1; text(LIST.join(' × ') + ' = ' + PROD, 540, 620, { size: 44, color: '#fff', font: MONO }); ctx.restore(); }
  const a2 = show(t, E.plus1, .5); if (a2 > 0) { ctx.save(); ctx.globalAlpha *= a2; textRuns([{ s: PROD + ' + 1 = ', color: '#fff' }, { s: String(N), color: G }], 540, 720, 76, MONO); ctx.restore(); }
  LIST.forEach((p, i) => {
    const a = show(t, E.rem0 + i * E.rem_dt, .4); if (a <= 0) return; const y = 810 + i * 56;
    ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: N + ' ÷ ' + String(p).padStart(2, ' ') + ' → remainder ', color: '#fff' }, { s: '1', color: R }], 540, y, 44, MONO); ctx.restore();
  });
}

// ------------------------------------------------------------------ scene 3: either way, the list is incomplete
function scene3(t) {
  header(t, 'WHAT IS 30031?', Y, E.either - .1, 99);
  const c1 = show(t, E.case1, .5), c2 = show(t, E.case2, .5);
  const card = (y, col, big, small, a) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.fillStyle = 'rgba(255,255,255,.04)'; roundRect(110, y - 100, 860, 200, 30); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0; text(big, 540, y - 30, { size: 48, color: col }); text(small, 540, y + 50, { size: 40, color: '#fff' }); ctx.restore(); };
  card(560, G, 'EITHER IT IS PRIME', '→ a prime that is not on the list', c1);
  card(830, B, 'OR IT HAS A PRIME FACTOR', '→ a prime that is not on the list', c2);
  if (t >= E.incomplete) { withPop(t, E.incomplete, 540, 1040, () => textRuns([{ s: 'THE LIST WAS ', color: '#fff' }, { s: 'INCOMPLETE', color: R }], 0, 0, 52), .6); ring(540, 1040, E.incomplete + .1, t, R, 200, 1, 6); }
}

// ------------------------------------------------------------------ scene 4: the factorisation
function scene4(t) {
  header(t, 'LOOK AT 30031', Y, E.fact - .1, 99);
  const a = show(t, E.fact, .6); if (a > 0) { ctx.save(); ctx.globalAlpha *= a; textRuns([{ s: N + ' = ', color: '#fff' }, { s: String(FACT[0]), color: G }, { s: ' × ', color: '#fff' }, { s: String(FACT[1]), color: B }], 540, 580, 80, MONO); ctx.restore(); }
  if (t >= E.newp) {
    [[FACT[0], G, 310], [FACT[1], B, 770]].forEach(([p, col, x]) => withPop(t, E.newp, x, 760, () => { ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.shadowColor = col; ctx.shadowBlur = 18; roundRect(-170, -70, 340, 140, 28); ctx.stroke(); ctx.shadowBlur = 0; text(String(p), 0, -14, { size: 66, color: col, font: MONO }); text('prime, new!', 0, 42, { size: 34, color: '#fff' }); }, .5));
    withPop(t, E.newp + .2, 540, 960, () => text('not in  ' + LIST.join(', '), 0, 0, { size: 40, color: '#fff', alpha: .85 }), .5);
  }
}

// ------------------------------------------------------------------ scene 5: no biggest prime
function scene5(t) {
  const a = show(t, E.nobig, .7); ctx.save(); ctx.globalAlpha *= a;
  text('NO BIGGEST', 540, 520, { size: 100, color: G, glow: G, glowBlur: 24 }); text('PRIME', 540, 650, { size: 100, color: G, glow: G, glowBlur: 24 });
  text('2, 3, 5, 7, 11, 13, …', 540, 820, { size: 52, color: '#fff', font: MONO, alpha: .85 }); text('it never ends', 540, 900, { size: 44, color: Y }); ctx.restore();
  followPill(t, E.follow, 540, 1040);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #18', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [scene1, -1, C.e2.start + .5], [scene2, C.e2.start, C.e5.start + .5], [scene3, C.e5.start, C.e6.start + .5],
    [scene4, C.e6.start, C.e7.start + .5], [scene5, C.e7.start, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
