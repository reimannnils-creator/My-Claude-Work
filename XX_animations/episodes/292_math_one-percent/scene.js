// Episode 292: 1.01^365 = 37.8 and 0.99^365 = 0.026. The curves are computed, not drawn by hand.
const E = TL.events;
const caps = cBuildCaps([{ cue: 'm0', text: "1% better every day. How much better are you after one year? About 5 times? No! You are almost 38 times better!" }, { cue: 'm1', text: "And 1% worse every day? Less than 3% of you is left! What will you improve in 2027? Comment it!" }], 3, 16);
const X0 = 130, X1 = 950, YB = 1250, YT = 600;
function axes() { cLine(X0, YB, X1, YB, CL.gray, 4); cLine(X0, YB, X0, YT - 30, CL.gray, 4); cText('day 1', X0 + 30, YB + 48, { size: 34, color: CL.gray }); cText('day 365', X1 - 50, YB + 48, { size: 34, color: CL.gray }); }
function curve(fn, k, col) {                                     // draw y = fn(day) up to day 365*k; returns the tip
  const pt = d => [X0 + (X1 - X0) * d / 365, YB - (YB - YT) * fn(d)];
  cStroke(() => { ctx.beginPath(); ctx.moveTo(...pt(0)); for (let d = 1; d <= 365 * k; d += 1) ctx.lineTo(...pt(d)); }, col, 11);
  return pt(Math.floor(365 * k));
}
function draw(t) {
  cBg(t); cSeries();
  const down = t >= E.worse, ask = ease.inOut(prog(t, E.q - .1, E.q + .3));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .92;
    if (!down) {
      if (t < E.no) {                                            // the year as 365 little days
        for (let i = 0; i < 365; i++) { const a = prog(t, .1 + i * .011, .25 + i * .011); if (a > 0) cRect(143 + (i % 25) * 32, 640 + Math.floor(i / 25) * 32, 26, 26, 5, i < 364 * prog(t, .1, E.guess) ? CL.gold : CL.dim, null, 0, a); }
        cText('day ' + Math.max(1, Math.round(365 * prog(t, .1, E.guess))), 540, 1180, { size: 72, weight: '800' });
        if (t >= E.guess) { const a = ease.outBack(prog(t, E.guess, E.guess + .35)); cRect(540 - 250 * a, 800, 500 * a, 200, 30, 'rgba(0,0,0,.92)', CL.white, 6); cText('5× ?', 540, 905, { size: 140 * a, weight: '800' }); }
      } else {
        axes(); const k = ease.in(prog(t, E.no + .15, E.hit)), v = d => Math.pow(1.01, d) / 37.78;
        const p = curve(v, Math.max(.01, k), CL.green); cDot(p[0], p[1], 18, CL.white);
        const now = Math.pow(1.01, 365 * k), pop = 1 + .15 * Math.max(0, 1 - Math.abs(t - E.hit - .12) * 5);
        cText(now.toFixed(1) + '×', 430, 800, { size: 170 * pop, weight: '800', color: t >= E.hit ? CL.green : CL.white });
        cText('better', 430, 920, { size: 60, color: CL.gray });
        cRing(p[0], p[1], E.hit, t, CL.green, 260); cSparks(p[0], p[1], E.hit, t, CL.gold, 36, 420, 5);
        if (t >= E.hit) cText('1.01³⁶⁵ = 37.8', 540, 1400, { size: 74, weight: '800', color: CL.gold, alpha: prog(t, E.hit, E.hit + .3) });
      }
    } else {
      axes(); const k = ease.out(prog(t, E.worse + .2, E.left + .5)), v = d => Math.pow(.99, d);
      const p = curve(v, Math.max(.01, k), CL.red); cDot(p[0], p[1], 18, CL.white);
      const pct = 100 * Math.pow(.99, 365 * k);
      cText((pct < 10 ? pct.toFixed(1) : Math.round(pct)) + '%', 620, 760, { size: 190, weight: '800', color: CL.red });
      cText('of you is left', 620, 890, { size: 60, color: CL.gray });
      cSparks(p[0], p[1], E.left + .5, t, CL.red, 24, 280, 9);
      cText('0.99³⁶⁵ = 0.026', 540, 1400, { size: 74, weight: '800', color: CL.gold, alpha: prog(t, E.left, E.left + .3) });
    }
    ctx.restore();
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const s = 1 + .04 * Math.sin(t * 5); ctx.translate(540, 920); ctx.scale(s, s);
      cText('Your 1%', 0, -150, { size: 150, weight: '800' }); cText('for 2027?', 0, 40, { size: 150, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    }
  }, 900, .02);
  if (t < E.q) cHook(t, down ? [[{ s: '1% ' }, { s: 'worse', c: CL.red }], [{ s: 'every day?' }]] : [[{ s: '1% ' }, { s: 'better', c: CL.green }, { s: ' every day' }], [{ s: 'After 1 year?' }]], down ? E.worse : .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: 'New year, ' }, { s: '1%', c: CL.gold }], [{ s: 'Comment it!' }]], E.q + .05, { size: 80, y: 235 });
  cDrawCaps(caps, t, { y: 1590, size: 80 });
  cWatermark();
}
