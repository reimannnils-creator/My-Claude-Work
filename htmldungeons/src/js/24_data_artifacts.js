// Artefakte (14): aktive Fähigkeiten (Essenz-Kosten, Abklingzeit). use(ctx): ctx = {G, p (Spieler), it, tier, dmg, S, aim:{x,y,z,ent}, slot}
// Rückgabe false = nicht verbraucht (kein Ziel). Symbole: ICON_PAINT['art:<icon>'] in 24a_icons_loot.js (Rückfall: Kugel).
// Übersicht – Fläche: wurfbeutel (Feuerring), frostkristall (Eisnova), donnerkeil (Blitzkette), meteorstab (Meteorschauer)
//   Beschwörung: wolfspfeife (Wölfe), steinruf (Golem), bienenkorb (Bienen)   Heilung/Schutz: lebenstotem, lebensblume (Heilung+Schild), schildkuppel
//   Mobilität: sprungfeder   Kontrolle: zugkette (heranziehen+betäuben), dornenfalle (Falle)   Buff: kriegsbanner

// Hilfen
function artAimDir(c) { // Blickrichtung zum Zielpunkt (oder nach vorn)
  const p = c.p; let dx = Math.sin(p.yaw), dz = Math.cos(p.yaw);
  if (c.aim && isFinite(c.aim.x)) { const ax = c.aim.x - p.x, az = c.aim.z - p.z, L = Math.hypot(ax, az); if (L > 0.6) { dx = ax / L; dz = az / L; } }
  return [dx, dz];
}
function artLeapTarget(p, dx, dz, dist) { // letzte begehbare Stelle entlang der Richtung
  const w = p.world; let best = [p.x, p.z, p.y];
  for (let d = 0.5; d <= dist; d += 0.5) {
    const x = p.x + dx * d, z = p.z + dz * d, g = w.groundAt(x, z, p.y + 1.6);
    if (g > p.y + 1.1 || g < p.y - 3) break;
    if (!w.clearAt(x, z, Math.max(g, p.y), p.height * 0.95)) break;
    if (w.liquidAt(x, g + 0.3, z) === 2) break;
    best = [x, z, g];
  }
  return best;
}

// ---- Fläche ----
regArtifact({ id: 'wurfbeutel', name: 'Glutbeutel', icon: 'pouch', col: '#ff7a2a', cost: 30, cd: 9, tags: ['schaden', 'feuer'], desc: 'Entfacht einen Feuerring um dich, der Gegner in Brand setzt.',
  use(c) { const p = c.p; FX.ring(p.x, p.y + 0.3, p.z, 0.5, 30, { out: 9, life: 0.5, size: 0.35, col: [1, 0.6, 0.2], col2: [1, 0.2, 0.05] }); EFX.decal(p.x, p.y, p.z, 4.5, [1, 0.45, 0.1], 0.5, 4); AUDIO.play('fire', 1); for (const e of enemiesNear(p.x, p.z, 4.5)) { dealDamage(e, c.dmg * 0.8, { src: p, kind: 'artifact', knock: 4, status: [['burn', 4, c.dmg * 0.2]] }); } } });
regArtifact({ id: 'frostkristall', name: 'Frostkristall', icon: 'orb', col: '#7ad8ff', cost: 35, cd: 12, tags: ['kontrolle', 'frost'], desc: 'Lässt nahe Gegner gefrieren.',
  use(c) { const p = c.p; FX.ring(p.x, p.y + 0.3, p.z, 0.5, 30, { out: 9, life: 0.5, size: 0.3, col: [0.7, 0.9, 1] }); EFX.decal(p.x, p.y, p.z, 5, [0.6, 0.9, 1], 0.5, 4); AUDIO.play('ice', 1); for (const e of enemiesNear(p.x, p.z, 5)) { dealDamage(e, c.dmg * 0.4, { src: p, kind: 'artifact', status: [['freeze', 2.5, 1], ['slow', 5, 1]] }); EFX.mesh('fx_eisdorn', e.x + rnd.range(-0.4, 0.4), e.y - 0.1, e.z + rnd.range(-0.4, 0.4), { life: 1.1, s0: 0.2, s1: 0.8, pop: 0.12, em: 0.35 }); } } });
regArtifact({ id: 'donnerkeil', name: 'Donnerkeil', icon: 'scepter', col: '#d0e0ff', cost: 30, cd: 8, tags: ['schaden', 'blitz'], desc: 'Ein Kettenblitz springt zwischen Gegnern.',
  use(c) { const p = c.p; const t = c.aim && c.aim.ent && c.aim.ent.alive ? c.aim.ent : nearestEnemy(p.x, p.z, 12); if (!t) { UI.toast('Kein Ziel in Reichweite'); return false; } chainLightning(p, t, c.dmg * 1.2, 4 + c.tier, { src: p, noHooks: true }); } });
regArtifact({ id: 'meteorstab', name: 'Sternenstab', icon: 'meteor', col: '#ff9a4a', cost: 55, cd: 22, tags: ['schaden', 'feuer'], desc: 'Lässt Sternschnuppen auf Gegner in der Nähe herabstürzen.',
  use(c) {
    const p = c.p, run = G.run, n = 3 + c.tier;
    const foes = enemiesNear(p.x, p.z, 13);
    if (!foes.length && !c.aim) { UI.toast('Kein Ziel in Reichweite'); return false; }
    AUDIO.play('magic', 0.8); FXK.magic(p.x, p.y + 1.5, p.z, [1, 0.6, 0.2], 14);
    for (let i = 0; i < n; i++) {
      const t = foes.length ? foes[i % foes.length] : null;
      const bx = t ? t.x + rnd.range(-1, 1) : c.aim.x + rnd.range(-3, 3), bz = t ? t.z + rnd.range(-1, 1) : c.aim.z + rnd.range(-3, 3);
      EFX.wait(i * 0.3, () => {
        if (G.run !== run) return;
        const gy = run.world.groundAt(bx, bz, p.y + 4);
        EFX.decal(bx, gy, bz, 2.4, [1, 0.5, 0.15], 0.6, 4, 0.9);
        EFX.mesh('fx_meteor', bx, gy + 15, bz, { life: 0.6, s0: 1.1, s1: 1.1, rise: -25, col: [1, 1, 1], em: 0.9, pop: 0.01, fade: false, ry: 0.8 });
        EFX.wait(0.6, () => { if (G.run === run) EFX.nova(bx, gy, bz, 2.6, c.dmg * 1.1, { col: [1, 0.5, 0.15], sound: 'explode', knock: 6, status: [['burn', 3, c.dmg * 0.15]] }); });
      });
    }
  } });

// ---- Beschwörung ----
regArtifact({ id: 'wolfspfeife', name: 'Wolfspfeife', icon: 'horn', col: '#c0c0c8', cost: 50, cd: 25, tags: ['beschwörung'], desc: 'Ruft zwei Wölfe herbei, die an deiner Seite kämpfen.',
  use(c) { for (let i = 0; i < 2; i++) summonCompanion('wolf', { life: 20, power: 1 + (c.tier - 1) * 0.4 }); } });
regArtifact({ id: 'steinruf', name: 'Steinruf', icon: 'golemstone', col: '#8fd0a0', cost: 60, cd: 32, tags: ['beschwörung'], desc: 'Erweckt einen Steingolem, der Gegner niederschlägt und Aufmerksamkeit auf sich zieht.',
  use(c) { const g = summonCompanion('golem', { life: 22 + c.tier * 3, power: 1 + (c.tier - 1) * 0.4 }); if (g) { FXK.dust(g.x, g.y, g.z, 12); G.shake = Math.max(G.shake, 0.25); } } });
regArtifact({ id: 'bienenkorb', name: 'Bienenkorb', icon: 'hive', col: '#ffd040', cost: 35, cd: 18, tags: ['beschwörung'], desc: 'Ein Schwarm Bienen stürzt sich auf deine Gegner.',
  use(c) { const n = 3 + c.tier * 1; for (let i = 0; i < n; i++) summonCompanion('bee', { life: 12, power: 1 + (c.tier - 1) * 0.4 }); FXK.sparkle(c.p.x, c.p.y + 1.2, c.p.z, [1, 0.85, 0.2], 10); } });

// ---- Heilung & Schutz ----
regArtifact({ id: 'lebenstotem', name: 'Lebenstotem', icon: 'totem', col: '#7aff8a', cost: 45, cd: 22, tags: ['heilung'], desc: 'Stellt ein Totem auf, das dich und Begleiter heilt.',
  use(c) { const p = c.p; AUDIO.play('heal', 1); spawnZone({ x: p.x, y: p.y, z: p.z, r: 4, life: 8, team: TEAM.HERO, tick: 0.5, decal: { type: 5, col: [0.5, 1, 0.5], a: 0.7 }, onTick: (e) => e.heal(e.maxHp * 0.03 * c.tier), particles: (z) => { if (rnd() < 0.4) FX.add({ x: z.x + rnd.range(-3, 3), y: z.y + 0.2, z: z.z + rnd.range(-3, 3), vy: 1.5, life: 1, size: 0.15, col: [0.5, 1, 0.5] }); } }); } });
regArtifact({ id: 'lebensblume', name: 'Lebensblume', icon: 'flower', col: '#ff9ac8', cost: 40, cd: 20, tags: ['heilung', 'schutz'], desc: 'Eine Blüte heilt dich sofort und hüllt dich in einen schützenden Schild.',
  use(c) { const p = c.p; EFX.healPct(0.2 + 0.07 * c.tier); EFX.shield(0.12 + 0.04 * c.tier, 6); AUDIO.play('heal', 0.9); FX.ring(p.x, p.y + 0.2, p.z, 0.8, 22, { out: 0.2, vy: 2.5, life: 0.9, size: 0.18, col: [1, 0.6, 0.8], col2: [1, 1, 0.8], drag: 0.8 }); FX.burst(p.x, p.y + 1, p.z, 16, { speed: 1.6, life: 1.1, size: 0.14, col: [1, 0.7, 0.85], col2: [1, 1, 1], grav: -1.5, drag: 1.2, shape: 0, up: 1 }); } });
regArtifact({ id: 'schildkuppel', name: 'Schildkuppel', icon: 'lantern', col: '#ffe080', cost: 30, cd: 16, tags: ['schutz'], desc: 'Eine Kuppel blockt alle Geschosse.',
  use(c) { const p = c.p; G.run.domes.push({ x: p.x, y: p.y, z: p.z, r: 4, t: 6 + c.tier }); EFX.decal(p.x, p.y, p.z, 4, [1, 0.85, 0.4], 0.5, 4, 1.2); AUDIO.play('shield', 1); } });

// ---- Mobilität ----
regArtifact({ id: 'sprungfeder', name: 'Sprungfeder', icon: 'spring', col: '#80ffd0', cost: 25, cd: 10, tags: ['mobilität'], desc: 'Du springst blitzschnell nach vorn und erschütterst beim Aufprall den Boden.',
  use(c) {
    const p = c.p, d = artAimDir(c), T = artLeapTarget(p, d[0], d[1], 6.5 + c.tier);
    if (Math.hypot(T[0] - p.x, T[1] - p.z) < 1.2) { UI.toast('Kein Platz zum Springen'); return false; }
    FX.ring(p.x, p.y + 0.2, p.z, 0.4, 16, { out: 4, life: 0.35, size: 0.22, col: [0.5, 1, 0.85] }); FXK.dust(p.x, p.y, p.z, 8);
    p.x = T[0]; p.z = T[1]; p.y = T[2]; p.vy = 0; p.kx = 0; p.kz = 0; p.invuln = Math.max(p.invuln, 0.45);
    AUDIO.play('roll', 0.8);
    EFX.nova(p.x, p.y, p.z, 2.8, c.dmg * 0.7, { knock: 5, col: [0.5, 1, 0.85], col2: [0.2, 0.6, 0.5], sound: 'explode' });
    FXK.dust(p.x, p.y, p.z, 10);
  } });

// ---- Kontrolle ----
regArtifact({ id: 'zugkette', name: 'Zugkette', icon: 'chain', col: '#b8c0cc', cost: 30, cd: 14, tags: ['kontrolle'], desc: 'Eiserne Ketten ziehen Gegner heran und betäuben sie kurz.',
  use(c) {
    const p = c.p, foes = enemiesNear(p.x, p.z, 9);
    if (!foes.length) { UI.toast('Kein Ziel in Reichweite'); return false; }
    AUDIO.play('summon', 0.7); FX.ring(p.x, p.y + 0.4, p.z, 8, 26, { out: -5, life: 0.5, size: 0.2, col: [0.8, 0.85, 0.95], drag: 1 });
    let k = 0;
    for (const e of foes) { dealDamage(e, c.dmg * 0.35, { src: p, kind: 'artifact', noKnock: true, status: [['stun', 1 + c.tier * 0.4, 1]] }); if (!e.boss) { const dx = p.x - e.x, dz = p.z - e.z, L = Math.hypot(dx, dz) || 1; if (L > 2.2) { const f = Math.min(16, 6 + L * 1.6); e.kx += dx / L * f; e.kz += dz / L * f; } } if (k++ < 6) EFX.root(e, 1.2 + c.tier * 0.5, 'kette'); }
  } });
regArtifact({ id: 'dornenfalle', name: 'Dornenfalle', icon: 'trap', col: '#8fd05a', cost: 30, cd: 15, tags: ['kontrolle', 'schaden'], desc: 'Legt vor dir eine Dornenfalle aus, die Gegner verletzt und verlangsamt.',
  use(c) {
    const p = c.p, d = artAimDir(c), T = artLeapTarget(p, d[0], d[1], 4.5), x = T[0], z = T[1], y = T[2], dmg = c.dmg * 0.28, life = 7 + c.tier * 2, run = G.run;
    AUDIO.play('summon', 0.6);
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + rnd() * 0.5, rr = i === 0 ? 0 : 1.1 + rnd() * 0.8; EFX.mesh('fx_dorn', x + Math.cos(a) * rr, y - 0.05, z + Math.sin(a) * rr, { life, s0: 0.1, s1: 0.9 + rnd() * 0.5, pop: 0.25, fade: true, sink: 0.4, col: [1, 1, 1], em: 0.05 }); }
    spawnZone({ x, y, z, r: 2.6, life, team: TEAM.ENEMY, tick: 0.5, decal: { type: 5, col: [0.5, 0.85, 0.25], a: 0.55 },
      onTick: (e) => { dealDamage(e, dmg, { src: p, kind: 'artifact', noKnock: true, noHooks: true, color: '#b8ff7a', status: [['slow', 1.2, 1]] }); },
      particles: (zn) => { if (rnd() < 0.25) FX.add({ x: zn.x + rnd.range(-2, 2), y: zn.y + 0.1, z: zn.z + rnd.range(-2, 2), vy: 1.2, life: 0.8, size: 0.1, col: [0.6, 1, 0.4], shape: 0 }); } });
  } });

// ---- Buff ----
regArtifact({ id: 'kriegsbanner', name: 'Kriegsbanner', icon: 'banner', col: '#e8503a', cost: 40, cd: 26, tags: ['buff'], desc: 'Ein Banner stärkt dich: mehr Nahkampfschaden, Tempo und kritische Treffer.',
  use(c) {
    const p = c.p, dur = 8 + c.tier * 2;
    EFX.buff('kriegsbanner', dur, { melee: 0.2 + 0.05 * c.tier, speed: 0.12, crit: 0.1 }, { name: 'Kriegsbanner', icon: '⚑', col: [1, 0.4, 0.3] });
    EFX.mesh('fx_banner', p.x + Math.sin(p.yaw + 1.5) * 0.9, p.y - 0.05, p.z + Math.cos(p.yaw + 1.5) * 0.9, { life: dur, s0: 0.2, s1: 1, pop: 0.3, ry: p.yaw, col: [1, 1, 1], em: 0, fade: true });
    AUDIO.play('levelUp', 0.6); FX.ring(p.x, p.y + 0.3, p.z, 0.5, 20, { out: 6, life: 0.5, size: 0.25, col: [1, 0.5, 0.3], col2: [1, 0.85, 0.4] });
  } });
