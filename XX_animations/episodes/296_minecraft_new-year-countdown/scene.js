// Episode 296: New Year's Eve countdown. Ten rockets, each bursts with the name of a real commenter of 31.12.
const E = TL.events, C = TL.cues;
const NAMES = ['@andreimalai971', '@Roohigd', '@heyheysstik45', '@verity-6l7', '@Milagarcia-q4m', '@Aldars-v6z', '@pomni_fan8', '@danie_7408', '@clutchgamer-f1j', '@PRODOGMAN1011'];
const RGB = ['255,90,90', '120,255,140', '255,220,90', '150,190,255', '255,140,230'];
const SPOT = [[300, 640], [780, 830], [500, 1010], [790, 600], [290, 820], [700, 1040]];     // three rockets are on screen at once
let W0 = null, caps = null;
function setup() {
  if (W0) return;
  W0 = XM.build({ path: false, tree: [0, 19], cabin: [-9, 20], forest: 90, trees: [[-9, 12, 7], [9, 13, 8], [-7, 8, 6], [8, 7, 6]], lanterns: [[-5, 7], [5, 7]], presents: [[-2, 1, 12], [2, 1, 12, 'gold_block', 'red_wool'], [-1, 1, 11, 'lapis_block', 'white_wool', .8], [1, 1, 13], [3, 1, 11]] });
  caps = buildCaptions([{ cue: 'u0', text: 'It is almost 2027! Count with me!' }, { cue: 'u2', text: 'Happy New Year! Thank you all for this year!' }, { cue: 'u3', text: 'What is your wish for 2027? Comment it, and maybe I animate it!' }]);
}
function burst(k, x, y, col, n = 40, R = 260) {                   // k = seconds since the rocket opened
  if (k <= 0 || k > 1.3) return;
  for (let i = 0; i < n; i++) { const g = i / n * 6.283, d = R * ease.out(Math.min(1, k / .6)) * (.5 + (i % 5) * .12); ctx.fillStyle = 'rgba(' + col + ',' + Math.max(0, 1 - k / 1.3) + ')'; ctx.fillRect(x + Math.cos(g) * d, y + Math.sin(g) * d + k * k * 80, 13, 13); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; XM.glow(x, y, R * .9, 'rgba(' + col + ',A)', Math.max(0, .35 - k * .5)); ctx.restore();
}
function trail(k, x, y, col) {                                    // rising rocket, k = 0..1
  if (k <= 0 || k >= 1) return;
  for (let i = 0; i < 9; i++) { const u = ease.out(Math.max(0, k - i * .04)); ctx.fillStyle = 'rgba(' + (i ? col : '255,255,255') + ',' + (1 - i / 10) + ')'; ctx.fillRect(x - 7 + Math.sin(i * 2 + k * 9) * i, lerp(1330, y, u), 14 - i, 22); }
}
function draw(t) {
  setup();
  const zero = t >= E.zero, counting = t >= E.count[0] - .15 && !zero;
  const cam = { pos: [0, lerp(5.4, 4.9, ease.inOut(prog(t, 0, 1.6))), lerp(-8, -6.6, ease.inOut(prog(t, 0, E.zero)))], yaw: 0, pitch: -.02, fov: 58 };
  XM.world3(W0, t, cam, () => { VG.draw(VG.parts(W3.snowGolem({ arm: .7 + Math.sin(t * 6) * (zero ? .5 : .15) }), { x: 3.4, y: 1, z: 10.5, yaw: Math.PI * 1.15, scale: 1.1 })); });
  XM.lightGlows(W0, t);
  // countdown rockets, each with a name
  NAMES.forEach((name, i) => {
    const t0 = E.count[i], [x, y] = SPOT[i % 6], col = RGB[i % 5];
    trail((t - t0) / .4, x, y, col); burst(t - t0 - .4, x, y, col, 34, 200);
  });
  if (zero) for (let i = 0; i < 26; i++) { const t0 = E.zero + i * .33; trail((t - t0 + .3) / .3, 130 + (i * 347) % 820, 480 + (i * 211) % 560, RGB[i % 5]); burst(t - t0, 130 + (i * 347) % 820, 480 + (i * 211) % 560, RGB[i % 5], 40, 200 + (i % 3) * 60); }
  // figures: three guests in the back, the creator in front
  [-2.6, -.3, 1.9].forEach((x, i) => {
    const hop = zero ? Math.abs(Math.sin((t - E.zero) * 6 + i * 1.3)) * .35 : 0;
    const pose = zero ? XM.pose(t, { armF: [105 + Math.sin(t * 11 + i) * 20, 15], armB: [-105 - Math.sin(t * 11 + i) * 20, -15] }) : XM.pose(t + i, { armF: [i === 1 ? 95 + Math.sin(t * 7) * 20 : 14, 18] });
    XM.man(x, 9 + (i % 2), { t: t + i, pose, face: { eyes: 'happy', mouth: zero ? 'big' : 'smile', look: -x * 2 }, lift: hop, size: .85, dir: x > 0 ? -1 : 1, hat: true });
  });
  const w = XM.walk(t, t, -5.0, -1.9, 0, 1.2);
  let pose = w.pose, face = { eyes: 'happy', mouth: 'smile', look: 6 };
  if (counting) { const n = E.count.filter(c => t >= c).length, k = n ? Math.max(0, 1 - (t - E.count[n - 1]) * 2.5) : 0; pose = XM.pose(t, { armF: [100 + 20 * k, 12], armB: [-25, 30], lean: -3 * k }); face = { eyes: 'wide', mouth: k > .4 ? 'big' : 'smile', look: 6 }; }
  if (zero) { pose = XM.pose(t, { armF: [108 + Math.sin(t * 12) * 16, 14], armB: [-108 - Math.sin(t * 12) * 16, -14] }); face = { eyes: 'happy', mouth: 'big', look: 0 }; }
  const talk = XM.talk(t, 'u0') || XM.talk(t, 'u2') || XM.talk(t, 'u3'); if (talk) face.mouth = talk;
  XM.man(w.x, 3.8, { t, pose, face, lift: zero && t < E.wish ? Math.abs(Math.sin((t - E.zero) * 7)) * .25 : 0 });
  XM.snow(t);
  // names in the bursts (above everything else in the sky)
  NAMES.forEach((name, i) => {
    const k = t - E.count[i] - .4; if (k <= 0 || k > 2.1) return;
    const [x, y] = SPOT[i % 6], s = ease.outBack(Math.min(1, k / .25)), a = Math.min(1, (2.1 - k) / .35), wd = name.length * 6 * 4.6;
    ctx.save(); ctx.translate(clamp(x, wd / 2 + 16, W - wd / 2 - 16), y); ctx.scale(s, s); mcText(name, 0, 0, { k: 4.6, color: '#ffffff', outline: true, alpha: a });
    if (name === '@PRODOGMAN1011') mcText('HAPPY BIRTHDAY!', 0, 62, { k: 4.6, color: '#ffd23f', outline: true, alpha: a });
    ctx.restore();
  });
  // big texts on top
  const n = E.count.filter(c => t >= c).length;
  if (t < E.count[0]) { const k = ease.outBack(prog(t, .1, .5)); ctx.save(); ctx.translate(540, 270); ctx.scale(k, k); mcText('NEW YEAR', 0, -60, { k: 11, color: '#ffd23f', outline: true }); mcText('COUNTDOWN!', 0, 60, { k: 10, color: '#ffffff', outline: true }); ctx.restore(); }
  else if (!zero) { const a = t - E.count[n - 1], s = 1 + .5 * Math.max(0, 1 - a * 5); ctx.save(); ctx.translate(540, 300); ctx.scale(s, s); mcText(String(11 - n), 0, 0, { k: 34, color: n > 7 ? '#ff6a5a' : '#ffd23f', outline: true }); ctx.restore(); }
  else if (t < E.wish) { const k = ease.outBack(prog(t, E.zero, E.zero + .45)); ctx.save(); ctx.translate(540, 260); ctx.scale(k, k); mcText('HAPPY', 0, -110, { k: 13, color: '#ffffff', outline: true }); mcText('NEW YEAR!', 0, 20, { k: 14, color: '#ffd23f', outline: true }); mcText('2027', 0, 190, { k: 24, color: '#7CFF6B', outline: true }); ctx.restore(); }
  else { const k = ease.outBack(prog(t, E.wish, E.wish + .4)); ctx.save(); ctx.translate(540, 270); ctx.scale(k, k); mcText('YOUR WISH', 0, -60, { k: 11, color: '#ffffff', outline: true }); mcText('FOR 2027?', 0, 70, { k: 12, color: '#ffd23f', outline: true }); ctx.restore(); followButton(t, E.wish + 1.6, 1500, 'COMMENT IT!'); }
  drawCaptions(caps, t, { y: 1660, size: 72, maxW: 940 });
  XM.mark();
}
