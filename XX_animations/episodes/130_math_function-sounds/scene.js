// Episode 130 (neon style, no voice) - If math functions had a sound: 6 functions, the pitch follows the curve (see build_audio.py).
const E = TL.events, C = TL.cues, PI = Math.PI;
const BOX = { x: 130, y: 640, w: 820, h: 520 };
const FN = [   // label, f, x range, y range, colour, pitch height (same as build_audio.py), caption
  { n: 'sin', lab: 'y = sin x', f: Math.sin, xr: [0, 2 * PI], yr: [-1.3, 1.3], col: NEON.cyan, yn: x => (Math.sin(x) + 1) / 2, cap: 'smooth' },
  { n: 'sq', lab: 'y = x²', f: x => x * x, xr: [0, 3], yr: [0, 9.6], col: NEON.mag, yn: x => x * x / 9, cap: 'speeding up' },
  { n: 'floor', lab: 'y = ⌊x⌋', f: x => Math.floor(Math.min(x, 5.999)), xr: [0, 6], yr: [-.6, 6.6], col: NEON.gold, yn: x => Math.floor(Math.min(x, 5.999)) / 6, cap: 'stairs' },
  { n: 'inv', lab: 'y = 1/x', f: x => 1 / x, xr: [.2, 4], yr: [0, 5.4], col: NEON.lime, yn: x => Math.min(1 / x, 5) / 5, cap: 'falling' },
  { n: 'exp', lab: 'y = eˣ', f: Math.exp, xr: [0, 4], yr: [0, 58], col: NEON.red, yn: x => (Math.exp(x) - 1) / (Math.exp(4) - 1), cap: 'explosion' },
  { n: 'tan', lab: 'y = tan x', f: Math.tan, xr: [0, 5.3], yr: [-4, 4], col: NEON.violet, yn: x => (clamp(Math.tan(x), -4, 4) + 4) / 8, cap: 'siren' },
];
const SEG = 4, LEAD = .3, TRAIL = .3;
function scope(t, col, cyc, k = 1, y = 1320, amp = 62) {   // oscilloscope: denser wave = higher pitch
  nStroke(() => { ctx.beginPath(); for (let i = 0; i <= 160; i++) { const u = i / 160, a = Math.sin(PI * u); const px = BOX.x + u * BOX.w, py = y + Math.sin(2 * PI * (cyc * u - t * 2.5)) * amp * a; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } }, col, 6, k);
}
function fnScene(i) {
  const F = FN[i], s = E['s' + i], t0 = s + LEAD, t1 = s + SEG - TRAIL;
  return t => {
    const k = prog(t, t0, t1), x = lerp(F.xr[0], F.xr[1], k);
    withPop(t, s, W / 2, 530, () => nText(F.lab, 0, 0, { size: 84, color: F.col, glowColor: F.col, glowBlur: 36, font: NMONO }), .5);
    nAxes(BOX, F.xr[0] <= 0 ? F.xr : [F.xr[0] - (F.xr[1] - F.xr[0]) * .02, F.xr[1]], F.yr, '', '', .9);
    const xr = F.xr[0] <= 0 ? F.xr : [F.xr[0] - (F.xr[1] - F.xr[0]) * .02, F.xr[1]];
    const tip = nCurve(F.f, BOX, xr, F.yr, F.col, x, 9, 1, F.xr[0], 500);
    const m = nMap(BOX, xr, F.yr), ty = clamp(tip[1], BOX.y - 30, BOX.y + BOX.h + 20);
    if (k > 0 && k < 1 && tip[1] > BOX.y - 14 && tip[1] < BOX.y + BOX.h + 14) { nDot(tip[0], ty, 17, NEON.white); nLine(tip[0], ty, tip[0], BOX.y + BOX.h, F.col, 3, .45, [10, 10]); }
    const playing = k > 0 && k < 1;
    scope(t, F.col, 2 + 12 * F.yn(x), playing ? 1 : .25);
    withPop(t, s + .2, W / 2, 1480, () => nText(F.cap, 0, 0, { size: 96, color: NEON.white, glowColor: F.col, glowBlur: 30 }), .5);
  };
}
function intro(t) {   // idle wave under the hook
  scope(t * .8, NEON.cyan, 3, show(t, .2, .8), 900, 110);
  scope(t * 1.1 + 1, NEON.mag, 4.5, show(t, .4, .8) * .8, 900, 80);
}
const show = (t, t0, d = .4) => ease.out(prog(t, t0, t0 + d));
function outro(t) {   // all six curves + question
  const o = E.outro;
  FN.forEach((F, i) => {
    const cx = 270 + (i % 3) * 270, cy = 610 + Math.floor(i / 3) * 230, b = { x: cx - 100, y: cy - 70, w: 200, h: 140 };
    { ctx.save(); ctx.globalAlpha *= show(t, o + .1 + i * .12, .4);
      const xr = F.xr[0] <= 0 ? F.xr : [F.xr[0] - (F.xr[1] - F.xr[0]) * .02, F.xr[1]];
      nCurve(F.f, b, xr, F.yr, F.col, xr[1], 6, 1, F.xr[0], 220);
      nText(F.lab.replace('y = ', ''), cx, cy + 112, { size: 34, color: F.col, glow: null, font: NMONO, weight: '600' });
    ctx.restore(); }
  });
  if (t >= o + .9) nText('Which sound is your favorite?', W / 2, 1050, { size: 62, color: NEON.white, alpha: show(t, o + .9) });
  withPop(t, E.cta, W / 2, 1190, () => nPill('COMMENT YOUR FAVORITE', 0, 0, 780, 120, NEON.cyan, 1, 44), .45);
  withPop(t, E.cta + .5, W / 2, 1340, () => nPill('FOLLOW FOR MORE MATH', 0, 0, 780, 120, NEON.mag, 1, 44), .45);
}
function draw(t) {
  nBg(t);
  text('MATH BITES', W / 2, 108, { size: 30, font: NFONT, color: NEON.cyan, alpha: .55, weight: '600' });
  drawScenes(t, [[intro, -1, E.s0 + .2], ...FN.map((F, i) => [fnScene(i), E['s' + i], E['s' + i] + SEG + .1]), [outro, E.outro, TL.total + 1]], .2);
  nHook(t, [[{ s: 'If ' }, { s: 'math functions', c: NEON.cyan }], [{ s: 'had a ' }, { s: 'sound', c: NEON.mag }, { s: '…' }]], .1, { size: 84 });
  nBloom(.55);
  nWatermark(t);
}
