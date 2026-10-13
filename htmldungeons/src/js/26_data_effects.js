// Eigenschaften (Effekte) auf Ausrüstung. gear: ['melee','ranged','armor']. tiers: Werte I/II/III. uniqueOnly: nur fest an Einzigartigen.
// stat(S, v): Werte ändern. Hooks: onHit(ctx) {src,target,dmg (änderbar),kind,crit,final}, onKill(ctx), onHurt(ctx){dmg änderbar}, onRoll, onArtifact, onPotion, onTick(ctx{dt}), onShoot(ctx{extra,pierce,status,dmg}), onFinal, onJumpAttack, onCrit, onDodge, onLowHp
regEffect({ id: 'schaerfe', name: 'Schärfe', desc: '+{v}% Nahkampfschaden', tiers: [10, 20, 30], gear: ['melee'], stat: (S, v) => { S.melee += v / 100; } });
regEffect({ id: 'kritisch', name: 'Kritisch', desc: '+{v}% kritische Trefferchance', tiers: [5, 10, 15], gear: ['melee', 'ranged'], stat: (S, v) => { S.crit += v / 100; } });
regEffect({ id: 'wucht', name: 'Wucht', desc: '+{v}% Rückstoß', tiers: [30, 60, 100], gear: ['melee', 'ranged'], stat: (S, v) => { S.knock += v / 100; } });
regEffect({ id: 'glut', name: 'Glut', desc: '{v}% Chance, Gegner in Brand zu setzen', tiers: [15, 25, 40], gear: ['melee', 'ranged'], onHit: (c) => { if ((c.kind === 'melee' || c.kind === 'ranged') && rnd() < c.v / 100) c.target.addStatus('burn', 3, c.dmg * 0.3, c.src); } });
regEffect({ id: 'raureif', name: 'Raureif', desc: '{v}% Chance, Gegner zu verlangsamen', tiers: [15, 25, 40], gear: ['melee', 'ranged'], onHit: (c) => { if ((c.kind === 'melee' || c.kind === 'ranged') && rnd() < c.v / 100) c.target.addStatus('slow', 2.5, 1, c.src); } });
regEffect({ id: 'funkenflug', name: 'Funkenflug', desc: '{v}% Chance auf Kettenblitz', tiers: [10, 18, 28], gear: ['melee', 'ranged'], onHit: (c) => { if ((c.kind === 'melee' || c.kind === 'ranged') && rnd() < c.v / 100) chainLightning(c.src, c.target, c.dmg * 0.5, 3, { src: c.src }); } });
regEffect({ id: 'lebensraub', name: 'Lebensraub', desc: 'Heilt {v}% des Nahkampfschadens', tiers: [2, 4, 6], gear: ['melee'], stat: (S, v) => { S.lifesteal += v / 100; } });
regEffect({ id: 'henker', name: 'Henker', desc: '+{v}% Schaden gegen geschwächte Gegner (unter 30% Leben)', tiers: [25, 40, 60], gear: ['melee', 'ranged'], onHit: (c) => { if (c.target.hp / c.target.maxHp < 0.3) c.dmg *= 1 + c.v / 100; } });
regEffect({ id: 'schutz', name: 'Schutz', desc: '−{v}% erlittener Schaden', tiers: [4, 7, 10], gear: ['armor'], stat: (S, v) => { S.red += v / 100; } });
regEffect({ id: 'lebenskraft', name: 'Lebenskraft', desc: '+{v} maximale Lebenspunkte', tiers: [15, 30, 50], gear: ['armor'], stat: (S, v) => { S.maxHp += v; } });
regEffect({ id: 'flink', name: 'Flinkheit', desc: '+{v}% Lauftempo', tiers: [4, 7, 10], gear: ['armor'], stat: (S, v) => { S.speed *= 1 + v / 100; } });
regEffect({ id: 'akrobat', name: 'Akrobat', desc: '−{v}% Rollen-Abklingzeit', tiers: [10, 20, 30], gear: ['armor'], stat: (S, v) => { S.rollCd *= 1 - v / 100; } });
regEffect({ id: 'abklingen', name: 'Abklingen', desc: '−{v}% Artefakt-Abklingzeit', tiers: [5, 9, 13], gear: ['armor'], stat: (S, v) => { S.cd += v / 100; } });
regEffect({ id: 'praezision', name: 'Präzision', desc: '+{v}% Fernkampfschaden', tiers: [10, 20, 30], gear: ['ranged'], stat: (S, v) => { S.ranged += v / 100; } });
regEffect({ id: 'mehrfach', name: 'Mehrfachschuss', desc: '{v}% Chance auf zwei Zusatzpfeile', tiers: [15, 25, 40], gear: ['ranged'], onShoot: (c) => { if (rnd() < c.v / 100) c.extra += 2; } });
regEffect({ id: 'schnellladen', name: 'Schnellladen', desc: '+{v}% Pfeil-Nachschub', tiers: [25, 45, 70], gear: ['ranged', 'armor'], stat: (S, v) => { S.ammoRegen *= 1 + v / 100; } });
regEffect({ id: 'feuerfest', name: 'Feuerfest', desc: '−{v}% Feuerschaden', tiers: [20, 35, 50], gear: ['armor'], stat: (S, v) => { S.fireRes += v / 100; } });
