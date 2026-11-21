// stagekit.js - side-view Minecraft stage for the "Becker style" stickman videos (long 16:9 and Short 9:16 from ONE script).
// Load after textures.js, engine.js, mckit.js, mc3d.js. The script (TL.events) is written by pipeline/stagelib.py; every frame is a pure function of time.
//
// World units are blocks (block (x,y) covers [x,x+1] x [y,y+1], y up). Texture keys in IMG are the texture path with '/' -> '_' and without '.png'
// (e.g. IMG.block_dirt, IMG.item_iron_ingot, IMG.particle_explosion_3, IMG.gui_sprites_hud_hotbar).
const SK = (() => {
  const S = TL.events, PORTRAIT = H > W, DEF = S.defs || {};
  const tm = S.tmap || null;                                              // short time -> story time: [[ts0, ts1, tl0, tl1], ...] (jumps = cuts)
  const longT = ts => { if (!tm) return ts; for (const [a0, a1, b0, b1] of tm) if (ts < a1) return b0 + (b1 - b0) * clamp((ts - a0) / (a1 - a0)); return tm[tm.length - 1][3]; };
  const ev = (S.events || []).slice().sort((a, b) => a.t - b.t);
  const byType = {}; for (const e of ev) (byType[e.type] || (byType[e.type] = [])).push(e);
  const of = type => byType[type] || [];
  const I = k => { const im = IMG[k]; if (!im) throw new Error('texture missing: ' + k); return im; };
  const last = (list, t) => { let r = null; for (const e of list) { if (e.t <= t) r = e; else break; } return r; };

  // ------------------------------------------------------------ blocks
  const blockCache = {}, silCache = {};
  function tintC(img, color) { const w = img.width, o = canvasOf(w, w), g = o.getContext('2d'); g.drawImage(img, 0, 0, w, w, 0, 0, w, w); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0, w, w, 0, 0, w, w); return o; }
  function blockImg(id, t = 0) {                                            // 16x16 canvas of a block seen from the side
    const d = DEF.blocks[id]; if (!d) throw new Error('unknown block ' + id);
    let k = id, frame = 0;
    if (d.anim) { const im = I(d.side), fr = Math.floor(im.height / im.width); frame = Math.floor(t * (d.fps || 8)) % fr; k = id + '@' + frame; }
    if (!blockCache[k]) {
      const o = canvasOf(16, 16), g = o.getContext('2d'); g.imageSmoothingEnabled = false;
      const im = I(d.side), w = im.width;
      if (d.overlay) { g.drawImage(im, 0, 0, w, w, 0, 0, 16, 16); g.drawImage(tintC(I(d.overlay), d.tint), 0, 0, 16, 16); }
      else { const src = d.tint ? tintC(im, d.tint) : im; g.drawImage(src, 0, frame * w, w, w, 0, 0, 16, 16); }
      blockCache[k] = o;
    }
    return blockCache[k];
  }
  function itemImg(d, t = 0) { return d.block ? blockImg(d.block, t) : I(d.tex); }
  // lifecycle of every cell: place (optionally animated) ... brk (cracks, then chips) or pop (instant)
  const cells = new Map(), blinks = new Map();
  for (const e of ev) {
    const k = e.x + ',' + e.y;
    if (e.type === 'place') { if (!cells.has(k)) cells.set(k, []); cells.get(k).push({ id: e.block, t0: e.t, anim: e.dur ?? .22, t1: Infinity, c0: null, x: e.x, y: e.y }); }
    else if (e.type === 'brk' || e.type === 'pop') { const l = cells.get(k); if (!l) continue; const r = l[l.length - 1]; if (r.t1 === Infinity) { r.t1 = e.type === 'brk' ? e.t + e.dur : e.t; r.c0 = e.type === 'brk' ? e.t : null; r.chips = e.type === 'brk'; } }
    else if (e.type === 'blink') { if (!blinks.has(k)) blinks.set(k, []); blinks.get(k).push(e); }
  }
  const cellList = [...cells.values()].flat();

  // ------------------------------------------------------------ camera
  const cams = of('cam');
  const zooms = of('zoom');
  const zoomOn = t => zooms.some(e => t >= e.t - .05 && t <= e.t + e.dur + .05);       // name tags are hidden during a face zoom
  function camAt(t) {
    const c = camBase(t);
    for (const e of zooms) {                                               // face zoom: punch in on an actor's head over whatever the camera does
      if (t < e.t || t > e.t + e.dur) continue; const a = actors[e.actor]; if (!a) continue;
      const st = actorPos(a, t), u = (t - e.t) / e.dur, rin = Math.min(.16, e.dur * .3), rout = Math.min(.3, e.dur * .4);
      const k = ease.out(clamp((t - e.t) / rin)) * (1 - ease.in(clamp((t - (e.t + e.dur - rout)) / rout)));
      const w = PORTRAIT ? (e.wp ?? e.w * .62) : e.w, w1 = PORTRAIT ? (e.wp1 ?? (e.w1 ?? e.w) * .62) : (e.w1 ?? e.w), wt = lerp(w, w1, u);
      const vh = wt * H / W, anch = PORTRAIT ? .44 : .62, fy = st.y + (e.dy ?? 1.55), cy = fy - (anch - .42) * vh;
      let f = 0; for (let q = 0; q < 6; q++) f += actorPos(a, t - q * .1).face; f /= 6;
      c.x = lerp(c.x, st.x + (e.dx ?? 0) + f * .1 * wt, k); c.y = lerp(c.y, cy, k); c.w = Math.exp(lerp(Math.log(c.w), Math.log(wt), k));
    }
    else_leadRoom(c, t);
    return c;
  }
  function else_leadRoom(c, t) {                                           // composition: a single actor in view sits off-centre, looking into the free space
    if (zoomOn(t)) return;
    let n = 0, who = null, bd = 1e9;
    for (const id in actors) { const st = actorPos(actors[id], t); if (st.hidden) continue; const dx = Math.abs(st.x - c.x), dy = Math.abs(st.y + 1 - c.y); if (dx < c.w * .55 && dy < c.w * .5) { n++; if (dx < bd) { bd = dx; who = id; } } }
    if (n !== 1) return;
    let f = 0; for (let k = 0; k < 6; k++) f += actorPos(actors[who], t - k * .1).face; f /= 6;
    c.x += f * .15 * c.w * clamp(1 - bd / (c.w * .3));
  }
  function camBase(t) {
    if (!cams.length) return { x: 0, y: 0, w: 16 };
    let i = 0; while (i < cams.length - 1 && t >= cams[i + 1].t) i++;
    const a = cams[i], b = cams[i + 1];
    const wOf = c => PORTRAIT ? (c.wp ?? c.w * .55) : c.w, xOf = c => PORTRAIT ? (c.xp ?? c.x) : c.x;
    if (!b || b.cut) return { x: xOf(a), y: a.y, w: wOf(a) };
    const u = clamp((t - a.t) / Math.max(.001, b.t - a.t)), k = b.lin ? u : ease.inOut(u);
    return { x: lerp(xOf(a), xOf(b), k), y: lerp(a.y, b.y, k), w: Math.exp(lerp(Math.log(wOf(a)), Math.log(wOf(b)), k)) };
  }
  function view(t) {
    const c = camAt(t), B = W / c.w, anch = PORTRAIT ? .44 : .62;
    let sh = [0, 0]; for (const e of of('shake')) if (t >= e.t && t < e.t + e.dur) { const a = e.amp * B * (1 - (t - e.t) / e.dur); sh[0] += Math.sin(t * 93 + e.t) * a; sh[1] += Math.cos(t * 71 + e.t) * a; }
    let vb = 0, B2 = B; const PL = S.pulses;
    if (PL && PL.length) {                                                  // bass vibration: micro shake + a punch on every kick (pulses are in VIDEO time)
      let lo = 0, hi = PL.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (PL[m][0] <= curTs) lo = m; else hi = m - 1; }
      for (let i = lo; i >= 0 && curTs - PL[i][0] < .45; i--) { const dt = curTs - PL[i][0], e = PL[i][1] * Math.exp(-dt * 26); vb = Math.max(vb, e); }
      if (PL[lo] && curTs >= PL[lo][0]) { const mic = PL[lo][1] * Math.exp(-(curTs - PL[lo][0]) * 2.2); sh[0] += Math.sin(curTs * 151) * mic * W * .0014; sh[1] += Math.cos(curTs * 173) * mic * W * .0014; }
      sh[1] += Math.sin(curTs * 97) * vb * W * .006; sh[0] += Math.cos(curTs * 83) * vb * W * .003; B2 = B * (1 + .012 * vb);
    }
    return { B: B2, cx: c.x, cy: c.y, sx: x => W / 2 + (x - c.x) * B2 + sh[0], sy: y => H * anch - (y - c.y) * B2 + sh[1], t };
  }

  // ------------------------------------------------------------ actors
  const actors = {};
  for (const a of S.actors || []) actors[a.id] = Object.assign({ segs: [], acts: [], holds: [], vis: [] }, a);
  for (const e of ev) {
    const a = actors[e.actor]; if (!a) continue;
    if (e.type === 'move') a.segs.push(e); else if (e.type === 'act') a.acts.push(e); else if (e.type === 'hold') a.holds.push(e); else if (e.type === 'vis') a.vis.push(e);
  }
  function actorPos(a, t) {
    let s = null; for (const q of a.segs) { if (t >= q.t) s = q; else break; }
    const v = last(a.vis, t), hidden = v ? !v.on : !!a.hidden0;
    if (!s) return { x: a.x, y: a.y, mode: 'stand', face: a.face ?? 1, k: 0, dist: 0, hidden };
    const k = clamp((t - s.t) / s.dur), moving = t < s.t + s.dur;
    const x = lerp(s.x0, s.x1, k), y = lerp(s.y0, s.y1, s.mode === 'fall' ? k * k : k) + (s.arc ? 4 * s.arc * k * (1 - k) : 0);
    return { x, y, mode: moving ? s.mode : (s.end || 'stand'), face: s.face ?? (s.x1 !== s.x0 ? (s.x1 > s.x0 ? 1 : -1) : (a.face ?? 1)), k, dist: Math.abs(x - s.x0) + s.t * 3.7, hidden };
  }
  const actKinds = {
    swing: u => ({ armF: [lerp(165, 30, ease.out(u)), 25], lean: lerp(-4, 10, ease.out(u)) }),
    mine: (u, q) => ({ armF: [lerp(165, 45, ease.in((u * (q.rate || 3)) % 1)), 25], lean: 6 }),
    place: u => ({ armF: [lerp(70, 105, Math.sin(u * Math.PI)), 20], lean: 6 }),
    throw: u => ({ armF: [lerp(175, 25, ease.out(u)), 10], lean: lerp(-6, 12, u) }),
    cheer: u => ({ armF: [165, 10], armB: [-165, -10], lean: 0, air: Math.abs(Math.sin(u * 9)) * 22 }),
    hurt: u => ({ armF: [35, 25], armB: [-35, 25], lean: -18 * Math.sin(Math.min(1, u * 1.4) * Math.PI) }),
    shock: () => ({ armF: [150, 40], armB: [-150, -40], lean: -6 }),
    eat: u => ({ armF: [lerp(140, 165, Math.sin(u * 14) * .5 + .5), 120], lean: 2 }),
    point: () => ({ armF: [95, 5], lean: 4 }),
    wave: u => ({ armF: [150 + 18 * Math.sin(u * 20), 20], lean: 0 }),
    crouch: () => ({ lean: 14, legF: [50, -70], legB: [-30, -60], armF: [40, 30], armB: [-20, 30], air: 0 }),
    flip: u => ({ lean: 10, legF: [70, -110], legB: [50, -100], armF: [120, 20], armB: [-60, 40], air: 0 }),
    kick: u => ({ lean: -18, legF: [lerp(20, 105, Math.sin(Math.min(1, u * 1.6) * Math.PI)), 0], legB: [-8, 4], armF: [60, 40], armB: [-70, 30] }),
    punch: u => ({ lean: 14, armF: [lerp(40, 92, Math.sin(Math.min(1, u * 1.5) * Math.PI)), 0], armB: [-40, 60] }),
    block: () => ({ lean: -4, armF: [110, 60], armB: [80, 70] }),
    die: u => ({ lean: lerp(0, -85, ease.in(Math.min(1, u * 1.4))), armF: [40, 20], armB: [-40, 20], legF: [10, 0], legB: [-10, 0], air: 0 }),
    taunt: u => ({ armF: [150 + 20 * Math.sin(u * 30), 30], armB: [-20, 30], lean: -3 }),
  };
  const mixc = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(lerp(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('');
  function drawActor(a, t, P) {
    const st = actorPos(a, t); if (st.hidden) return;
    if (a.model) { if (a.name && !zoomOn(t)) { const lz = a._lane || 0, p = lz && window.W3 ? W3.project(st.x, st.y + 2.25, lz) : null, sh = lz ? 1 / (1 + lz * .06) : 1; mcText(a.name, p ? p[0] : P.sx(st.x), p ? p[1] : P.sy(st.y + 2.25), { k: Math.max(2, P.B / 36 * sh), color: a.nameColor || '#fff', outline: true }); } return; }
    const hs = last(a.holds, t), held = hs ? hs.item : a.hold;
    let pose = { lean: 2, armF: [10, 14], armB: [-10, 14], legF: [4, 0], legB: [-4, 0], air: Math.sin(t * 3 + a.x) * .6 }, face = { eyes: 'dot', mouth: 'smile', look: 3 };
    const ph = st.dist * 2.9;
    if (st.mode === 'walk') { const sw = Math.sin(ph * 2.6) * 24; pose = { lean: 5, armF: [-sw * .8 + 20, 16], armB: [sw * .8 + 20, 16], legF: [sw, 10], legB: [-sw, 10], air: Math.abs(sw) * .06 }; }
    if (st.mode === 'bridge') { const sw = Math.sin(ph * 2.2) * 14; pose = { lean: 16, armF: [60, 40], armB: [-20 + sw, 30], legF: [sw + 10, 40], legB: [-sw - 8, 30], air: 0 }; }
    if (st.mode === 'run') { const sw = Math.sin(ph * 3.4) * 40; pose = { lean: 14, armF: [-sw + 25, 55], armB: [sw + 25, 55], legF: [sw, 38], legB: [-sw, 38], air: Math.abs(sw) * .11 }; face = { eyes: 'dot', mouth: 'big', look: 4 }; }
    if (st.mode === 'jump') { pose = { lean: 8, armF: [135, 30], armB: [-115, 30], legF: [30, 55], legB: [-14, 42], air: 0 }; face.mouth = 'big'; }
    if (st.mode === 'fall') { const w = Math.sin(t * 24); pose = { lean: -8, armF: [150 + 22 * w, 30], armB: [-150 - 22 * w, -30], legF: [22 * w, 30], legB: [-22 * w, 30], air: 0 }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
    if (st.mode === 'knock') { pose = { lean: -24, armF: [60, 30], armB: [-60, 30], legF: [34, 30], legB: [-10, 40], air: 0 }; face = { eyes: 'wide', mouth: 'o', look: 0 }; }
    if (st.mode === 'sneak') { pose = { lean: 18, armF: [30, 30], armB: [-20, 30], legF: [30, -50], legB: [-24, -50], air: 0 }; }
    if (held && !['jump', 'fall', 'knock'].includes(st.mode)) pose.armF = st.mode === 'run' ? [38, 62] : [62, 38];
    let ovr = null;
    for (const q of a.acts) if (t >= q.t && t < q.t + q.dur) { const f = actKinds[q.kind]; if (f) { ovr = f(clamp((t - q.t) / q.dur), q); Object.assign(pose, ovr); ovr.kind = q.kind; } }
    if (ovr && ovr.kind === 'hurt') face = { eyes: 'wide', mouth: 'o', look: 0 };
    if (ovr && ovr.kind === 'cheer') face = { eyes: 'happy', mouth: 'big', look: 3 };
    if (ovr && ovr.kind === 'shock') face = { eyes: 'wide', mouth: 'o', look: 0 };
    let col = a.color, hurtK = 0; for (const q of a.acts) if (q.kind === 'hurt' && t >= q.t && t < q.t + .4) hurtK = 1 - (t - q.t) / .4;
    if (hurtK) col = mixc(a.color, '#ff2a2a', hurtK * .85);
    const B = P.B, sc = (a.h || 1.8) * B / 222, X = P.sx(st.x), Y = P.sy(st.y), dir = st.face;
    const itemFn = held && !(ovr && ovr.kind === 'cheer') ? (it => skHeld(it, held, dir, B, t)) : null;
    let flipA = 0; for (const q of a.acts) if (q.kind === 'flip' && t >= q.t && t < q.t + q.dur) flipA = ease.inOut(clamp((t - q.t) / q.dur)) * Math.PI * 2 * (q.dir || 1) * dir;
    if (flipA) { ctx.save(); ctx.translate(X, Y - B * .9); ctx.rotate(flipA); ctx.translate(-X, -(Y - B * .9)); }
    for (const q of a.acts) if (q.kind === 'swing' && held && t >= q.t && t < q.t + q.dur * 1.25) trail(X, Y, sc, dir, clamp((t - q.t) / q.dur), q, B);
    const J = a.style === 'classic' ? drawStick({ x: X, y: Y, s: sc, dir, color: col, outline: a.outline || '#000', outlineW: 4.5, lw: 8.5, headFill: a.fill || col, faceColor: a.faceColor || '#111', pose, face, item: itemFn })
      : beckerStick({ x: X, y: Y, s: sc, dir, color: col, pose, item: itemFn, lw: a.lw || 10.5 });
    if (flipA) ctx.restore();
    if (a.name && !flipA && !zoomOn(t)) mcText(a.name, J.hd[0], J.headTop - B * .26, { k: Math.max(2, B / 36), color: a.nameColor || '#fff', outline: true });
    a._J = J; return J;
  }
  function trail(X, Y, s, dir, u, q, B) {                                    // white crescent behind a sword swing (Becker-style smear)
    const cx = X + dir * 6 * s, cy = Y - 170 * s, R = 120 * s, a0 = -2.2, a1 = lerp(-2.2, .9, ease.out(Math.min(1, u))), fade = u > 1 ? 1 - (u - 1) * 4 : 1;
    if (a1 - a0 < .2) return; ctx.save(); ctx.translate(cx, cy); ctx.scale(dir, 1); ctx.globalAlpha = .55 * fade;
    const g = ctx.createRadialGradient(0, 0, R * .55, 0, 0, R * 1.05); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,.95)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 1.05, Math.max(a0, a1 - 1.6), a1); ctx.arc(0, 0, R * .62, a1, Math.max(a0, a1 - 1.6), true); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function shade(hex, k) { return '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join(''); }
  function beckerStick(o) {                                                 // flat colour, round caps, filled head, no outline, no face (the back limbs a touch darker)
    const J = stickJoints(o), { s, hip, sh, hd, legB, legF, armB, armF } = J, lw = o.lw * s, back = shade(o.color, .8);
    const line = (pts, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); if (pts.length === 3) { ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); } else ctx.lineTo(pts[1][0], pts[1][1]); ctx.stroke(); };
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    line(armB, back, lw * .95); line(legB, back, lw);
    line([hip, sh], o.color, lw * 1.08); line(legF, o.color, lw); line(armF, o.color, lw * .95);
    ctx.fillStyle = o.color; ctx.beginPath(); ctx.arc(hd[0], hd[1], 27 * s, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (o.item) o.item({ hand: armF[2], elbow: armF[1], handAngle: J.p.armF[0] + J.p.armF[1], d: J.d, s, head: hd, shoulder: sh, hip, flat: true });
    return J;
  }
  function skHeld(it, item, dir, B, t) {                                    // held item at the hand; blade/tool follows the forearm
    const d = DEF.items[item]; if (!d) return;
    const im = itemImg(d, t), w = im.width, sz = B * (d.size || .95), kind = d.kind || 'tool';
    const sk = item + '|' + (d.block ? '' : '');
    const sil = silCache[sk] || (silCache[sk] = silhouette(im, '#000'));
    ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.scale(dir, 1);
    const fa = Math.atan2(it.hand[1] - it.elbow[1], (it.hand[0] - it.elbow[0]) * dir);           // forearm direction in the facing frame
    ctx.imageSmoothingEnabled = false;
    if (kind === 'tool') ctx.rotate(fa + rad(5));
    const ox = kind === 'tool' ? -sz * .12 : -sz / 2, oy = kind === 'tool' ? -sz * .88 : -sz / 2 - sz * .15;
    if (!it.flat) for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) ctx.drawImage(sil, 0, 0, w, w, ox + dx, oy + dy, sz, sz);
    ctx.drawImage(im, 0, 0, w, w, ox, oy, sz, sz); ctx.restore();
  }

  // ------------------------------------------------------------ dropped items
  const items = {};
  for (const e of of('drop')) items[e.id] = Object.assign({ pick: null }, e);
  for (const e of of('pickup')) if (items[e.item]) items[e.item].pick = e;
  function drawItem(it, t, P) {
    if (t < it.t) return; const d = DEF.items[it.item]; if (!d) return;
    const B = P.B, fly = it.fly ?? .55, k = clamp((t - it.t) / fly), picked = it.pick && t >= it.pick.t;
    let x = lerp(it.x, it.rx, k), y = lerp(it.y, it.ry, k) + 4 * (it.hop ?? 1.1) * k * (1 - k), sc = 1;
    if (picked) { const u = clamp((t - it.pick.t) / .25); if (u >= 1) return; const a = actors[it.pick.actor], pp = actorPos(a, it.pick.t + .25); x = lerp(it.rx, pp.x, ease.in(u)); y = lerp(it.ry, pp.y + .9, ease.in(u)); sc = 1 - .5 * u; }
    const settled = k >= 1 && !picked, bob = settled ? Math.sin(t * 3.2 + it.t * 7) * .06 + .12 : 0, spin = Math.cos(t * 2.6 + it.t * 3);
    const im = itemImg(d, t), w = im.width, sz = B * (d.dropSize || .5) * sc, X = P.sx(x), Y = P.sy(y + bob);
    if (settled) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(X, P.sy(it.ry) + 2, sz * .38, sz * .09, 0, 0, 7); ctx.fill(); }
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(X, Y); ctx.scale(Math.max(.14, Math.abs(spin)), 1);
    const n = it.count || 1; for (let c = Math.min(n, 3) - 1; c >= 0; c--) ctx.drawImage(im, 0, 0, w, w, -sz / 2 + c * 3, -sz + c * -3, sz, sz);
    ctx.restore();
  }

  // ------------------------------------------------------------ particles
  function chips(img, x, y, t0, t, P, n, seed, spread = 1, life = .9) {
    const age = t - t0; if (age < 0 || age > life) return; const r = rng(seed), B = P.B; ctx.save(); ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (.1 + .8 * r()), v = (2.5 + 5 * r()) * spread, vx = Math.cos(a) * v * (r() < .5 ? -1 : 1), vy = Math.sin(a) * v, sz = B * (.13 + .09 * r()), sx0 = Math.floor(r() * 12), sy0 = Math.floor(r() * 12);
      const px = x + vx * age, py = y + vy * age - 11 * age * age; ctx.globalAlpha = 1 - prog(age, life * .6, life);
      ctx.drawImage(img, sx0, sy0, 4, 4, P.sx(px) - sz / 2, P.sy(py) - sz / 2, sz, sz);
    }
    ctx.restore();
  }
  function drawBurst(e, t, P) {
    const age = t - e.t, B = P.B; if (age < 0) return; const X = P.sx(e.x), Y = P.sy(e.y);
    if (e.kind === 'chips') { chips(blockImg(e.block, e.t), e.x, e.y, e.t, t, P, e.n || 14, e.seed || 5, e.spread || 1); return; }
    if (e.kind === 'explode') {
      const life = .8; if (age > life + .8) return; const sz = (e.size || 3) * B;
      if (age < .6) {                                                          // pixel fireball under the vanilla smoke frames
        const rr = rng((e.seed || 3) + 500), n = e.big ? 64 : 34; ctx.save(); ctx.imageSmoothingEnabled = false;
        for (let i = 0; i < n; i++) {
          const a = rr() * 6.28, dd = .25 + .75 * rr(), life = .3 + .35 * rr(), k = age / life; if (k > 1) continue;
          const d = sz * dd * ease.out(clamp(age / .45)), s0 = B * ((e.big ? .36 : .26) + .42 * rr()), s1 = s0 * (1.15 - .5 * k);
          ctx.globalAlpha = (1 - k) * .95; ctx.fillStyle = k < .3 ? '#fff6c0' : k < .55 ? '#ffc030' : k < .8 ? '#ff7a1c' : '#8a8a8a';
          ctx.fillRect(X + Math.cos(a) * d - s1 / 2, Y + Math.sin(a) * d * .8 - s1 / 2 - age * B * .4, s1, s1);
        }
        ctx.restore();
      }
      if (age < life) {
        ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = .97;
        ctx.drawImage(I('particle_explosion_' + Math.min(15, Math.floor(age / life * 16))), X - sz, Y - sz, sz * 2, sz * 2);
        if (e.big) for (let q = 0; q < 5; q++) { const rr = rng((e.seed || 3) + q), ox = (rr() - .5) * sz * 1.6, oy = (rr() - .5) * sz * 1.2, a2 = age - q * .06; if (a2 > 0 && a2 < life) ctx.drawImage(I('particle_explosion_' + Math.min(15, Math.floor(a2 / life * 16))), X + ox - sz * .7, Y + oy - sz * .7, sz * 1.4, sz * 1.4); }
        ctx.restore();
      }
      const smoke = Math.floor(age * 14) % 12, rr = rng((e.seed || 3) + 77); ctx.save(); ctx.imageSmoothingEnabled = false;
      for (let q = 0; q < (e.big ? 9 : 5); q++) { const ox = (rr() - .5) * sz * 1.5, rise = age * B * (.8 + rr()), a3 = clamp(1 - (age - .1) / 1.4); const s2 = B * (1 + rr() + age); if (a3 <= 0) continue; ctx.globalAlpha = a3 * .8; ctx.drawImage(I('particle_big_smoke_' + ((smoke + q * 3) % 12)), X + ox - s2 / 2, Y - rise - s2 / 2, s2, s2); }
      ctx.restore(); return;
    }
    if (e.kind === 'poof') { const life = .55; if (age > life) return; const r = rng(e.seed || 9); ctx.save(); ctx.imageSmoothingEnabled = false; for (let i = 0; i < (e.n || 8); i++) { const a = r() * 6.28, d = age * B * (.8 + r()) * (e.r || 1), s2 = B * (.24 + .22 * r()) * (e.r || 1); ctx.globalAlpha = (1 - age / life) * .9; ctx.drawImage(I('particle_generic_' + Math.min(7, Math.floor(age / life * 8))), X + Math.cos(a) * d - s2 / 2, Y - Math.abs(Math.sin(a)) * d * .9 - s2 / 2, s2, s2); } ctx.restore(); return; }
    if (e.kind === 'spark') { const life = .45; if (age > life) return; const r = rng(e.seed || 4); ctx.save(); for (let i = 0; i < (e.n || 10); i++) { const a = r() * 6.28, d = age * B * (1.4 + r()) * (e.r || 1), len = B * .2 * (1 - age / life); ctx.strokeStyle = e.color || '#ffe46a'; ctx.lineWidth = Math.max(2, B * .05); ctx.globalAlpha = 1 - age / life; ctx.beginPath(); ctx.moveTo(X + Math.cos(a) * d, Y + Math.sin(a) * d); ctx.lineTo(X + Math.cos(a) * (d + len), Y + Math.sin(a) * (d + len)); ctx.stroke(); } ctx.restore(); return; }
    if (e.kind === 'xp') { const life = 1.2; if (age > life) return; const r = rng(e.seed || 12); ctx.save(); for (let i = 0; i < (e.n || 7); i++) { const a = r() * 6.28, d = (.5 + r()) * B * Math.min(1, age * 3), rise = age * B * .9; ctx.fillStyle = (Math.floor(t * 12 + i) % 2) ? '#aaff3a' : '#6fe01a'; ctx.globalAlpha = 1 - age / life; ctx.fillRect(X + Math.cos(a) * d, Y - rise - Math.abs(Math.sin(a)) * d * .6, B * .13, B * .13); } ctx.restore(); return; }
    if (e.kind === 'firework' || e.kind === 'confetti') {
      const fw = e.kind === 'firework', life = fw ? 1.9 : 3.4; if (age > life) return; const r = rng(e.seed || 21), cols = e.colors || ['#ff4040', '#ffd23a', '#4da3ff', '#5fff7a', '#ffffff']; ctx.save();
      if (fw && age < .22) { const g = ctx.createRadialGradient(X, Y, 0, X, Y, B * 2.6); g.addColorStop(0, `rgba(255,255,255,${.9 * (1 - age / .22)})`); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(X - B * 3, Y - B * 3, B * 6, B * 6); }
      for (let i = 0; i < (e.n || 80); i++) {
        const a = r() * 6.28, v = (2.2 + r() * 3.6) * (fw ? 1 : .6), fall = 1 + r() * 2;
        const at = aa => [e.x + Math.cos(a) * v * aa * (fw ? 1 : .8), e.y + (fw ? Math.sin(a) * v * aa - 2.4 * aa * aa : 3 - aa * fall + Math.sin(a) * v * aa * .3)];
        const [px, py] = at(age), [qx, qy] = at(Math.max(0, age - .06)); ctx.strokeStyle = cols[i % cols.length]; ctx.lineCap = 'round'; ctx.globalAlpha = clamp(1.6 - age / life);
        ctx.lineWidth = Math.max(3, B * (fw ? .13 : .11)); ctx.beginPath(); ctx.moveTo(P.sx(qx), P.sy(qy)); ctx.lineTo(P.sx(px), P.sy(py)); ctx.stroke();
      }
      ctx.restore(); return;
    }
    if (e.kind === 'rocket') { const life = e.dur || 1; if (age > life) return; const y = e.y + (e.rise || 9) * ease.out(age / life); ctx.save(); ctx.fillStyle = '#ffd23a'; ctx.fillRect(P.sx(e.x) - B * .05, P.sy(y) - B * .2, B * .1, B * .3); ctx.fillStyle = 'rgba(255,200,80,.6)'; ctx.fillRect(P.sx(e.x) - B * .03, P.sy(y) + B * .1, B * .06, B * .5 * Math.min(1, age * 4)); ctx.restore(); return; }
  }

  // ------------------------------------------------------------ chests, beds, mobs, backgrounds
  function drawChest(e, t, P) {
    if (t < e.t || (e.gone !== undefined && t >= e.gone)) return;
    const B = P.B, op = e.open !== undefined ? clamp((t - e.open) / .35) : 0, cl = e.close !== undefined && t >= e.close ? clamp((t - e.close) / .25) : 0, a = -1.25 * ease.out(op) * (1 - ease.out(cl));
    const T = B / 16, X = P.sx(e.x + .5), Y = P.sy(e.y), img = I(e.ender ? 'entity_chest_ender' : 'entity_chest_normal');
    const parts = [{ x0: -7, y0: 0, z0: -7, w: 14, h: 10, d: 14, u: 0, v: 19 }, { x0: -7, y0: 10, z0: -7, w: 14, h: 5, d: 14, u: 0, v: 0, swingX: { cy: 10, cz: -7, a } }, { x0: -1, y0: 8, z0: 7, w: 2, h: 4, d: 1, u: 0, v: 0, swingX: { cy: 10, cz: -7, a } }];
    const glow = op * (1 - cl);
    if (glow > .02) { ctx.save(); const g = ctx.createRadialGradient(X, Y - B * .7, 0, X, Y - B * .7, B * 1.4); g.addColorStop(0, `rgba(255,230,140,${.55 * glow})`); g.addColorStop(1, 'rgba(255,230,140,0)'); ctx.fillStyle = g; ctx.fillRect(X - B * 1.6, Y - B * 2.2, B * 3.2, B * 2.4); ctx.restore(); }
    drawBoxes(X, Y, T, parts, { img, yaw: e.yaw ?? -14, pitch: e.pitch ?? 18, outline: .1 });
  }
  function drawVillager(e, t, P) {                                          // item-shop NPC from the vanilla villager model (texels, y up, front +z)
    if (t < e.t) return; const B = P.B, T = B / 17.5, X = P.sx(e.x + .5), Y = P.sy(e.y), img = I('entity_villager_villager');
    const bob = Math.sin(t * 2.2 + e.x) * .25, yaw = e.yaw ?? -18, yawH = yaw + 14 * Math.sin(t * 1.3 + e.x);
    const parts = [
      { x0: -4, y0: 12, z0: -3, w: 8, h: 12, d: 6, u: 16, v: 20 }, { x0: -4, y0: 6, z0: -3, w: 8, h: 18, d: 6, u: 0, v: 38 },
      { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 22 }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 22 },
      { x0: -8, y0: 15, z0: -1, w: 4, h: 8, d: 4, u: 44, v: 22, swingX: { cy: 21, cz: 1, a: -.75 } }, { x0: 4, y0: 15, z0: -1, w: 4, h: 8, d: 4, u: 44, v: 22, swingX: { cy: 21, cz: 1, a: -.75 } }, { x0: -4, y0: 15, z0: -1, w: 8, h: 4, d: 4, u: 40, v: 38, swingX: { cy: 21, cz: 1, a: -.75 } },
    ];
    drawBoxes(X, Y - bob, T, parts, { img, yaw, pitch: 10, outline: .12 });
    const head = [{ x0: -4, y0: 24, z0: -4, w: 8, h: 10, d: 8, u: 0, v: 0 }, { x0: -1, y0: 23, z0: 4, w: 2, h: 4, d: 2, u: 24, v: 0 }];
    drawBoxes(X, Y - bob, T, head, { img, yaw: yawH, pitch: 10, outline: .12 });
    if (e.name) mcText(e.name, X, Y - B * 2.35, { k: Math.max(2, B / 36), color: e.nameColor || '#ffe45a', outline: true });
  }
  function drawBed(e, t, P) {
    if (t < e.t || (e.gone !== undefined && t >= e.gone)) return;
    const B = P.B, X = P.sx(e.x), Y = P.sy(e.y), W2 = B * 2, H2 = B * .56, wool = I('block_' + e.color + '_wool'), pl = I('block_oak_planks');
    const sh = e.hit !== undefined && t >= e.hit && t < e.hit + .3 ? Math.sin(t * 90) * B * .035 : 0;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.translate(sh, 0);
    ctx.drawImage(pl, 0, 0, 16, 16, X, Y - H2 * .42, W2, H2 * .42);
    ctx.save(); ctx.beginPath(); ctx.rect(X, Y - H2, W2, H2 * .62); ctx.clip(); for (let i = 0; i < 2; i++) ctx.drawImage(wool, X + i * B, Y - H2, B, H2 * .62 + 1); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(X + W2 - B * .62, Y - H2 + 2, B * .6, H2 * .56);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(X, Y - H2 * .45, W2, B * .05);
    ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(2, B * .05); ctx.strokeRect(X, Y - H2, W2, H2); ctx.restore();
  }
  function far(t, P, key, parX, alpha, scl) {                               // distant floating islands (inverted pyramids) with parallax
    const bw = (scl < .6 ? 12 + P.B * .07 : 18 + P.B * .12), r = rng(key), n = 6, span = W + 900;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = alpha;
    for (let i = 0; i < n; i++) {
      const w = 6 + Math.floor(r() * 5), wx = i * (span / n) + r() * 180, y = H * (.12 + r() * .36), px = ((wx - P.cx * P.B * parX) % span + span) % span - 450;
      const rows = [w, w, w - 2, w - 4, w - 6].filter(q => q > 0), ids = ['grass', 'dirt', 'dirt', 'stone', 'stone'];
      rows.forEach((rw, q) => { const off = (w - rw) / 2; for (let c = 0; c < rw; c++) ctx.drawImage(blockImg(ids[q]), px + (off + c) * bw, y + q * bw, bw + 1, bw + 1); });
    }
    ctx.restore();
  }
  function clouds(t, P, par, yy, sp, seed, alpha, scale) {                  // flat pixel clouds (stacked slabs), drifting + parallax
    const u = (20 + P.B * .16) * scale, r = rng(seed), n = 5, span = W * 1.5 + 900;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    for (let i = 0; i < n; i++) {
      const w = 5 + Math.floor(r() * 5), x0 = i * (span / n) + r() * 200, y = yy + (r() - .5) * H * .12;
      const x = ((x0 - P.cx * P.B * par - t * sp) % span + span) % span - 450;
      const rows = [[.2, .6], [.0, 1.0], [.1, .8]];
      rows.forEach(([o, f], q) => { ctx.globalAlpha = alpha; ctx.fillStyle = q === 2 ? '#dbe8f8' : '#ffffff'; ctx.fillRect(x + o * w * u, y + q * u * .8, f * w * u, u * .8 + 1); });
    }
    ctx.restore();
  }
  function background(t, P) {
    const bgE = last(of('bg'), t), b = bgE ? bgE.name : (S.bg || 'sky'), cx = P.cx, B = P.B;
    if (b === 'end') {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a0514'); g.addColorStop(.6, '#241346'); g.addColorStop(1, '#3d2468'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const r = rng(5); ctx.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { const x = ((r() * W * 1.4 - cx * B * .04) % W + W) % W, y = r() * H * .85, s = 2 + r() * 3; ctx.globalAlpha = .35 + .5 * Math.abs(Math.sin(t * .8 + i)); ctx.fillRect(x, y, s, s); } ctx.globalAlpha = 1;
    } else if (b === 'nether' && window.W3) {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1c0503'); g.addColorStop(1, '#5a1608'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (b === 'cave' && window.W3) {
      ctx.fillStyle = '#07090c'; ctx.fillRect(0, 0, W, H);
    } else if (b === 'nether') {
      ctx.fillStyle = '#2a0a0a'; ctx.fillRect(0, 0, W, H); const im = I('block_netherrack'), s = B * 2; ctx.imageSmoothingEnabled = false; for (let y = 0; y < H + s; y += s) for (let x = -((cx * B * .3) % s); x < W + s; x += s) ctx.drawImage(im, x, y, s, s);
      ctx.fillStyle = 'rgba(26,0,0,.86)'; ctx.fillRect(0, 0, W, H); const g = ctx.createLinearGradient(0, H * .5, 0, H); g.addColorStop(0, 'rgba(255,90,0,0)'); g.addColorStop(1, 'rgba(255,90,0,.30)'); ctx.fillStyle = g; ctx.fillRect(0, H * .5, W, H * .5);
    } else if (b === 'cave') {
      ctx.fillStyle = '#14181d'; ctx.fillRect(0, 0, W, H); const im = I('block_stone'), s = B * 2; ctx.imageSmoothingEnabled = false; for (let y = 0; y < H + s; y += s) for (let x = -((cx * B * .3) % s); x < W + s; x += s) ctx.drawImage(im, x, y, s, s); ctx.fillStyle = 'rgba(6,10,18,.76)'; ctx.fillRect(0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, S.skyTop || '#4f86e6'); g.addColorStop(.55, S.skyMid || '#9fcdfb'); g.addColorStop(1, S.skyBot || '#e1f1ff'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const sx = W * .82 - cx * B * .01, sy = H * .13, ss = Math.min(200, Math.max(56, B * 1.5));                  // pixel sun (square, soft rings)
      { const gl = ctx.createRadialGradient(sx, sy, 0, sx, sy, ss * 1.8); gl.addColorStop(0, 'rgba(255,250,215,.55)'); gl.addColorStop(1, 'rgba(255,250,215,0)'); ctx.fillStyle = gl; ctx.fillRect(sx - ss * 2, sy - ss * 2, ss * 4, ss * 4); }
      ctx.fillStyle = '#fffbe0'; ctx.fillRect(sx - ss / 2, sy - ss / 2, ss, ss); ctx.fillStyle = '#fff3a6'; ctx.fillRect(sx - ss * .36, sy - ss * .36, ss * .72, ss * .72);
      if (window.W3) { clouds(t, P, .03, H * .06, 5, 31, .92, .8); clouds(t, P, .07, H * .2, 9, 47, .9, 1.0); }
      else { far(t, P, 17, .10, .30, .50); clouds(t, P, .05, H * .10, 7, 31, .9, .9); far(t, P, 23, .20, .50, .75); clouds(t, P, .12, H * .34, 12, 47, .95, 1.1); }
    }
  }

  // ------------------------------------------------------------ projectiles (arrow / pearl / fireball) and speed streaks
  function drawProj(e, t, P) {
    if (t < e.t || t > e.t + e.dur + (e.linger || 0)) return;
    const d = DEF.items[e.item]; if (!d) return;
    const k = clamp((t - e.t) / e.dur), arc = e.arc || 0, B = P.B;
    const pt = kk => [lerp(e.x0, e.x1, kk), lerp(e.y0, e.y1, kk) + 4 * arc * kk * (1 - kk)];
    const [x, y] = pt(k), [x2, y2] = pt(Math.min(1, k + .02)), im = itemImg(d, t), w = im.width, sz = B * (e.size || .75);
    ctx.save(); ctx.translate(P.sx(x), P.sy(y)); ctx.imageSmoothingEnabled = false;
    if (e.spin) ctx.rotate(t * 12); else ctx.rotate(Math.atan2(-(y2 - y), x2 - x) - rad(e.tip ?? 135));     // arrow sprite: tip points down-left (135 deg)
    ctx.drawImage(im, 0, 0, w, w, -sz / 2, -sz / 2, sz, sz); ctx.restore();
    if (e.trail && k < 1) { ctx.save(); ctx.fillStyle = e.trail; for (let i = 1; i < 5; i++) { const [tx, ty] = pt(Math.max(0, k - i * .03)); ctx.globalAlpha = .5 - i * .1; ctx.fillRect(P.sx(tx) - B * .06, P.sy(ty) - B * .06, B * .12, B * .12); } ctx.restore(); }
  }
  function drawStreaks(e, t, P) {                                           // Becker-style white speed lines across the screen
    const age = t - e.t; if (age < 0 || age > e.dur) return; const r = rng(e.seed || 7), a = Math.sin(clamp(age / e.dur) * Math.PI);
    ctx.save(); ctx.strokeStyle = e.color || '#fff'; ctx.lineCap = 'round';
    for (let i = 0; i < (e.n || 16); i++) {
      const y = r() * H, len = W * (.12 + r() * .25), sp = W * (2.2 + r() * 1.5) * (e.dir || -1), x = ((r() * W * 1.4 + sp * age) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * .2;
      ctx.globalAlpha = a * (.25 + r() * .35); ctx.lineWidth = 2 + r() * 4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.sign(e.dir || -1) * len, y); ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ HUD
  function drawHotbar(t, P) {
    const hb = last(of('hotbar'), t); if (!hb || hb.hide) return;
    const k = PORTRAIT ? 5 : 4, bw = 182 * k, bx = W / 2 - bw / 2, by = H - (PORTRAIT ? 340 : 28) - 22 * k; ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(I('gui_sprites_hud_hotbar'), bx, by, bw, 22 * k);
    hb.slots.forEach((s, i) => { if (!s) return; const d = DEF.items[s[0]]; if (!d) return; const im = itemImg(d, t), x = bx + (3 + 20 * i) * k, y = by + 3 * k; ctx.drawImage(im, 0, 0, im.width, im.width, x, y, 16 * k, 16 * k); if (s[1] > 1) mcText(String(s[1]), x + 17 * k, y + 15 * k, { k: k * .75, align: 'right', color: '#fff', outline: false }); });
    ctx.drawImage(I('gui_sprites_hud_hotbar_selection'), bx + (-1 + 20 * (hb.sel ?? 0)) * k, by - k, 24 * k, 23 * k); ctx.restore();
    const hp = last(of('hearts'), t);
    if (hp && !hp.hide) { ctx.save(); ctx.imageSmoothingEnabled = false; const wob = hp.hp <= 4 ? Math.sin(t * 40) * k * .4 : 0; for (let i = 0; i < 10; i++) { const x = bx + i * 8 * k, y = by - 12 * k + (hp.hp <= 4 && i % 2 ? wob : -wob), full = hp.hp >= (i + 1) * 2, half = hp.hp === i * 2 + 1; ctx.drawImage(I('gui_sprites_hud_heart_container'), x, y, 9 * k, 9 * k); if (full) ctx.drawImage(I('gui_sprites_hud_heart_full'), x, y, 9 * k, 9 * k); else if (half) ctx.drawImage(I('gui_sprites_hud_heart_half'), x, y, 9 * k, 9 * k); } ctx.restore(); }
  }
  const timerText = sec => { const s = Math.max(0, sec), m = Math.floor(s / 60), r = Math.floor(s % 60), c = Math.floor((s * 100) % 100); return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0') + '.' + String(c).padStart(2, '0'); };
  const timerPts = S.timer || [];
  function timerAt(t) { if (!timerPts.length || t < timerPts[0][0]) return null; let i = 0; while (i < timerPts.length - 1 && t >= timerPts[i + 1][0]) i++; const a = timerPts[i], b = timerPts[i + 1]; if (!b) return a[1]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]))); }
  function panel(x, y, w, h, a = .42) { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(x, y, w, h); }
  function drawOverlays(t, P) {
    const tv = timerAt(t), hide = S.timerHide && t >= S.timerHide[0] && t < S.timerHide[1];
    if (tv !== null && !hide) { const frozen = S.timerFrozen !== undefined && t >= S.timerFrozen, k = PORTRAIT ? 9 : 6.5, s = timerText(tv), w = mcWidth(s, k), ty = PORTRAIT ? 96 : 20; panel(W / 2 - w / 2 - 22, ty, w + 44, k * 9 + 8, .45); mcText(s, W / 2, ty + k * 5.4, { k, color: frozen ? '#55ff55' : '#fff', outline: true }); }
    for (const e of of('title')) if (t >= e.t && t < e.t + e.dur) {
      const a = Math.min(clamp((t - e.t) / .15), clamp((e.t + e.dur - t) / .3)), kk = ease.outBack(clamp((t - e.t) / .28));
      const K = Math.min((e.k || 9), W * .92 / Math.max(1, mcWidth(e.text, 1))), K2 = e.sub ? Math.min(K * .45, W * .92 / Math.max(1, mcWidth(e.sub, 1))) : 0;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * (e.y ?? (PORTRAIT ? .26 : .3))); ctx.scale(kk, kk); mcText(e.text, 0, 0, { k: K, color: e.color || '#ff5555', outline: true }); if (e.sub) mcText(e.sub, 0, K * 9, { k: K2, color: e.subColor || '#fff', outline: true }); ctx.restore();
    }
    const feeds = of('feed').filter(e => t >= e.t && t < e.t + 5);
    feeds.forEach((e, i) => { const a = clamp((e.t + 5 - t) / .5), y = (PORTRAIT ? 230 : 130) + i * 40, w = mcWidth(e.text, 3.4) + 24; ctx.save(); ctx.globalAlpha = a; panel(W - w - 20, y - 18, w, 36, .5); mcText(e.text, W - 32, y, { k: 3.4, align: 'right', color: e.color || '#fff', outline: false }); ctx.restore(); });
    const chats = of('chat').filter(e => t >= e.t && t < e.t + (e.dur || 5.5)); chats.slice(-6).forEach((e, i) => { const a = clamp((e.t + (e.dur || 5.5) - t) / .5), y = (PORTRAIT ? 330 : 190) + i * 36, w = mcWidth(e.text, 3.2) + 20; ctx.save(); ctx.globalAlpha = a; panel(18, y - 17, w, 34, .45); mcText(e.text, 28, y, { k: 3.2, align: 'left', color: e.color || '#fff', outline: false }); ctx.restore(); });
    for (const e of of('toast')) if (t >= e.t && t < e.t + (e.dur || 4)) {
      const d = e.dur || 4, k = Math.min(ease.outBack(clamp((t - e.t) / .35)), clamp((e.t + d - t) / .35)), w = Math.max(560, Math.max(mcWidth(e.title, 3.6), mcWidth(e.text, 4)) + 190), h = 128, x = PORTRAIT ? W / 2 - w / 2 : W - w - 24, y = (PORTRAIT ? 250 : 96) - (1 - clamp(k)) * 220;
      ctx.save(); ctx.fillStyle = '#212121'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = '#6d6d6d'; ctx.lineWidth = 6; ctx.strokeRect(x + 3, y + 3, w - 6, h - 6); ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h);
      const d2 = DEF.items[e.item]; if (d2) { const im = itemImg(d2, t); ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#3a3a3a'; ctx.fillRect(x + 20, y + 24, 80, 80); ctx.drawImage(im, 0, 0, im.width, im.width, x + 28, y + 32, 64, 64); }
      mcText(e.title || 'Advancement Made!', x + 120, y + 44, { k: 3.6, align: 'left', color: '#ffff55', outline: false }); mcText(e.text, x + 120, y + 88, { k: 4, align: 'left', color: '#ffffff', outline: false }); ctx.restore();
    }
    const sb = last(of('sidebar'), t);
    if (sb && !sb.hide && !PORTRAIT) { const k = PORTRAIT ? 3 : 3.2, lw = Math.max(mcWidth(sb.title, k * 1.1), ...sb.lines.map(l => mcWidth(l[0], k))) + 30, lh = k * 11, h = lh * (sb.lines.length + 1) + 14, x = W - lw - 14, y = H * (PORTRAIT ? .42 : .3) - h / 2; panel(x, y, lw, h, .4); mcText(sb.title, x + lw / 2, y + lh * .8, { k: k * 1.1, color: sb.titleColor || '#ffaa00', outline: false }); sb.lines.forEach((l, i) => mcText(l[0], x + 14, y + lh * (i + 1.8), { k, align: 'left', color: l[1] || '#fff', outline: false })); }
  }

  // ------------------------------------------------------------ grade (colour state machine over time)
  const grades = of('grade');
  function gradeAt(t) { let st = { sat: 0, bright: 1, vig: 0 }; for (const g of grades) { if (t < g.t) break; const k = clamp((t - g.t) / Math.max(.001, g.dur)); st = { sat: lerp(st.sat, g.sat, k), bright: lerp(st.bright, g.bright, k), vig: lerp(st.vig, g.vig ?? 0, k) }; } return st; }

  // ------------------------------------------------------------ "look" filter: soft bloom, a little contrast, vignette (S.look = {bloom, vig, warm})
  let lookC = null, conC = null;
  function look(t) {
    const L = S.look, sw = Math.round(W / 6), shh = Math.round(H / 6);
    if (!lookC) lookC = canvasOf(sw, shh);
    const g = lookC.getContext('2d'); g.filter = 'blur(3px) brightness(1.15)'; g.clearRect(0, 0, sw, shh); g.drawImage(cv, 0, 0, sw, shh); g.filter = 'none';
    ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = L.bloom ?? .2; ctx.imageSmoothingEnabled = true; ctx.drawImage(lookC, 0, 0, W, H); ctx.restore();
    if (L.warm) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = L.warm; ctx.globalAlpha = .18; ctx.fillRect(0, 0, W, H); ctx.restore(); }
    if (L.contrast) { if (!conC) conC = canvasOf(W, H); const g2 = conC.getContext('2d'); g2.clearRect(0, 0, W, H); g2.drawImage(cv, 0, 0); ctx.save(); ctx.filter = `contrast(${L.contrast}) saturate(${L.sat ?? 1})`; ctx.drawImage(conC, 0, 0); ctx.restore(); }
    const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .28, W / 2, H / 2, Math.max(W, H) * .7); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${L.vig ?? .32})`); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  }

  // ------------------------------------------------------------ frame
  let curTs = 0;
  function draw(ts) {
    curTs = ts;
    const t = longT(Math.min(ts, TL.total)), P = view(t), B = P.B;
    ctx.save();
    background(t, P);
    ctx.imageSmoothingEnabled = false;
    if (window.W3) { ctx.drawImage(W3.render(t, P), 0, 0); }
    else for (const c of cellList) {
      if (t < c.t0 || t >= c.t1) continue; const x = P.sx(c.x), y = P.sy(c.y + 1); if (x < -B * 2 || x > W + B || y < -B * 2 || y > H + B) continue;
      const k = c.anim > 0 ? clamp((t - c.t0) / c.anim) : 1, d = DEF.blocks[c.id], img = blockImg(c.id, t), bl = blinks.get(c.x + ',' + c.y);
      let pulse = 0; if (bl) for (const b of bl) if (t >= b.t && t < b.t + b.dur) pulse = (Math.floor((t - b.t) * 8) % 2) ? 1 : 0;
      if (k < 1 || pulse || d.alpha) { const sc = (k < 1 ? .55 + .45 * ease.outBack(k) : 1) * (pulse ? 1.08 : 1); ctx.save(); ctx.globalAlpha = (k < 1 ? Math.min(1, k * 2.2) : 1) * (d.alpha ?? 1); ctx.translate(x + B / 2, y + B / 2); ctx.scale(sc, sc); ctx.drawImage(img, -B / 2, -B / 2, B + 1, B + 1); if (pulse) { ctx.globalAlpha = .8; ctx.fillStyle = '#fff'; ctx.globalCompositeOperation = 'source-atop'; ctx.fillRect(-B / 2, -B / 2, B + 1, B + 1); } ctx.restore(); }
      else ctx.drawImage(img, x, y, B + 1, B + 1);
      if (c.c0 !== null && t >= c.c0) ctx.drawImage(I('block_destroy_stage_' + Math.min(9, Math.floor(prog(t, c.c0, c.t1) * 10))), x, y, B + 1, B + 1);
    }
    if (!window.W3) { for (const e of of('chest')) drawChest(e, t, P); for (const e of of('mob')) if (e.kind === 'villager') drawVillager(e, t, P); for (const e of of('bed')) drawBed(e, t, P); }
    else if (!zoomOn(t)) for (const e of of('mob')) if (e.kind === 'villager' && e.name && t >= e.t) { const p = e.z ? W3.project(e.x + .5, e.y + 2.35, e.z + .5) : null; mcText(e.name, p ? p[0] : P.sx(e.x + .5), p ? p[1] : P.sy(e.y + 2.35), { k: Math.max(2, P.B / 36 / (1 + (e.z || 0) * .06)), color: e.nameColor || '#ffe45a', outline: true }); }
    for (const h of (SK.hooks.world || [])) h(t, P);
    if (!window.W3) for (const id in items) drawItem(items[id], t, P);
    for (const id in actors) drawActor(actors[id], t, P);
    for (const h of (SK.hooks.actors || [])) h(t, P);
    for (const c of cellList) if (c.chips && t >= c.t1 && t < c.t1 + .9) chips(blockImg(c.id, t), c.x + .5, c.y + .5, c.t1, t, P, 12, c.x * 13 + c.y * 7 + 3, 1);
    for (const e of of('proj')) drawProj(e, t, P);
    for (const e of of('burst')) if (t >= e.t && t < e.t + 4) drawBurst(e, t, P);
    for (const h of (SK.hooks.fx || [])) h(t, P);
    ctx.restore();
    for (const e of of('streaks')) drawStreaks(e, t, P);
    if (S.look) look(t);
    const g = gradeAt(t);                                                    // death desaturation / darkening, flashes, HUD
    if (g.sat > .01 || g.bright < .99 || g.vig > .01) {
      const o = canvasOf(W, H); o.getContext('2d').drawImage(cv, 0, 0); ctx.save(); ctx.filter = `grayscale(${g.sat}) brightness(${g.bright})`; ctx.drawImage(o, 0, 0); ctx.restore();
      if (g.vig > .01) { const gr = ctx.createRadialGradient(W / 2, H / 2, H * .25, W / 2, H / 2, H * .85); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${.75 * g.vig})`); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
    }
    for (const e of of('flash')) if (t >= e.t && t < e.t + e.dur) { ctx.fillStyle = e.color || '#fff'; ctx.globalAlpha = (e.a ?? .85) * (1 - (t - e.t) / e.dur); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    if (!window.NO_HUD) { drawHotbar(t, P); drawOverlays(t, P); }                  // window.NO_HUD is set by pipeline/thumb.js (clean frames for thumbnails)
    for (const h of (SK.hooks.hud || [])) h(t, P);
    for (const e of of('fade')) if (t >= e.t && t < e.t + e.dur + (e.hold || 0)) { const k = e.out ? prog(t, e.t, e.t + e.dur) : 1 - prog(t, e.t, e.t + e.dur); ctx.fillStyle = `rgba(${e.rgb || '0,0,0'},${k})`; ctx.fillRect(0, 0, W, H); }
    for (const e of of('fade')) if (e.out && t >= e.t + e.dur + (e.hold || 0) && e.keep && !of('fade').some(f => f.t > e.t && t >= f.t)) { ctx.fillStyle = `rgba(${e.rgb || '0,0,0'},1)`; ctx.fillRect(0, 0, W, H); }   // keep = until the next fade starts
  }
  return { draw, S, ev, of, actors, view, longT, camAt, actorPos, blockImg, itemImg, drawBurst, chips, hooks: {}, timerText, I, PORTRAIT, panel };
})();
window.draw = SK.draw;
