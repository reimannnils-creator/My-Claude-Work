// Finale „finale“ (nach Level c8l6, vor dem Ergebnis): Morvaine besiegt im Thronsaal – die sieben Splitter heilen das Herz –
// das Licht kehrt nach Aldenmark zurück – Fest in Lichtwacht mit Feuerwerk – Epilog – Abspann.
// Test: window.__game.CUTSCENE.play('finale', { force: true, ff: 40 })

const CUT_SHARD_COLS = [[0.55, 1, 0.4], [0.72, 0.5, 1], [1, 0.62, 0.25], [0.6, 0.9, 1], [0.7, 0.95, 0.3], [0.4, 0.72, 1], [1, 0.5, 0.92]];

function cutCreditsHTML() {
  const row = (r, p) => `<div class="cr-row"><span class="r">${r}</span><span class="p">${p}</span></div>`;
  const sec = (t, rows) => `<div class="cr-sec"><h3>${t}</h3>${rows.join('')}</div>`;
  const bosses = Object.values(typeof BOSS_DEFS !== 'undefined' ? BOSS_DEFS : {}).map((b) => row(b.title || '', b.name));
  return `<div class="cr-logo"></div><div class="cr-sub">DIE SPLITTER VON ALDENMARK</div><div class="cr-note">Ein Spiel in einer einzigen HTML-Datei</div>`
    + sec('Idee &amp; Regie', [row('Spielentwurf und Geschichte', 'Claude'), row('Regie der Zwischensequenzen', 'Claude')])
    + sec('Technik', [row('Eigene WebGL2-Engine', 'Claude'), row('Licht, Schatten, Nachleuchten', 'Claude'), row('Klötzchenwelt und Modell-Baukasten', 'Claude'), row('Spielstände als Textdatei', 'Claude')])
    + sec('Welten &amp; Figuren', [row('Acht Länder von Aldenmark', 'Claude und das Welten-Team'), row('Helden, Gegner und Bosse', 'Claude und das Modell-Team'), row('Lichtwacht', 'Claude und die Zimmerleute')])
    + sec('Musik &amp; Klang', [row('Alle Lieder, live im Browser erzeugt', 'Claude'), row('Klirren, Donnern, Jubeln', 'Claude')])
    + sec('Es spielten', [row('Älteste Ida', 'Hüterin von Lichtwacht'), row('Hilde', 'Schmiedin'), row('Oswin', 'Runenschmied'), row('Mara', 'Händlerin'), row('Wenna', 'Kartografin'), row('Das Dorfvolk', 'Lichtwacht'), row(cutFmt('{name}'), cutFmt('{Hüter} des Leuchtfeuers'))])
    + (bosses.length ? sec('Und als Widersacher', bosses) : '')
    + `<div class="cr-quote">„Ein Licht, das man teilt, wird niemals kleiner.“<br><small>– Älteste Ida</small></div>`
    + sec('Ganz ohne', [`<div class="cr-one">Bibliotheken · Bilddateien · Tondateien · Internet</div>`, `<div class="cr-one">Nur Code – und eine Menge Herz.</div>`])
    + sec('Besonderer Dank', [`<div class="cr-one">Allen Bewohnern von Lichtwacht</div>`, `<div class="cr-one">Dem Huhn, das nie wiedergefunden wurde</div>`, `<div class="cr-one">Und dir – fürs Spielen.</div>`])
    + `<div class="cr-end"><span class="cr-gem"></span>Ende<small>Danke fürs Spielen!</small></div>`;
}

CUTSCENE.reg('finale', async (C, params) => {
  C.letterbox(true);
  await C.black(1, 0.9);
  C.music('cutscene'); C.intensity(0.2);

  // ===== Thronsaal: Morvaine ist besiegt =====
  const S = await C.stage((st) => cutBuildThrone(st), { W: CUT_TH.W, H: CUT_TH.H, D: CUT_TH.D, biome: 'aschenzitadelle', env: cutEnv('thron'), seed: 31, name: 'Splitterthron' });
  let heartFlew = false;
  if (S && S.th) {
    const T = S.th, cx = T.cx, F = T.F, hy = T.heartY, hz = 10.6;
    const crys = [[cx - 6, 19.5, 1.25], [cx + 6.6, 20.2, 1.05], [cx - 9.3, 27, 1.35], [cx + 9.6, 31, 1.15], [cx - 3.8, 45, 0.95], [cx + 4.2, 49, 1.2], [cx - 8.8, 36, 1.0], [cx + 9.2, 41, 1.3]]
      .map(([x, z, s], i) => C.prop('cut_vkristall', { x, z, ry: i * 1.7, scale: s, light: i < 4 ? [1.3, 0.3, 1.0, 5, 1] : null }));
    const heart = C.prop('cut_prisma', { x: cx, y: hy, z: hz, scale: 0.85, spin: 0.7, bob: 0.12, tint: [1, 0.35, 0.8], em: 0.7, light: [1.8, 0.35, 1.4, 10, 0.6] });
    const thorns = C.prop('cut_herzdornen', { x: cx, y: hy - 0.25, z: hz, scale: 1.15, spin: -0.35, bob: 0.12 });
    const mz = T.morv[2], hz0 = T.hero[2];
    const morv = C.actor(cutMorvaineDef, { x: cx, z: mz, yaw: 0, aura: [0.8, 0.25, 0.6], auraRate: 0.2, light: [1.0, 0.25, 0.8, 6], pose: { kneel: 1, slump: 0.7 } });
    const hero = C.hero({ x: cx + 0.3, z: hz0, yaw: Math.PI });
    hero.lookAt(morv); morv.lookAt(hero);
    // 1) Weite Einstellung
    C.cam([cx + 10, F + 6.5, 52], [cx, F + 2.4, 22], 50);
    C.handheld(0.05);
    C.go(C.black(0, 2.2));
    await C.move([cx + 7, F + 4.2, 44], [cx, F + 2.2, 22], 5.2, { fov: 46, ease: 'sine' });
    // 2) Gespräch
    const ovr = (from, to, side, dist = 2.2, up = 1.7, lookUp = 1.4) => { const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; return [[from.x - ux * dist + uz * side, from.y + up, from.z - uz * dist - ux * side], [to.x, to.y + lookUp, to.z]]; };
    let v = ovr(hero, morv, 0.8, 2.0, 1.9, 1.9);
    C.cam(v[0], v[1], 42);
    morv.pose({ kneel: 1, slump: 0.3, lookUp: 0.4, talk: 0.25 });
    await C.say('Morvaine', 'Unmöglich … Ich hielt das Licht von acht Ländern in meinen Händen.', 3.8);
    v = ovr(morv, hero, -0.9, 2.6, 1.4, 1.5);
    C.cam(v[0], v[1], 40); hero.pose({ talk: 0.4 });
    await C.say('{name}', 'Du hast es nicht gehalten, Morvaine. Du hast es eingesperrt.', 3.4);
    hero.pose(null);
    v = ovr(hero, morv, -0.7, 1.6, 1.7, 1.9);
    C.cam(v[0], v[1], 36); C.go(C.move([v[0][0] + 0.2, v[0][1] - 0.1, v[0][2] - 0.3], v[1], 8, { fov: 33 }));
    morv.pose({ kneel: 1, slump: 0.55, headDown: 0.3, talk: 0.2 });
    await C.say('Morvaine', 'Weißt du, wie kalt es in der Asche ist, {Held}? Ich wollte nur … nie wieder frieren.', 4.4);
    v = ovr(morv, hero, 0.9, 2.6, 1.4, 1.5);
    C.cam(v[0], v[1], 40); hero.pose({ talk: 0.5 });
    await C.say('{name}', 'Dann setz dich ans Feuer, wie alle anderen. Aber das Herz geht nach Hause.', 3.8);
    hero.pose(null);
    v = ovr(hero, morv, 0.6, 1.8, 1.8, 1.8);
    C.cam(v[0], v[1], 38);
    morv.pose({ kneel: 1, lookUp: 0.5 });
    await C.say('Morvaine', 'Vielleicht … in einem anderen Licht.', 3.2);
    // Sie zerfällt zu Asche
    C.sfx('wind', 0.6, 4); C.sfx('dark', 0.4);
    const ashT = { on: 1 };
    S.emit((st, dt) => { if (ashT.on > 0 && morv.alpha > 0.02) for (let i = 0; i < 3; i++) FX.add({ x: morv.x + rnd.range(-0.7, 0.7), y: morv.y + rnd.range(0.2, 3.2), z: morv.z + rnd.range(-0.5, 0.5), vx: rnd.range(-0.3, 0.6), vy: rnd.range(0.8, 2), vz: rnd.range(-0.3, 0.3), life: 2.4, size: 0.16, size2: 0.03, col: rnd() < 0.3 ? [1, 0.45, 0.85] : [0.5, 0.45, 0.5], add: rnd() < 0.3, a: 0.8, drag: 0.6, shape: 0, spin: 3 }); });
    C.go(C.move([cx + 3.2, F + 2.2, mz + 4.6], [cx, F + 1.8, mz], 4, { fov: 44, ease: 'sine' }));
    await morv.fadeTo(0, 3.2);
    ashT.on = 0; morv.aura = null; morv.light = null;
    const flower = C.prop('cut_blumen', { x: cx, z: mz, scale: 0.001, tint: [1.3, 1.1, 1.4], em: 0.6, light: [1.2, 0.9, 1.4, 3, 0.3] });
    C.go(flower.scaleTo(1.6, 2.2, 'outBack'));
    C.sfx('sparkle', 0.4);
    await C.wait(1.4);
    // 3) Die sieben Splitter
    C.caption('Sieben Splitter hatte {name} durch ganz Aldenmark getragen. Der achte war das Herz.', 5.5);
    hero.lookAt(heart);
    C.cam([cx + 4.5, F + 2.2, mz + 3.5], [cx, F + 2.5, 15], 48);
    C.go(C.move([cx + 3.5, F + 1.6, 23.5], [cx, hy - 1.5, hz + 2], 4.2, { fov: 44, ease: 'sine' }));
    await hero.walkTo(cx, 19.2, 2.4);
    hero.faceNow(cx, hz); hero.pose({ reach: 1, lookUp: 0.5 });
    const shards = CUT_SHARD_COLS.map((c, i) => {
      const s = C.prop('cut_splitter', { x: hero.x, y: hero.y + 1.4, z: hero.z, scale: 0.001, tint: c, em: 0.9, light: i % 2 ? null : [c[0] * 1.2, c[1] * 1.2, c[2] * 1.2, 4, 0.2] });
      s.orb = { a: i / 7 * TAU, r: 1.2, h: 1.5 + (i % 2) * 0.35, on: true };
      s.onUpdate = (p, dt) => { if (!p.orb.on) return; p.orb.a += dt * 1.6; p.x = hero.x + Math.cos(p.orb.a) * p.orb.r; p.z = hero.z + Math.sin(p.orb.a) * p.orb.r; p.y = hero.y + p.orb.h + Math.sin(p.orb.a * 2) * 0.15; };
      C.go(s.scaleTo(1.4, 0.8, 'outBack'));
      return s;
    });
    C.sfx('chime', 0.6);
    C.cam([cx + 3.6, F + 3.4, 23], [cx, F + 2.6, 17], 46);
    C.go(C.orbit([cx, F, 19.2], [4.4, 5.6], [2.2, 3.0], 0.9, -0.7, 8, { lookY: 2.4, fov: [46, 50], ease: 'sine' }));
    await C.wait(1.6);
    for (let i = 0; i < shards.length; i++) {
      const s = shards[i]; s.orb.on = false; s.trail = { col: CUT_SHARD_COLS[i], size: 0.3, life: 0.6, rate: 1 };
      s.glideTo(heart.x, heart.y + 0.6, heart.z, 0.9, 'in', 1.5).then(() => {
        s.hidden = true; s.trail = null; s.light = null; if (C.skipped || C.ended) return;
        const k = (i + 1) / shards.length, c = CUT_SHARD_COLS[i];
        heart.tint[1] = lerp(0.35, 1, k); heart.tint[2] = lerp(0.8, 1, k); heart.flash = 0.8;
        FX.burst(heart.x, heart.y + 0.6, heart.z, 14, { speed: 3, life: 0.8, size: 0.25, col: c, grav: 0, drag: 2 });
        C.sfx('sparkle', 0.5);
      });
      await C.wait(0.55);
    }
    await C.wait(1.0);
    // 4) Heilung
    C.musicFade('cut_heil', 2);
    C.cam([cx + 2.2, F + 0.9, 23.5], [cx, hy + 0.2, hz], 50);
    C.go(C.move([cx + 1.4, F + 0.6, 24.5], [cx, hy + 0.6, hz], 6, { fov: 56, ease: 'sine' }));
    C.sfx('riser', 0.8, 2); C.kick(0.1, 0.6);
    C.go(thorns.fadeTo(0, 1.6)); C.go(thorns.scaleTo(1.6, 1.6, 'in'));
    C.go(C.tween(2, (k) => { heart.em = lerp(0.7, 2.2, k); heart.spin = 0.7 + k * 5; if (heart.light) { heart.light[0] = lerp(1.8, 3, k); heart.light[1] = lerp(0.35, 2.8, k); heart.light[2] = lerp(1.4, 2.6, k); heart.light[3] = lerp(10, 26, k); } }, 'in'));
    await C.wait(2.0);
    C.flash('#ffffff', 1, 2.2); C.sfx('heal', 1); C.sfx('boom', 0.6); C.sfx('chime', 0.8); C.shake(0.4); C.kick(0.4, 0.8);
    C.slowmo(0.3); C.go(C.slowmo(1, 2.5));
    heart.spin = 1; C.go(heart.scaleTo(1.25, 1.8, 'outBack'));
    for (let r = 0; r < 4; r++) C.at(r * 0.35, () => cutLightWave(heart.x, F + 2, heart.z + 4, 3 + r * 4, [1, 0.95, 0.85]));
    FX.burst(heart.x, heart.y + 0.6, heart.z, 70, { speed: 9, life: 1.8, size: 0.3, col: [1, 1, 0.9], col2: [0.7, 0.9, 1], grav: 0, drag: 1.4, up: 0.2, upVar: 1 });
    crys.forEach((p, i) => C.at(0.3 + i * 0.22, () => { C.go(p.scaleTo(0.001, 0.6, 'in')); p.light = null; FX.debris(p.x, p.y + 0.6, p.z, 10, [[0.3, 0.1, 0.35], [1, 0.4, 0.8]], { speed: 4, s: 0.14, em: 0.8 }); FX.burst(p.x, p.y + 1, p.z, 12, { speed: 3, life: 0.8, size: 0.3, col: [1, 0.9, 1], grav: -1 }); }));
    C.go(C.env(cutEnv('thronHell'), 4)); C.go(C.post({ bloom: 1.25 }, 2));
    S.ash = 0.15;
    hero.pose({ shield: 0.7 });
    C.at(1.6, () => hero.pose({ lookUp: 0.6, armsOut: 0.6 }));
    await C.wait(2.8);
    C.cam([cx - 5.5, F + 1.2, 25], [cx, hy - 0.5, hz + 3], 46);
    await C.move([cx - 6.5, F + 2.5, 27.5], [cx, hy, hz + 1], 3.6, { fov: 50, ease: 'sine' });
    // Das Herz steigt durch das offene Dach in den Himmel
    heart.light[3] = 16; heart.trail = { col: [1, 0.95, 0.8], col2: [0.7, 0.85, 1], size: 0.5, life: 0.9, rate: 1 };
    C.sfx('whoosh', 0.8);
    C.go(heart.glideTo(cx, hy + 26, hz + 6, 2.6, 'in'));
    C.go(C.move([cx - 4, F + 1.5, 30], [cx, hy + 14, hz + 4], 2.6, { fov: 56, ease: 'inOut' }));
    await C.wait(2.2);
    heartFlew = true;
    C.flash('#ffffff', 1, 1.2);
    await C.black(1, 0.5);
    C.unstage();
  }

  // ===== Aldenmark: Das Licht kehrt zurück =====
  const A2 = await C.stage((st) => cutBuildAldenmark(st, { motes: 'pollen' }), { W: CUT_AL.W, H: CUT_AL.H, D: CUT_AL.D, biome: 'auen', env: cutEnv('verderbt'), tint: [1.04, 0.92, 1.06], seed: 11, name: 'Aldenmark' });
  if (A2 && A2.al) {
    const A = A2.al, cx = A.cx, cz = A.cz, P = A.ty, py = A.prismY;
    if (A.towerLight) { A.towerLight[4] = 0.4; A.towerLight[5] = 0.15; A.towerLight[6] = 0.5; }
    A2.smoke = 0; A2.motes = null;
    const spots = [[14, 22], [22, 62], [30, 84], [70, 20], [86, 46], [80, 66], [62, 88], [12, 44], [40, 28], [88, 82], [8, 76], [58, 30], [30, 52], [68, 52], [52, 72]];
    const corr = spots.map(([x, z], i) => { const p = cutCorruption(C, x, z, 1.1 + (i % 3) * 0.25); p.sc = p.target; p.ry = i * 1.3; return p; });
    const trees = [[34, 40], [62, 36], [40, 64], [60, 62]].map(([x, z], i) => C.prop('cut_baum_tot', { x, z, ry: i * 1.6, scale: 1.1 }));
    const prism = C.prop('cut_prisma', { x: cx + 60, y: py + 30, z: cz - 20, scale: 1, spin: 2, em: 1.2, light: [2.6, 2.4, 2.0, 16, 0.8], trail: { col: [1, 0.95, 0.8], col2: [0.7, 0.85, 1], size: 0.6, life: 1, rate: 1 } });
    C.cam([cx - 26, 36, cz + 34], [cx + 4, 16, cz - 2], 52);
    C.handheld(0.04);
    C.go(C.black(0, 1.2));
    C.go(C.move([cx - 20, 30, cz + 28], [cx, py, cz], 3.4, { fov: 46, ease: 'sine' }));
    await prism.glideTo(cx, py, cz, 3.2, 'inOut', 4);
    prism.trail = null; prism.spin = 0.45; prism.em = 0.1; prism.bob = 0.06;
    prism.light = [1.3, 1.2, 1.0, 10, 0.8];
    if (A.towerLight) { A.towerLight[4] = 1.5; A.towerLight[5] = 1.2; A.towerLight[6] = 0.8; }
    C.flash('#fff6d8', 0.9, 1.8); C.sfx('heal', 0.8); C.sfx('gong', 0.6); C.kick(0.2, 1);
    FX.burst(cx, py + 0.7, cz, 50, { speed: 7, life: 1.6, size: 0.3, col: [1, 0.95, 0.8], grav: 0, drag: 1 });
    C.go(C.env(cutEnv('morgen'), 6)); C.go(C.tintEnv([1, 1, 1], 5));
    C.caption('Das Licht kehrte zurück. Welle um Welle zog es über Aldenmark – und die Verderbnis wich.', 7);
    for (let r = 0; r < 6; r++) C.at(r * 0.8, () => cutLightWave(cx, P, cz, 5 + r * 7, [1, 0.95, 0.75]));
    corr.forEach((p) => { const d = Math.hypot(p.x - cx, p.z - cz); C.at(0.4 + d * 0.085, () => { C.go(p.scaleTo(0.001, 0.8, 'in')); p.light = null; FX.burst(p.x, p.y + 1, p.z, 16, { speed: 3, life: 1.2, size: 0.35, col: [1, 0.95, 0.75], grav: -1.2, drag: 1.5 }); }); });
    trees.forEach((p) => { const d = Math.hypot(p.x - cx, p.z - cz); C.at(0.4 + d * 0.085, () => { C.go(p.fadeTo(0, 1)); FXK.sparkle(p.x, p.y + 2, p.z, [1, 0.9, 0.6], 14); }); });
    C.at(2.5, () => { A2.smoke = 1; A2.motes = 'pollen'; });
    await C.orbit([cx, P, cz], [24, 30], [16, 20], -0.25, 0.55, 8, { lookY: 6, fov: [48, 54], ease: 'sine' });
    // ===== Fest in Lichtwacht =====
    await C.black(1, 0.9);
    for (const p of corr) p.hidden = true;
    for (const p of trees) p.hidden = true;
    C.env(cutEnv('fest'), 0.01); C.tintEnv([1, 1, 1], 0.01);
    A2.motes = 'gluehen'; A2.smoke = 0.6;
    const [sx, , sz] = A.square;
    const G0 = (x, z) => C.ground(x, z);
    C.prop('cut_feuerstelle', { x: sx, z: sz + 0.5 }); A2.fire(sx, P + 0.35, sz + 0.5, { size: 1.6 }); A2.light(sx, P + 1.6, sz + 0.5, 12, 2.6, 1.3, 0.5);
    C.prop('cut_tisch', { x: sx - 0.4, z: sz - 3.9, ry: 0.04 }); C.prop('cut_tisch', { x: sx + 0.3, z: sz + 5.0, ry: -0.05 });
    C.prop('cut_wimpel', { x: sx, z: sz - 5.6, ry: 0 }); C.prop('cut_wimpel', { x: sx - 5.9, z: sz + 0.3, ry: Math.PI / 2 }); C.prop('cut_wimpel', { x: sx + 5.9, z: sz + 0.3, ry: Math.PI / 2 });
    C.prop('cut_lampions', { x: sx, z: sz + 7.0, ry: 0 });
    for (const [x, z, id] of [[sx - 3, sz - 5.2, 'cut_fass'], [sx + 3.2, sz - 5.0, 'cut_kiste'], [sx - 4.6, sz + 5.4, 'cut_fass'], [sx + 4.4, sz + 5.6, 'cut_fass']]) C.prop(id, { x, z, ry: x });
    const fw = cutFireworks(A2);
    const launch = (n = 1) => { for (let i = 0; i < n; i++) { const a = rnd.range(-1.2, 1.2) - Math.PI / 2, r = rnd.range(14, 24); fw.launch(sx + Math.cos(a) * r, P + 2, sz + Math.sin(a) * r, null, rnd.range(14, 22)); } };
    // Dorfvolk um das Feuer
    const folk = [];
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * 0.15 + i / 8 * Math.PI * 1.7 + 0.12, r = 3.3 + (i % 2) * 0.9;
      const v = C.actor(() => cutNpcDef('dorf', CUT_VILLAGERS[i]), { x: sx + Math.cos(a) * r, z: sz + 0.5 + Math.sin(a) * r, pose: i % 3 === 0 ? { cheer: true } : { talk: 0.3 } });
      v.faceNow(sx, sz + 0.5); folk.push(v);
    }
    const npc = (key, look, a, r, o = {}) => { const v = C.actor(() => cutNpcDef(key, look), Object.assign({ x: sx + Math.cos(a) * r, z: sz + 0.5 + Math.sin(a) * r }, o)); v.faceNow(sx, sz + 0.5); return v; };
    const ida = npc('quests', CUT_LOOKS.ida, -Math.PI / 2, 2.4, { weapon: 'stab', weaponCol: { wood: '#7a5634', glow: '#ffd27a' } });
    const hilde = npc('smith', CUT_LOOKS.hilde, -Math.PI / 2 - 0.75, 2.6, { weapon: 'hammer' });
    const oswin = npc('enchanter', CUT_LOOKS.oswin, -Math.PI / 2 + 0.75, 2.6);
    const mara = npc('merchant', CUT_LOOKS.mara, -Math.PI / 2 - 1.35, 2.9);
    const wenna = npc('map', CUT_LOOKS.wenna, -Math.PI / 2 + 1.35, 2.9);
    const hero = C.hero({ x: sx + 0.2, z: sz + 3.4 });
    hero.faceNow(sx, sz - 2);
    for (const v of [ida, hilde, oswin, mara, wenna, ...folk]) v.lookAt(hero);
    hero.lookAt(ida);
    C.musicFade('cut_fest', 1.6);
    // Einstellung: Kranfahrt über das Fest
    C.cam([sx + 10, P + 9, sz + 16], [sx, P + 1.5, sz], 50);
    C.go(C.black(0, 1.4));
    C.go(C.move([sx + 6, P + 4.2, sz + 10], [sx, P + 1.6, sz + 0.5], 5, { fov: 46, ease: 'sine' }));
    C.at(0.8, () => launch(2)); C.at(2.4, () => launch(1)); C.at(3.6, () => launch(2));
    await C.wait(4.6);
    // Reden am Feuer
    const shot = (a, dist = 2.6, up = 1.6, side = 0.5) => { const dx = a.x - sx, dz = a.z - (sz + 0.5), l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; C.cam(C.safe([a.x - ux * dist + uz * side, a.y + up, a.z - uz * dist - ux * side]), [a.x, a.y + 1.5, a.z], 40); };
    const line = async (a, who, text, dur, pose) => { shot(a); a.pose(pose || { talk: 0.6 }); await C.say(who, text, dur); a.pose(null); };
    shot(ida, 3.2, 1.8, 0.8);
    ida.pose({ raise: 1 });
    await C.say('Älteste Ida', 'Lichtwacht! Heute feiern wir {name} – {den} {Hüter} des Leuchtfeuers!', 3.6);
    ida.pose(null);
    for (const v of [...folk, hilde, oswin, mara, wenna]) v.pose({ cheer: true });
    C.sfx('cheer', 1); launch(3);
    C.cam([sx - 6, P + 2.4, sz + 7], [sx, P + 1.6, sz + 0.5], 52);
    C.go(C.move([sx - 5, P + 2.2, sz + 6.2], [sx, P + 1.8, sz + 0.5], 3, { fov: 48 }));
    await C.wait(2.6);
    for (const v of [hilde, oswin, mara, wenna]) v.pose(null);
    folk.forEach((v, i) => v.pose(i % 3 === 0 ? { cheer: true } : { talk: 0.3 }));
    await line(hilde, 'Hilde', 'Ich schmiede dir eine Rüstung aus Splitterglas. Na gut – einen Helm. Einen kleinen.', 3.8);
    await line(oswin, 'Oswin', 'Ich habe alles aufgeschrieben. Drei Bände! Mit Fußnoten!', 3.2);
    await line(mara, 'Mara', 'Und ich verkaufe sie. Signiert, versteht sich.', 2.8);
    await line(wenna, 'Wenna', 'Auf meiner Karte gibt es keine dunklen Flecken mehr – nur weiße. Und die warten auf dich.', 3.8);
    const dx = hero.x - sx, dz = hero.z - (sz + 0.5);
    C.cam(C.safe([hero.x - dx * 0.9 + 0.6, hero.y + 1.7, hero.z - dz * 0.9]), [hero.x, hero.y + 1.5, hero.z], 40);
    hero.pose({ talk: 0.5 });
    await C.say('{name}', 'Ohne euch hätte ich das nie geschafft.', 2.8);
    hero.pose({ raise: 1 }); C.sfx('cheer', 1);
    await C.say('{name}', 'Auf Lichtwacht!', 1.8, { pause: 0 });
    for (const v of [...folk, ida, hilde, oswin, mara, wenna, hero]) v.pose({ cheer: true });
    launch(4); C.at(0.7, () => launch(3)); C.at(1.6, () => launch(4)); C.at(2.6, () => launch(3)); C.at(3.8, () => launch(4));
    C.cam([sx + 1, P + 1.4, sz + 9], [sx, P + 2.5, sz], 50);
    C.go(C.move([sx + 4, P + 13, sz + 22], [cx, py - 1, cz], 7.5, { fov: 56, ease: 'sine' }));
    await C.wait(6.4);
    // ===== Epilog =====
    C.go(C.black(0.78, 2));
    C.go(C.move([sx + 5, P + 15, sz + 25], [cx, py + 2, cz], 30, { fov: 56, ease: 'linear' }));
    C.at(2.6, () => launch(2)); C.at(9, () => launch(2)); C.at(15, () => launch(2));
    await C.wait(1.4);
    await C.epilog('Der Prismastein leuchtet wieder über Lichtwacht – heller als je zuvor.', 4.6);
    await C.epilog('Die Splitterrisse aber schlossen sich nie ganz. Wer mutig ist, wagt sich noch heute hinein.', 5.2);
    await C.epilog('Und tief im Osten, wo die Asche langsam erkaltet, blüht seit jener Nacht eine einzelne, leuchtende Blume.', 5.6);
  } else if (!heartFlew) await C.black(1, 0.4);
  // ===== Abspann =====
  await C.black(1, 1.2);
  C.unstage();
  C.handheld(0);
  C.music('cut_abspann');
  await C.credits(cutCreditsHTML(), 44, { build: (el) => { const box = el.querySelector('.cr-logo'); if (box && typeof drawPixelLogo === 'function') { try { box.appendChild(drawPixelLogo('HTML DUNGEONS', 6)); } catch (e) { box.textContent = 'HTML DUNGEONS'; } } } });
  await C.wait(3.2);
  await C.fade(1, 1.4);
  CUTUI.credits(null);
}, { restoreSong: true });
