// Episode 190 (clean look) - pigeonhole: 13 people, 12 months -> two share a month; question: 5 sock colors, how many socks for a sure pair (6).
const E = TL.events;
const caps = cBuildCaps([
  { cue: 'g0', text: 'Thirteen people. Two share a birth month. Always!' },
  { cue: 'g1', text: 'Only twelve months!' },
  { cue: 'g2', text: 'Five sock colors: how many socks make a pair? Comment your number!' },
], 3, 14);
const fc = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const MN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const SOCK = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#ffffff'];
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.sock - .1) {
      const a = 1 - prog(t, E.sock - .3, E.sock);
      ctx.save(); ctx.globalAlpha *= a;
      // 13 people dots (two rows) until months appear, then they sit in month boxes
      if (t < E.months) {
        for (let i = 0; i < 13; i++) {
          const tt = E.ppl + .15 + .17 * i; if (t < tt) continue;
          const row = i < 7 ? 0 : 1, c = row ? i - 7 : i, n = row ? 6 : 7;
          const x = 540 + (c - (n - 1) / 2) * 120, y = 820 + row * 150;
          withPop(t, tt, x, y, () => { fc(0, 0, 48, CL.white); cText(String(i + 1), 0, 4, { size: 48, color: '#000', weight: '800' }); }, .3);
        }
        cText('13 people', 540, 1120, { size: 90, color: CL.gold, weight: '800', alpha: show(t, E.ppl + .3, .4) });
      } else {
        for (let i = 0; i < 12; i++) {
          const x = 540 + ((i % 4) - 1.5) * 235, y = 700 + Math.floor(i / 4) * 220;
          const k = show(t, E.months + .02 * i, .3);
          ctx.save(); ctx.globalAlpha *= k;
          const dbl = i === 0 && t >= E.last;
          cRect(x - 100, y - 100, 200, 200, 18, dbl ? '#3a2e00' : CL.dim, dbl ? CL.gold : CL.gray, 5);
          cText(MN[i], x, y + 62, { size: 40, color: CL.gray, weight: '700' });
          fc(x - (dbl ? 36 : 0), y - 22, 34, CL.white);
          if (dbl) fc(x + 36, y - 22, 34, CL.gold);
          ctx.restore();
        }
        if (t >= E.last) {
          cText('13th person!', 540, 1340, { size: 84, color: CL.gold, weight: '800', alpha: show(t, E.last, .3) });
          cSparks(187, 680, E.last, t, CL.gold, 16, 260, 8);
        }
      }
      ctx.restore();
    } else {
      const k = show(t, E.sock, .4);
      ctx.save(); ctx.globalAlpha *= k;
      SOCK.forEach((c, i) => {
        const x = 540 + (i - 2) * 190;
        withPop(t, E.sock + .1 + .1 * i, x, 800, () => { cRect(-62, -70, 124, 140, 30, c, CL.gray, 4); }, .3);
      });
      cText('5 colors', 540, 1010, { size: 90, color: CL.white, weight: '800' });
      const p = 1 + .06 * Math.sin(t * 5);
      ctx.save(); ctx.translate(540, 1210); ctx.scale(p, p); cText('socks = ?', 0, 0, { size: 140, color: CL.gold, weight: '800', glow: CL.gold, glowBlur: 26 }); ctx.restore();
      ctx.restore();
    }
  }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1428, () => cPill('YOUR NUMBER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: 'Two share a ' }, { s: 'birth month', c: CL.gold }, { s: '?' }]], .1, { size: 84 });
  cDrawCaps(caps, t, { y: 1560, size: 100 });
  cWatermark();
}
