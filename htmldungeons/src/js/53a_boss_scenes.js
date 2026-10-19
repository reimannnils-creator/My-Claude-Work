// Auftrittsszenen der acht Bosse: CUTSCENE.reg('boss_<id>') – je 8–12 s, überspringbar, params { boss, def, run, room }.
// Jede Szene spielt die Auftritts-Animation des Bosses (BS1.intro, Rig-Pose 'wake' | 'drop' | 'rise' | 'descend' | 'cackle' | 'listen' | 'perch' | 'arise'),
// fährt die Kamera, zeigt Titelkarte (Name + Titel aus BOSS_DEFS) und einen Untertitel-Satz. Danach kampfbereit (invuln zurück).
// Geladen nach 50_cutscene.js und 48b_*.js.

{
  // Gemeinsamer Rahmen: Koordinaten relativ zum Boss (f = Richtung zum Helden, r = rechts aus Sicht des Bosses)
  const frame = (C, p, kind, dur) => {
    const e = p.boss, B = p.def || {}, pl = G.player;
    const H = Math.max(2, e.height || 3);
    const dx = pl.x - e.x, dz = pl.z - e.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
    e.yaw = Math.atan2(ux, uz);
    const rx = uz, rz = -ux;
    const X = {
      e, B, pl, H, ux, uz, rx, rz, bc: B.col || [1, 0.4, 0.4],
      P: (f, r, y, cl) => C.safe([e.x + ux * f + rx * r, e.y + y, e.z + uz * f + rz * r], cl),
      T: (y, f = 0, r = 0) => [e.x + ux * f + rx * r, e.y + y, e.z + uz * f + rz * r],
      // Schwenk um den Boss (Winkel relativ zur Blickrichtung des Helden)
      A0: Math.atan2(ux, uz),
    };
    e.invuln = 99;
    C.onEnd(() => { e.invuln = 0; if (e.data) e.data.b1intro = null; CUTUI.boss(null); });
    C.letterbox(true);
    BS1.intro(e, kind, dur);
    return X;
  };
  // Brüllen mit Wucht: Ton, Beben, Blitz, Ringe, Titelkarte
  const roarBeat = (C, X, o = {}) => {
    const e = X.e, c = X.bc;
    C.sfx('roar'); C.sfx('impact', 0.7); C.shake(o.shake ?? 0.55); C.kick(0.3, 0.9);
    C.flash(rgbCss(c), o.flash ?? 0.35, 0.7);
    FX.ring(e.x, e.y + 0.4, e.z, 1.2, 36, { out: 11, life: 0.7, size: 0.35, col: c });
    FXK.sparkle(e.x, e.y + X.H * 0.6, e.z, c, 18);
    C.bossTitle(X.B, { sub: G.run && G.run.spec ? G.run.spec.name : '' });
  };
  // Zurück ins Spiel: Kamera hinter den Helden, Boss kampfbereit
  const finish = async (C, X) => {
    const { e, pl, ux, uz } = X;
    CUTUI.boss(null); C.handheld(0);
    const back = [pl.x + ux * 6.5, pl.y + 3.6, pl.z + uz * 6.5];
    await C.move(C.safe(back), [lerp(pl.x, e.x, 0.5), pl.y + 1.4, lerp(pl.z, e.z, 0.5)], 0.9, { fov: 56, ease: 'quad' });
    G.camCtl.yaw = Math.atan2(ux, uz); G.camCtl.pitch = 0.42;
    C.letterbox(false);
    e.invuln = 0; if (e.data) e.data.b1intro = null;
  };
  const reg = (id, kind, dur, fn) => CUTSCENE.reg('boss_' + id, async (C, p) => {
    if (!p.boss || !G.player) return;
    const X = frame(C, p, kind, dur);
    await fn(C, X);
    await finish(C, X);
  }, { restoreSong: false });

  // 1) Dornenwächter – Hain erwacht: Wurzelbeben, das Baumwesen richtet sich auf
  reg('dornenwaechter', 'wake', 8.6, async (C, X) => {
    const { e, H } = X;
    C.cam(X.P(9, 4, 0.6, 0.3), X.T(H * 0.28, 0, 0), 54);
    C.handheld(0.06);
    C.caption('Der alte Hain erwacht – und er hat Hunger auf Eindringlinge.', 5);
    C.at(0.6, () => { C.shake(0.12); AUDIO.play('land', 0.6, 0.4); });
    C.at(2.4, () => { C.shake(0.3); FXK.dust(e.x, e.y + 0.3, e.z, 14); AUDIO.play('slam', 0.6, 0.5); });
    C.at(3.6, () => { C.shake(0.35); for (let i = 0; i < 20; i++) FX.add({ x: e.x + rnd.range(-1.5, 1.5), y: e.y + 4 + rnd.range(0, 1.5), z: e.z + rnd.range(-1.5, 1.5), vx: rnd.range(-0.8, 0.8), vy: rnd.range(-0.3, 0.3), vz: rnd.range(-0.8, 0.8), life: 2.6, size: 0.14, size2: 0.1, col: [0.35, 0.65, 0.2], add: false, a: 0.95, shape: 0, grav: 0.9, drag: 1.2 }); });
    await C.move(X.P(5.2, 2.5, 0.8, 0.3), X.T(H * 0.3), 3.4, { fov: 52, ease: 'sine' });
    // Aufrichten: Kamera hebt sich, schaut am Stamm hinauf
    await C.move(X.P(7.5, 3.4, H * 0.16, 0.3), X.T(H * 0.62), 2.6, { fov: 56, ease: 'sine' });
    C.at(0.05, () => { roarBeat(C, X, { shake: 0.7 }); C.slowmo(0.6); C.slowmo(1, 1.4); });
    await C.move(X.P(H * 0.9, H * 0.25, H * 0.5), X.T(H * 0.75), 1.3, { fov: 42, ease: 'quint' });
    const a0 = Math.atan2(X.ux + X.rx * 0.28, X.uz + X.rz * 0.28);
    await C.orbit([e.x, e.y, e.z], H * 1.0, H * 0.45, a0, a0 + 0.5, 2.2, { lookY: H * 0.72, fov: [42, 48], ease: 'sine' });
  });

  // 2) Schattenspinnerin – lässt sich am Seidenfaden aus dem Nebel herab
  reg('spinnerin', 'drop', 7.2, async (C, X) => {
    const { e, H } = X;
    const ghost = { get x() { return e.x; }, get z() { return e.z; }, get y() { const i = e.rig.def.idx.root; return e.y + e.rig.pos[i * 3 + 1] + 1.5; } };
    C.cam(X.P(7, 2.5, 0.8), [e.x, e.y + 8, e.z], 62);
    C.handheld(0.07);
    C.caption('Hoch im Nebel spinnt die Königin des Forsts ihren Faden – und du hängst längst darin.', 5.6);
    C.at(0.3, () => AUDIO.play('whoosh', 0.5, 0.6));
    await C.follow(ghost, [X.ux * 6.5 + X.rx * 2.5, 0.0, X.uz * 6.5 + X.rz * 2.5], [0, 0, 0], 4.3, 60);
    // Landung
    C.at(0.02, () => { C.shake(0.6); C.kick(0.3, 1.2); AUDIO.play('slam', 0.9, 0.7); FXK.dust(e.x, e.y + 0.2, e.z, 20); FX.debris(e.x, e.y + 0.3, e.z, 14, [[0.2, 0.15, 0.3], [0.5, 0.3, 0.7]], { speed: 4 }); });
    await C.move(X.P(7.2, 2.2, 0.9), X.T(H * 0.5), 0.7, { fov: 52, ease: 'quad' });
    await C.move(X.P(4.4, 1.2, 1.2), X.T(H * 0.5, 0.5), 1.0, { fov: 40, ease: 'quint' });
    roarBeat(C, X, { shake: 0.5 });
    C.slowmo(0.55); C.slowmo(1, 1.0);
    const a0 = Math.atan2(X.ux + X.rx * 0.3, X.uz + X.rz * 0.3);
    await C.orbit([e.x, e.y, e.z], 6.4, 1.8, a0, a0 + 0.55, 2.3, { lookY: H * 0.5, fov: [42, 48], ease: 'sine' });
  });

  // 3) Sandkoloss – steigt aus der Düne, Sand rieselt
  reg('sandkoloss', 'rise', 8.2, async (C, X) => {
    const { e, H } = X;
    C.cam(X.P(16, 8, 1.4, 0.3), X.T(H * 0.2), 50);
    C.handheld(0.05);
    C.caption('Unter den Dünen schlief er seit tausend Jahren – nun ruft ihn dein Schritt.', 5.5);
    for (const [t, n] of [[0.4, 10], [1.4, 14], [2.6, 18], [3.8, 22], [4.8, 20]]) C.at(t, () => { C.shake(0.12 + t * 0.07); FXK.dust(e.x + rnd.range(-1.5, 1.5), e.y + 0.3, e.z + rnd.range(-1.5, 1.5), n); AUDIO.play('land', 0.5, 0.4); });
    await C.move(X.P(11, 5, 1.2, 0.3), X.T(H * 0.2), 2.5, { fov: 50, ease: 'sine' });
    await C.move(X.P(8.5, 4, 0.9, 0.3), X.T(H * 0.55), 3.0, { fov: 56, ease: 'sine' });
    C.at(0.1, () => { roarBeat(C, X, { shake: 0.8 }); C.slowmo(0.55); C.slowmo(1, 1.3); FXK.dust(e.x, e.y + 0.3, e.z, 30); });
    await C.move(X.P(H * 0.85, H * 0.3, H * 0.4), X.T(H * 0.78), 1.2, { fov: 42, ease: 'quint' });
    const a0 = Math.atan2(X.ux + X.rx * 0.3, X.uz + X.rz * 0.3);
    await C.orbit([e.x, e.y, e.z], H * 0.95, H * 0.4, a0, a0 + 0.5, 2.2, { lookY: H * 0.7, fov: [42, 48], ease: 'sine' });
  });

  // 4) Eisherold – gleitet aus dem Schneetreiben herab, Hornstoß
  reg('eisherold', 'descend', 7.0, async (C, X) => {
    const { e, H } = X;
    const ghost = { get x() { return e.x; }, get z() { return e.z; }, get y() { const i = e.rig.def.idx.hov; return e.y + e.rig.pos[i * 3 + 1] + 2; } };
    C.cam(X.P(8, 5, 6.5), [e.x, e.y + 6, e.z], 56);
    C.handheld(0.05);
    C.caption('Der Winter hat eine Stimme, und sie ruft deinen Namen.', 5);
    C.at(0.2, () => { C.flash('#cfeaff', 0.3, 1.2); AUDIO.play('whoosh', 0.6, 0.8); });
    for (const t of [0.5, 1.5, 2.5]) C.at(t, () => { for (let i = 0; i < 14; i++) FX.add({ x: e.x + rnd.range(-4, 4), y: e.y + rnd.range(2, 8), z: e.z + rnd.range(-4, 4), vx: rnd.range(-1, 1), vy: rnd.range(-3, -1), vz: rnd.range(-1, 1), life: 2, size: 0.1, size2: 0.06, col: [0.9, 0.97, 1], shape: 1 }); });
    await C.follow(ghost, [X.ux * 8 + X.rx * 3, 3.0, X.uz * 8 + X.rz * 3], [0, 0, 0], 3.2, 54);
    await C.move(X.P(7, 2.5, H * 0.35), X.T(H * 0.6), 1.4, { fov: 46, ease: 'sine' });
    roarBeat(C, X, { shake: 0.5, flash: 0.4 });
    C.sfx('chime', 0.8);
    C.slowmo(0.6); C.slowmo(1, 1.0);
    await C.move(X.P(H * 0.8, H * 0.25, H * 0.5), X.T(H * 0.75), 1.2, { fov: 40, ease: 'quint' });
    const a0 = Math.atan2(X.ux + X.rx * 0.3, X.uz + X.rz * 0.3);
    await C.orbit([e.x, e.y, e.z], H * 0.95, H * 0.35, a0, a0 + 0.5, 2.0, { lookY: H * 0.7, fov: [40, 46], ease: 'sine' });
  });

  // 5) Moorhexe – beginnt am brodelnden Kessel, richtet sich kichernd auf
  reg('moorhexe', 'cackle', 7.4, async (C, X) => {
    const { e, H } = X;
    const kes = () => {
      const b = BS1.bone(e, 'cauldron', 0, 0.5, 0);
      if (b && Math.hypot(b[0] - e.x, b[2] - e.z) < 6 && b[1] > e.y) return b;
      const c = Math.cos(e.yaw), sn = Math.sin(e.yaw); return [e.x - 2.0 * c + 0.8 * sn, e.y + 2.6, e.z + 2.0 * sn + 0.8 * c]; // Ruheposition des Kessels
    };
    const k0 = kes();
    C.cam(C.safe([k0[0] + X.ux * 2.6 + X.rx * 1.4, k0[1] + 0.9, k0[2] + X.uz * 2.6 + X.rz * 1.4]), k0, 44);
    C.handheld(0.04);
    C.caption('Im Kessel brodelt, was einst Dörfer nährte – nun braut sie Fäulnis für dich.', 5.2);
    for (const t of [0.3, 1.1, 1.9, 2.7]) C.at(t, () => { const c = kes(); FXK.smoke(c[0], c[1] + 0.3, c[2], 3, [0.5, 0.9, 0.25], 0.5); AUDIO.play('magic', 0.3, 0.7); });
    await C.move(C.safe([k0[0] + X.ux * 2.2 + X.rx * 0.8, k0[1] + 0.5, k0[2] + X.uz * 2.2 + X.rz * 0.8]), [k0[0], k0[1] + 0.2, k0[2]], 2.2, { fov: 40, ease: 'sine' });
    // Hochschwenk auf die Hexe
    await C.move(X.P(6.5, 2.2, 1.3), X.T(H * 0.62), 2.0, { fov: 48, ease: 'sine' });
    C.at(0.15, () => { roarBeat(C, X, { shake: 0.4 }); C.sfx('summon', 0.7); });
    await C.move(X.P(H * 0.8, H * 0.22, H * 0.55), X.T(H * 0.75), 1.1, { fov: 38, ease: 'quint' });
    const a0 = Math.atan2(X.ux + X.rx * 0.3, X.uz + X.rz * 0.3);
    await C.orbit([e.x, e.y, e.z], H * 0.95, H * 0.4, a0, a0 + 0.5, 2.0, { lookY: H * 0.65, fov: [40, 46], ease: 'sine' });
  });

  // 6) Echofresser – lauschend aus der Dunkelheit, dann gellender Schrei
  reg('echofresser', 'listen', 8.0, async (C, X) => {
    const { e, H } = X;
    C.cam(X.P(14, -6, 1.2, 0.5), X.T(H * 0.45), 58);
    C.handheld(0.06);
    C.caption('Jeder Schritt hallt in der Tiefe wider – und etwas hört dir gierig zu.', 5.4);
    for (const t of [0.8, 2.2]) C.at(t, () => { const c = BS1.bone(e, 'earL', 0.7, 0.6, 0); if (c) FX.ring(c[0], c[1], c[2], 0.4, 20, { out: 4, life: 0.8, size: 0.14, col: [0.5, 0.9, 1] }); AUDIO.play('chime', 0.3, 0.6); });
    await C.move(X.P(9.5, -3.8, 1.3, 0.5), X.T(H * 0.5), 3.4, { fov: 54, ease: 'sine' });
    await C.move(X.P(6.5, 2.0, H * 0.3), X.T(H * 0.55), 1.6, { fov: 46, ease: 'sine' });
    C.at(0.2, () => { roarBeat(C, X, { shake: 0.9, flash: 0.45 }); C.slowmo(0.5); C.slowmo(1, 1.3); for (let i = 0; i < 3; i++) setTimeout(() => { const c = BS1.bone(e, 'throat', 0, 0, 0.6); if (c) FX.ring(c[0], c[1], c[2], 0.6, 32, { out: 7, life: 0.8, size: 0.22, col: [0.5, 0.9, 1] }); }, i * 280); });
    await C.move(X.P(H * 0.9, H * 0.15, H * 0.5), X.T(H * 0.6), 1.1, { fov: 42, ease: 'quint' });
    const a0 = Math.atan2(X.ux + X.rx * 0.3, X.uz + X.rz * 0.3);
    await C.orbit([e.x, e.y, e.z], H * 1.0, H * 0.45, a0, a0 + 0.5, 1.9, { lookY: H * 0.6, fov: [42, 48], ease: 'sine' });
  });

  // 7) Prismadrache – landet mit Windstoß, breitet die Flügel aus, Regenbogenblitz
  reg('prismadrache', 'perch', 8.2, async (C, X) => {
    const { e, H } = X;
    const ghost = { get x() { return e.x; }, get z() { return e.z; }, get y() { const i = e.rig.def.idx.body; return e.y + e.rig.pos[i * 3 + 1] + 1; } };
    C.cam(X.P(14, 6, 0.8), [e.x, e.y + 8, e.z], 62);
    C.handheld(0.07);
    C.caption('Alles Licht Aldenmarks sammelt er in seinem Schuppenkleid – bis er es dir entgegenschleudert.', 5.8);
    C.at(0.2, () => { C.flash('#ffe8ff', 0.25, 1.0); AUDIO.play('whoosh', 0.8, 0.5); });
    await C.follow(ghost, [X.ux * 12 + X.rx * 5, -0.2, X.uz * 12 + X.rz * 5], [0, 0, 0], 3.4, 62);
    C.at(0.02, () => { C.shake(0.7); C.kick(0.35, 1.2); AUDIO.play('slam', 1, 0.6); FXK.dust(e.x, e.y + 0.2, e.z, 30); });
    await C.move(X.P(11, 5.5, 1.6), X.T(H * 0.5), 1.0, { fov: 50, ease: 'quad' });
    await C.move(X.P(H * 1.0, H * 0.3, H * 0.6), X.T(H * 0.75, 2), 1.3, { fov: 42, ease: 'quint' });
    roarBeat(C, X, { shake: 0.7, flash: 0.4 });
    C.flash('#ff9af0', 0.3, 0.9); C.slowmo(0.55); C.slowmo(1, 1.2);
    const a0 = Math.atan2(X.ux + X.rx * 0.4, X.uz + X.rz * 0.4);
    await C.orbit([e.x, e.y + 1, e.z], 10.5, 3.2, a0, a0 + 0.55, 2.4, { lookY: H * 0.7, fov: [44, 50], ease: 'sine' });
  });

  // 8) Morvaine – schwebt aus dem Aschehimmel herab, hebt das Zepter, Splitterflut
  reg('morvaine', 'arise', 10.2, async (C, X) => {
    const { e, H } = X;
    const ghost = { get x() { return e.x; }, get z() { return e.z; }, get y() { const i = e.rig.def.idx.hov; return e.y + e.rig.pos[i * 3 + 1] + 1.8; } };
    C.cam(X.P(16, 7, 1.0, 0.3), X.T(H * 1.4), 54);
    C.handheld(0.04);
    C.caption('Die Splitterkönigin erhebt sich – und mit ihr das Ende von Aldenmark.', 6);
    C.at(0.3, () => { C.flash('#ff6ad0', 0.25, 1.4); C.sfx('chime', 0.7); });
    for (const t of [1, 2.2, 3.4]) C.at(t, () => { C.shake(0.14); const c = BS1.bone(e, 'core'); if (c) FX.ring(c[0], c[1], c[2], 1, 24, { out: 5, life: 0.9, size: 0.2, col: [1, 0.4, 0.8] }); });
    await C.move(X.P(13, 5, 4.5), X.T(H * 0.9), 2.6, { fov: 50, ease: 'sine' });
    await C.follow(ghost, [X.ux * 8 + X.rx * 2, 0.4, X.uz * 8 + X.rz * 2], [0, 0.2, 0], 2.8, 50);
    await C.move(X.P(7.5, 3.5, 1.2), X.T(H * 0.62), 1.2, { fov: 44, ease: 'sine' });
    C.at(0.1, () => { roarBeat(C, X, { shake: 0.9, flash: 0.5 }); C.sfx('summon', 0.9); C.slowmo(0.45); C.slowmo(1, 1.6); FX.ring(e.x, e.y + 1.2, e.z, 1, 40, { out: 14, life: 1.0, size: 0.3, col: [1, 0.9, 1] }); });
    await C.move(X.P(H * 0.8, H * 0.2, H * 0.4), X.T(H * 0.78), 1.1, { fov: 38, ease: 'quint' });
    const a0 = Math.atan2(X.ux + X.rx * 0.3, X.uz + X.rz * 0.3);
    await C.orbit([e.x, e.y + 0.5, e.z], H * 1.05, H * 0.4, a0, a0 + 0.6, 2.4, { lookY: H * 0.72, fov: [40, 46], ease: 'sine' });
  });
}
