// Episode 151 - "Copper: the best level is Y 48" (series YOU DECIDE: payoff of the COMMENT VOTE on 145, option COPPER). Cross-section from a mountain top (Y 112) down to Y 48:
// copper ore generates from Y -16 to Y 112 and peaks at Y 48 (triangle curve); a stone pickaxe is enough; copper blocks oxidize (turn green) over time. Pure function of t.
const E = TL.events, C = TL.cues;
const BP = 52, FEETY = 1010, XC = 330, TOP = 112, TY = 48;                         // pixels per block, screen y of his feet, shaft x, mountain top, best level
const freq = y => (y >= -16 && y <= 112) ? 1 - Math.abs(y - TY) / 64 : 0;          // triangle, peak at Y 48
const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const yFeet = t => t < E.dig0 ? TOP : (t < E.a48 ? lerp(TOP, TY, ease.inOut(prog(t, E.dig0, E.a48))) : TY);
const speed = t => Math.abs(yFeet(t + .04) - yFeet(t - .04)) / .08;
const SMAX = 8, stripX = t => t < E.strip0 ? 0 : Math.min(SMAX, Math.floor(prog(t, E.strip0 + .1, E.strip0 + 3.1) * (SMAX + 2)));
const ORES = [3, 5, 7], oreT = k => E.strip0 + .1 + ORES[k] / (SMAX + 2) * 3;
const CAPS = buildCaptions([{ cue: 'q1', text: 'Here is the other option: copper! The best level is y forty-eight.' }, { cue: 'q2', text: 'A stone pickaxe is enough. And copper turns green over time!' }, { cue: 'q3', text: 'You decide what comes next. Follow, and keep voting!' }]);
function cell(t, x, y, B, sx, sy) {
  if (y > TOP) return;
  if (y === TOP) { ctx.drawImage(tex('snow', B), sx, sy, B + 1, B + 1); return; }
  const tun = y >= TY && y <= TY + 1 && x > 0 && x <= stripX(t), air = (x === 0 && y >= yFeet(t) - .5 && y < TOP) || tun;
  if (air) { ctx.fillStyle = '#08080c'; ctx.fillRect(sx, sy, B + 1, B + 1); return; }
  const deep = y < 0 || (y < 8 && hash(x, y) < .5 + y / 16), base = deep ? 'deepslate' : (y > 40 && hash(x + 3, y + 9) < .1 ? 'andesite' : 'stone');
  ctx.drawImage(tex(base, 52), sx, sy, B + 1, B + 1);
  if (!(y === TY && x > 0) && hash(x + 7, y + 3) < freq(y) * .11) ctx.drawImage(tex(deep ? 'dcopper' : 'copper', 52), sx, sy, B + 1, B + 1);
  if (y === TY && ORES.includes(x) && x > stripX(t)) ctx.drawImage(tex('copper', 52), sx, sy, B + 1, B + 1);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(sx, sy, B + 1, 2);
}
function oxidation(t) {                                                              // copper block -> exposed -> weathered -> oxidized (green)
  const a = ixShow(t, E.ox0, .3); if (a <= 0) return;
  const y0 = 1230, names = ['NEW', 'EXPOSED', 'WEATHERED', 'OXIDIZED'];
  ctx.save(); ctx.globalAlpha = a; ixPanel(60, y0, 960, 300);
  for (let i = 0; i < 4; i++) {
    const ti = E.ox0 + .15 + i * .42, p = ixPop(t, ti, .3), cx = 195 + i * 220, cy = y0 + 125;
    if (p > 0) {
      ctx.save(); ctx.translate(cx, cy); ctx.scale(p, p); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('cu' + i, 150), -75, -75, 150, 150); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 5; ctx.strokeRect(-75, -75, 150, 150); ctx.restore();
      mcText(names[i], cx, y0 + 252, { k: Math.min(4, 190 / mcWidth(names[i], 1)), color: i === 3 ? IX.green : '#dddddd', outline: true, alpha: clamp(p) });
    }
    if (i < 3 && t > ti + .25) { ctx.save(); ctx.globalAlpha = ixShow(t, ti + .25, .2); mcText('>', cx + 110, cy, { k: 7, color: IX.gold, outline: true }); ctx.restore(); }
  }
  const g = prog(t, E.green + .5, E.green + 1.6); if (g > 0 && g < 1) sparkles(195 + 3 * 220, y0 + 125, t, 9, 8, 100, '#7dff9e');
  ctx.restore();
}
function cta(t) {
  if (t < E.card) return;
  const y0 = 250, slide = (1 - ease.out(prog(t, E.card, E.card + .35))) * 800;
  ctx.save(); ctx.translate(0, slide); ixPanel(60, y0, 960, 540);
  ixBell(260, y0 + 190, 190, Math.sin((t - E.card) * 7) * .25 * Math.exp(-(t - E.card) * .5));
  mcText('FOLLOW', 690, y0 + 130, { k: 11.5, color: IX.gold, outline: true });
  mcText('FOR THE NEXT ONE', 690, y0 + 235, { k: 5.6, color: IX.white, outline: true });
  ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(110, y0 + 330); ctx.lineTo(970, y0 + 330); ctx.stroke();
  ixBubble(200, y0 + 430, 90); mcText('KEEP VOTING', 640, y0 + 432, { k: 8, color: IX.white, outline: true });
  ctx.restore();
}
function draw(t) {
  ctx.fillStyle = '#0b0c14'; ctx.fillRect(0, 0, W, H);
  const yc = yFeet(t), sY = y => FEETY - (y - yc) * BP, sXp = x => XC + x * BP;
  ctx.imageSmoothingEnabled = false;
  const sky = ctx.createLinearGradient(0, sY(TOP) - 900, 0, sY(TOP)); sky.addColorStop(0, '#5aa8ea'); sky.addColorStop(1, '#b8dcf8'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, Math.max(0, sY(TOP) + BP));
  const y0 = Math.floor(yc - (H - FEETY) / BP) - 1, y1 = Math.ceil(yc + FEETY / BP) + 1;
  for (let y = Math.max(y0, -16); y <= Math.min(y1, TOP); y++) for (let x = -8; x <= 16; x++) cell(t, x, y, BP, sXp(x), sY(y + 1));
  // frequency triangle on the right (peak at Y 48)
  const ba = ease.out(prog(t, E.a48 - .6, E.a48 + .3));
  if (ba > 0) {
    ctx.save(); ctx.globalAlpha = ba;
    for (let y = TOP; y >= -16; y--) { const f = freq(y), yy = sY(y + 1); if (f <= 0 || yy < -50 || yy > H + 50) continue; ctx.fillStyle = y === TY ? '#ffffff' : '#e8905f'; ctx.fillRect(840, yy, 200 * f, BP - 6); }
    ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(800, 268, 260, 140); ctx.strokeStyle = '#e8905f'; ctx.lineWidth = 4; ctx.strokeRect(800, 268, 260, 140);
    ctx.restore();
    mcText('COPPER', 930, 312, { k: 5.4, color: '#e8905f', outline: true, alpha: ba }); mcText('FREQUENCY', 930, 366, { k: 4.2, color: '#e8905f', outline: true, alpha: ba });
  }
  for (let y = TOP; y >= -16; y--) { if (y % 16 !== 0 && y !== TOP) continue; const yy = sY(y + .5); if (yy < -40 || yy > H + 40) continue; ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(sXp(-8), yy, 22, 3); mcText(String(y), sXp(-8) + 34, yy, { k: 3.6, align: 'left', color: '#dddddd', outline: true }); }
  { const a = ease.out(prog(t, E.a48, E.a48 + .3)); if (a > 0) { ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.setLineDash([16, 10]); ctx.beginPath(); ctx.moveTo(sXp(-8), sY(TY)); ctx.lineTo(sXp(16), sY(TY)); ctx.stroke(); ctx.restore(); mcText('Y 48: BEST', 70, sY(TY) + 46, { k: 5.2, align: 'left', color: '#ffffff', outline: true, alpha: a }); } }
  // stickman: digs down from the mountain top, then strip-mines along Y 48
  const dig = t >= E.dig0 && t < E.a48 + .2, sw = Math.sin(t * 14), strip = t >= E.strip0, sx = strip ? sXp(stripX(t) - .5) : sXp(0) + BP / 2;
  const pose = dig ? { lean: 0, armF: [lerp(150, 178, Math.abs(sw)), 8], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] } : (strip ? { lean: 4, armF: [lerp(70, 100, Math.abs(sw)), 20], armB: [-20, 20], legF: [10, 6], legB: [-8, 6] } : { lean: 1, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] });
  whiteStick({ x: sx, y: sY(yFeet(t)), s: BP * 2 / 222, dir: 1, pose, face: { eyes: 'dot', mouth: 'smile', look: 0 }, faceColor: '#111' });
  if (strip) for (let k = 0; k < 3; k++) { const tk = oreT(k); if (t >= tk && t < tk + .6) blast(sXp(ORES[k] + .5), FEETY - BP / 2, tk, t, [tex('ingot', 36), tex('copper', 30)], 5 + k); }
  const sp = clamp(speed(t) / 60); if (sp > 0) { const r = rng(4); ctx.save(); for (let i = 0; i < 18; i++) { const x = r() * 700, len = 160 + r() * 260, y = ((r() * 2400 + t * 2600 * (.5 + r())) % 2400) - 200; ctx.fillStyle = 'rgba(255,255,255,' + .35 * sp + ')'; ctx.fillRect(x, y, 6, len); } ctx.restore(); }
  if (t >= E.a48 && t < E.a48 + 1.2) sparkles(sXp(.5), sY(yFeet(t)) - BP, t, 3, 8, 90, '#ffffff');
  mcText('Y: ' + Math.round(yc), 60, 130, { k: 7, align: 'left', color: '#ffffff', outline: true });
  if (t >= E.pick && t < E.strip0 + 1.2) { const a = ease.outBack(prog(t, E.pick, E.pick + .3)) * (1 - prog(t, E.strip0 + .9, E.strip0 + 1.2)); ctx.save(); ctx.translate(780, 560); ctx.scale(a, a); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(0, 0, 130, 0, 7); ctx.fill(); ctx.strokeStyle = '#c8c8c8'; ctx.lineWidth = 8; ctx.stroke(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('spick', 170), -85, -85, 170, 170); ctx.restore(); }
  oxidation(t);
  cta(t);
  drawCaptions(CAPS, t, { y: 1720, size: 64, maxW: 940, hi: '#FFE15A' });
  ixTag(t);
  ixPayoff(t, E.pay0, E.pay1, { kind: 'vote', line1: 'THE OTHER OPTION', value: 'COPPER', sub: 'COMES NOW', y: 250 });
}
