// Episode 293: 2027 = 3 (mod 4), a sum of two squares is 0, 1 or 2 (mod 4). Answers the question from 285.
const E = TL.events;
const caps = cBuildCaps([{ cue: 'm0', text: "Can you make 2027 from two squares? Never! Divide any square by 4. The remainder is 0 or 1. So two squares leave 0, 1 or 2. But 2027 leaves 3!" }, { cue: 'm1', text: "So it is impossible. Did you guess it? Comment your lucky number for the new year!" }], 3, 16);
function box(x, y, w, h, label, col, k, size = 64) { if (k <= 0) return; const a = ease.outBack(Math.min(1, k)); cRect(x - w * a / 2, y - h * a / 2, w * a, h * a, 22, '#0d0d0f', col, 6); cText(label, x, y, { size: size * a, weight: '800' }); }
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .1, E.q + .3));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .92;
    if (t < E.divide) {
      const a = prog(t, .05, .5);
      box(300, 860, 250, 250, '?²', CL.gold, a, 100); cText('+', 540, 860, { size: 130, weight: '800', alpha: a }); box(780, 860, 250, 250, '?²', CL.gold, a, 100);
      cText('= 2027', 540, 1120, { size: 140, weight: '800', alpha: a });
      if (t >= E.never) { const k = ease.outBack(prog(t, E.never, E.never + .3)); ctx.save(); ctx.translate(540, 870); ctx.rotate(-.16); ctx.scale(k, k); cRect(-330, -105, 660, 210, 26, 'rgba(0,0,0,.9)', CL.red, 14); cText('NEVER!', 0, 5, { size: 150, weight: '800', color: CL.red }); ctx.restore(); }
    } else if (t < E.two) {                                      // every square ÷ 4 leaves 0 or 1
      cText('square ÷ 4', 330, 600, { size: 56, color: CL.gray }); cText('remainder', 790, 600, { size: 56, color: CL.gray });
      for (let n = 1; n <= 6; n++) {
        const k = prog(t, E.divide + .1 + (n - 1) * .28, E.divide + .4 + (n - 1) * .28); if (k <= 0) continue;
        const y = 600 + n * 108, r = (n * n) % 4, col = r ? CL.gold : CL.green, hl = t >= E.zero ? 1 + .1 * Math.max(0, Math.sin((t - E.zero) * 7 - n)) : 1;
        cText(n + '² = ' + n * n, 330, y, { size: 66, weight: '800', alpha: k }); box(790, y, 120 * hl, 88 * hl, String(r), col, k, 58);
      }
    } else if (t < E.but) {                                      // two squares: 0+0, 0+1, 1+1
      [[0, 0], [0, 1], [1, 1]].forEach(([a, b], i) => {
        const k = prog(t, E.two + .15 + i * .45, E.two + .5 + i * .45); if (k <= 0) return; const y = 720 + i * 210;
        box(230, y, 150, 150, String(a), a ? CL.gold : CL.green, k, 80); cText('+', 385, y, { size: 90, alpha: k }); box(540, y, 150, 150, String(b), b ? CL.gold : CL.green, k, 80); cText('=', 695, y, { size: 90, alpha: k }); box(850, y, 150, 150, String(a + b), CL.white, k, 80);
      });
      cText('only 0, 1 or 2', 540, 1390, { size: 72, weight: '800', color: CL.gold, alpha: prog(t, E.two + 1.4, E.two + 1.8) });
    } else {                                                     // 2027 leaves 3
      const a = ease.outBack(prog(t, E.but, E.but + .35));
      cText('2027', 540, 680, { size: 200 * a, weight: '800' });
      cText('= 4 × 506 + 3', 540, 880, { size: 100, weight: '800', alpha: prog(t, E.but + .3, E.but + .7) });
      for (let i = 0; i < 3; i++) { const k = ease.outBack(prog(t, E.three + i * .12, E.three + .35 + i * .12)); if (k > 0) cDot(390 + i * 150, 1070, 48 * k, CL.red); }
      cText('remainder 3 ✗', 540, 1250, { size: 90, weight: '800', color: CL.red, alpha: prog(t, E.three + .2, E.three + .5) });
      cSparks(540, 1070, E.three + .2, t, CL.red, 32, 420, 11);
    }
    ctx.restore();
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const s = 1 + .04 * Math.sin(t * 5); ctx.translate(540, 920); ctx.scale(s, s);
      cText('Your lucky', 0, -200, { size: 140, weight: '800' }); cText('number', 0, -30, { size: 140, weight: '800' }); cText('for 2027?', 0, 150, { size: 150, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    }
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: '2027', c: CL.gold }, { s: ' from' }], [{ s: 'two squares?' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: 'Lucky number?', c: CL.gold }], [{ s: 'Comment it!' }]], E.q + .05, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1590, size: 80 });
  cWatermark();
}
