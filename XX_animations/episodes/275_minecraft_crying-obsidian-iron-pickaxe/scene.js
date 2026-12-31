// 275_minecraft_crying-obsidian-iron-pickaxe: POV series (from 269). Won the A/B vote under 269 (B, 8 to 5); wish: @KoHtet-c4x8n. The block really cries, and so does the figure.
const E = TL.events, C = TL.cues;
const B = 160, FLOOR = 1250, CEIL = FLOOR - 2 * B, ORE_X = 690, S = 1.3, HERO_X = 470;
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
// ------------------------------------------------------------------ world: a 2-block tunnel in deepslate, two diamond ores in the wall
function drawWorld(t) {
  ctx.imageSmoothingEnabled = false;
  for (let y = CEIL - 8 * B; y < H + 2 * B; y += B) for (let x = -360; x < W + 200; x += B) {
    const inTunnel = y >= CEIL && y < FLOOR && x < ORE_X;
    if (inTunnel) continue;
    const ore = x === ORE_X - 40 + 40 && false;
    ctx.drawImage(tex('stone', B), x, y, B + 1, B + 1);
  }
  ctx.fillStyle = 'rgba(8,10,20,.5)'; ctx.fillRect(-360, CEIL - 8 * B, W + 560, 14 * B);   // darken the stone: cave mood, the ore stays bright
  // tunnel air (dark) with a warm torch glow
  ctx.fillStyle = '#17141a'; ctx.fillRect(-360, CEIL, ORE_X + 360, 2 * B);
  const g = ctx.createRadialGradient(300, FLOOR - 160, 20, 300, FLOOR - 160, 520); g.addColorStop(0, 'rgba(255,190,110,.32)'); g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = g; ctx.fillRect(-360, CEIL, ORE_X + 360, 2 * B);
  // the two ores: lower one (stone pickaxe, no drop), upper one (iron pickaxe, diamond)
  const ores = [[FLOOR - B, E.m1a, E.break1], [CEIL, E.m2a, E.break2]];
  for (const [y, a, b] of ores) {
    ctx.drawImage(tex('stone', B), ORE_X, y, B + 1, B + 1);
    if (t < b) {
      ctx.drawImage(tex('rore', B), ORE_X, y, B + 1, B + 1);
      const glow = .1 + .07 * Math.sin(t * 5); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = glow; ctx.fillStyle = '#8b5cf6'; ctx.fillRect(ORE_X, y, B, B); ctx.restore();
      if (t >= a) ctx.drawImage(tex('ds' + Math.min(9, Math.floor(10 * prog(t, a, b))), B), ORE_X, y, B + 1, B + 1);
    } else { ctx.fillStyle = '#17141a'; ctx.fillRect(ORE_X, y, B + 1, B + 1); }
  }
  for (let x = -360; x < W + 200; x += B) ctx.drawImage(tex('stone', B), x, FLOOR, B + 1, B + 1);
  ctx.fillStyle = 'rgba(8,10,20,.5)'; ctx.fillRect(-360, FLOOR, W + 560, B + 1);
}
// purple tears: they swell on the lower edge of the block, fall and splash on the floor
function tears(t) {
  for (const [y, end, floor, n] of [[FLOOR - B, E.break1, FLOOR, 4], [CEIL, E.break2, t < E.break1 ? FLOOR - B : FLOOR, 5]]) {
    if (t >= end) continue;
    for (let i = 0; i < n; i++) {
      const per = 1.5 + i * .17, u = ((t + i * .61) % per) / per, x = ORE_X - 9 - (i % 2) * 9, y0 = y + 26 + (i * 41) % (B - 40), grow = prog(u, 0, .35), fall = ease.in(prog(u, .35, .8)), yy = lerp(y0, floor - 6, fall);
      if (u < .8) { ctx.fillStyle = '#b06bff'; ctx.fillRect(x - 6 * grow, yy - 9 * grow, 12 * grow, 18 * grow + 12 * fall); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(x - 4 * grow, yy - 6 * grow, 4 * grow, 5 * grow); }
      else { const q = prog(u, .8, 1); ctx.fillStyle = 'rgba(176,107,255,' + (1 - q) + ')'; for (const k of [-1, 0, 1]) ctx.fillRect(x + k * 26 * q - 4, floor - 8 - 26 * Math.sin(Math.PI * q) * (k ? .6 : 1), 8, 8); }
    }
  }
}
function heroTears(t, J) {
  if (t < C.k2.start - .05 || t > E.wood + 1.9) return; const a = prog(t, C.k2.start - .05, C.k2.start + .2);
  for (let i = 0; i < 12; i++) { const u = ((t * 1.7 + i / 12) % 1), s = i % 2 ? 1 : -1, x = J.hd[0] + s * (26 + 74 * u), y = J.hd[1] - 6 - 60 * Math.sin(Math.PI * Math.min(1, u * 1.25)) + 90 * u * u; ctx.globalAlpha = a * (1 - u * .6); ctx.fillStyle = '#6cc7ff'; ctx.beginPath(); ctx.ellipse(x, y, 7, 11, s * -.5, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function chips(t, t0, y, col) {
  const age = t - t0; if (age < 0 || age > .8) return;
  const r = rng(Math.floor(t0 * 10));
  for (let i = 0; i < 16; i++) {
    const vx = (r() - .5) * 600, vy = -200 - r() * 500, s = 14 + r() * 14;
    ctx.fillStyle = i % 3 ? '#707070' : col; ctx.globalAlpha = 1 - age / .8;
    ctx.fillRect(ORE_X + B / 2 + vx * age, y + B / 2 + vy * age + 1400 * age * age, s, s);
  }
  ctx.globalAlpha = 1;
}
// ------------------------------------------------------------------ the stickman
function swing(t) {
  if (t >= E.m1a && t < E.break1) return Math.sin((t - E.m1a) * 18);
  if (t >= E.m2a && t < E.break2) return Math.sin((t - E.m2a) * 22);
  return null;
}
function hero(t) {
  const sw = swing(t), iron = t >= E.bonk + .3;
  let face = { eyes: 'happy', mouth: 'big', look: 6 }, pose = { lean: 4, armF: [40, 30], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] };
  if (sw !== null) pose = t < E.m2a ? { lean: 16, armF: [44 + 34 * sw, 14], armB: [30, 30], legF: [20, -10], legB: [-12, 0] } : { lean: 8, armF: [60 + 55 * sw, 20], armB: [30, 30], legF: [14, 0], legB: [-10, 0] };
  if (t >= E.clock) face = { eyes: 'flat', mouth: 'flat', look: 0 };
  if (t >= E.break1) face = { eyes: 'wide', mouth: 'o', look: 0 };
  if (t >= C.k2.start - .1 && t < C.k3.start) { face = { eyes: 'wide', mouth: 'big', look: -10 * Math.sin(t * 6) }; pose = { lean: 0, armF: [140, 40], armB: [-140, -40], legF: [6, 0], legB: [-6, 0] }; }
  if (t < E.clock) face = { eyes: 'dot', mouth: 'frown', look: 7 };
  if (t >= C.k2.start - .1 && t < C.k3.start) face = { eyes: 'flat', mouth: Math.sin(t * 16) > 0 ? 'o' : 'frown', look: 0 };
  if (t >= C.k3.start && t < E.bonk) face = { eyes: 'flat', mouth: 'frown', look: 0 };
  if (t >= E.bonk && t < E.m2a) face = { eyes: 'x', mouth: 'o', look: 0 };
  if (t >= E.m2a) face = { eyes: 'dot', mouth: 'smile', look: 6 };
  if (t >= E.grab) { face = { eyes: 'happy', mouth: 'big', look: 0 }; pose = { lean: 0, armF: [160, 20], armB: [-30, 20], legF: [6, 0], legB: [-6, 0] }; }
  const J = whiteStick({ x: HERO_X, y: FLOOR - 5 * S, s: S, dir: 1, pose, face, faceColor: '#111', item: it => {
    if (t >= E.grab) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('rdrop', 80), it.hand[0] - 40, it.hand[1] - 90, 80, 80); ctx.restore(); return; }
    ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(sw !== null && t < E.m2a ? .8 - sw * .65 : -.3 + (sw ?? 0) * .7); ctx.imageSmoothingEnabled = false; ctx.drawImage(iron ? IMG.dpick : IMG.ipick, -16, -100, 110, 110); ctx.restore();
  } });
  if (t >= E.bonk && t < E.bonk + .9) for (let k = 0; k < 5; k++) { const a = t * 6 + k * 1.26; text('★', J.hd[0] + Math.cos(a) * 70, J.headTop + 10 + Math.sin(a) * 18, { size: 40, color: '#FFD60A', stroke: '#000', strokeW: 6 }); }
  return J;
}
// ------------------------------------------------------------------ overlays
function hook(t) {
  const a = 1 - prog(t, E.clock - .2, E.clock + .1); if (a <= 0) return;
  const k = .9 + .1 * ease.outBack(prog(t, 0, .3));
  ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 360); ctx.scale(k, k);
  mcText('POV: YOU MINE', 0, -50, { k: 9, color: '#ffffff', outline: true }); mcText('CRYING OBSIDIAN', 0, 50, { k: 8, color: '#c7a8ff', outline: true });
  ctx.restore();
}
function zero(t) {
  if (t < E.break1 || t > C.k3.start) return;
  const u = prog(t, E.break1, E.break1 + 1.4);
  mcText('+0 CRYING OBSIDIAN', 540, 1400 - 30 * u, { k: 7.5, color: '#ffd23f', outline: true, alpha: 1 - prog(t, C.k2.start + 1, C.k3.start) });
}
function woodCard(t) {                                         // the stone pickaxe close-up, then the rule card
  if (t >= E.wood && t < C.k2.start + .1) {
    const k = ease.outBack(prog(t, E.wood, E.wood + .3)) * (1 - prog(t, C.k2.start - .2, C.k2.start + .1));
    ctx.save(); ctx.translate(540, 560); ctx.scale(k, k); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(0, 0, 190, 0, 7); ctx.fill(); ctx.strokeStyle = '#c8c8c8'; ctx.lineWidth = 8; ctx.stroke();
    ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.ipick, -120, -120, 240, 240); ctx.restore();
  }
  if (t >= E.rule && t < C.k4.start + .2) {
    const k = ease.outBack(prog(t, E.rule, E.rule + .3)) * (1 - prog(t, C.k4.start - .1, C.k4.start + .2));
    ctx.save(); ctx.translate(540, 560); ctx.scale(k, k);
    ctx.fillStyle = 'rgba(16,0,16,.92)'; ctx.fillRect(-420, -190, 840, 380); ctx.strokeStyle = '#3a1a82'; ctx.lineWidth = 8; ctx.strokeRect(-414, -184, 828, 368);
    mcText('Crying obsidian needs:', 0, -120, { k: 6, color: '#ffffff' });
    ctx.imageSmoothingEnabled = false; ctx.drawImage(IMG.ipick, -330, -60, 160, 160); ctx.drawImage(IMG.dpick, 170, -60, 160, 160);
    mcText('X', -250, 150, { k: 9, color: '#ff3b30', outline: true, alpha: show(t, E.wx) }); mcText('DIAMOND +', 270, 150, { k: 4, color: '#7CFF6B', outline: true, alpha: show(t, E.rule + .6) });
    ctx.restore();
  }
}
function likeGag(t) {                                          // LIKE pill, a cursor clicks it, the iron pickaxe falls
  if (t >= E.likein && t < E.bonk + .4) {
    const a = show(t, E.likein) * (1 - prog(t, E.bonk, E.bonk + .4)), on = t >= E.click, p = on ? 1 + .25 * (1 - prog(t, E.click, E.click + .25)) : 1;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(540, 520); ctx.scale(p, p);
    ctx.fillStyle = on ? '#3EA6FF' : '#2a2a2a'; ctx.shadowColor = '#3EA6FF'; ctx.shadowBlur = on ? 30 : 0; roundRect(-230, -60, 460, 120, 60); ctx.fill(); ctx.shadowBlur = 0;
    text(on ? 'LIKED!' : 'LIKE', 0, 4, { size: 60, color: '#fff' });
    ctx.restore();
    const cu = ease.inOut(prog(t, E.likein + .3, E.click)), cx = lerp(900, 560, cu), cy = lerp(800, 540, cu), sc = t >= E.click && t < E.click + .12 ? .85 : 1;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(cx, cy); ctx.scale(2.6 * sc, 2.6 * sc); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.3, 13.2); ctx.lineTo(7.4, 20); ctx.lineTo(10, 18.8); ctx.lineTo(7, 12.3); ctx.lineTo(12.5, 12.2); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke(); ctx.restore();
  }
}
function fallingPick(t, J) {
  if (t < E.fall || t >= E.bonk + .3) return;
  const u = ease.in(prog(t, E.fall, E.bonk)), y = lerp(-200, J.headTop - 40, u), bounce = t >= E.bonk ? -60 * Math.sin(Math.PI * prog(t, E.bonk, E.bonk + .3)) : 0;
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(J.hd[0], y + bounce); ctx.rotate(t * 12); ctx.drawImage(IMG.dpick, -70, -70, 140, 140); ctx.restore();
}
function gemFly(t, J) {
  if (t < E.break2 || t >= E.grab) return;
  const u = prog(t, E.break2, E.grab), x = lerp(ORE_X + B / 2, J.hd[0] + 40, u), y = lerp(CEIL + B / 2, J.headTop - 40, u) - 160 * Math.sin(Math.PI * u);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('rdrop', 90), x - 45, y - 45, 90, 90); ctx.restore();
}
const CAPS = buildCaptions([
  { cue: 'k1', text: "I mine, and mine, and mine." },
  { cue: 'k3', text: "Crying obsidian needs a diamond pickaxe. Iron drops nothing." },
  { cue: 'k4', text: "Hit like, and I get a diamond pickaxe." },
  { cue: 'k6', text: "What next: ancient debris or a netherite block? Comment A or B!" },
]);
const SAY = [['k0', ["Aww, why is it", "crying?"]], ['k2', ["Now I'm", "crying too!"]], ['k5', ['Ow! Thank', 'you.']]];
// the real comment that asked for this block
function wishCard(t) {
  const a = ease.outBack(prog(t, .35, .75)) * (1 - prog(t, E.clock - .25, E.clock)); if (a <= 0) return;
  ctx.save(); ctx.translate(540, 560); ctx.scale(a, a);
  ctx.fillStyle = 'rgba(255,255,255,.96)'; roundRect(-380, -78, 760, 156, 26); ctx.fill();
  ctx.fillStyle = '#8b5cf6'; ctx.beginPath(); ctx.arc(-305, 0, 44, 0, 7); ctx.fill();
  text("K", -305, 4, { size: 48, color: '#fff' });
  text("@KoHtet-c4x8n", -235, -28, { size: 32, color: '#666', align: 'left', weight: '600' });
  text("Crying obsidian please😊", -235, 26, { size: 40, color: '#111', align: 'left', weight: '700' });
  ctx.restore();
}
function draw(t) {
  ctx.fillStyle = '#0b0a0d'; ctx.fillRect(0, 0, W, H);
  const Z = 1.35, GS = 1300;
  ctx.save(); ctx.translate(540, GS); ctx.scale(Z, Z); ctx.translate(-600, -FLOOR);
  drawWorld(t);
  chips(t, E.break1, FLOOR - B, '#8b5cf6'); chips(t, E.break2, CEIL, '#8b5cf6');
  const J0 = hero(t);
  tears(t); heroTears(t, J0);
  fallingPick(t, J0); gemFly(t, J0);
  ctx.restore();
  const J = { hd: [540 + (J0.hd[0] - 600) * Z, GS + (J0.hd[1] - FLOOR) * Z], headTop: GS + (J0.headTop - FLOOR) * Z };
  if (t >= E.grab) mcText('+1 CRYING OBSIDIAN', 540, 820 - 60 * prog(t, E.grab, E.grab + 1), { k: 6, color: '#7CFF6B', outline: true, alpha: 1 - prog(t, E.grab + .9, E.grab + 1.3) });
  hook(t); wishCard(t); zero(t); woodCard(t); likeGag(t);
  if (t >= E.clock && t < E.break1 + .2) { const a = prog(t, E.clock, E.clock + .2) * (1 - prog(t, E.break1, E.break1 + .2)); ctx.save(); ctx.globalAlpha = a; ctx.translate(540, 560); ctx.rotate(0); ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(0, 0, 110, 0, 7); ctx.stroke(); ctx.rotate(t * 14); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -85); ctx.stroke(); ctx.restore(); mcText('DIGGING AND DIGGING...', 540, 740, { k: 5, color: '#ffffff', outline: true, alpha: a }); }
  for (const [id, lines] of SAY) {
    const q = C[id], a = q.speech[0] - .05, b = q.speech[1] + .3;
    if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 4, ease.outBack(prog(t, a, a + .18)) * (1 - prog(t, b - .15, b)));
  }
  followButton(t, E.cmt, 440, 'COMMENT!');
  
  drawCaptions(CAPS, t, { y: 1500, size: 72, maxW: 940, hi: '#FFE15A' });
}
