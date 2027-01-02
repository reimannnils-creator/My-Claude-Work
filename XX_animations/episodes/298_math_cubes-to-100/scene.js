// Episode 298: answer to 295. 1^3+...+100^3 = (1+...+100)^2 = 5050^2 = 25,502,500.
const E = TL.events;
const caps = cBuildCaps([{ cue: 'm0', text: "All cubes from 1 to 100, without a calculator! First add 1 to 100: 5050. Then square it. 25,502,500!" }, { cue: 'm1', text: "Did you get it? Comment yes or no!" }], 3, 16);
const PAL = ['#FFC531', '#5CE08A', '#FF6154', '#5AA9FF', '#C58BFF', '#FF9F43', '#3DD6C6', '#FF7EB6'];
const SIDE = 800, SX = 540 - SIDE / 2, SY = 600, U = SIDE / 5050;
function box(x, y, w, h, label, col, k, size) { if (k <= 0) return; const a = ease.outBack(Math.min(1, k)); cRect(x - w * a / 2, y - h * a / 2, w * a, h * a, 20, '#0d0d0f', col, 6); cText(label, x, y, { size: size * a, weight: '800' }); }
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => {
    if (t < E.add) {                                             // the question
      const a = prog(t, .05, .5);
      cText('1³ + 2³ + 3³', 540, 760, { size: 120, weight: '800', alpha: a }); cText('+ ... + 100³', 540, 920, { size: 120, weight: '800', color: CL.gold, alpha: prog(t, .35, .8) }); cText('= ?', 540, 1180, { size: 220, weight: '800', alpha: prog(t, .8, 1.2) });
    } else if (t < E.sq) {                                       // Gauss pairs
      [['1', '100'], ['2', '99'], ['3', '98'], ['50', '51']].forEach(([l, r], i) => {
        const k = prog(t, E.add + .1 + i * .4, E.add + .45 + i * .4), y = 660 + i * 150 + (i === 3 ? 60 : 0);
        box(230, y, 190, 110, l, CL.gold, k, 70); cText('+', 400, y, { size: 80, alpha: k }); box(570, y, 190, 110, r, CL.green, k, 70); cText('= 101', 840, y, { size: 80, weight: '800', alpha: k });
      });
      cText('⋮', 400, 1050, { size: 90, color: CL.gray, alpha: prog(t, E.add + 1.2, E.add + 1.5) });
      const a = ease.outBack(prog(t, E.sum - .2, E.sum + .2)); if (a > 0) cText('50 × 101 = 5050', 540, 1400, { size: 100 * a, weight: '800', color: CL.gold });
    } else {                                                     // 100 borders: the k-th one holds k^3 unit squares
      const n = Math.min(100, Math.floor(100 * ease.inOut(prog(t, E.sq + .1, E.res - .15))));
      for (let k = n; k >= 1; k--) { const s = k * (k + 1) / 2 * U; ctx.fillStyle = PAL[k % PAL.length]; ctx.fillRect(SX, SY, s, s); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.strokeRect(SX, SY, s, s); }
      cRect(SX, SY, SIDE, SIDE, 4, 'rgba(0,0,0,0)', CL.white, 5);
      cText('5050', 540, SY - 50, { size: 76, weight: '800', color: CL.gold }); if (t < E.res) { ctx.save(); ctx.translate(SX - 55, SY + SIDE / 2); ctx.rotate(-Math.PI / 2); cText('5050', 0, 0, { size: 76, weight: '800', color: CL.gold }); ctx.restore(); }
      if (t >= E.res) { const a = ease.outBack(prog(t, E.res, E.res + .4)); cRect(540 - 470 * a, SY + SIDE / 2 - 110, 940 * a, 220, 30, 'rgba(0,0,0,.93)', CL.gold, 8); cText('25,502,500', 540, SY + SIDE / 2, { size: 150 * a, weight: '800', color: CL.gold }); cSparks(540, SY + SIDE / 2, E.res + .1, t, CL.gold, 44, 500, 7); }
      cText(n < 100 ? 'up to ' + n + '³' : '5050²', 540, 1500, { size: 90, weight: '800' });
    }
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: 'All cubes up to ' }, { s: '100³', c: CL.gold }], [{ s: 'No calculator!' }]], .02, { size: 74, y: 235 });
  else cHook(t, [[{ s: 'Did you get it?', c: CL.gold }], [{ s: 'Comment yes or no!' }]], E.q + .05, { size: 76, y: 235 });
  cDrawCaps(caps, t, { y: 1680, size: 76 });
  cWatermark();
}
