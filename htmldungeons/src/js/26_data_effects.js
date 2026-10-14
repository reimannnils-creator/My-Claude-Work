// =====================================================================================================
// EFFEKT-IDs (Übersicht für Waffen-/Rüstungspakete: fixed:[{e,v}], pool:[…], affinity:[…])
// Regulär (28), gear in Klammern: M = melee, R = ranged, A = armor
//   schaerfe (M)   kritisch (M R)   wucht (M R)   henker (M R)   schwung (M R)   beben (M)         Angriff
//   glut (M R)   funkenflug (M R)   giftbiss (M R)   sprengpfeil (R)                                Elementar
//   raureif (M R)   betaeubung (M)   aderlass (M R)                                                 Kontrolle/Blutung
//   praezision (R)   mehrfach (R)   schnellladen (R A)   durchschlag (R)                           Fernkampf
//   lebensraub (M)   lebenskraft (A)   rollheilung (A)                                              Leben
//   schutz (A)   feuerfest (A)   dornen (A)   ausweichen (A)                                        Schutz
//   flink (A)   akrobat (A)                                                                         Bewegung
//   abklingen (A)   essenzfluss (A M R)                                                             Artefakt & Essenz
// Nur für Einzigartige (uniqueOnly, nie würfelbar; fest über fixed:[{e,v}]):
//   sturmherr (Blitze vom Himmel, v = % Schaden)      klingenwirbel (Orbital-Klingen nach 6 Treffern, v = % Schaden)
//   aschenherz (einmal pro Auftrag Wiederauferstehung) gravitas (Sog + Druckwelle alle 7 s, v = % Schaden)
// Stufenwerte (tiers) I/II/III stehen je Eintrag; bei fixed gibt v den Wert direkt an.
// Hooks: stat(S, v) ändert Werte; onHit(ctx){src,target,dmg,kind,crit}, onKill, onHurt(ctx){dmg}, onRoll, onArtifact, onPotion, onTick(ctx{dt}),
//   onShoot(ctx{extra,pierce,status,dmg}), onFinal, onJumpAttack, onCrit, onDodge, onLowHp. In Hooks gilt ctx.v = Stufenwert, ctx.p = Spieler.
// Proc-Regel: Proc-Schaden läuft über EFX/dealDamage mit kind 'proc' (EFX.atk(c) prüft direkte Treffer) – so entstehen keine Endlosschleifen.
// =====================================================================================================

// ---- Angriff ----
regEffect({ id: 'schaerfe', name: 'Schärfe', cat: 'angriff', desc: '+{v}% Nahkampfschaden', tiers: [10, 20, 30], gear: ['melee'], stat: (S, v) => { S.melee += v / 100; } });
regEffect({ id: 'kritisch', name: 'Kritisch', cat: 'angriff', desc: '+{v}% kritische Trefferchance', tiers: [5, 10, 15], gear: ['melee', 'ranged'], stat: (S, v) => { S.crit += v / 100; } });
regEffect({ id: 'wucht', name: 'Wucht', cat: 'angriff', desc: '+{v}% Rückstoß', tiers: [30, 60, 100], gear: ['melee', 'ranged'], stat: (S, v) => { S.knock += v / 100; } });
regEffect({ id: 'henker', name: 'Henker', cat: 'angriff', desc: '+{v}% Schaden gegen geschwächte Gegner (unter 30% Leben)', tiers: [25, 40, 60], gear: ['melee', 'ranged'], onHit: (c) => { if (c.target.hp / c.target.maxHp < 0.3) c.dmg *= 1 + c.v / 100; } });
regEffect({ id: 'schwung', name: 'Schwung', cat: 'angriff', desc: 'Nach einem besiegten Gegner: +{v}% Angriffstempo für 4 s', tiers: [10, 18, 28], gear: ['melee', 'ranged'],
  onKill: (c) => { EFX.buff('schwung', 4, { atkSpeed: c.v / 100 }, { name: 'Schwung', icon: '»', col: [1, 0.75, 0.4] }); } });
regEffect({ id: 'beben', name: 'Beben', cat: 'angriff', desc: 'Sprungangriffe lösen ein Beben aus ({v}% Waffenschaden)', tiers: [60, 100, 150], gear: ['melee'],
  onJumpAttack: (c) => { const p = c.p; if (!EFX.cd('beben', 0.6)) return; EFX.nova(p.x, p.y, p.z, 3.4, EFX.wdmg('melee') * c.v / 100, { knock: 6, col: [0.85, 0.65, 0.4], col2: [0.5, 0.35, 0.2], sound: 'explode' }); FXK.dust(p.x, p.y + 0.1, p.z, 10); } });
// ---- Elementar ----
regEffect({ id: 'glut', name: 'Glut', cat: 'element', desc: '{v}% Chance, Gegner in Brand zu setzen', tiers: [15, 25, 40], gear: ['melee', 'ranged'], onHit: (c) => { if (EFX.atk(c) && rnd() < c.v / 100) EFX.status(c.target, 'burn', 3, c.dmg * 0.3); } });
regEffect({ id: 'funkenflug', name: 'Funkenflug', cat: 'element', desc: '{v}% Chance auf Kettenblitz', tiers: [10, 18, 28], gear: ['melee', 'ranged'], onHit: (c) => { if (EFX.atk(c) && rnd() < c.v / 100) chainLightning(c.src, c.target, c.dmg * 0.5, 3, { src: c.src }); } });
regEffect({ id: 'giftbiss', name: 'Giftbiss', cat: 'element', desc: '{v}% Chance, Gegner zu vergiften', tiers: [15, 25, 40], gear: ['melee', 'ranged'], onHit: (c) => { if (EFX.atk(c) && rnd() < c.v / 100) { EFX.status(c.target, 'poison', 4, c.dmg * 0.25); FX.burst(c.target.x, c.target.y + 0.8, c.target.z, 5, { speed: 1.2, life: 0.6, size: 0.12, col: [0.5, 1, 0.3], grav: -1, shape: 0, up: 1 }); } } });
regEffect({ id: 'sprengpfeil', name: 'Sprengspitzen', cat: 'fernkampf', desc: 'Geschosse explodieren beim Aufprall ({v}% Schaden im Umkreis)', tiers: [30, 50, 80], gear: ['ranged'],
  onHit: (c) => { if (c.kind !== 'ranged' || !EFX.cd('sprengpfeil', 0.3)) return; const t = c.target; FXK.explosion(t.x, t.y + t.height * 0.5, t.z, 1.1, [1, 0.6, 0.25]); EFX.area(t.x, t.z, 2.3, c.dmg * c.v / 100, { skip: [t], knock: 3, noHooks: true, color: '#ffb060' }); AUDIO.play('explode', 0.35); } });
// ---- Kontrolle ----
regEffect({ id: 'raureif', name: 'Raureif', cat: 'kontrolle', desc: '{v}% Chance, Gegner zu verlangsamen', tiers: [15, 25, 40], gear: ['melee', 'ranged'], onHit: (c) => { if (EFX.atk(c) && rnd() < c.v / 100) EFX.status(c.target, 'slow', 2.5, 1); } });
regEffect({ id: 'betaeubung', name: 'Betäubung', cat: 'kontrolle', desc: '{v}% Chance, Gegner kurz zu betäuben', tiers: [8, 14, 22], gear: ['melee'], onHit: (c) => { if (c.kind === 'melee' && rnd() < c.v / 100 && EFX.cd('stun_' + c.target.id, 2.5)) { EFX.status(c.target, 'stun', 1.2, 1); FXK.sparkle(c.target.x, c.target.y + c.target.height + 0.2, c.target.z, [1, 1, 0.5], 6); } } });
regEffect({ id: 'aderlass', name: 'Aderlass', cat: 'kontrolle', desc: '{v}% Chance auf Blutung (Schaden über Zeit)', tiers: [15, 25, 40], gear: ['melee', 'ranged'], onHit: (c) => { if (EFX.atk(c) && rnd() < c.v / 100) { c.target.addStatus('bleed', 4, c.dmg * 0.3, c.src); } } });
// ---- Fernkampf ----
regEffect({ id: 'praezision', name: 'Präzision', cat: 'fernkampf', desc: '+{v}% Fernkampfschaden', tiers: [10, 20, 30], gear: ['ranged'], stat: (S, v) => { S.ranged += v / 100; } });
regEffect({ id: 'mehrfach', name: 'Mehrfachschuss', cat: 'fernkampf', desc: '{v}% Chance auf zwei Zusatzpfeile', tiers: [15, 25, 40], gear: ['ranged'], onShoot: (c) => { if (rnd() < c.v / 100) c.extra += 2; } });
regEffect({ id: 'schnellladen', name: 'Schnellladen', cat: 'fernkampf', desc: '+{v}% Pfeil-Nachschub', tiers: [25, 45, 70], gear: ['ranged', 'armor'], stat: (S, v) => { S.ammoRegen *= 1 + v / 100; } });
regEffect({ id: 'durchschlag', name: 'Durchschlag', cat: 'fernkampf', desc: 'Geschosse durchbohren {v} zusätzliche Gegner', tiers: [1, 2, 3], gear: ['ranged'], onShoot: (c) => { c.pierce += c.v; } });
// ---- Leben ----
regEffect({ id: 'lebensraub', name: 'Lebensraub', cat: 'leben', desc: 'Heilt {v}% des Nahkampfschadens', tiers: [2, 4, 6], gear: ['melee'], stat: (S, v) => { S.lifesteal += v / 100; } });
regEffect({ id: 'lebenskraft', name: 'Lebenskraft', cat: 'leben', desc: '+{v} maximale Lebenspunkte', tiers: [15, 30, 50], gear: ['armor'], stat: (S, v) => { S.maxHp += v; } });
regEffect({ id: 'rollheilung', name: 'Rollheilung', cat: 'leben', desc: 'Rollen heilt {v}% der maximalen Lebenspunkte', tiers: [1.5, 2.5, 4], gear: ['armor'], onRoll: (c) => { if (EFX.cd('rollheilung', 0.9)) EFX.healPct(c.v / 100); } });
// ---- Schutz ----
regEffect({ id: 'schutz', name: 'Schutz', cat: 'schutz', desc: '−{v}% erlittener Schaden', tiers: [4, 7, 10], gear: ['armor'], stat: (S, v) => { S.red += v / 100; } });
regEffect({ id: 'feuerfest', name: 'Feuerfest', cat: 'schutz', desc: '−{v}% Feuerschaden', tiers: [20, 35, 50], gear: ['armor'], stat: (S, v) => { S.fireRes += v / 100; } });
regEffect({ id: 'dornen', name: 'Dornen', cat: 'schutz', desc: 'Angreifer im Nahkampf erleiden {v}% ihres Schadens zurück', tiers: [15, 30, 50], gear: ['armor'], stat: (S, v) => { S.thorns += v / 100; } });
regEffect({ id: 'ausweichen', name: 'Ausweichen', cat: 'schutz', desc: '+{v}% Chance, Nahkampfangriffen auszuweichen', tiers: [4, 7, 11], gear: ['armor'], stat: (S, v) => { S.evade += v / 100; } });
// ---- Bewegung ----
regEffect({ id: 'flink', name: 'Flinkheit', cat: 'bewegung', desc: '+{v}% Lauftempo', tiers: [4, 7, 10], gear: ['armor'], stat: (S, v) => { S.speed *= 1 + v / 100; } });
regEffect({ id: 'akrobat', name: 'Akrobat', cat: 'bewegung', desc: '−{v}% Rollen-Abklingzeit', tiers: [10, 20, 30], gear: ['armor'], stat: (S, v) => { S.rollCd *= 1 - v / 100; } });
// ---- Artefakt & Essenz ----
regEffect({ id: 'abklingen', name: 'Abklingen', cat: 'artefakt', desc: '−{v}% Artefakt-Abklingzeit', tiers: [5, 9, 13], gear: ['armor'], stat: (S, v) => { S.cd += v / 100; } });
regEffect({ id: 'essenzfluss', name: 'Essenzfluss', cat: 'artefakt', desc: '+{v}% Essenzgewinn aus Kämpfen', tiers: [10, 20, 35], gear: ['armor', 'melee', 'ranged'], stat: (S, v) => { S.essGain += v / 100; } });

// ---- Nur für Einzigartige ----
regEffect({ id: 'sturmherr', name: 'Sturmherr', uniqueOnly: true, tiers: [60, 100, 150], gear: [], desc: 'Treffer rufen alle 1,5 s einen Blitz vom Himmel herab ({v}% Schaden).',
  onHit: (c) => { if (!EFX.atk(c) || !EFX.ready('sturmherr')) return; if (rnd() < 0.5) { EFX.cd('sturmherr', 1.5); const t = c.target; EFX.strike(t.x, t.y, t.z, c.dmg * c.v / 100, { r: 2.2 }); } } });
regEffect({ id: 'klingenwirbel', name: 'Klingenwirbel', uniqueOnly: true, tiers: [30, 50, 80], gear: [], desc: 'Jeder 6. Nahkampftreffer ruft 3 kreisende Klingen herbei ({v}% Schaden pro Treffer).',
  onHit: (c) => { if (c.kind !== 'melee' || !EFX.every('klingenwirbel', 6)) return; EFX.orbit({ id: 'klingenwirbel', mesh: 'fx_klinge', n: 3, r: 1.7, h: 0.95, speed: 5, life: 5, dmg: EFX.wdmg('melee') * c.v / 100, hitR: 0.8, tick: 0.5, col: [0.75, 0.9, 1], em: 0.9, scale: 1.1, tilt: 0.0, face: Math.PI / 2, trail: true }); AUDIO.play('magic', 0.4); } });
regEffect({ id: 'aschenherz', name: 'Aschenherz', uniqueOnly: true, tiers: [1, 1, 1], gear: [], desc: 'Einmal pro Auftrag erhebst du dich nach dem Tod mit 30% Leben aus der Asche.',
  stat: (S) => { S.flags.phoenix = true; } });
regEffect({ id: 'gravitas', name: 'Gravitas', uniqueOnly: true, tiers: [40, 70, 110], gear: [], desc: 'Alle 7 s zieht ein Sog Gegner heran und eine Druckwelle trifft sie ({v}% Schaden).',
  onTick: (c) => { const p = c.p; if (!EFX.ready('gravitas') || !EFX.every('gravitas_chk', 20)) return; if (enemiesNear(p.x, p.z, 7).length < 2) return; EFX.cd('gravitas', 7); EFX.pull(p.x, p.z, 7.5, 14); EFX.nova(p.x, p.y, p.z, 3.2, EFX.wdmg('melee') * c.v / 100, { knock: 5, col: [0.7, 0.4, 1], col2: [0.3, 0.15, 0.6], sound: 'magic' }); FX.ring(p.x, p.y + 0.8, p.z, 5, 24, { out: -3.5, life: 0.5, size: 0.2, col: [0.8, 0.5, 1], drag: 1 }); } });
