// Episode 300: weekdays of the 13th in 2027, computed with Date.UTC. Only August is a Friday.
const E = TL.events;
const caps = cBuildCaps([{ cue: 'm0', text: "2027 starts on a Friday. How many Friday the 13ths will it have? 12 months, 12 chances. But only one works: August!" }, { cue: 'm1', text: "And on which weekday does 2028 start? Comment your guess!" }], 3, 16);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WD = MON.map((_, m) => new Date(Date.UTC(2027, m, 13)).getUTCDay());
const pos = i => [200 + (i % 3) * 340, 640 + Math.floor(i / 3) * 200];
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .1, E.q + .3));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .93;
    if (t < E.how) {
      const a = ease.outBack(prog(t, .05, .45));
      cRect(540 - 330 * a, 700, 660 * a, 640, 40, '#0d0d0f', CL.white, 8); cRect(540 - 330 * a, 700, 660 * a, 150, 40, CL.red);
      cText('JANUARY 2027', 540, 778, { size: 70 * a, weight: '800' }); cText('1', 540, 1040, { size: 300 * a, weight: '800' }); cText('FRIDAY', 540, 1260, { size: 100 * a, weight: '800', color: CL.gold });
    } else {
      const scan = t < E.but ? Math.floor(12 * prog(t, E.months, E.but)) : 12;
      MON.forEach((name, i) => {
        const k = ease.outBack(prog(t, E.how + i * .06, E.how + .3 + i * .06)); if (k <= 0) return; const [x, y] = pos(i);
        const known = i < scan, fri = known && WD[i] === 5, hit = fri && t >= E.aug - .05, s = k * (hit ? 1.14 + .05 * Math.sin(t * 7) : 1);
        cRect(x - 150 * s, y - 80 * s, 300 * s, 160 * s, 22, hit ? '#2a2206' : '#0d0d0f', hit ? CL.gold : CL.dim, hit ? 10 : 5);
        cText(name + ' 13', x, y - 28, { size: 54 * s, weight: '800', color: hit ? CL.gold : CL.white });
        cText(known ? DAY[WD[i]] : '?', x, y + 38, { size: 56 * s, weight: '800', color: hit ? CL.gold : known ? CL.gray : CL.dim });
      });
      if (t >= E.aug) { const [x, y] = pos(7); cRing(x, y, E.aug, t, CL.gold, 260); cSparks(x, y, E.aug, t, CL.gold, 36, 420, 6); const a = ease.outBack(prog(t, E.aug, E.aug + .35)); cText('only 1!', 540, 1500, { size: 130 * a, weight: '800', color: CL.gold }); }
    }
    ctx.restore();
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const s = 1 + .04 * Math.sin(t * 5); ctx.translate(540, 920); ctx.scale(s, s);
      cText('Jan 1, 2028', 0, -180, { size: 140, weight: '800' }); cText('= ?', 0, 90, { size: 260, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    }
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: 'Friday the ' }, { s: '13th', c: CL.gold }], [{ s: 'in 2027?' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: '2028 starts on...?', c: CL.gold }], [{ s: 'Comment your guess!' }]], E.q + .05, { size: 72, y: 235 });
  cDrawCaps(caps, t, { y: 1680, size: 76 });
  cWatermark();
}
