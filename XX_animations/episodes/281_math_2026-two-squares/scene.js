// Episode 281 (clean look): 2026 = 45^2 + 1^2. A 45x45 square of dots, then one more. Question: 2027 as two squares?
const E = TL.events;
const caps = cBuildCaps([{ cue: 'x0', text: "Goodbye, twenty twenty-six! Look what this year is made of. A square of dots, forty-five by forty-five. That makes two thousand twenty-five: last year. Now add just one more dot. And there it is: this year!" }, { cue: 'x1', text: "Can you make twenty twenty-seven from two squares? Comment your answer!" }], 3, 16);
const N = 45, P = 18, GX = 540 - (N - 1) * P / 2 - 20, GY = 430;
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .15, E.q + .35)), one = prog(t, E.one, E.one + .6), big = prog(t, E.sum, E.sum + .5);
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - .88 * Math.max(ask, big * .75);
    let n = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const d = Math.max(i, j), t0 = .15 + (E.full - .15) * Math.pow(d / N, .8), u = prog(t, t0, t0 + .25), k = ease.outBack(u); if (u <= 0) continue; n++;
      const wave = Math.max(0, 1 - Math.abs((i + j) - (t - E.full) * 70) / 7) * (t >= E.full ? 1 : 0);
      cDot(GX + i * P, GY + j * P - wave * 8, 5.6 * k + wave * 3, wave > .3 ? CL.gold : CL.white, 1, false);
    }
    ctx.restore();
    if (one > 0) {                                             // the single extra dot drops in
      const x = GX + N * P + 14, y = lerp(150, GY + (N - 1) * P, ease.outBounce ? ease.outBounce(one) : ease.out(one));
      cDot(x, y, 16 + 3 * Math.sin(t * 9), CL.gold); cRing(x, GY + (N - 1) * P, E.one + .5, t, CL.gold, 180); cSparks(x, GY + (N - 1) * P, E.one + .5, t, CL.gold, 30, 300, 4);
    }
    cRing(540, 900, E.full, t, CL.white, 520);
    if (big <= 0) {
      cText(String(n + (t >= E.one + .5 ? 1 : 0)), 540, 1420, { size: 150, weight: '800', color: t >= E.one + .5 ? CL.gold : CL.white });
      if (t >= E.full) cText('45 × 45' + (t >= E.one + .5 ? '  +  1' : ''), 540, 1300, { size: 62, weight: '700', color: CL.gold, alpha: prog(t, E.full, E.full + .3) });
    } else {
      ctx.save(); ctx.globalAlpha = 1 - ask; const k = ease.outBack(big) * (1 + .025 * Math.sin(t * 7)); ctx.translate(540, 900); ctx.scale(k, k);
      cText('2026', 0, -110, { size: 270, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 34 }); cText('= 45² + 1²', 0, 120, { size: 120, weight: '800' }); ctx.restore();
      cSparks(240, 640, E.sum + .1, t, CL.green, 30, 320, 5); cSparks(840, 640, E.sum + .35, t, CL.red, 30, 320, 9); cSparks(540, 1180, E.sum + .6, t, CL.gold, 40, 420, 2);
    }
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const s = 1 + .04 * Math.sin(t * 5); ctx.translate(540, 900); ctx.scale(s, s);
      cText('2027', 0, -130, { size: 270, weight: '800', color: CL.white }); cText('= ?² + ?²', 0, 120, { size: 140, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 24 }); ctx.restore();
    }
  }, 900, .025);
  if (t < E.q) cHook(t, [[{ s: 'Goodbye ' }, { s: '2026', c: CL.gold }], [{ s: 'What is it made of?' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: 'And ' }, { s: '2027', c: CL.gold }, { s: '?' }], [{ s: 'Comment your answer!' }]], E.q + .1, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1600, size: 82 });
  cWatermark();
}
