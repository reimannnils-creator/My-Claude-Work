// Verzauberungen (Runenbücher, beim Runenschmied einsetzbar). 10 gesamt: Nahkampf 4, Fernkampf 3, Rüstung 3.
// gear: 'melee'|'ranged'|'armor'. tiers: Werte I/II/III. Hooks wie bei Effekten (ctx.v = Stufenwert, ctx.p = Spieler).
// ---- Nahkampf ----
regEnchant({ id: 'flammenwelle', name: 'Flammenwelle', gear: 'melee', cat: 'element', tiers: [40, 70, 100], desc: 'Letzter Comboschlag sendet eine Feuerwelle ({v}% Schaden).',
  onFinal: (c) => { const p = c.p; const f = p.fwd(); for (let i = 1; i <= 5; i++) { const x = p.x + f[0] * i * 1.1, z = p.z + f[1] * i * 1.1; FX.burst(x, p.y + 0.3, z, 4, { speed: 2, life: 0.4, size: 0.3, col: [1, 0.6, 0.2], col2: [1, 0.2, 0.05], up: 1 }); for (const e of enemiesNear(x, z, 1.4)) dealDamage(e, c.dmg * c.v / 100 * 0.5, { src: p, kind: 'artifact', noHooks: true, status: [['burn', 3, c.dmg * 0.1]] }); } AUDIO.play('fire', 0.6); } });
regEnchant({ id: 'eissplitter', name: 'Eissplitter', gear: 'melee', cat: 'kontrolle', tiers: [40, 70, 100], desc: 'Letzter Comboschlag lässt eine Reihe Eisdornen emporschießen ({v}% Schaden, verlangsamt).',
  onFinal: (c) => { const p = c.p, f = p.fwd(); EFX.spikes(p.x, p.z, Math.atan2(f[0], f[1]), 6, c.dmg * c.v / 100 * 0.6, { mesh: 'fx_eisdorn', size: 0.9, status: [['slow', 2.5, 1]], color: '#bfe9ff' }); } });
regEnchant({ id: 'blitzschlag', name: 'Blitzschlag', gear: 'melee', cat: 'element', tiers: [8, 14, 22], desc: '{v}% Chance, dass ein Treffer einen Blitz vom Himmel ruft.',
  onHit: (c) => { if (c.kind === 'melee' && rnd() < c.v / 100 && EFX.cd('blitzschlag', 0.9)) { const t = c.target; EFX.strike(t.x, t.y, t.z, c.dmg * 0.9, { r: 2 }); } } });
regEnchant({ id: 'seelensog', name: 'Seelensog', gear: 'melee', cat: 'artefakt', tiers: [3, 5, 8], desc: 'Besiegte Gegner laden {v} Essenz auf.',
  onKill: (c) => { c.p.addEssence(c.v); FXK.essence(c.target.x, c.target.y + 1, c.target.z); } });
// ---- Fernkampf ----
regEnchant({ id: 'kettenpfeil', name: 'Kettenpfeil', gear: 'ranged', cat: 'fernkampf', tiers: [20, 35, 50], desc: '{v}% Chance, dass Treffer auf weitere Gegner überspringen.',
  onHit: (c) => { if (c.kind === 'ranged' && rnd() < c.v / 100) chainLightning(c.src, c.target, c.dmg * 0.5, 2, { src: c.src, col: [1, 0.9, 0.6] }); } });
regEnchant({ id: 'giftwolke', name: 'Giftwolke', gear: 'ranged', cat: 'element', tiers: [15, 25, 40], desc: '{v}% Chance, dass ein Treffer eine giftige Wolke hinterlässt.',
  onHit: (c) => {
    if (c.kind !== 'ranged' || rnd() >= c.v / 100 || !EFX.cd('giftwolke', 1.2)) return;
    const t = c.target, dmg = c.dmg * 0.22, p = c.p;
    spawnZone({ x: t.x, y: t.y, z: t.z, r: 2.2, life: 3.2, team: TEAM.ENEMY, tick: 0.5, decal: { type: 5, col: [0.5, 0.9, 0.25], a: 0.55 },
      onTick: (e) => { dealDamage(e, dmg, { src: p, kind: 'proc', noKnock: true, noHooks: true, color: '#9aff6a', status: [['poison', 2, dmg]] }); },
      particles: (z) => { if (rnd() < 0.5) FX.add({ x: z.x + rnd.range(-1.8, 1.8), y: z.y + 0.3, z: z.z + rnd.range(-1.8, 1.8), vy: 0.8, life: 1, size: 0.34, size2: 0.7, col: [0.5, 0.85, 0.3], add: false, a: 0.45, drag: 1 }); } });
  } });
regEnchant({ id: 'jaegermal', name: 'Jägermal', gear: 'ranged', cat: 'fernkampf', tiers: [10, 18, 28], desc: 'Treffer markieren Gegner: +{v}% erlittener Schaden für 5 s.',
  onHit: (c) => { if (c.kind === 'ranged') c.target.addStatus('mark', 5, c.v / 100, c.src); } });
// ---- Rüstung ----
regEnchant({ id: 'doppelrolle', name: 'Doppelrolle', gear: 'armor', cat: 'bewegung', tiers: [1, 1, 2], desc: '+{v} zusätzliche Rolle(n) direkt hintereinander.', stat: (S, v) => { S.rollCharges += v; } });
regEnchant({ id: 'schattenrolle', name: 'Schattenrolle', gear: 'armor', cat: 'bewegung', tiers: [1, 1.5, 2], desc: 'Rollen hüllt dich {v} s in Schatten (unsichtbar für Gegner).', onRoll: (c) => { c.p.addStatus('invis', c.v, 1); } });
regEnchant({ id: 'wehrnova', name: 'Wehrnova', gear: 'armor', cat: 'schutz', tiers: [60, 100, 150], desc: 'Wirst du getroffen, schleudert eine Druckwelle Gegner zurück ({v}% Waffenschaden, alle 6 s).',
  onHurt: (c) => { const p = c.p; if (c.dmg <= 0 || !EFX.cd('wehrnova', 6)) return; EFX.nova(p.x, p.y, p.z, 3.4, EFX.wdmg('melee') * c.v / 100, { knock: 8, col: [0.6, 0.85, 1], col2: [0.3, 0.5, 0.9], sound: 'shield' }); } });
