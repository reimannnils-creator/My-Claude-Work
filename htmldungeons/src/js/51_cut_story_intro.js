// Prolog „intro“ (erster Besuch im Lager): Aldenmark – das Leuchtfeuer von Lichtwacht – Morvaine zerschlägt den Prismastein –
// die Splitter regnen über das Land, die Verderbnis erwacht – Titel – der Held kommt in Lichtwacht zu sich, Älteste Ida gibt den Auftrag.
// Test: window.__game.CUTSCENE.play('intro', { force: true, ff: 30 })  (ff = Sekunden im Schnellvorlauf)

CUTSCENE.reg('intro', async (C, params) => {
  const hub = G.run, pl = G.player;
  if (!hub) return;
  C.letterbox(true); C.hidePlayer(true);
  await C.black(1, 0.6);
  C.music('cut_prolog'); C.intensity(0.25);
  await C.wait(0.5);
  await C.say(null, 'Aldenmark – ein Land aus sanften Hügeln, tiefen Wäldern und Nächten voller Sterne.', 5.2, { big: true });

  // ===== Bühne: Aldenmark bei Tag =====
  const S = await C.stage((st) => cutBuildAldenmark(st, { motes: 'pollen' }), { W: CUT_AL.W, H: CUT_AL.H, D: CUT_AL.D, biome: 'auen', env: cutEnv('tag'), seed: 11, name: 'Aldenmark' });
  if (S && S.al) {
    const A = S.al, cx = A.cx, cz = A.cz, P = A.ty, py = A.prismY;
    const prism = C.prop('cut_prisma', { x: cx, y: py, z: cz, spin: 0.45, bob: 0.06, em: 0, light: [1.3, 1.2, 1.0, 10, 0.8] });
    // Lichtfunken am Prisma, Strahl der Königin
    S.glow = 1; S.beam = null;
    S.emit((st, dt) => {
      if (st.glow > 0 && !prism.hidden && rnd() < dt * 26 * st.glow) { const a = rnd() * TAU, r = rnd.range(0.4, 1.4); FX.add({ x: cx + Math.cos(a) * r, y: py + rnd.range(0, 1.4), z: cz + Math.sin(a) * r, vy: rnd.range(0.4, 1.2), life: 1.6, size: 0.1, col: prism.tint[1] < 0.8 ? [1, 0.4, 0.85] : [1, 0.95, 0.75], shape: 1, drag: 0.5 }); }
      const b = st.beam;
      if (b) for (let i = 0; i < 6; i++) { const k = rnd(); FX.add({ x: lerp(b[0], b[3], k) + rnd.range(-0.08, 0.08), y: lerp(b[1], b[4], k) + rnd.range(-0.08, 0.08), z: lerp(b[2], b[5], k) + rnd.range(-0.08, 0.08), vx: (b[3] - b[0]) * 0.5, vy: (b[4] - b[1]) * 0.5, vz: (b[5] - b[2]) * 0.5, life: 0.35, size: rnd.range(0.12, 0.3), size2: 0.02, col: [1, 0.35, 0.85], col2: [0.6, 0.1, 0.9], shape: 1, drag: 0 }); }
    });
    // --- Einstellung 1: Flug über das Land zum Leuchtfeuer ---
    C.cam([cx + 34, 31, 95], [cx + 4, 16, cz + 4], 50);
    C.handheld(0.05); C.sfx('wind', 0.45, 8);
    C.go(C.black(0, 2.4));
    C.at(1.2, () => C.caption('Seit hundert Jahren wacht das Leuchtfeuer von Lichtwacht über Aldenmark.', 5.2));
    C.at(7.0, () => C.caption('In seinem Herzen ruht der Prismastein. Er bündelt das Licht aller Länder – und hält die Dunkelheit fern.', 6.5));
    await C.path([[cx + 34, 31, 95], [cx + 22, 27, 80], [cx + 10, 23, 66], [cx + 7, 20.5, cz + 14]], [[cx + 4, 15, cz + 4], [cx + 2, 16, cz + 2], [cx, py - 2, cz], [cx, py - 0.5, cz]], 9.5, { ease: 'sine', fov: [50, 48, 45, 42] });
    // --- Einstellung 2: Nah am Prismastein ---
    C.sfx('chime', 0.6); S.glow = 1.6;
    const a0 = Math.atan2(7, 14);
    await C.orbit([cx, py - 0.2, cz], [7.2, 6.0], [-0.6, -0.2], a0, a0 + 1.1, 5.6, { lookY: 0.9, fov: [38, 32], ease: 'sine' });
    // --- Einstellung 3: Die Nacht bricht herein ---
    S.glow = 1; S.motes = 'gluehen';
    C.cam(C.safe([cx + 5, P + 1.6, cz + 17]), [cx, py - 1, cz], 50);
    C.go(C.env(cutEnv('nacht'), 4.5));
    C.musicFade('cut_morvaine', 3);
    C.caption('Doch in einer Nacht ohne Sterne kam sie – aus der Asche des Ostens.', 5.5);
    await C.move(C.safe([cx + 3.5, P + 1.2, cz + 15]), [cx, py, cz + 2], 5, { fov: 46, ease: 'sine' });
    C.go(C.env(cutEnv('verderbt'), 3)); C.sfx('dark', 0.8);
    // --- Einstellung 4: Morvaine erscheint ---
    const mz = cz + 10.5, my = py - 3.3;
    const morv = C.actor(cutMorvaineDef, { x: cx, y: my, z: mz, yaw: Math.PI, fly: true, ground: false, alpha: 0, scale: 0.6, aura: [1, 0.3, 0.75], auraRate: 0.8, hover: 0, bob: 0.12, light: [1.6, 0.4, 1.3, 9], weapon: 'stab', weaponCol: { glow: '#ff60d0', wood: '#2a1a3a', em: 0.6 }, pose: { float: 1 } });
    C.flash('#ff60c0', 0.75, 0.9); C.sfx('boom', 0.8); C.kick(0.35, 1.2);
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU * 3, r = 2.4 - i * 0.05; FX.add({ x: cx + Math.cos(a) * r, y: my + i * 0.09, z: mz + Math.sin(a) * r, vx: -Math.sin(a) * 2, vy: 0.6, vz: Math.cos(a) * 2, life: 1.6, size: 0.35, size2: 0.05, col: [0.35, 0.3, 0.38], add: false, a: 0.7, drag: 1 }); }
    FXK.magic(cx, my + 2, mz, [1, 0.35, 0.85], 30);
    C.go(morv.fadeTo(1, 1.4)); C.go(morv.scaleTo(1, 1.6, 'outBack'));
    C.cam(C.safe([cx + 0.6, P + 0.8, cz + 19.5]), [cx, my + 2.4, mz], 50);
    await C.move(C.safe([cx + 0.4, P + 0.6, cz + 18.4]), [cx, my + 2.9, mz - 1], 2.6, { fov: 46, ease: 'outQuint' });
    // Gesicht der Königin (Kamera zwischen Turm und Königin)
    C.cam([cx + 4.2, my + 3.0, mz - 5.6], [cx, my + 2.7, mz], 42);
    morv.lookAt(cx + 4.2, my + 3.0, mz - 5.6); morv.pose({ float: 1, talk: 0.6 });
    C.go(C.move([cx + 3.4, my + 3.1, mz - 4.6], [cx, my + 2.9, mz], 7, { fov: 38, ease: 'sine' }));
    await C.say('Morvaine', 'So viel Licht … verschwendet an Bauern, Schafe und Laternen.', 3.4);
    await C.say('Morvaine', 'Von heute an leuchtet es nur noch für mich.', 2.8);
    // --- Einstellung 5: Der Strahl – der Stein zerbricht ---
    morv.lookAt(cx, py + 0.6, cz); morv.pose({ float: 1, raise: 1 });
    C.cam([cx + 2.8, my + 4.6, mz + 3.4], [cx, py + 0.5, cz], 46);
    C.go(C.move([cx + 2.0, my + 4.4, mz + 2.0], [cx, py + 0.6, cz], 3.4, { fov: 42, ease: 'sine' }));
    C.sfx('riser', 0.9, 3.4); C.sfx('dark', 0.6);
    await C.wait(0.5);
    S.beam = [cx + 0.35 * 2, my + 4.2 * 1.0, mz - 0.4, cx, py + 0.8, cz];
    C.go(C.tween(2.6, (k) => { prism.tint[0] = 1; prism.tint[1] = lerp(1, 0.35, k); prism.tint[2] = lerp(1, 0.85, k); prism.em = k * 1.1; prism.spin = 0.45 + k * 6; if (prism.light) { prism.light[0] = lerp(1.3, 2.4, k); prism.light[1] = lerp(1.2, 0.5, k); prism.light[2] = lerp(1.0, 1.9, k); } }, 'in'));
    C.at(1.3, () => { C.cam([cx - 4.6, py + 0.1, cz + 4.4], [cx, py + 0.7, cz], 44); C.go(C.move([cx - 3.2, py + 0.3, cz + 3.2], [cx, py + 0.7, cz], 1.6, { fov: 36, ease: 'inQuint' })); });
    prism.onUpdate = (p) => { const s = S.beam ? p.em * 0.05 : 0; p.x = cx + rnd.range(-s, s); p.z = cz + rnd.range(-s, s); };
    C.at(1.2, () => C.kick(0.12, 0.5)); C.at(2.0, () => C.kick(0.2, 0.6));
    await C.wait(2.9);
    // Zerspringen
    S.beam = null; prism.hidden = true; prism.light = null; S.glow = 0;
    if (A.towerLight) { A.towerLight[4] = 0.5; A.towerLight[5] = 0.2; A.towerLight[6] = 0.6; }
    C.flash('#ffffff', 1, 1.6); C.sfx('shatter', 1); C.sfx('boom', 1); C.shake(0.6); C.kick(0.6, 1.0);
    FX.burst(cx, py + 0.7, cz, 60, { speed: 9, life: 1.6, size: 0.3, col: [1, 0.6, 0.95], col2: [0.6, 0.9, 1], grav: 1, drag: 1.2, up: 0.2, upVar: 1 });
    FX.debris(cx, py + 0.4, cz, 18, [[1, 0.8, 1], [0.8, 0.95, 1]], { speed: 6, s: 0.12, em: 1.5, life: 2 });
    C.slowmo(0.18); C.go(C.slowmo(1, 2.4));
    // Splitter fliegen über das Land
    const targets = [[14, 22], [22, 62], [30, 84], [70, 20], [86, 46], [80, 66], [62, 88], [12, 44], [40, 28], [88, 82], [8, 76], [58, 30]];
    const shards = [];
    targets.forEach(([tx, tz], i) => {
      const s = C.prop('cut_splitter', { x: cx, y: py + 0.7, z: cz, scale: 1.6, spin: 6 + i, tint: [1, 0.6 + (i % 3) * 0.15, 1], em: 0.8, trail: { col: [1, 0.5, 0.9], col2: [0.6, 0.8, 1], size: 0.4, life: 0.7, rate: 1 } });
      const ty = C.ground(tx, tz), dur = 2.2 + (i % 4) * 0.45;
      shards.push(s);
      s.glideTo(tx, ty + 0.3, tz, dur, 'linear', 10 + (i % 3) * 5).then(() => {
        s.hidden = true; s.trail = null;
        if (C.skipped || C.ended) return;
        const c = cutCorruption(C, tx, tz, 1.1 + (i % 3) * 0.25); c.ry = i;
        C.go(c.scaleTo(c.target, 1.6, 'outBack'));
        FX.burst(tx, ty + 0.5, tz, 18, { speed: 4, life: 1, size: 0.3, col: [1, 0.3, 0.8], grav: 3 });
        if (i % 3 === 0) C.kick(0.08, 1.2);
      });
    });
    C.cam([cx - 22, 42, cz + 46], [cx + 2, 12, cz - 2], 54);
    C.go(C.move([cx - 30, 47, cz + 52], [cx + 4, 10, cz], 7, { fov: 58, ease: 'sine' }));
    C.go(C.env(cutEnv('verderbt', { fogDen: 0.02 }), 4)); C.go(C.tintEnv([1.04, 0.92, 1.06], 4));
    C.at(0.6, () => C.caption('Der Prismastein zerbrach. Seine Splitter regneten über ganz Aldenmark –', 4));
    C.at(4.8, () => C.caption('und wo sie einschlugen, erwachte die Verderbnis.', 3.6));
    await C.wait(5.6);
    // --- Einstellung 6: Das Herz des Prismas ---
    const heart = C.prop('cut_prisma', { x: cx, y: py + 4, z: cz, scale: 0.5, spin: 3, tint: [1, 0.35, 0.85], em: 1.4, light: [2, 0.4, 1.5, 7, 0.5], trail: { col: [1, 0.4, 0.9], size: 0.3, life: 0.6, rate: 1 } });
    heart.hidden = false;
    morv.lookAt(cx + 0.5, my + 3.4, mz - 1.2);
    morv.pose({ float: 1, reach: 0.7 });
    C.cam([cx + 5.2, my + 3.6, mz - 5.0], [cx + 0.3, my + 3.0, mz - 0.5], 46);
    C.go(heart.glideTo(cx + 0.3, my + 3.2, mz - 1.1, 1.4, 'inOut', 1.2));
    C.go(C.move([cx + 4.2, my + 3.5, mz - 4.2], [cx + 0.2, my + 3.1, mz - 0.6], 6, { fov: 40, ease: 'sine' }));
    await C.wait(1.3);
    heart.trail = null; heart.onUpdate = (p) => { p.x = morv.x + 0.3; p.y = morv.y + 3.2 + Math.sin(p.t * 2) * 0.05; p.z = morv.z - 1.1; };
    morv.pose({ float: 1, offer: 0.6, talk: 0.3 }); morv.lookAt(cx + 4.2, my + 3.5, mz - 4.2);
    await C.say('Morvaine', 'Sucht sie nur, eure Splitter. Das Herz gehört mir.', 3.2);
    // Verschwinden nach Osten
    C.sfx('whoosh', 0.9); C.sfx('dark', 0.5); C.flash('#ff60c0', 0.4, 0.7);
    FXK.magic(morv.x, morv.y + 2, morv.z, [1, 0.35, 0.85], 40);
    for (let i = 0; i < 30; i++) FX.add({ x: morv.x + rnd.range(-1, 1), y: morv.y + rnd.range(0, 3.5), z: morv.z + rnd.range(-1, 1), vx: rnd.range(2, 6), vy: rnd.range(0, 1.5), vz: rnd.range(-1, 1), life: 2, size: 0.4, size2: 0.1, col: [0.3, 0.26, 0.32], add: false, a: 0.7, drag: 0.6 });
    C.go(morv.glideTo(cx + 40, my + 8, mz - 6, 2.4, 'in')); C.go(morv.fadeTo(0, 1.4)); C.go(heart.fadeTo(0, 1.4));
    C.go(C.move([cx + 6.5, my + 3.0, mz - 7], [cx + 10, my + 4.5, mz - 3], 3.4, { fov: 50, ease: 'sine' }));
    C.caption('Mit dem Herzen des Prismas floh sie in ihre Aschenzitadelle, weit im Osten.', 4.6);
    await C.wait(3.6);
    await C.black(1, 1.2);
    C.hideText();
  } else { await C.black(1, 0.3); }
  // ===== Titel =====
  C.unstage();
  C.handheld(0);
  C.logo(true, 'DIE SPLITTER VON ALDENMARK'); C.sfx('gong', 0.8);
  await C.wait(4.6);
  C.logo(false);
  await C.wait(1.0);

  // ===== Lichtwacht am Morgen: der Held erwacht =====
  C.music('hub'); C.intensity(0.15);
  const hx = pl ? pl.x : hub.start[0], hz = pl ? pl.z : hub.start[2], hyaw = pl ? pl.yaw : (hub.startYaw || 0);
  const fx = Math.sin(hyaw), fz = Math.cos(hyaw), rx = fz, rz = -fx; // vorne / rechts aus Sicht des Helden
  const hero = C.hero({ x: hx, z: hz, yaw: hyaw, pose: { dead: 0.6 } });
  const idaNpc = hub.npcs && hub.npcs.elder;
  if (idaNpc) C.stash(idaNpc);
  const ix = hx + fx * 1.9 + rx * 0.9, iz = hz + fz * 1.9 + rz * 0.9;
  const ida = C.actor(() => cutNpcDef('quests', CUT_LOOKS.ida), { x: ix, z: iz, weapon: 'stab', weaponCol: { wood: '#7a5634', glow: '#ffd27a' }, pose: { kneel: 1 } });
  ida.faceNow(hx, hz); ida.lookAt(hero);
  const hy = hero.y;
  // Liegend: Blick von oben auf den Helden
  C.cam(C.safe([hx + rx * 0.4 - fx * 0.2, hy + 3.4, hz + rz * 0.4 - fz * 0.2]), [hx + fx * 0.6, hy + 0.3, hz + fz * 0.6], 42, 0.25);
  await C.black(0, 1.6);
  C.go(C.move(C.safe([hx + rx * 0.6 - fx * 0.3, hy + 2.6, hz + rz * 0.6 - fz * 0.3]), [hx + fx * 0.6, hy + 0.3, hz + fz * 0.6], 5, { fov: 38, roll: 0.05, ease: 'sine' }));
  C.sfx('heartbeat', 0.5);
  await C.say('Älteste Ida', '{name}? … {name}! Wach auf, Kind – die Druckwelle hat dich glatt von den Füßen gerissen.', 3.6);
  // Aufstehen
  C.go(C.tween(1.6, (k) => { hero._as.dead = 0.6 * (1 - k); }, 'inOut'));
  C.at(0.6, () => ida.pose(null));
  C.cam(C.safe([hx + rx * 3.2 + fx * 2.4, hy + 1.5, hz + rz * 3.2 + fz * 2.4]), [hx + fx * 0.8, hy + 1.1, hz + fz * 0.8], 46);
  await C.move(C.safe([hx + rx * 3.0 + fx * 2.0, hy + 1.6, hz + rz * 3.0 + fz * 2.0]), [hx + fx * 0.8, hy + 1.4, hz + fz * 0.8], 1.8, { fov: 44 });
  hero.pose(null); hero.faceNow(ix, iz); hero.lookAt(ida); ida.lookAt(hero); ida.pose({ talk: 0.6 });
  // Über die Schulter von Ida auf den Helden
  const ovr = (from, to, side, dist = 1.9, up = 1.75) => { const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; return C.safe([from.x - ux * dist + uz * side, from.y + up, from.z - uz * dist - ux * side]); };
  C.cam(ovr(ida, hero, 0.7), [hero.x, hero.y + 1.55, hero.z], 40);
  hero.pose({ headDown: 0.3, lookUp: 0 });
  await C.say('{name}', 'Das Leuchtfeuer … es ist dunkel.', 2.6);
  hero.pose(null);
  C.cam(ovr(hero, ida, -0.7), [ida.x, ida.y + 1.5, ida.z], 40);
  await C.say('Älteste Ida', 'Morvaine hat den Prismastein zerschlagen. Ohne seine Splitter frisst die Verderbnis Aldenmark – Dorf für Dorf.', 4.4);
  C.cam(ovr(ida, hero, 0.7), [hero.x, hero.y + 1.55, hero.z], 38);
  hero.pose({ raise: 0.85 }); C.sfx('sparkle', 0.4);
  await C.say('{name}', 'Dann hole ich sie zurück. Splitter für Splitter.', 2.6);
  hero.pose(null); ida.pose({ talk: 0.5 });
  C.cam(ovr(hero, ida, -0.7), [ida.x, ida.y + 1.5, ida.z], 40);
  await C.say('Älteste Ida', 'Der erste fiel in die Grünwacht-Auen. Am Kartentisch findest du den Weg – und Lichtwacht ist ab heute dein Lager. Komm immer wieder heim.', 5.2);
  ida.pose(null);
  // Kran nach oben über das Lager
  const c0 = hub.hubCenter || [hx, hy, hz];
  C.sfx('chime', 0.5);
  C.go(C.move(C.safe([hx - fx * 7 + rx * 5, hy + 9, hz - fz * 7 + rz * 5]), [lerp(hx, c0[0], 0.5), hy + 1.5, lerp(hz, c0[2], 0.5)], 6, { fov: 54, ease: 'sine' }));
  C.at(0.8, () => C.titleShow('Dein Lager', 'Lichtwacht', 'Schmiede, Händlerin und Runenschmied helfen dir zwischen den Missionen.', { variant: 'place' }));
  await C.wait(5.2);
  C.titleHide();
  // Zurück in die Spielansicht hinter dem Helden
  await C.move(C.safe([hx - fx * 6.5, hy + 3.2, hz - fz * 6.5]), [hx + fx * 3, hy + 1.3, hz + fz * 3], 1.4, { fov: 56, ease: 'inOut' });
  if (pl) { pl.yaw = hero.yaw; G.camCtl.yaw = hero.yaw + Math.PI; G.camCtl.pitch = 0.42; }
  C.letterbox(false);
  await C.wait(0.3);
}, { restoreSong: false });
