// Episode 204 (clean look) - handshakes: 10 people = 45 handshakes (10*9/2); question: 20 people (190).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'h0', text: 'Ten people shake hands. Everyone with everyone.' },
  { cue: 'h1', text: 'Forty-five handshakes! Twenty people? Comment your number!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const PTS = Array.from({ length: 10 }, (_, i) => [540 + 300 * Math.sin(i * Math.PI / 5), 880 - 300 * Math.cos(i * Math.PI / 5)]);
const PAIRS = []; for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) PAIRS.push([i, j]);
function fc(x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.q - .1) {
      const a = 1 - prog(t, E.q - .3, E.q);
      ctx.save(); ctx.globalAlpha *= a;
      const d = Math.max(.5, E.count - E.lines - .1);
      PAIRS.forEach(([i, j], n) => {
        const tt = E.lines + d * n / PAIRS.length; if (t < tt) return;
        const k = ease.out(prog(t, tt, tt + .15));
        cLine(PTS[i][0], PTS[i][1], PTS[j][0], PTS[j][1], n % 2 ? CL.gold : CL.white, 4, k * .8);
      });
      PTS.forEach(([x, y], i) => { const u = ease.outBack(prog(t, .1 + .05 * i, .4 + .05 * i)); fc(x, y, 22 * u, CL.white); });
      if (t >= E.count) { const k = show(t, E.count, .4); ctx.save(); ctx.globalAlpha *= k; cRuns([{ s: '10 × 9 ÷ 2 = ', c: CL.white }, { s: '45', c: CL.green }], 540, 1340, 84); ctx.restore(); cSparks(540, 1340, E.count + .3, t, CL.green, 14, 260, 6); }
      ctx.restore();
    } else {
      const k = show(t, E.q, .4);
      ctx.save(); ctx.globalAlpha *= k;
      cText('20 people', 540, 820, { size: 110, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1100); ctx.scale(p, p); cText('= ?', 0, 0, { size: 240, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Handshakes: ' }, { s: '10 people', c: CL.gold }]], .1, { size: 80 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
