// Episode 164 (clean look) - handshake problem: dots on a circle, every pair gets a line. 3 people = 3, 4 = 6, 5 = 10, formula n(n-1)/2, 23 people = 253 (the same number as 23 x 11).
const E = TL.events, C = TL.cues;
const caps = cBuildCaps([
  { cue: 'h0', text: 'Twenty-three people shake hands with everyone. How many handshakes?' },
  { cue: 'h1', text: 'Three people: three handshakes.' },
  { cue: 'h2', text: 'Four people: six. Five people: ten.' },
  { cue: 'h3', text: 'Everyone shakes with all the others, but every handshake is counted twice.' },
  { cue: 'h4', text: 'So it is n times n minus one, divided by two.' },
  { cue: 'h5', text: 'Twenty-three times twenty-two, divided by two. Two hundred fifty-three!' },
  { cue: 'h6', text: 'How many handshakes for thirty people? Comment your answer!' },
], 3, 14);
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
const CX = 540, CY = 1010, RR = 320;
const PH = [[3, E.n3, E.n4, 1.1], [4, E.n4, E.n5, 1.2], [5, E.n5, E.n23, 1.4], [23, E.n23, 1e9, 2.4]];
function pairsOf(n) { const p = []; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) p.push([i, j]); return p; }
const pos = (i, n) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [CX + RR * Math.cos(a), CY + RR * Math.sin(a)]; };
function ring(t) {
  let people = 0, hs = 0, vis = 0;
  for (const [n, t0, t1, dur] of PH) {
    if (t < t0 || t >= t1 + .35) continue;
    const a = show(t, t0, .3) * (1 - ease.out(prog(t, t1, t1 + .3)));
    const P = pairsOf(n), k = P.length * ease.inOut(prog(t, t0 + .35, t0 + .35 + dur));
    ctx.save(); ctx.globalAlpha *= a;
    P.forEach(([i, j], m) => {
      const u = clamp(k - m); if (u <= 0) return;
      const [x0, y0] = pos(i, n), [x1, y1] = pos(j, n), x = lerp(x0, x1, u), y = lerp(y0, y1, u), fresh = k - m < 1.5 && n < 23;
      cLine(x0, y0, x, y, fresh ? CL.gold : (n === 23 ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.7)'), n === 23 ? 2 : 5, 1);
    });
    for (let i = 0; i < n; i++) { const [x, y] = pos(i, n); cDot(x, y, n === 23 ? 12 : 22, CL.white, clamp((t - t0) * 6 - i * .05), n < 23); }
    ctx.restore();
    if (a > .05 && a >= vis) { people = n; hs = Math.floor(k + 1e-6); vis = a; }
  }
  if (people) {
    ctx.save(); ctx.globalAlpha *= vis;
    cRuns([{ s: people + ' people', c: CL.white }], 540, 470, 92);
    cRuns([{ s: hs + ' handshakes', c: people === 23 && t >= E.e253 ? CL.green : CL.gold }], 540, 590, 100);
    ctx.restore();
  }
}
function formula(t) {
  if (t < E.fm) return;
  const a = show(t, E.fm, .4), b = show(t, E.n23 + .2, .4);
  ctx.save();
  ctx.globalAlpha *= a * (1 - b); cRuns([{ s: 'n \u00d7 (n \u2212 1) \u00f7 2', c: CL.gold }], 540, 1420, 84); ctx.restore();
  if (t >= E.n23 + .2) {
    ctx.save(); ctx.globalAlpha *= b;
    const done = t >= E.e253;
    if (!done) cRuns([{ s: '23 \u00d7 22', c: CL.white }, { s: t >= E.e506 ? ' = 506  \u00f7 2' : '', c: CL.gold }], 540, 1420, 80);
    else cRuns([{ s: '506 \u00f7 2 = ', c: CL.white }, { s: '253', c: CL.green }], 540, 1420, 90);
    ctx.restore();
    if (done) { cSparks(CX, CY, E.e253, t, CL.green, 24, 400, 5); cRing(CX, CY, E.e253, t, CL.green, 360); }
  }
}
function draw(t) {
  cBg(t); cSeries();
  cCam(t, () => { ring(t); formula(t); }, 960, .03);
  if (t >= E.cta) withPop(t, E.cta, W / 2, 1650, () => cPill('YOUR ANSWER?', 0, 0, 620, 100, CL.gold, 46), .45);
  cHook(t, [[{ s: '23 people' }], [{ s: 'handshakes?', c: CL.gold }]], .1, { size: 84 });
  cDrawCaps(caps, t, { y: 1530, size: 100 });
  cWatermark();
}
