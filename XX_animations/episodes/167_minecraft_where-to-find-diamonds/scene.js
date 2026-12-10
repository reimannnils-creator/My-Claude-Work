// Episode 167 - "Where to find diamonds" (from episode 139). Side cross-section of the Overworld (Y 64 .. -64): he digs down, the lapis frequency (triangle, Y -64..64) peaks at Y 0,
// the camera pans down to the lava below Y -54 and back, then he strip mines at -16. Original textures; ore density follows the schematic frequency curve. Pure function of t.
const E = TL.events, C = TL.cues;
const BP = 44, FEETY0 = 1000, XC = 330, YMIN = -64, YMAX = 64;                    // pixels per block, screen y of his feet, shaft x
const caps = null;
const freq = y => y > 16 || y < -64 ? 0 : (y >= -59 ? (16 - y) / 75 : 1 - (-59 - y) * .12);            // gold: triangle from Y 32 down to a peak at -16, falling to 0 at -64
const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const yFeet = t => {                                                           // block height of his feet
  if (t < E.dig0) return 64;
  if (t < E.y32) return lerp(64, 60, ease.inOut(prog(t, E.dig0, E.y32)));
  return lerp(60, -59, ease.inOut(prog(t, E.y32 - .5, E.arrive)));
};
const camY = t => yFeet(t) - 6 * (ease.inOut(prog(t, E.pan0, E.pan0 + 1.0)) - ease.inOut(prog(t, E.pan1, E.pan1 + .8)));   // the camera pans down to the lava and back up
const cave = (x, y) => y <= -55 && y >= -63 && x <= -3 && x >= -9 && hash(x + 50, y + 90) > .42;
const stripX = t => t < E.strip0 ? 0 : Math.min(12, Math.floor(prog(t, E.strip0 + .1, E.follow) * 14));
const ORES = [4, 7, 10];
function cell(t, x, y, B, sx, sy) {
  const sh = x === 0 && y <= yFeet(t) + 1e-6 ? 1 : 0, tun = y >= -60 && y <= -59 && x > 0 && x <= stripX(t);
  if (y > 64) return; if (y === 64) { if (!cell.tg) cell.tg = tint(IMG.grass, '#79c05a'); ctx.drawImage(cell.tg, sx, sy, B + 1, B + 1); return; }
  if (y < -64) return;
  const air = (x === 0 && y >= yFeet(t) - .5 && y < 64) || tun; if (air) { ctx.fillStyle = '#08080c'; ctx.fillRect(sx, sy, B + 1, B + 1); return; }
  const lavaA = ease.out(prog(t, E.lava, E.lava + .6));
  const base = y === -64 ? 'bedrock' : (y < 0 || (y < 8 && hash(x, y) < .5 + y / 16) ? 'deepslate' : (y > 60 ? 'dirt' : 'stone'));
  ctx.drawImage(tex(base, 44), sx, sy, B + 1, B + 1);
  if (base !== 'bedrock' && y !== -60 && hash(x + 7, y + 3) < freq(y) * .06) ctx.drawImage(tex(y < 0 ? 'dsore' : 'dore', 44), sx, sy, B + 1, B + 1);
  if (y === -60 && x > 0 && ORES.includes(x) && x > stripX(t)) ctx.drawImage(tex('dsore', 44), sx, sy, B + 1, B + 1);
  if (cave(x, y) && lavaA > 0) { ctx.save(); ctx.globalAlpha = lavaA; ctx.fillStyle = '#08080c'; ctx.fillRect(sx, sy, B + 1, B + 1); drawStrip('lava', t + hash(x, y), sx, sy, B + 1, B + 1, 6); ctx.restore(); }
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(sx, sy, B + 1, 2); void sh;
}
function draw(t) {
  ctx.fillStyle = '#0b0c14'; ctx.fillRect(0, 0, W, H);
  const FEETY = lerp(FEETY0, 1560, ease.inOut(clamp((64 - yFeet(t)) / 123)));
  const yc = camY(t), sY = y => FEETY - (y - yc) * BP, sXp = x => XC + x * BP;
  ctx.imageSmoothingEnabled = false;
  const sky = ctx.createLinearGradient(0, sY(64) - 800, 0, sY(64)); sky.addColorStop(0, '#6fb8f0'); sky.addColorStop(1, '#b8dcf8'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, Math.max(0, sY(64) + BP));
  const y0 = Math.floor(yc - (H - FEETY) / BP) - 1, y1 = Math.ceil(yc + FEETY / BP) + 1;
  for (let y = Math.max(y0, -64); y <= Math.min(y1, 64); y++) for (let x = -8; x <= 16; x++) cell(t, x, y, BP, sXp(x), sY(y + 1));
  // frequency bars (schematic) on the right
  const ba = ease.out(prog(t, E.y32 - .5, E.y32 + .4)) * (1 - ease.in(prog(t, E.strip0 - .3, E.strip0 + .3)));
  if (ba > 0) { ctx.save(); ctx.globalAlpha = ba; for (let y = 63; y >= -63; y -= 1) { const f = freq(y), yy = sY(y + 1); if (yy < -50 || yy > H + 50) continue; ctx.fillStyle = y === 0 ? '#ffffff' : '#4be8e0'; ctx.fillRect(840, yy, 200 * Math.min(1, f), BP - 6); } ctx.restore(); mcText('DIAMONDS', 940, sY(56) - 70, { k: 4.2, color: '#4be8e0', outline: true, alpha: ba }); mcText('FREQUENCY', 940, sY(56) - 28, { k: 4.2, color: '#4be8e0', outline: true, alpha: ba }); }
  // Y ruler
  for (let y = 64; y >= -64; y -= 16) { const yy = sY(y + .5); if (yy < -40 || yy > H + 40) continue; ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(sXp(-8), yy, 22, 3); mcText(String(y), sXp(-8) + 34, yy, { k: 3.6, align: 'left', color: '#dddddd', outline: true }); }
  const lab = (txt, y, a0, col, x = 990) => { const a = ease.out(prog(t, a0, a0 + .3)); if (a > 0) { ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.setLineDash([16, 10]); ctx.beginPath(); ctx.moveTo(sXp(-8), sY(y + .5)); ctx.lineTo(sXp(16), sY(y + .5)); ctx.stroke(); ctx.restore(); mcText(txt, 70, sY(y + .5) - 36, { k: 5, align: 'left', color: col, outline: true, alpha: a }); } };
  lab('Y 16: few', 16, E.y32, '#ffb347'); lab('Y -59: BEST', -59, E.best + .3, '#ffffff'); lab('Y -54: lava below', -54, E.line54, '#ff5555');
  // the surface is crossed out
  if (t >= E.no_surface && t < E.dig0 + 1.4) { const a = ease.outBack(prog(t, E.no_surface, E.no_surface + .3)); ctx.save(); ctx.translate(540, sY(66)); ctx.scale(a, a); mcText('NOT HERE', 0, 0, { k: 12, color: '#ff5555', outline: true }); ctx.restore(); }
  // stickman: digging down, then strip mining
  const dig = t >= E.dig0 && t < E.arrive, sw = Math.sin(t * 14), strip = t >= E.strip0 && t < E.follow + 1.2, sx = strip ? sXp(Math.min(12, stripX(t)) - .5) : sXp(0) + BP / 2;
  const pose = dig ? { lean: 0, armF: [lerp(150, 178, Math.abs(sw)), 8], armB: [-20, 20], legF: [6, 0], legB: [-6, 0] } : (strip ? { lean: 4, armF: [lerp(70, 100, Math.abs(sw)), 20], armB: [-20, 20], legF: [10, 6], legB: [-8, 6] } : { lean: 1, armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] });
  const J = whiteStick({ x: sx, y: sY(yFeet(t)), s: BP * 2 / 222, dir: 1, pose, face: { eyes: t >= E.careful && t < E.strip0 ? 'wide' : 'dot', mouth: t >= E.careful && t < E.strip0 ? 'o' : 'smile', look: 0 }, faceColor: '#111' });
  if (strip) for (let k = 0; k < 3; k++) { const tk = E.strip0 + .3 + k * .5; if (t >= tk && t < tk + .6) blast(sXp(ORES[k] - .5), FEETY - BP, tk, t, [tex('dsore', 30)], 5 + k); }
  if (t >= E.arrive - .2 && t < E.pan0) sparkles(sXp(.5), sY(yFeet(t)) - BP, t, 3, 8, 90, '#4be8e0');
  mcText('Y: ' + Math.round(yFeet(t)), 60, 100, { k: 7, align: 'left', color: '#ffffff', outline: true });
  const bub = (a, b, lines) => { if (t >= a && t < b) bubble(lines, J.hd[0], J.headTop - 6, ease.outBack(prog(t, a, a + .16)) * (1 - prog(t, b - .12, b))); };
  if (t >= E.lava && t < E.pan1 + .6) { const a = ease.outBack(prog(t, E.lava, E.lava + .25)) * (1 - prog(t, E.pan1, E.pan1 + .6)); ctx.save(); ctx.translate(540, 420); ctx.scale(a, a); mcText('LAVA!', 0, 0, { k: 14, color: '#ff5555', outline: true }); ctx.restore(); }
  { const a = ease.out(prog(t, 0.1, .5)) * (1 - prog(t, E.dig0 + 1.2, E.dig0 + 1.8)); if (a > 0) { ctx.save(); ctx.globalAlpha = a; mcText('WHERE TO FIND', 540, 250, { k: 7, color: '#ffffff', outline: true }); mcText('DIAMONDS', 540, 360, { k: 14, color: '#4be8e0', outline: true }); ctx.restore(); } }
  followButton(t, E.follow, 330, 'FOLLOW FOR MORE!');
}
