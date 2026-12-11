// Episode 172 (clean look) - lazy caterer: 0..4 straight cuts give 1, 2, 4, 7, 11 pieces (cut n adds n pieces); formula n(n+1)/2 + 1; question: 10 cuts (56).
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'c0', text: 'How many pieces can you cut a pzDraw into with four straight cuts?' },
  { cue: 'c1', text: 'No cut: one piece. One cut: two pieces.' },
  { cue: 'c2', text: 'Two cuts: four pieces. Three cuts: seven pieces.' },
  { cue: 'c3', text: 'Each new cut crosses all the old ones, so it adds as many pieces as its number.' },
  { cue: 'c4', text: 'Four cuts: eleven pieces!' },
  { cue: 'c5', text: 'The formula is n times n plus one, divided by two, plus one.' },
  { cue: 'c6', text: 'How many pieces with ten cuts? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const PZX = 540, PZY = 880, PR = 340;
const pzRad = a => a * Math.PI / 180;
const PZANG = [[330, 100], [223, 334], [82, 271], [37, 236]];
const PZCH = PZANG.map(([a, b]) => [[PZX + PR * Math.cos(pzRad(a)), PZY + PR * Math.sin(pzRad(a))], [PZX + PR * Math.cos(pzRad(b)), PZY + PR * Math.sin(pzRad(b))]]);
const PZKT = [E.k1, E.k2, E.k3, E.k4], PZCD = .55, PZN = [1, 2, 4, 7, 11];
function pzDraw(t, a) {
  ctx.save(); ctx.globalAlpha *= a;
  ctx.beginPath(); ctx.arc(PZX, PZY, PR + 14, 0, 7); ctx.fillStyle = '#7a5a1c'; ctx.fill();
  ctx.beginPath(); ctx.arc(PZX, PZY, PR, 0, 7); ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.strokeStyle = CL.gold; ctx.lineWidth = 6; ctx.stroke();
  // fixed topping dots
  const tp = [[-150, -170], [120, -210], [210, 30], [-230, 60], [-40, 190], [150, 200], [-60, -40], [60, 80]];
  tp.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(PZX + x, PZY + y, 22, 0, 7); ctx.fillStyle = '#b3402a'; ctx.fill(); });
  let cuts = 0, fresh = -1;
  for (let i = 0; i < 4; i++) {
    const p = prog(t, PZKT[i], PZKT[i] + PZCD); if (p <= 0) continue;
    const [A, B] = PZCH[i], e = ease.out(p);
    const old = p >= 1 && t > PZKT[i] + PZCD + .4;
    cLine(A[0], A[1], lerp(A[0], B[0], e), lerp(A[1], B[1], e), old ? '#000' : CL.white, old ? 9 : 12);
    if (p > .5) cuts = i + 1;
    if (p < 1) fresh = i;
  }
  ctx.restore();
  return cuts;
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    const a = show(t, .1, .5) * (1 - prog(t, E.fm - .1, E.fm + .2));
    if (a > 0) {
      const cuts = pzDraw(t, a);
      ctx.save(); ctx.globalAlpha *= a;
      cRuns([{ s: 'cuts: ', c: CL.gray }, { s: String(cuts), c: CL.white }, { s: '    pieces: ', c: CL.gray }, { s: String(PZN[cuts]), c: CL.gold }], 540, 1395, 76);
      if (t >= E.why) { // +n tape
        const tt = [E.why + .1, E.why + .7, E.why + 1.3, E.k4], vals = ['1', '+1', '+2', '+3', '+4'];
        const runs = [{ s: '1', c: CL.white }];
        for (let i = 0; i < 4; i++) if (t >= (i < 3 ? E.why + .3 + i * .7 : E.k4)) runs.push({ s: '  +' + (i + 1), c: CL.gold });
        cRuns(runs, 540, 1300, 72);
      }
      ctx.restore();
    }
    if (t >= E.fm && t < E.q) {
      const f = show(t, E.fm, .4) * (1 - prog(t, E.q - .3, E.q));
      ctx.save(); ctx.globalAlpha *= f;
      cRuns([{ s: 'n', c: CL.green }, { s: ' cuts', c: CL.gray }], 540, 760, 80);
      cRuns([{ s: 'n(n+1)', c: CL.white }], 540, 960, 120);
      ctx.fillStyle = CL.gold; ctx.fillRect(250, 1010, 580, 8);
      cRuns([{ s: '2', c: CL.white }, { s: '  + 1', c: CL.gold }], 540, 1120, 120);
      ctx.restore();
    }
    if (t >= E.q) {
      const q = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= q;
      cRuns([{ s: '10 cuts', c: CL.white }], 540, 800, 100);
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1050); ctx.scale(p, p); cText('= ?', 0, 0, { size: 200, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 600, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Pizza ' }, { s: 'cuts', c: CL.gold }]], .1, { size: 90 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
