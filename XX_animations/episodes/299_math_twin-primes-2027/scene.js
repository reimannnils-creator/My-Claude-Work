// Episode 299: 2027 and 2029 are twin primes. The factors of the other numbers are computed here.
const E = TL.events;
const caps = cBuildCaps([{ cue: 'm0', text: "2027 is a prime number. And it has a twin! 2029 is prime too. Only one even number sits between them. That is called a twin prime pair!" }, { cue: 'm1', text: "What is the next pair after that? Comment your guess!" }], 3, 16);
const NUMS = []; for (let n = 2021; n <= 2032; n++) { let f = 0; for (let d = 2; d * d <= n; d++) if (n % d === 0) { f = d; break; } NUMS.push({ n, f }); }
const pos = i => [200 + (i % 3) * 340, 640 + Math.floor(i / 3) * 190];
function draw(t) {
  cBg(t); cSeries();
  const ask = ease.inOut(prog(t, E.q - .1, E.q + .3));
  cCam(t, () => {
    ctx.save(); ctx.globalAlpha = 1 - ask * .93;
    NUMS.forEach(({ n, f }, i) => {
      const k = ease.outBack(prog(t, .05 + i * .06, .35 + i * .06)); if (k <= 0) return; const [x, y] = pos(i);
      const me = n === 2027 && t >= E.is, tw = n === 2029 && t >= E.twin, mid = n === 2028 && t >= E.mid, out = f && t >= E.is + .5 + i * .07;
      const hit = me || tw, s = k * (hit ? 1.08 + .04 * Math.sin(t * 6) : 1);
      cRect(x - 150 * s, y - 72 * s, 300 * s, 144 * s, 22, hit ? '#2a2206' : '#0d0d0f', hit ? CL.gold : mid ? CL.green : CL.dim, hit || mid ? 9 : 5);
      cText(String(n), x, out ? y - 16 : y, { size: 78 * s, weight: '800', color: hit ? CL.gold : out && !mid ? CL.gray : CL.white });
      if (out) cText(f + ' × ' + n / f, x, y + 42, { size: 34, color: mid ? CL.green : CL.red });
    });
    const [ax, ay] = pos(6), [bx, by] = pos(8);                  // 2027 and 2029
    cRing(ax, ay, E.is, t, CL.gold, 240); cRing(bx, by, E.twin, t, CL.gold, 240); cSparks(bx, by, E.twin + .05, t, CL.gold, 28, 320, 4);
    if (t >= E.pair) { const a = ease.outBack(prog(t, E.pair, E.pair + .4)); cText('TWIN PRIMES', 540, 1500, { size: 110 * a, weight: '800', color: CL.gold }); cSparks(540, 1500, E.pair + .1, t, CL.gold, 30, 420, 9); }
    ctx.restore();
    if (ask > 0) {
      ctx.save(); ctx.globalAlpha = ask; const s = 1 + .04 * Math.sin(t * 5); ctx.translate(540, 920); ctx.scale(s, s);
      cText('2027 · 2029', 0, -230, { size: 120, weight: '800' }); cText('next pair:', 0, -30, { size: 100, color: CL.gray }); cText('? · ?', 0, 200, { size: 220, weight: '800', color: CL.gold, glow: CL.gold, glowBlur: 30 }); ctx.restore();
    }
  }, 900, .02);
  if (t < E.q) cHook(t, [[{ s: '2027', c: CL.gold }, { s: ' is prime' }], [{ s: 'and has a twin!' }]], .02, { size: 80, y: 235 });
  else cHook(t, [[{ s: 'Next twin pair?', c: CL.gold }], [{ s: 'Comment your guess!' }]], E.q + .05, { size: 76, y: 235 });
  cDrawCaps(caps, t, { y: 1680, size: 76 });
  cWatermark();
}
