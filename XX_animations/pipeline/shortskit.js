// Helpers for the "better shorts" (episodes 61+): photo cut-outs, speech bubbles for the Math Bites look, subscribe button with cursor click, comment prompt.
// Load after engine.js (and images.js for photos). Uses text / roundRect / measure / ease / prog from the engine.
const PH = {};
function loadPhotos() {
  return Promise.all(Object.entries(window.PHOTOS || {}).map(([k, src]) => new Promise(res => { const im = new Image(); im.onload = () => { PH[k] = im; res(); }; im.src = src; })));
}
// photo centred at (x, y), width w; soft contact shadow, optional rotation / squash / flip
function photo(name, x, y, w, o = {}) {
  const im = PH[name]; if (!im) return; const h = w * im.height / im.width;
  ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale((o.sx ?? 1) * (o.flip ? -1 : 1), o.sy ?? 1); ctx.globalAlpha *= o.alpha ?? 1;
  if (o.shadow !== false) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = o.shadowBlur ?? 30; ctx.shadowOffsetY = o.shadowY ?? 14; }
  if (o.filter) ctx.filter = o.filter;
  ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
}
function speechBubble(lines, hx, topY, k, o = {}) {              // same look as the Minecraft bubble (white, black outline), for any scene
  if (k <= 0) return;
  ctx.save();
  const size = o.size || 54, lh = size * 1.15, w = Math.max(...lines.map(l => measure(l, size))) + 64, h = lines.length * lh + 44;
  const cx = clamp(hx, w / 2 + 30, W - w / 2 - 30), by = topY - 54 - h;
  ctx.translate(cx, by + h); ctx.scale(k, k); ctx.translate(-cx, -(by + h)); ctx.lineJoin = 'round';
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 8;
  roundRect(cx - w / 2, by, w, h, 34); ctx.fill(); ctx.stroke();
  const tx = clamp(hx, cx - w / 2 + 60, cx + w / 2 - 60);
  ctx.beginPath(); ctx.moveTo(tx - 22, by + h - 2); ctx.lineTo(hx, topY - 6); ctx.lineTo(tx + 22, by + h - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tx - 24, by + h - 3); ctx.lineTo(tx + 24, by + h - 3); ctx.strokeStyle = '#fff'; ctx.lineWidth = 12; ctx.stroke();
  lines.forEach((l, i) => text(l, cx, by + 22 + lh * (i + .5), { size, color: '#111', weight: '800' }));
  ctx.restore();
}
// bubble shown while a voice cue is spoken: id of the cue, who stands at (hx, topY)
function sayBubble(t, C, id, lines, hx, topY, o = {}) {
  const s = C[id].speech; if (t < s[0] - .05 || t > s[1] + .4) return;
  speechBubble(lines, hx, topY, ease.outBack(prog(t, s[0] - .05, s[0] + .13)) * (1 - prog(t, s[1] + .28, s[1] + .4)), o);
}
function _bell(x, y, s, ang) {
  ctx.save(); ctx.translate(x, y - 22 * s); ctx.rotate(ang); ctx.translate(0, 22 * s); ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(-26 * s, 10 * s); ctx.quadraticCurveTo(-24 * s, -12 * s, -8 * s, -24 * s); ctx.quadraticCurveTo(0, -34 * s, 8 * s, -24 * s); ctx.quadraticCurveTo(24 * s, -12 * s, 26 * s, 10 * s);
  ctx.lineTo(32 * s, 18 * s); ctx.lineTo(-32 * s, 18 * s); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(0, 24 * s, 8 * s, 0, Math.PI); ctx.fill(); ctx.restore();
}
function _cursor(x, y, press) {
  ctx.save(); ctx.translate(x, y); ctx.scale(press ? .88 : 1, press ? .88 : 1); ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 62); ctx.lineTo(17, 47); ctx.lineTo(29, 74); ctx.lineTo(43, 68); ctx.lineTo(31, 42); ctx.lineTo(54, 42); ctx.closePath();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.fill(); ctx.stroke(); ctx.restore();
}
// "SUBSCRIBE" pill pops in, a mouse cursor glides over and clicks, it turns grey ("SUBSCRIBED") and the bell rings
function subscribeCTA(t, t0, x, y, o = {}) {
  if (t < t0) return;
  const k = ease.outBack(prog(t, t0, t0 + .4)), click = t0 + (o.click ?? 1.0), done = t >= click, w = 560, h = 120, since = t - click;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; ctx.fillStyle = done ? '#3d3d3d' : '#e8201c'; roundRect(-w / 2, -h / 2, w, h, 60); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  text(done ? 'SUBSCRIBED' : 'SUBSCRIBE', -34, 4, { size: 50, color: '#fff', weight: '800' });
  _bell(w / 2 - 78, 8, 1.15, done ? Math.sin(since * 22) * .5 * Math.exp(-since * 2.6) : 0);
  if (done && since < .6) { ctx.globalAlpha = 1 - since / .6; ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; roundRect(-w / 2 - since * 60, -h / 2 - since * 30, w + since * 120, h + since * 60, 60 + since * 30); ctx.stroke(); }
  ctx.restore();
  const a = prog(t, t0 + .3, click), cx = lerp(x + 330, x + 120, ease.inOut(a)), cy = lerp(y + 260, y + 18, ease.inOut(a));
  if (t < click + 1.2) { ctx.save(); ctx.globalAlpha *= prog(t, t0 + .3, t0 + .6) * (1 - prog(t, click + .8, click + 1.2)); _cursor(cx * k + x * (1 - k), cy * k + y * (1 - k), t >= click && since < .15); ctx.restore(); }
}
// "your turn" prompt: a title and coloured answer chips, bouncing arrow pointing down at the comments
function commentPrompt(t, t0, y, o = {}) {
  if (t < t0) return; const k = ease.outBack(prog(t, t0, t0 + .4)), chips = o.chips || [];
  ctx.save(); ctx.translate(o.x ?? 540, y); ctx.scale(k, k);
  text(o.title || 'YOUR TURN!', 0, -70, { size: 64, color: '#fff', stroke: '#000', strokeW: 14, weight: '800' });
  const cw = o.chipW || 420, gap = 40, tot = chips.length * cw + (chips.length - 1) * gap;
  chips.forEach((c, i) => { const x = -tot / 2 + cw / 2 + i * (cw + gap), pop = ease.outBack(prog(t, t0 + .25 + i * .2, t0 + .6 + i * .2));
    ctx.save(); ctx.translate(x, 30); ctx.scale(pop, pop); ctx.fillStyle = c.color; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 16; roundRect(-cw / 2, -48, cw, 96, 30); ctx.fill(); ctx.shadowBlur = 0;
    text(c.label, 0, 3, { size: c.size || 46, color: c.dark ? '#111' : '#fff', weight: '800' }); ctx.restore(); });
  const bob = Math.sin((t - t0) * 6) * 12; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-34, 118 + bob); ctx.lineTo(34, 118 + bob); ctx.lineTo(0, 168 + bob); ctx.closePath(); ctx.fill();
  ctx.restore();
}
// white stickman with a few reaction poses (idle | cheer | cry | think | point); (x, y) = feet
function funStick(t, x, y, o = {}) {
  const s = o.s ?? 1.45, k = o.mood || 'idle', w = Math.sin(t * 2.2);
  const poses = {
    idle: { lean: 2 + w, armF: [12, 14], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] },
    cheer: { lean: 0, armF: [165 + w * 6, 20], armB: [-165 - w * 6, -20], legF: [8, 6], legB: [-8, 6], air: Math.abs(Math.sin(t * 9)) * 18 },
    cry: { lean: 10, armF: [60, 130], armB: [40, 130], legF: [2, 0], legB: [-2, 0] },
    think: { lean: 3, armF: [110, 120], armB: [-12, 14], legF: [4, 0], legB: [-4, 0] },
    point: { lean: 4, armF: [95, 5], armB: [-12, 14], legF: [6, 0], legB: [-6, 0] },
    shock: { lean: -6, armF: [150, 40], armB: [-150, -40], legF: [10, 6], legB: [-10, 6] },
  };
  const faces = { idle: { eyes: 'dot', mouth: 'smile' }, cheer: { eyes: 'happy', mouth: 'big' }, cry: { eyes: 'flat', mouth: 'frown' }, think: { eyes: 'dot', mouth: 'flat', look: 4 }, point: { eyes: 'dot', mouth: 'smile', look: 5 }, shock: { eyes: 'wide', mouth: 'o' } };
  return drawStick({ x, y, s, dir: o.dir ?? 1, color: '#fff', outline: '#000', outlineW: 5, lw: 9, headFill: '#fff', faceColor: '#111', pose: poses[k], face: Object.assign({ look: 0 }, faces[k]), item: o.item });
}
// soft coloured glow behind a hero object
function glowBehind(x, y, r, color, a = .35) { const g = ctx.createRadialGradient(x, y, r * .2, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.globalAlpha *= a; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); }
