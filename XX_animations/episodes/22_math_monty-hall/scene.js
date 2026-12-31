// Episode 22 - "The Monty Hall problem" (Math Bites #12). Black background, yellow / light green / red / blue.
// Everything on screen is computed: the three equally likely cases, and a seeded simulation of 1000 games
// (random car, random pick, the host opens a goat door, "always stay" vs. "always switch").
const E = TL.events, C = TL.cues;

const caps = buildCaptions([
  { cue: 'm1', text: 'Three doors. A car hides behind one, goats behind the other two. You pick door one.' },
  { cue: 'm2', text: 'The host knows where the car is. He opens a door with a goat. Do you stay, or switch?' },
  { cue: 'm3', text: 'Switch. Your first pick was right one time in three, and that never changes. The other two thirds are now stacked on one door.' },
  { cue: 'm4', text: "Let's play a thousand games. Always stay, and you win about one third. Always switch, and you win about two thirds." },
  { cue: 'm5', text: "The host's choice is information. Switching doubles your chances. Follow for more." },
]);

// ------------------------------------------------------------------ the maths
// the three cases for "you pick door 1": car behind k, the host opens a goat door, stay / switch result
const CASES = [0, 1, 2].map(car => {
  const open = [1, 2].find(d => d !== car);             // a goat door that is not your pick (door index 0)
  return { car, open, stay: car === 0, sw: car !== 0 };
});
const STAY_WINS = CASES.filter(c => c.stay).length, SWITCH_WINS = CASES.filter(c => c.sw).length;
console.assert(STAY_WINS === 1 && SWITCH_WINS === 2);
const N_GAMES = 1000;
const GAMES = (() => {
  const r = rng(22), out = []; let st = 0, sw = 0;
  for (let g = 0; g < N_GAMES; g++) {
    const car = Math.floor(r() * 3), pick = Math.floor(r() * 3);
    const opts = [0, 1, 2].filter(d => d !== pick && d !== car), open = opts[Math.floor(r() * opts.length)];
    const switchTo = [0, 1, 2].find(d => d !== pick && d !== open);
    const s = pick === car, w = switchTo === car; st += s; sw += w; out.push({ s, w, st, sw });
  }
  return out;
})();
console.assert(GAMES[N_GAMES - 1].st + GAMES[N_GAMES - 1].sw === N_GAMES);

// ------------------------------------------------------------------ icons
function carIcon(x, y, s, col = G) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.fillStyle = col;
  roundRect(-60, -6, 120, 40, 12); ctx.fill(); ctx.beginPath(); ctx.moveTo(-34, -6); ctx.lineTo(-20, -34); ctx.lineTo(24, -34); ctx.lineTo(42, -6); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(-26, -9); ctx.lineTo(-16, -28); ctx.lineTo(-2, -28); ctx.lineTo(-2, -9); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(4, -9); ctx.lineTo(4, -28); ctx.lineTo(20, -28); ctx.lineTo(32, -9); ctx.closePath(); ctx.fill();
  for (const wx of [-34, 34]) { ctx.beginPath(); ctx.arc(wx, 34, 15, 0, 7); ctx.fillStyle = '#000'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.stroke(); }
  ctx.restore();
}
function goatIcon(x, y, s, col = R) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.lineCap = 'round'; ctx.lineWidth = 9;
  for (const sg of [-1, 1]) {                                       // floppy ears out to the sides, short horns curving back
    ctx.save(); ctx.translate(sg * 40, -14); ctx.rotate(sg * .55); ctx.beginPath(); ctx.ellipse(sg * 18, 0, 26, 12, 0, 0, 7); ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.moveTo(sg * 14, -44); ctx.quadraticCurveTo(sg * 20, -86, sg * 52, -88); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(0, 6, 34, 50, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-9, 52); ctx.lineTo(9, 52); ctx.lineTo(0, 86); ctx.closePath(); ctx.fill();   // beard
  ctx.shadowBlur = 0;
  for (const ex of [-16, 16]) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ex, -8, 11, 8, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#000'; ctx.fillRect(ex - 8, -11, 16, 6); }   // goat pupils
  ctx.fillStyle = '#000'; for (const nx of [-8, 8]) { ctx.beginPath(); ctx.ellipse(nx, 28, 3.5, 6, 0, 0, 7); ctx.fill(); }
  ctx.restore();
}
function eyeIcon(x, y, s, col = Y) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.strokeStyle = col; ctx.lineWidth = 8; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-60, 0); ctx.quadraticCurveTo(0, -56, 60, 0); ctx.quadraticCurveTo(0, 56, -60, 0); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 16, 0, 7); ctx.fill(); ctx.restore();
}

// ------------------------------------------------------------------ doors
const DX = [210, 540, 870], DY = 650, DW = 220, DH = 360;
function door(x, y, label, col, open, prize, pickRing) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#080808'; ctx.fillRect(-DW / 2, -DH / 2, DW, DH);
  if (open > 0 && prize) { ctx.save(); ctx.beginPath(); ctx.rect(-DW / 2, -DH / 2, DW, DH); ctx.clip(); ctx.globalAlpha *= clamp(open * 1.5); if (prize === 'car') carIcon(8, 30, 1.35, G); else goatIcon(8, 20, 1.4, R); ctx.restore(); }
  const pw = DW * (1 - .86 * open);
  ctx.fillStyle = 'rgba(62,166,255,.16)'; ctx.fillRect(-DW / 2, -DH / 2, pw, DH);
  ctx.strokeStyle = col; ctx.lineWidth = 7; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.strokeRect(-DW / 2, -DH / 2, DW, DH);
  ctx.shadowBlur = 0; ctx.strokeRect(-DW / 2, -DH / 2, pw, DH);
  if (open < .6) text(label, -DW / 2 + pw / 2, -30, { size: 110, color: col, glow: col, glowBlur: 14, alpha: 1 - open / .6, font: MONO });
  if (open < .5) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(-DW / 2 + pw - 26, 40, 9, 0, 7); ctx.fill(); }
  ctx.restore();
}
const show = (t, t0, d = .5) => ease.out(prog(t, t0, t0 + d));
function header(t, s, col, a, b) { const al = win(t, a, b, .4, .4); if (al > 0) { ctx.save(); ctx.globalAlpha *= al; text(s, 540, 320, { size: 70, color: col, glow: col, glowBlur: 16 }); ctx.restore(); } }
function pickMarker(t, t0) {
  const a = show(t, t0, .5); if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = Y; ctx.lineWidth = 9; ctx.shadowColor = Y; ctx.shadowBlur = 20;
  ctx.strokeRect(DX[0] - DW / 2 - 14, DY - DH / 2 - 14, DW + 28, DH + 28); ctx.shadowBlur = 0;
  text('YOUR PICK', DX[0], DY + DH / 2 + 56, { size: 44, color: Y }); ctx.restore();
}

// ------------------------------------------------------------------ scene A: three doors
function sceneA(t) {
  header(t, 'MONTY HALL', Y, -1, 99);
  DX.forEach((x, i) => { const a = E.doors[i]; if (t >= a) withPop(t, a, x, DY, () => door(0, 0, String(i + 1), B, 0, null), .5); });
  const la = show(t, E.legend, .6);
  if (la > 0) { ctx.save(); ctx.globalAlpha *= la; carIcon(300, 1000, .7, G); text('car', 400, 1000, { size: 46, color: G, align: 'left' }); goatIcon(640, 985, .55, R); goatIcon(720, 985, .55, R); text('goats', 790, 1000, { size: 46, color: R, align: 'left' }); ctx.restore(); }
  pickMarker(t, E.pick);
}

// ------------------------------------------------------------------ scene B: the host opens a door
// this round: the car is behind door 2; you hold door 1; the host opens door 3
function sceneB(t) {
  header(t, 'THE HOST KNOWS', Y, C.m2.start, 99);
  const op = ease.inOut(prog(t, E.open, E.open + .55));
  door(DX[0], DY, '1', B, 0, null); door(DX[1], DY, '2', B, 0, null); door(DX[2], DY, '3', B, op, 'goat');
  pickMarker(t, -1);
  const ha = show(t, E.host, .6) * (1 - prog(t, E.open - .3, E.open)); if (ha > 0) { ctx.save(); ctx.globalAlpha *= ha; eyeIcon(540, 470, 1.2, Y); ctx.restore(); }
  const ba = show(t, E.buttons, .5);
  if (ba > 0) {
    ctx.save(); ctx.globalAlpha *= ba;
    for (const [x, lab, col] of [[DX[0], 'STAY', R], [DX[1], 'SWITCH', G]]) {
      ctx.save(); ctx.translate(x, 960); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.globalAlpha *= .18; ctx.lineWidth = 6; roundRect(-110, -44, 220, 88, 44); ctx.fill(); ctx.globalAlpha /= .18; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.stroke(); ctx.restore();
      text(lab, x, 962, { size: 44, color: col });
    }
    text('?', 705, 962, { size: 90, color: Y, glow: Y, glowBlur: 16 });
    ctx.restore();
  }
}

// ------------------------------------------------------------------ scene C: three cases, then the two thirds
function miniDoor(x, y, d, c, t0, t) {
  const w = 70, h = 104, isCar = d === c.car, opened = d === c.open;
  ctx.save(); ctx.translate(x, y); ctx.strokeStyle = d === 0 ? Y : B; ctx.lineWidth = 5; ctx.fillStyle = '#080808'; ctx.fillRect(-w / 2, -h / 2, w, h);
  if (isCar) carIcon(0, 12, .42, G); else goatIcon(0, 6, .4, R);
  if (!opened && !(d === 0 && false)) { ctx.fillStyle = 'rgba(62,166,255,.2)'; if (d === 0) ctx.fillStyle = 'rgba(255,214,10,.18)'; if (!(opened)) ctx.fillRect(-w / 2, -h / 2, w, h); }
  if (!opened) { ctx.globalAlpha = .96; ctx.fillStyle = '#000'; ctx.globalAlpha = .55; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.globalAlpha = 1; text(String(d + 1), 0, 0, { size: 46, color: d === 0 ? Y : B, font: MONO }); }
  ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.restore();
}
function sceneC(t) {
  const part2 = t >= E.bars - .25, a1 = 1 - prog(t, E.bars - .35, E.bars + .05);
  header(t, part2 ? 'WHERE THE CHANCE LIVES' : 'THREE EQUAL CASES', Y, C.m3.start, 99);
  if (a1 > 0) {
    ctx.save(); ctx.globalAlpha *= a1;
    CASES.forEach((c, i) => {
      const y = 540 + i * 190, a = show(t, E.cases[i], .5); if (a <= 0) return;
      ctx.save(); ctx.globalAlpha *= a;
      text(`car behind ${c.car + 1}`, 130, y - 78, { size: 30, color: '#fff', alpha: .8, align: 'left' });
      [0, 1, 2].forEach(d => miniDoor(150 + d * 105, y, d, c, 0, t));
      text('STAY', 590, y - 28, { size: 30, color: '#fff', alpha: .7 }); text('SWITCH', 810, y - 28, { size: 30, color: '#fff', alpha: .7 });
      text(c.stay ? 'WIN' : 'LOSE', 590, y + 26, { size: 56, color: c.stay ? G : R, glow: c.stay ? G : R, glowBlur: 12, font: MONO });
      text(c.sw ? 'WIN' : 'LOSE', 810, y + 26, { size: 56, color: c.sw ? G : R, glow: c.sw ? G : R, glowBlur: 12, font: MONO });
      ctx.restore();
    });
    const ta = show(t, E.totals, .6);
    if (ta > 0) { ctx.save(); ctx.globalAlpha *= ta; textRuns([{ s: 'STAY ', color: '#fff' }, { s: `${STAY_WINS} of 3`, color: R }, { s: '    SWITCH ', color: '#fff' }, { s: `${SWITCH_WINS} of 3`, color: G }], 540, 1090, 50); ctx.restore(); }
    ctx.restore();
  }
  if (part2) {
    const a = show(t, E.bars, .6), mg = ease.inOut(prog(t, E.merge, E.merge + .9));
    ctx.save(); ctx.globalAlpha *= a;
    door(DX[0], DY, '1', Y, 0, null); door(DX[1], DY, '2', G, 0, null); door(DX[2], DY, '3', B, 1, 'goat');
    text('1/3', DX[0], 940, { size: 96, color: R, glow: R, glowBlur: 16, font: MONO });
    text(mg > .5 ? '2/3' : '1/3', DX[1], 940, { size: 96, color: G, glow: G, glowBlur: 16, font: MONO });
    text('0', DX[2], 940, { size: 96, color: B, font: MONO, alpha: 1 - mg * .8 });
    if (mg > 0 && mg < 1) { const bx = lerp(DX[2], DX[1] + 40, mg), by = 940 - Math.sin(mg * Math.PI) * 130; ctx.save(); ctx.globalAlpha *= 1; dot(bx, by, 14, Y, 16); text('1/3', bx, by - 36, { size: 36, color: Y }); ctx.restore(); }
    if (mg > 0) ring(DX[1], 940, E.merge + .9, t, G, 180, .8, 6);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ scene D: a thousand games
const GRID = { cols: 50, rows: 20, cell: 12, x0: 120 };
function grid(t, y0, key, label, col, pctT) {
  const k = ease.inOut(prog(t, E.sim0, E.sim1)), n = Math.floor(N_GAMES * k), g = n > 0 ? GAMES[n - 1] : { st: 0, sw: 0 };
  const wins = key === 's' ? g.st : g.sw;
  for (let i = 0; i < n; i++) {
    const c = i % GRID.cols, r = Math.floor(i / GRID.cols), won = GAMES[i][key];
    ctx.fillStyle = won ? G : R; ctx.globalAlpha = won ? .95 : .55; ctx.fillRect(GRID.x0 + c * GRID.cell, y0 + r * GRID.cell, GRID.cell - 2, GRID.cell - 2);
  }
  ctx.globalAlpha = 1;
  text(label, GRID.x0, y0 - 40, { size: 38, color: col, align: 'left', glow: col, glowBlur: 12 });
  text(`${wins} wins`, GRID.x0 + GRID.cols * GRID.cell, y0 - 40, { size: 38, color: '#fff', align: 'right', font: MONO });
  if (t >= pctT) { withPop(t, pctT, 905, y0 + GRID.rows * GRID.cell / 2, () => text(`${(wins / N_GAMES * 100).toFixed(1)}%`, 0, 0, { size: 56, color: col, glow: col, glowBlur: 16, font: MONO }), .5); }
}
function sceneD(t) {
  header(t, '1000 GAMES', Y, C.m4.start, 99);
  ctx.save(); ctx.globalAlpha *= show(t, E.sim0 - .1, .4);
  grid(t, 450, 's', 'ALWAYS STAY', R, E.pct_stay); grid(t, 830, 'w', 'ALWAYS SWITCH', G, E.pct_switch);
  ctx.restore();
}

// ------------------------------------------------------------------ scene E: information
function sceneE(t) {
  const a = show(t, E.info, .7);
  ctx.save(); ctx.globalAlpha *= a; text('THE HOST ADDS INFORMATION', 540, 400, { size: 52, color: Y, glow: Y, glowBlur: 14 }); eyeIcon(540, 520, 1.0, Y); ctx.restore();
  const bar = (y, label, p, col, t0) => {
    const k = ease.out(prog(t, t0, t0 + .9)); if (k <= 0) return;
    ctx.save(); ctx.globalAlpha *= clamp(k * 2); text(label, 150, y - 56, { size: 40, color: '#fff', align: 'left' });
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 16; roundRect(150, y - 28, Math.max(14, 780 * p * k), 56, 14); ctx.fill(); ctx.shadowBlur = 0;
    ctx.restore();
  };
  bar(720, 'stay: 1/3', 1 / 3, R, E.info + .5); bar(900, 'switch: 2/3', 2 / 3, G, E.double);
  if (t >= E.double + .5) withPop(t, E.double + .5, 790, 800, () => text('×2', 0, 0, { size: 110, color: Y, glow: Y, glowBlur: 20, font: MONO }), .5);
  followPill(t, E.follow, 540, 1040);
}

// ------------------------------------------------------------------ main
function draw(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  text('XX_animations', 540, 96, { size: 34, color: '#fff', alpha: .38 });
  text('MATH BITES #12', 540, 146, { size: 30, color: Y, alpha: .75 });
  drawScenes(t, [
    [sceneA, -1, C.m2.start + .5], [sceneB, C.m2.start, C.m3.start + .5], [sceneC, C.m3.start, C.m4.start + .5],
    [sceneD, C.m4.start, C.m5.start + .5], [sceneE, C.m5.start, TL.total + 1],
  ]);
  drawCaptions(caps, t, { y: 1190, size: 64, maxW: 940, hi: Y, strokeW: 14 });
}
