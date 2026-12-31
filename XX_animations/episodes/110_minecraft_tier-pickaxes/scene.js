// Episode 110 - tier list of the pickaxes (new format). Items slide into the rows S..F on the spoken words.
const E = TL.events, C = TL.cues;
const TIERS = [['S', '#ff5a5a'], ['A', '#ffa04a'], ['B', '#ffe04a'], ['C', '#7CFF6B'], ['D', '#4aa8ff'], ['F', '#b46cff']];
const ITEMS = [['npick', 0, E.S], ['dpick', 1, E.A], ['ipick', 2, E.B], ['spick', 3, E.C], ['wpick', 4, E.D], ['gpick', 5, E.F]];
const RX = 70, RW = 940, RH = 118, RY0 = 330, LW = 130;
const show = (t, t0, d = .3) => ease.out(prog(t, t0, t0 + d));
const CAPS = buildCaptions([
  { cue: 'p0', text: 'Ranking every pickaxe, from S to F.' }, { cue: 'p1', text: 'Netherite: two thousand blocks and it survives lava. S tier.' },
  { cue: 'p2', text: 'Diamond: fifteen hundred blocks. A tier.' }, { cue: 'p3', text: 'Iron: two hundred fifty blocks. B tier. Stone and wood are C and D.' },
  { cue: 'p4', text: 'Gold is the fastest of all, but it breaks after thirty-two blocks. F tier!' },
  { cue: 'p6', text: 'Agree? Hit like. Disagree? Comment your own tier list, and subscribe for the next ranking!' },
]);
function board(t) {
  TIERS.forEach(([L, col], i) => {
    const y = RY0 + i * (RH + 8);
    ctx.fillStyle = '#000'; ctx.fillRect(RX - 6, y - 6, RW + 12, RH + 12);
    ctx.fillStyle = '#2b2b2f'; ctx.fillRect(RX, y, RW, RH);
    ctx.fillStyle = col; ctx.fillRect(RX, y, LW, RH);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(RX, y + RH - 12, LW, 12); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(RX, y, LW, 8);
    mcText(L, RX + LW / 2, y + RH / 2 + 4, { k: 9, color: '#ffffff', outline: true });
  });
  ctx.imageSmoothingEnabled = false;
  for (const [name, row, t0] of ITEMS) {
    if (t < t0 - .3) continue;
    const y = RY0 + row * (RH + 8) + RH / 2, xT = RX + LW + 80, u = ease.outBack(prog(t, t0 - .3, t0 + .1));
    let x = lerp(1100, xT, u), a = 1, s = 116, rot = 0;
    if (name === 'gpick') {
      if (t >= E.brk) { const k = prog(t, E.brk, E.brk + .7); a = 1; rot = k * .5; }                 // cracks and tilts
      if (t >= E.brk) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(IMG.gpick, -s / 2, -s / 2, s, s); ctx.fillStyle = 'rgba(0,0,0,.55)'; for (let k = 0; k < 6; k++) ctx.fillRect(-30 + k * 12, -30 + ((k * 37) % 50), 8, 8); ctx.restore();
        for (let k = 0; k < 10; k++) { const ang = k * .63, d = 260 * ease.out(prog(t, E.brk, E.brk + .6)); ctx.fillStyle = k % 2 ? '#f5d142' : '#8a6a1a'; ctx.globalAlpha = 1 - prog(t, E.brk, E.brk + .8); ctx.fillRect(x + Math.cos(ang) * d, y + Math.sin(ang) * d, 14, 14); ctx.globalAlpha = 1; }
        continue; }
    }
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(IMG[name], -s / 2, -s / 2, s, s); ctx.restore();
  }
  // stat tags next to the items
  const tags = [['2031', '#ff9a9a', E.S + .4], ['1561', '#ffcf9a', E.A + .4], ['250', '#fff29a', E.B + .4], ['131', '#b9ffb0', E.C + .4], ['59', '#a8d4ff', E.D + .4], ['32', '#d9b8ff', E.F + .6]];
  tags.forEach(([s, col, t0], i) => { if (t >= t0) mcText(s, RX + LW + 190, RY0 + i * (RH + 8) + RH / 2 + 4, { k: 6, color: col, outline: true, align: 'left', alpha: show(t, t0) }); });
  if (t >= E.speed && t < E.F + .8) { const a = show(t, E.speed) * (1 - prog(t, E.F + .3, E.F + .8)); mcText('SPEED: FASTEST!', 540, 250, { k: 8, color: '#f5d142', outline: true, alpha: a }); }
  if (t >= E.brk) mcText('BROKEN AFTER 32 BLOCKS', 540, 250, { k: 5, color: '#ff4b3a', outline: true, alpha: show(t, E.brk) * (1 - prog(t, C.p6.start - .2, C.p6.start + .2)) });
}
function pill(t, t0, y, label, col, w) { if (t < t0) return; const k = ease.outBack(prog(t, t0, t0 + .35)); ctx.save(); ctx.translate(640, y); ctx.scale(k, k); ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 22; roundRect(-w / 2, -50, w, 100, 50); ctx.fill(); ctx.shadowBlur = 0; text(label, 0, 4, { size: 50, color: '#fff' }); ctx.restore(); }
function draw(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1d2a3a'); g.addColorStop(1, '#0a0f16'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = .1; ctx.imageSmoothingEnabled = false; for (let y = 0; y < H; y += 160) for (let x = 0; x < W; x += 160) ctx.drawImage(tex('stone', 160), x, y); ctx.restore();
  const k = t < .3 ? .85 + .15 * ease.outBack(prog(t, 0, .3)) : 1;
  ctx.save(); ctx.translate(540, 175); ctx.scale(k, k); mcText('PICKAXE TIER LIST', 0, 0, { k: 10, color: '#ffffff', outline: true }); ctx.restore();
  board(t);
  // the stickman below the board, reacting
  const fav = t >= C.p5.start - .05 && t < C.p5.end + .3, sad = t >= E.brk;
  const J = whiteStick({ x: 160, y: 1655, s: 1.0, dir: 1, pose: fav ? { lean: 0, armF: [150, 20], armB: [-150, -20], legF: [6, 0], legB: [-6, 0] } : { lean: 3, armF: [14, 20], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] },
    face: sad && !fav ? { eyes: 'flat', mouth: 'frown', look: 0 } : { eyes: fav ? 'wide' : 'happy', mouth: fav ? 'big' : 'smile', look: 0 }, faceColor: '#111' });
  if (fav) bubble(['But gold is', 'my favorite!'], J.hd[0], J.headTop - 4, ease.outBack(prog(t, C.p5.start - .05, C.p5.start + .15)) * (1 - prog(t, C.p5.end + .1, C.p5.end + .3)));
  pill(t, E.like, 1545, 'LIKE = AGREE', '#3EA6FF', 440); pill(t, E.cmt, 1660, 'COMMENT YOUR LIST', '#555', 560); pill(t, E.sub, 1775, 'SUBSCRIBE', '#FF3B30', 420);
  drawCaptions(CAPS, t, { y: 1330, size: 64, maxW: 940, hi: '#FFE15A' });
}
