// Episode 66 (longform 16:9) - "10 Minecraft numbers you need to know". Part A: helpers, chapters 1-3. Every frame is a pure function of t (timeline.json events).
const E = TL.events, C = TL.cues, CH = E.ch;
const GY = 870, SX = 1290, SS = 1.9;
const caps = buildCaptions(E.caps.map(c => ({ cue: c.cue, text: c.text, color: c.color || undefined })));
const win = (t, a, b, fi = .4, fo = .4) => prog(t, a, a + fi) * (1 - prog(t, b - fo, b));
const show = (t, t0, d = .35) => ease.out(prog(t, t0, t0 + d)), pop = (t, t0, d = .3) => ease.outBack(prog(t, t0, t0 + d));
const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function ico(name, x, y, s, o = {}) { ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale(o.k ?? 1, o.k ?? 1); ctx.globalAlpha *= o.a ?? 1; ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(name, s), -s / 2, -s / 2, s, s); ctx.restore(); }
function holdTool(it, name, a, o = {}) {
  const size = o.size ?? 190, rot = Math.atan2(Math.cos(rad(a)), Math.sin(rad(a))) + rad(14);
  ctx.save(); ctx.translate(it.hand[0], it.hand[1]); ctx.rotate(rot); ctx.imageSmoothingEnabled = false;
  const im = tex(name, size), out = silhouette(im, '#000'), ox = -size * .1, oy = -size * .9;
  for (const [dx, dy] of [[-5, 0], [5, 0], [0, -5], [0, 5]]) ctx.drawImage(out, ox + dx, oy + dy);
  ctx.drawImage(im, ox, oy); if (o.glint) { ctx.globalAlpha = .3 + .15 * Math.sin(o.glint * 8); ctx.drawImage(silhouette(im, '#b45aff'), ox, oy); } ctx.restore();
}
const swingArm = (t, t0, period = .33) => { const ph = (((t - t0) % period) + period) % period / period; return lerp(165, 70, ease.in(clamp(ph * 1.6, 0, 1))); };
function stick(t, o = {}) {
  const idle = { lean: 1 + Math.sin(t * 2), armF: [10, 12], armB: [-10, 12], legF: [4, 0], legB: [-4, 0] }, arm = o.arm;
  const pose = o.pose || (arm !== undefined ? { lean: 4 + (arm < 100 ? 6 : 0), armF: [arm - 30, 30], armB: [-14, 14], legF: [10, 4], legB: [-10, 4] } : idle);
  const J = whiteStick({ x: o.x ?? SX, y: (o.y ?? GY) + 8, s: o.s ?? SS, dir: o.dir ?? 1, pose, face: o.face || { eyes: 'dot', mouth: 'smile', look: 3 }, faceColor: '#111', item: o.item, color: o.color, headFill: o.color });
  return J;
}
function say(t, id, lines, hx = SX, topY = GY - 440) { const s = C[id].speech; if (t >= s[0] - .05 && t < s[1] + .5) bubble(lines, hx, topY, pop(t, s[0] - .05, .25) * (1 - prog(t, s[1] + .3, s[1] + .5))); }
function hearts(x, y, hp, o = {}) { const s = o.s ?? 38; for (let i = 0; i < 10; i++) { ctx.drawImage(tex('heart_c', s), x + i * (s + 2), y, s, s); if (hp >= (i + 1) * 2) ctx.drawImage(tex('heart_f', s), x + i * (s + 2), y, s, s); else if (hp >= i * 2 + 1) ctx.drawImage(tex('heart_h', s), x + i * (s + 2), y, s, s); } }
function hunger(x, y, pts, o = {}) { const s = o.s ?? 38; ctx.imageSmoothingEnabled = false; for (let i = 0; i < 10; i++) { const k = 9 - i; ctx.drawImage(tex('food_e', s), x + k * (s + 2), y, s, s); if (pts >= (i + 1) * 2) ctx.drawImage(tex('food_f', s), x + k * (s + 2), y, s, s); else if (pts >= i * 2 + 1) ctx.drawImage(tex('food_h', s), x + k * (s + 2), y, s, s); } }
function tipBanner(t, tip, title, lines, icons = []) {                                   // "PRO TIP" card top right, lines appear with the narration
  const a = win(t, tip.t0 - .05, tip.t1 + .2, .4, .45); if (a <= 0) return; const x = 1060, y = 130, w = 820, h = 100 + lines.length * 62;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(0, (1 - pop(t, tip.t0, .4)) * -40); lfPanel(x, y, w, h, { fill: 'rgba(20,20,40,.78)', stroke: '#ffd84a' });
  mcText(title, x + 30, y + 50, { k: 4.6, align: 'left', color: '#ffff55', outline: true });
  lines.forEach((l, i) => { const tt = (tip.mid && tip.mid[Math.min(i, tip.mid.length - 1)] ? tip.mid[Math.min(i, tip.mid.length - 1)][0] : tip.t0); ctx.save(); ctx.globalAlpha *= show(t, tt, .3); mcText(l, x + 30, y + 110 + i * 62, { k: 3.4, align: 'left', color: '#ffffff' }); ctx.restore(); });
  icons.forEach((n, i) => ico(n, x + w - 70 - i * 90, y + 56, 76)); ctx.restore();
}
// ---------------------------------------------------------------------------------------------------------------------- zombie (3D box model)
const ZOMBIE = sw => [
  { x0: -4, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: sw } }, { x0: 0, y0: 0, z0: -2, w: 4, h: 12, d: 4, u: 0, v: 16, swingX: { cy: 12, cz: 0, a: -sw } },
  { x0: -4, y0: 12, z0: -2, w: 8, h: 12, d: 4, u: 16, v: 16 },
  { x0: -8, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } }, { x0: 4, y0: 12, z0: -2, w: 4, h: 12, d: 4, u: 40, v: 16, swingX: { cy: 24, cz: 0, a: -1.5 } },
  { x0: -4, y0: 24, z0: -4, w: 8, h: 8, d: 8, u: 0, v: 0 },
];
function zombie(x, y, o = {}) {
  ctx.save(); ctx.globalAlpha *= o.alpha ?? 1; ctx.translate(x, y); ctx.scale(o.sc ?? 1, o.sc ?? 1); if (o.red) ctx.filter = 'sepia(.8) saturate(3) hue-rotate(-30deg)';
  drawBoxes(0, 0, o.T ?? 11.5, ZOMBIE(o.sw ?? 0), { img: IMG.zombie, yaw: -62, pitch: 6, roll: o.roll ?? 0, outline: .35 }); ctx.restore();
}
const dealJS = (d, armor = 2) => d * (1 - Math.max(armor / 5, armor - d / 2) / 25);
// ---------------------------------------------------------------------------------------------------------------------- chapter 1: pickaxe durability
function ch1(t) {
  const d = E.c1, DUR = [32, 59, 131, 250, 1561, 2031], NAME = ['GOLD', 'WOOD', 'STONE', 'IRON', 'DIAMOND', 'NETHERITE'], PIC = ['gpick', 'wpick', 'spick', 'ipick', 'dpick', 'npick'];
  lfBoard(t, { x: 70, y: 140, w: 960, title: 'BLOCKS PER PICKAXE', max: 2031, rows: d.rows.map((r, i) => ({ label: NAME[i], icon: PIC[i], value: DUR[i], t0: r.t0, t1: r.t1, text: fmt(DUR[i]), color: i === 5 ? '#55ff55' : '#ffaa00' })) });
  let ti = -1; for (let i = 0; i < 6; i++) if (t >= d.rows[i].t0) ti = i;
  const BX = 1700, BS = 200; let arm, item = null, n = 0, frac = 0;
  if (ti >= 0) {
    const r = d.rows[ti], span = ti === 5 ? d.last_end - r.t0 - .2 : Math.min(1.9, r.end - r.t0), p = clamp((t - r.t0) / span), broken = p >= 1 && ti < 6;
    n = Math.round(DUR[ti] * ease.out(p)); frac = 1 - p; const sw = !broken && t < E.c1.dur1 ? swingArm(t, r.t0) : undefined;
    if (!broken && t < d.dur1 - .2) { arm = sw; item = it => holdTool(it, PIC[ti], arm, { glint: t >= d.unb && t < d.tip.t0 ? t : 0 }); }
    ctx.imageSmoothingEnabled = false; if (!broken) { ctx.drawImage(tex('stone', BS), BX - BS / 2, GY - BS, BS, BS); ctx.drawImage(tex('crack' + Math.min(9, Math.floor((((t - r.t0) % .45) / .45) * 10)), BS), BX - BS / 2, GY - BS, BS, BS); }
    if (t < d.dur1) {
      mcText('BLOCKS MINED: ' + fmt(n), BX - 20, GY - 350, { k: 4.2, outline: true }); const bw = 300, bx = BX - 20 - bw / 2, by = GY - 300; ctx.fillStyle = '#000'; ctx.fillRect(bx - 4, by - 4, bw + 8, 36); ctx.fillStyle = frac > .5 ? '#55ff55' : frac > .25 ? '#ffd84a' : '#ff5555'; ctx.fillRect(bx, by, bw * frac, 28);
      if (broken) { const a = t - (r.t0 + span); if (a < 1.0) { ctx.save(); ctx.globalAlpha *= 1 - a; mcText('BROKEN!', BX, GY - 150 - a * 60, { k: 9, color: '#ff5555', outline: true }); ctx.restore(); for (let k = 0; k < 9; k++) { const an = k * .7 + 1; ctx.save(); ctx.globalAlpha = 1 - a; ico(PIC[ti], BX + Math.cos(an) * 160 * a, GY - 130 + Math.sin(an) * 110 * a + 200 * a * a, 44); ctx.restore(); } } }
    }
  }
  if (t >= d.dur1 && t < d.tip.t0) {                                                    // Unbreaking explained
    const a = win(t, d.dur1, d.tip.t0, .3, .3); ctx.save(); ctx.globalAlpha *= a;
    mcText('1 BLOCK = -1 DURABILITY', 1600, 230, { k: 3.8, outline: true });
    if (t >= d.unb) { ico('book', 1510, 340, 100, { k: pop(t, d.unb) }); mcText('UNBREAKING III', 1740, 340, { k: 4.6, color: '#d9a8ff', outline: true }); }
    if (t >= d.free) { const k = pop(t, d.free, .4); ctx.save(); ctx.translate(1600, 520); ctx.scale(k, k); ctx.fillStyle = '#ff5555'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 90, -Math.PI / 2, Math.PI * 1.5); ctx.fill(); ctx.fillStyle = '#55ff55'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 90, -Math.PI / 2, -Math.PI / 2 + Math.PI * 1.5); ctx.closePath(); ctx.fill(); ctx.restore(); mcText('75% OF USES ARE FREE', 1600, 650, { k: 3.4, outline: true }); }
    if (t >= d.x4) { const k = pop(t, d.x4, .4); ctx.save(); ctx.translate(1610, 740); ctx.scale(k, k); mcText('x 4 LIFETIME', 0, 0, { k: 7, color: '#55ff55', outline: true }); mcText('1,561 x 4 = 6,244 BLOCKS', 0, 70, { k: 3.2, color: '#ffffff', outline: true }); ctx.restore(); }
    ctx.restore();
  }
  tipBanner(t, d.tip, 'PRO TIP: MENDING', ['MENDING FIXES TOOLS WITH XP', 'ANVIL: MERGE 2 DAMAGED PICKAXES', 'NEVER LET A DIAMOND PICK DIE'], ['xpb', 'dpick']);
  stick(t, { arm, item });
  say(t, 'c1e', ['A golden pickaxe is just', 'an expensive spoon!']);
}
// ---------------------------------------------------------------------------------------------------------------------- chapter 2: swords vs zombie
const SW_NAME = ['WOOD', 'GOLD', 'STONE', 'IRON', 'DIAMOND', 'NETHERITE'], SW_PIC = ['wsword', 'gsword', 'ssword', 'isword', 'dsword', 'nsword'], SW_DMG = [4, 4, 5, 6, 7, 8], SW_HITS = [6, 6, 5, 4, 3, 3];
function swordFights() {
  if (swordFights.f) return swordFights.f; const d = E.c2, F = [];
  d.fights.forEach((f, i) => F.push({ t0: f.t0, hits: f.hits, sword: SW_PIC[i], dmg: SW_DMG[i], mul: 1 }));
  F.push({ t0: d.cruel.t0, hits: d.cruel.hits.concat([d.kill]), sword: 'wsword', dmg: 4, mul: 1, hold: true });
  F.push({ t0: d.tip.crit - .5, hits: d.tip.hits, sword: 'dsword', dmg: 7, mul: 1.5, crit: true });
  F.sort((a, b) => a.t0 - b.t0); return (swordFights.f = F);
}
function ch2(t) {
  const d = E.c2, F = swordFights();
  lfBoard(t, { x: 70, y: 140, w: 960, title: 'HITS TO KILL A ZOMBIE', max: 6, rows: d.rows.map((r, i) => ({ label: SW_NAME[i], icon: SW_PIC[i], value: SW_HITS[i], t0: r.t0, t1: r.t1, text: String(SW_HITS[i]), color: i >= 4 ? '#55ff55' : '#ff7a3a' })) });
  let cur = null; for (const f of F) if (t >= f.t0) cur = f;
  const ZX = 1700, started = t >= CH[1].t0 + .4;
  let sword = cur ? cur.sword : 'wsword', arm, jump = 0, hp = 20, nHit = 0, zalpha = 1, kb = 0, red = false, roll = 0, spawnK = 1, dead = false;
  if (cur) {
    nHit = cur.hits.filter(h => t >= h).length; hp = Math.max(0, 20 - nHit * dealJS(cur.dmg) * cur.mul); spawnK = pop(t, cur.t0, .3);
    const last = cur.hits[cur.hits.length - 1]; dead = t >= last + .05 && !(cur.hold && nHit < cur.hits.length);
    if (cur.hold && nHit === cur.hits.length - 1 && t > cur.hits[nHit - 1]) hp = 20 - 5 * dealJS(4);
    for (const h of cur.hits) if (t >= h && t < h + .13) { arm = lerp(70, 160, 0); kb = 20; red = true; }
    for (const h of cur.hits) if (t >= h - .12 && t < h) arm = lerp(160, 70, ease.in(prog(t, h - .12, h)));
    if (dead) { const a = prog(t, last + .05, last + .6); zalpha = 1 - a; roll = a * 1.4; }
    if (cur.crit) jump = Math.sin(clamp((t - (cur.t0 + .2)) / 1.3) * Math.PI) * 130;
  }
  const showZ = started && (!cur || !dead || zalpha > 0.02) && !(cur && dead && t > cur.hits[cur.hits.length - 1] + .7);
  if (showZ) {
    const sk = cur ? spawnK : pop(t, CH[1].t0 + .4, .4); zombie(ZX + kb, GY + 8, { sc: sk, alpha: zalpha, red, roll, sw: 0 });
    if (sk > .9 && !dead) { const hx = ZX - 150; ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(hx - 4, GY - 490, 308, 40); ctx.fillStyle = hp < 1 && hp > 0 ? '#ffaa00' : '#ff5555'; ctx.fillRect(hx, GY - 486, 300 * hp / 20, 32); mcText((hp % 1 ? hp.toFixed(2) : hp) + ' HP', ZX, GY - 520, { k: 3.6, outline: true, color: hp < 1 && hp > 0 ? '#ffaa00' : '#ffffff' }); }
    if (t >= d.zombie && t < d.zombie + 3.2) { const a = win(t, d.zombie, d.zombie + 3.2, .3, .4); ctx.save(); ctx.globalAlpha *= a; mcText('ZOMBIE: 20 HP + 2 ARMOR', 1500, 210, { k: 4.2, outline: true, color: '#ffff55' }); ctx.restore(); }
  }
  if (t >= d.guess[0] && t < d.guess[1] + .3) lfCountdown(t, d.guess[0], d.guess[1], 1400, 330, { label: 'HOW MANY HITS?' });
  if (t >= d.cruel.t0 + 1.0 && t < d.kill) { const k = pop(t, d.cruel.hits[4], .3); ctx.save(); ctx.translate(1500, 330); ctx.scale(k, k); mcText('0.32 HP LEFT!', 0, 0, { k: 8, color: '#ffaa00', outline: true }); ctx.restore(); }
  if (t >= d.cool[0] && t < d.tip.t0 - .1) {                                              // attack cooldown demo
    const a = win(t, d.cool[0], d.tip.t0 - .1, .3, .3); ctx.save(); ctx.globalAlpha *= a; const bar = (y, lab, f, col) => { mcText(lab, 1130, y, { k: 3.8, align: 'left', outline: true }); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(1400, y - 22, 440, 44); ctx.fillStyle = col; ctx.fillRect(1404, y - 18, 432 * f, 36); };
    bar(210, 'WAIT', (t * .6) % 1, '#55ff55'); if (t >= d.cool[1]) bar(290, 'SPAM', .28 + .1 * Math.sin(t * 20), '#ff5555'); ctx.restore();
  }
  tipBanner(t, d.tip, 'PRO TIP: CRITICAL HIT', ['HIT WHILE FALLING', '+50% DAMAGE', 'DIAMOND SWORD: 2 HITS'], ['dsword']);
  if (cur && cur.crit && t >= d.tip.crit && t < d.tip.hits[1] + .5) for (const h of d.tip.hits) if (t >= h && t < h + .5) sparkles(ZX - 90, GY - 250, t, 7, 8, 120, '#ffe066');
  const holdN = (!arm && cur && !dead) ? 80 : arm; stick(t, { arm: started ? (arm ?? (cur && !dead ? 80 : undefined)) : undefined, y: GY - jump, item: started ? (it => holdTool(it, sword, arm ?? 80)) : null, face: red ? { eyes: 'flat', mouth: 'big', look: 4 } : { eyes: 'dot', mouth: 'smile', look: 3 } });
  say(t, 'c2e', ['Point three two!', 'That zombie is rude.']);
}
// ---------------------------------------------------------------------------------------------------------------------- chapter 3: furnace fuel
function ch3(t) {
  const d = E.c3, NAME = ['WOODEN PLANK', 'COAL', 'BLAZE ROD', 'DRIED KELP', 'LAVA BUCKET'], PIC = ['planks', 'coal', 'blaze', 'kelp', 'lavab'], IT = [1.5, 8, 12, 20, 100];
  lfBoard(t, { x: 70, y: 140, w: 960, title: 'ITEMS PER FUEL', max: 100, rowH: 110, labelK: 4, rows: d.rows.map((r, i) => ({ label: NAME[i], icon: PIC[i], value: IT[i], t0: r.t0, t1: r.t1, text: String(IT[i]), color: i === 4 ? '#ff7a1a' : '#ffaa00' })) });
  const FX = 1650, FS = 240; let ri = -1; for (let i = 0; i < 5; i++) if (t >= d.rows[i].t0) ri = i;
  const lit = t >= d.smelt[1][0] || ri >= 0; ctx.imageSmoothingEnabled = false; ctx.drawImage(tex(lit ? 'furnaceon' : 'furnace', FS), FX - FS / 2, GY - FS, FS, FS);
  if (lit) for (let k = 0; k < 5; k++) { const ph = (t * 1.3 + k * .23) % 1; ctx.fillStyle = `rgba(255,${150 + k * 20},40,${(1 - ph) * .8})`; ctx.fillRect(FX - 60 + k * 30 + Math.sin(t * 6 + k) * 6, GY - FS - 20 - ph * 110, 18, 24); }
  if (t >= d.smelt[1][0] && t < d.rows[0].t0 + .2) { ctx.save(); ctx.globalAlpha *= show(t, d.smelt[1][0]); mcText('1 ITEM = 10 SECONDS', 1480, 260, { k: 5, outline: true, color: '#ffff55' }); ctx.restore(); }
  let arm = 70;
  d.rows.forEach((r, i) => {
    const k = prog(t, r.t0, r.t0 + .55); if (k > 0 && k < 1) { const x = lerp(SX + 130, FX, k), y = lerp(GY - 300, GY - 120, k) - Math.sin(k * Math.PI) * 170; ico(PIC[i], x, y, 80, { rot: k * 6 }); }
    if (t >= r.t0 - .2 && t < r.t0 + .3) arm = lerp(150, 60, ease.out(prog(t, r.t0 - .2, r.t0 + .3)));
    if (t >= r.t0 + .5 && (i === ri) && t < (d.rows[i + 1] ? d.rows[i + 1].t0 : d.last_end)) {                         // smelted items rise out of the furnace
      const p = ease.out(prog(t, r.t0 + .5, r.t1 + .4)), cnt = IT[i] * p; const n = Math.min(10, Math.floor(IT[i] >= 10 ? 10 * p : IT[i] * p));
      for (let j = 0; j < n; j++) ico('ingot', FX - 130 + j * 30, GY - FS - 120 - (j % 2) * 26, 56, { a: 1 });
      mcText('SMELTED: ' + (IT[i] % 1 ? cnt.toFixed(1) : Math.round(cnt)), FX - 20, GY - FS - 215, { k: 4.4, outline: true });
      if (IT[i] >= 20) mcText('x' + IT[i], FX + 60, GY - FS - 290, { k: 8 + (IT[i] >= 100 ? 2 : 0), color: '#ffff55', outline: true });
    }
  });
  if (t >= d.f[0] && t < d.f[1]) { ico('planks', 1250, 330, 130); ctx.save(); ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(1190, 270); ctx.lineTo(1310, 390); ctx.moveTo(1310, 270); ctx.lineTo(1190, 390); ctx.stroke(); ctx.restore(); mcText('NO PLANKS!', 1520, 330, { k: 7, color: '#ff5555', outline: true }); }
  if (t >= d.f[1] && t < d.f[2]) { ico('kelp', 1250, 330, 130); mcText('CHEAP & GOOD', 1560, 330, { k: 6, color: '#55ff55', outline: true }); }
  if (t >= d.f[2] && t < d.tip.t0 - .1) { const k = pop(t, d.f[2], .4); ico('lavab', 1250, 360, 150, { k }); ctx.save(); ctx.translate(1250, 250); ctx.scale(k, k); ctx.fillStyle = '#ffd84a'; ctx.strokeStyle = '#000'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-60, 40); ctx.lineTo(-60, -20); ctx.lineTo(-30, 10); ctx.lineTo(0, -40); ctx.lineTo(30, 10); ctx.lineTo(60, -20); ctx.lineTo(60, 40); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); mcText('LAVA = KING', 1560, 360, { k: 7, color: '#ffd84a', outline: true }); }
  tipBanner(t, d.tip, 'SMART TRICK: CHARCOAL', ['SMELT LOGS INTO CHARCOAL', 'CHARCOAL = COAL: 8 ITEMS', 'TREES GROW BACK'], ['charcoal', 'log']);
  stick(t, { arm: t < d.rows[4].end + 1 ? arm : undefined, pose: { lean: 3, armF: [arm - 30, 30], armB: [-14, 14], legF: [10, 4], legB: [-10, 4] }, face: { eyes: 'dot', mouth: 'big', look: 4 } });
  say(t, 'c3e', ['Free fire!', 'I love free fire!']);
}
