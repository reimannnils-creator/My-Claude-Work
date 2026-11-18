// Longform kit (16:9, 1920x1080). Load after engine.js (+ mckit.js for the Minecraft font/textures, + shortskit.js for CTA helpers).
// Everything here is a pure function of time t.
const LF = { pad: 70 };
function lfPanel(x, y, w, h, o = {}) {
  ctx.save(); ctx.fillStyle = o.fill || 'rgba(0,0,0,.58)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = o.stroke || 'rgba(255,255,255,.35)'; ctx.lineWidth = 4; ctx.strokeRect(x, y, w, h); ctx.restore();
}
// brand + chapter counter + progress bar. chapters = [{t0, title}] ; style 'mc' or 'math'
function lfHUD(t, o) {
  const n = o.index + 1, N = o.count;
  ctx.save(); ctx.globalAlpha *= .85;
  if (o.style === 'mc') { mcText('XX_ANIMATIONS', 120, 52, { k: 3, align: 'left', color: '#ffffff', alpha: .55 }); if (n > 0) mcText(n + ' / ' + N, W - 70, 52, { k: 4.5, align: 'right', color: '#ffff55', outline: true }); }
  else { text('XX_animations', 70, 52, { size: 28, color: '#fff', alpha: .4, align: 'left' }); if (n > 0) text(n + ' / ' + N, W - 70, 52, { size: 36, color: '#FFD60A', align: 'right', weight: '800' }); }
  ctx.restore();
  // progress bar along the bottom with a tick at every chapter start
  const y = H - 10; ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(0, y, W, 10); ctx.fillStyle = o.color || '#ffd84a'; ctx.fillRect(0, y, W * clamp(t / TL.total), 10);
  ctx.fillStyle = 'rgba(0,0,0,.65)'; for (const c of o.chapters) ctx.fillRect(Math.round(W * c.t0 / TL.total) - 1, y, 3, 10);
}
// full-screen chapter card: number + title slide in, hold, slide out (t0..t1)
function lfCard(t, t0, t1, num, title, o = {}) {
  if (t < t0 || t > t1) return; const a = prog(t, t0, t0 + .35) * (1 - prog(t, t1 - .35, t1)), s = ease.outBack(prog(t, t0, t0 + .5));
  ctx.save(); ctx.globalAlpha *= a * (o.dim ?? .86); ctx.fillStyle = o.bg || '#000'; ctx.fillRect(0, 0, W, H); ctx.restore();
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(W / 2 + (1 - s) * -260, H / 2 - 40);
  if (o.style === 'mc') { mcText(String(num), 0, -90, { k: 26, color: '#ffff55', outline: true }); mcText(title, 0, 80, { k: o.k || 9, color: '#ffffff', outline: true }); if (o.sub) mcText(o.sub, 0, 190, { k: 4.5, color: '#bbbbbb' }); }
  else { text(String(num), 0, -100, { size: 230, color: o.color || '#FFD60A', weight: '900', glow: o.color || '#FFD60A', glowBlur: 30 }); text(title, 0, 60, { size: o.size || 84, color: '#fff', weight: '800', stroke: '#000', strokeW: 14 }); if (o.sub) text(o.sub, 0, 150, { size: 44, color: '#bbb' }); }
  ctx.restore();
}
// generic ranking board with icons and bars (Minecraft font). rows: {label, icon (texture name or fn(x,y,size)), value, text, t0 (row appears), t1 (number pops), color}
function lfBoard(t, o) {
  const x = o.x ?? 70, y = o.y ?? 150, w = o.w ?? 960, rowH = o.rowH ?? 100, n = o.rows.length, h = 100 + n * rowH + 24, max = o.max ?? Math.max(...o.rows.map(r => r.value || 0));
  const a = o.a ?? 1; if (a <= 0) return; ctx.save(); ctx.globalAlpha *= a; lfPanel(x, y, w, h);
  if (o.title) mcText(o.title, x + w / 2, y + 56, { k: 5.5, color: '#ffff55', outline: true });
  o.rows.forEach((r, i) => {
    if (t < r.t0) return; const cy = y + 100 + i * rowH + rowH / 2, k = ease.outBack(prog(t, r.t0, r.t0 + .3)), p = r.t1 !== undefined ? ease.out(prog(t, r.t1, r.t1 + (o.barDur ?? .6))) : 1;
    ctx.save(); ctx.translate(x + 80, cy); ctx.scale(k, k);
    if (typeof r.icon === 'function') r.icon(0, 0, 76); else if (r.icon) { ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(r.icon, 76), -38, -38, 76, 76); } ctx.restore();
    mcText(r.label, x + 150, cy + 8, { k: o.labelK ?? 4.5, align: 'left', alpha: k });
    const bx = x + w * (o.barX ?? .5), bw = w * (o.barW ?? .27); ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(bx, cy - 15, bw, 30); ctx.fillStyle = r.color || '#ffaa00'; ctx.fillRect(bx, cy - 15, Math.max(0, bw * (r.value / max) * p), 30);
    if (r.t1 !== undefined && t >= r.t1) { const k2 = ease.outBack(prog(t, r.t1, r.t1 + .3)); ctx.save(); ctx.translate(x + w - 26, cy); ctx.scale(k2, k2); mcText(r.text ?? String(r.value), 0, 14, { k: o.numK ?? 6.5, align: 'right', color: r.numColor || '#ffff55', outline: true }); ctx.restore(); }
  });
  ctx.restore();
}
// "guess!" countdown ring (3, 2, 1) between t0 and t1
function lfCountdown(t, t0, t1, x, y, o = {}) {
  if (t < t0 || t > t1 + .3) return; const k = ease.outBack(prog(t, t0, t0 + .3)) * (1 - prog(t, t1, t1 + .3)), left = clamp((t1 - t) / (t1 - t0)), n = Math.max(1, Math.ceil(left * (o.count ?? 3)));
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(0, 0, 120, 0, 7); ctx.fill();
  ctx.strokeStyle = o.color || '#FFD60A'; ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, 105, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
  text(String(n), 0, 6, { size: 130, color: '#fff', weight: '900' }); text(o.label || 'GUESS!', 0, 170, { size: 46, color: o.color || '#FFD60A', weight: '800', stroke: '#000', strokeW: 10 }); ctx.restore();
}
// YouTube end screen: space for two video tiles and a subscribe circle, with labels (YouTube adds the real elements on top)
function lfEndScreen(t, t0, o = {}) {
  if (t < t0) return; const k = ease.outBack(prog(t, t0, t0 + .5));
  ctx.save(); ctx.globalAlpha *= k; ctx.fillStyle = 'rgba(0,0,0,.82)'; ctx.fillRect(0, 0, W, H);
  const tile = (x, y, w, h, label) => { ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.setLineDash([26, 16]); roundRect(x, y, w, h, 24); ctx.stroke(); ctx.setLineDash([]); text(label, x + w / 2, y + h + 50, { size: 42, color: '#fff', weight: '800' }); };
  tile(150, 220, 760, 427, o.l1 || 'WATCH NEXT'); tile(1010, 220, 760, 427, o.l2 || 'MORE VIDEOS');
  ctx.strokeStyle = '#e8201c'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(W / 2, 850, 110, 0, 7); ctx.stroke(); text(o.l3 || 'SUBSCRIBE', W / 2, 850, { size: 36, color: '#e8201c', weight: '900' });
  ctx.restore();
}
function lfCaptions(caps, t, o = {}) { drawCaptions(caps, t, Object.assign({ y: H - 112, size: 50, maxW: 1560, hi: '#ffff55', strokeW: 12 }, o)); }
// pixel-art Minecraft backdrop: sky gradient + clouds + grass/dirt band (ground line gy); storm 0..1 darkens
function lfSkyGround(t, gy, o = {}) {
  const st = o.storm || 0, g = ctx.createLinearGradient(0, 0, 0, gy); g.addColorStop(0, o.top || '#4f9cff'); g.addColorStop(1, o.bottom || '#cdeaff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, w] of [[100, 150, 260], [820, 110, 320], [1450, 190, 280], [500, 330, 200]]) { const xx = (x + t * 8) % (W + 400) - 200; ctx.fillRect(xx, y, w, 42); ctx.fillRect(xx + 40, y - 34, w * .55, 36); }
  ctx.imageSmoothingEnabled = false; if (!lfSkyGround.tg) lfSkyGround.tg = tint(IMG.grass, '#79c05a');
  for (let c = 0; c < W / 90 + 1; c++) { ctx.drawImage(lfSkyGround.tg, c * 90, gy, 91, 91); for (let r = 1; r < (H - gy) / 90 + 1; r++) ctx.drawImage(tex('dirt', 90), c * 90, gy + r * 90, 91, 91); }
}
