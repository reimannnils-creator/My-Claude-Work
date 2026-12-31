// Episode 39 - comment short: "Add a vid of him playing hockey" (@janetfish552). Jingle intro, comment card, ice rink: he skates in, winds up, slap shot;
// the goalie is a creeper (3D box model, original texture): the puck hits it, it hisses and swells, boom, the puck rolls into the net: GOAL 1:0.
// Pure function of t (timeline.json).
const E = TL.events, C = TL.cues;
const QUOTE = ['Add a vid of him playing hockey'], FLOOR = 1380, SX = 210, GX = 800, CX = 610;
const caps = buildCaptions([
  { cue: 'h1', text: 'A viewer asked for hockey. So, here is hockey.' }, { cue: 'h2', text: 'He winds up for a slap shot.' },
  { cue: 'h3', text: 'The goalie is a creeper. What could go wrong?' }, { cue: 'h4', text: 'The puck hits. And the goalie hisses.' },
  { cue: 'h5', text: 'Goal! The goalie did not survive.' }, { cue: 'h6', text: 'Follow for more.' },
]);
const CREEPER = sw => [
  { x0: -4, y0: 0, z0: 2, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: 4, a: sw } }, { x0: 0, y0: 0, z0: 2, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: 4, a: -sw } },
  { x0: -4, y0: 0, z0: -6, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: -4, a: -sw } }, { x0: 0, y0: 0, z0: -6, w: 4, h: 6, d: 4, u: 0, v: 16, swingX: { cy: 6, cz: -4, a: sw } },
  { x0: -4, y0: 6, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 }, { x0: -4, y0: 18, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
];
const crowd = (() => { const r = rng(5), cols = ['#b33', '#cc3', '#38c', '#3a5', '#c63', '#a4a']; return Array.from({ length: 70 }, () => ({ x: r() * W, y: 760 + r() * 360, c: cols[Math.floor(r() * 6)], ph: r() * 6 })); })();
const puckX = t => {                                               // x of the puck: with the stick, shot, bounce, boom, into the net
  if (t < E.shot) return SX + 175;
  if (t < E.hit) return lerp(SX + 175, CX - 70, ease.in(prog(t, E.shot, E.hit)));
  if (t < E.hit + .35) return lerp(CX - 70, CX - 120, ease.out(prog(t, E.hit, E.hit + .35)));
  if (t < E.boom) return CX - 120;
  return lerp(CX - 120, GX + 30, ease.in(prog(t, E.boom, E.goal + .25)));
};
function arena(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a0c18'); g.addColorStop(1, '#161a2e'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const cheer = t >= E.goal ? Math.abs(Math.sin((t - E.goal) * 9)) * 22 : 0;
  for (const c of crowd) { ctx.fillStyle = '#10121e'; ctx.fillRect(c.x, c.y - cheer * (.5 + .5 * Math.sin(c.ph)), 44, 60); ctx.fillStyle = c.c; ctx.globalAlpha = .75; ctx.fillRect(c.x + 10, c.y - 14 - cheer * (.5 + .5 * Math.sin(c.ph)), 24, 24); ctx.globalAlpha = 1; }
  for (const x of [200, 880]) { const lg = ctx.createRadialGradient(x, 120, 10, x, 120, 900); lg.addColorStop(0, 'rgba(255,240,200,.35)'); lg.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H); }
  ctx.imageSmoothingEnabled = false;
  for (let c = 0; c < 13; c++) ctx.drawImage(tex('planks', 90), c * 90, FLOOR - 270, 91, 91);          // boards
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, FLOOR - 270, W, 92);
  for (let c = 0; c < 13; c++) for (let r = 0; r < 6; r++) ctx.drawImage(tex('ice', 90), c * 90, FLOOR + r * 90, 91, 91);   // ice
  ctx.fillStyle = 'rgba(8,16,40,.42)'; ctx.fillRect(0, FLOOR, W, H - FLOOR); ctx.fillStyle = 'rgba(200,230,255,.25)'; ctx.fillRect(0, FLOOR, W, 8);
  ctx.fillStyle = '#d33'; ctx.fillRect(GX - 20, FLOOR, 8, 120);                                                          // goal line marks
}
function goalNet(t) {
  const rip = t >= E.goal ? Math.exp(-(t - E.goal) * 5) * Math.sin((t - E.goal) * 30) * 10 : 0;
  ctx.save(); ctx.translate(rip, 0); ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) ctx.drawImage(tex('bars', 90), GX + c * 90, FLOOR - 180 + r * 90, 91, 91);
  ctx.fillStyle = '#d33'; ctx.fillRect(GX - 8, FLOOR - 190, 200, 12); ctx.fillRect(GX - 8, FLOOR - 190, 12, 190); ctx.restore();
}
function creeper(t) {
  if (t < E.cin0 || t > E.boom) return;
  const walk = t < E.cin1, x = walk ? lerp(1250, CX, ease.out(prog(t, E.cin0, E.cin1))) : CX, sw = walk ? Math.sin(t * 11) * .6 : 0;
  const sh = t >= E.hiss ? ease.in(prog(t, E.hiss, E.boom)) : 0, sc = 1 + .45 * sh, flash = sh > 0 ? (Math.floor((t - E.hiss) * 7) % 2 ? .65 * sh : 0) : 0, bump = t >= E.hit && t < E.hit + .2 ? Math.sin(prog(t, E.hit, E.hit + .2) * Math.PI) * 6 : 0;
  drawBoxes(x + bump, FLOOR + 6, 13, CREEPER(sw), { img: IMG.creeper, yaw: -40, pitch: 8, scale: sc, flash, outline: .35 });
}
function hockeyStick(hand, tip) {
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = '#000'; ctx.lineWidth = 17; ctx.beginPath(); ctx.moveTo(hand[0], hand[1]); ctx.lineTo(tip[0], tip[1]); ctx.lineTo(tip[0] + 46, tip[1] + (FLOOR - tip[1] < 8 ? 0 : 0)); ctx.stroke();
  ctx.strokeStyle = '#b8864a'; ctx.lineWidth = 9; ctx.stroke(); ctx.restore();
}
function draw(t) {
  if (t < JT.end) { drawJingle(t); return; }
  const shk = shakeOf(t, [[E.shot, 6, 8], [E.hit, 7, 8], [E.boom, 24, 5]]); ctx.save(); ctx.translate(shk[0], shk[1]);
  arena(t); goalNet(t); creeper(t);
  // the shooter
  const sk = prog(t, E.skate0, E.skate1), x = lerp(-120, SX, ease.out(sk)), wind = ease.inOut(prog(t, E.wind, E.wind + .5)) * (t < E.shot ? 1 : 0), strike = ease.in(prog(t, E.shot - .1, E.shot));
  const back = wind * (1 - strike), cel = t >= E.goal;
  const pose = cel ? { lean: 2, armF: [165, 6], armB: [-165, -6], legF: [-8, 16], legB: [10, 16], air: Math.abs(Math.sin((t - E.goal) * 8)) * 16 } : { lean: 4 + back * 6 - strike * 8, armF: [lerp(52, 100, back), 42], armB: [lerp(24, 70, back), 60], legF: [14, 8], legB: [-12, 6] };
  const J = whiteStick({ x, y: FLOOR, s: 1.7, dir: 1, pose, face: { eyes: t >= E.hiss && !cel ? 'wide' : 'dot', mouth: cel ? 'big' : (t >= E.hiss ? 'o' : 'smile'), look: 4 }, faceColor: '#111',
    item: o => { const tip = t < E.shot - .1 ? [lerp(x + 150, x - 80, back), lerp(FLOOR - 6, FLOOR - 170, back)] : [lerp(x - 80, x + 165, strike), lerp(FLOOR - 170, FLOOR - 6, strike)]; if (!cel || true) hockeyStick(o.hand, t >= E.shot ? [x + 165, FLOOR - 6] : tip); } });
  // puck
  const px = puckX(t); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(px, FLOOR - 10, 30, 12, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#444'; ctx.fillRect(px - 26, FLOOR - 22, 52, 7);
  if (t >= E.boom && t < E.boom + .9) blast(CX, FLOOR - 120, E.boom, t, [tex('cobble', 60)], 9);
  if (t >= E.goal) { const a = ease.outBack(prog(t, E.goal, E.goal + .35)); ctx.save(); ctx.translate(540, 700); ctx.scale(a, a); mcText('GOAL!', 0, 0, { k: 18, color: '#ffff55', outline: true }); ctx.restore(); mcText('1 : 0', 540, 880, { k: 14, color: '#ffffff', outline: true, alpha: ease.out(prog(t, E.goal + .2, E.goal + .6)) }); const f = 1 - prog(t, E.goal, E.goal + .4); if (f > 0) { ctx.fillStyle = `rgba(255,60,60,${.3 * f})`; ctx.fillRect(0, 0, W, H); } }
  ctx.restore();
  commentCard(t, { t0: E.card0, t1: E.card1, handle: '@janetfish552', ago: '1 day ago', lines: QUOTE, y: 130, size: 46 });
  drawCaptions(caps, t, { y: 1830, size: 54, maxW: 960, hi: '#ffff55', strokeW: 12 });
  followButton(t, E.follow, 400, 'FOLLOW FOR MORE!');
  jingleFadeIn(t);
}
