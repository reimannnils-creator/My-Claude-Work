// Episode 145 - "Where to find iron" (series YOU DECIDE: the end card is a COMMENT VOTE for the next ore). Cross-section of the Overworld seen from a mountain top (Y 300) down to Y 16:
// iron is most common at Y 232 (mountains) and at Y 16 (caves), two peaks in the frequency curve. Pure function of t.
const E = TL.events, C = TL.cues;
const BP = 52, FEETY = 1010, XC = 330, TOP = 300;                                  // pixels per block, screen y of his feet, shaft x, mountain top
const freq = y => Math.max(y >= 80 ? 1 - Math.abs(y - 232) / 152 : 0, y >= -24 && y <= 56 ? 1 - Math.abs(y - 16) / 40 : 0);     // two peaks: 232 (upper) and 16 (middle)
const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const yFeet = t => {
  if (t < E.dig0) return TOP;
  if (t < E.a232) return lerp(TOP, 232, ease.inOut(prog(t, E.dig0, E.a232)));
  if (t < E.dive0) return 232;
  return lerp(232, 16, ease.inOut(prog(t, E.dive0, E.a16)));
};
const speed = t => Math.abs(yFeet(t + .04) - yFeet(t - .04)) / .08;                  // blocks per second (for the speed lines)
const SMAX = 8, stripX = t => t < E.strip0 ? 0 : Math.min(SMAX, Math.floor(prog(t, E.strip0 + .1, E.strip0 + 3.1) * (SMAX + 2)));
const ORES = [3, 5, 7], oreT = k => E.strip0 + .1 + ORES[k] / (SMAX + 2) * 3;
function cell(t, x, y, B, sx, sy) {
  if (y > TOP) return;
  if (y === TOP) { ctx.drawImage(tex('snow', B), sx, sy, B + 1, B + 1); return; }
  if (y < -64) return;
  const tun = y >= 16 && y <= 17 && x > 0 && x <= stripX(t), air = (x === 0 && y >= yFeet(t) - .5 && y < TOP) || tun;
  if (air) { ctx.fillStyle = '#08080c'; ctx.fillRect(sx, sy, B + 1, B + 1); return; }
  const deep = y < 0 || (y < 8 && hash(x, y) < .5 + y / 16), base = y === -64 ? 'bedrock' : (deep ? 'deepslate' : (y > 40 && hash(x + 3, y + 9) < .1 ? 'andesite' : 'stone'));
  ctx.drawImage(tex(base, 52), sx, sy, B + 1, B + 1);
  if (base !== 'bedrock' && !(y === 16 && x > 0) && hash(x + 7, y + 3) < freq(y) * .075) ctx.drawImage(tex(deep ? 'diron' : 'iron', 52), sx, sy, B + 1, B + 1);
  if (y === 16 && ORES.includes(x) && x > stripX(t)) ctx.drawImage(tex('iron', 52), sx, sy, B + 1, B + 1);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(sx, sy, B + 1, 2);
}
function draw(t) {
  ctx.fillStyle = '#0b0c14'; ctx.fillRect(0, 0, W, H);
  const yc = yFeet(t), sY = y => FEETY - (y - yc) * BP, sXp = x => XC + x * BP;
  ctx.imageSmoothingEnabled = false;
  const sky = ctx.createLinearGradient(0, sY(TOP) - 900, 0, sY(TOP)); sky.addColorStop(0, '#5aa8ea'); sky.addColorStop(1, '#b8dcf8'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, Math.max(0, sY(TOP) + BP));
  const y0 = Math.floor(yc - (H - FEETY) / BP) - 1, y1 = Math.ceil(yc + FEETY / BP) + 1;
  for (let y = Math.max(y0, -64); y <= Math.min(y1, TOP); y++) for (let x = -8; x <= 16; x++) cell(t, x, y, BP, sXp(x), sY(y + 1));
  // frequency bars (two peaks) on the right
  const ba = ease.out(prog(t, E.a232 - .6, E.a232 + .3));
  if (ba > 0) {
    ctx.save(); ctx.globalAlpha = ba;
    for (let y = TOP; y >= -63; y -= 1) { const f = freq(y), yy = sY(y + 1); if (f <= 0 || yy < -50 || yy > H + 50) continue; ctx.fillStyle = (y === 232 || y === 16) ? '#ffffff' : '#e2b99a'; ctx.fillRect(840, yy, 200 * f, BP - 6); }
    ctx.restore();
    mcText('IRON', 940, 330, { k: 5, color: '#e2b99a', outline: true, alpha: ba }); mcText('FREQUENCY', 940, 378, { k: 4.2, color: '#e2b99a', outline: true, alpha: ba });
  }
  // Y ruler
  for (let y = TOP; y >= -64; y -= 8) { if (y % 16 !== 0 && y !== TOP) continue; const yy = sY(y + .5); if (yy < -40 || yy > H + 40) continue; ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(sXp(-8), yy, 22, 3); mcText(String(y), sXp(-8) + 34, yy, { k: 3.6, align: 'left', color: '#dddddd', outline: true }); }
  const lab = (txt, y, a0, col) => { const a = ease.out(prog(t, a0, a0 + .3)); if (a > 0) { ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.setLineDash([16, 10]); ctx.beginPath(); ctx.moveTo(sXp(-8), sY(y)); ctx.lineTo(sXp(16), sY(y)); ctx.stroke(); ctx.restore(); mcText(txt, 70, sY(y) + 46, { k: 5, align: 'left', color: col, outline: true, alpha: a }); } };
  lab('Y 232: BEST (mountains)', 232, E.a232, '#ffffff'); lab('Y 16: BEST (caves)', 16, E.a16, '#ffffff');
  // stickman: digging down, then strip mining
  const dig = t >= E.dig0 && t < E.a16 + .2, sw = Math.sin(t * 14), strip = t >= E.strip0, sx = strip ? sXp(stripX(t) - .5) : sXp(0) + BP / 2;
  const pose = dig ? { lean: 0, armF: [lerp(150, 178, Math.abs(sw)), 8], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] } : (strip ? { lean: 4, armF: [lerp(70, 100, Math.abs(sw)), 20], armB: [-20, 20], legF: [10, 6], legB: [-8, 6] } : { lean: 1, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] });
  const J = whiteStick({ x: sx, y: sY(yFeet(t)), s: BP * 2 / 222, dir: 1, pose, face: { eyes: 'dot', mouth: 'smile', look: 0 }, faceColor: '#111' });
  if (strip) for (let k = 0; k < 3; k++) { const tk = oreT(k); if (t >= tk && t < tk + .6) blast(sXp(ORES[k] + .5), FEETY - BP / 2, tk, t, [tex('iron', 30)], 5 + k); }
  // speed lines while diving between the two peaks
  const sp = clamp(speed(t) / 90); if (sp > 0) { const r = rng(4); ctx.save(); for (let i = 0; i < 18; i++) { const x = r() * 700, len = 160 + r() * 260, y = ((r() * 2400 + t * 2600 * (.5 + r())) % 2400) - 200; ctx.fillStyle = 'rgba(255,255,255,' + .35 * sp + ')'; ctx.fillRect(x, y, 6, len); } ctx.restore(); }
  if (t >= E.a232 && t < E.a232 + 1.2) sparkles(sXp(.5), sY(yFeet(t)) - BP, t, 3, 8, 90, '#ffffff');
  if (t >= E.a16 && t < E.a16 + 1.2) sparkles(sXp(.5), sY(yFeet(t)) - BP, t, 4, 8, 90, '#ffffff');
  mcText('Y: ' + Math.round(yc), 60, 130, { k: 7, align: 'left', color: '#ffffff', outline: true });
  // stone pickaxe tip
  if (t >= E.pick && t < E.strip0 + 1) { const a = ease.outBack(prog(t, E.pick, E.pick + .3)) * (1 - prog(t, E.strip0 + .6, E.strip0 + 1)); ctx.save(); ctx.translate(780, 560); ctx.scale(a, a); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(0, 0, 130, 0, 7); ctx.fill(); ctx.strokeStyle = '#c8c8c8'; ctx.lineWidth = 8; ctx.stroke(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tex('spick', 170), -85, -85, 170, 170); ctx.restore(); }
  { const a = ease.out(prog(t, 0.1, .5)) * (1 - prog(t, E.hk, E.hk + .5)); if (a > 0) { ctx.save(); ctx.globalAlpha = a; mcText('WHERE TO FIND', 540, 250, { k: 7, color: '#ffffff', outline: true }); mcText('IRON', 540, 360, { k: 14, color: '#e2b99a', outline: true }); ctx.restore(); } }
  ixTag(t);
  ixVote(t, E.vote, { a: { label: 'COPPER', item: 'copper' }, b: { label: 'EMERALD', item: 'emerald' }, hA: E.hA, hB: E.hB, footT: E.foot - .1, y: 230 });
}
