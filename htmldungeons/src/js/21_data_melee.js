// Nahkampf: Waffenfamilien (Combos) und Waffen. Eigene Namen und Designs.
// Familie: {name, combo:[{k: Animation, m: Schadensfaktor, t: Dauer s, arc, r: Reichweitenfaktor, aoe}], heavy}
const MELEE_FAM = {
  faust: { name: 'Fäuste', combo: [{ k: 'punch', m: 1, t: 0.3 }, { k: 'punch', m: 1, t: 0.3 }, { k: 'punch', m: 1.5, t: 0.4 }] },
  schwert: { name: 'Schwert', combo: [{ k: 'slash', m: 1, t: 0.42 }, { k: 'slash', m: 1, t: 0.42 }, { k: 'thrust', m: 1.6, t: 0.55, arc: 60, r: 1.25 }] },
  axt: { name: 'Axt', heavy: true, combo: [{ k: 'overhead', m: 1, t: 0.6 }, { k: 'slash', m: 1.1, t: 0.6 }, { k: 'overhead', m: 1.9, t: 0.8, aoe: 2.2 }] },
  hammer: { name: 'Hammer', heavy: true, combo: [{ k: 'overhead', m: 1, t: 0.75, aoe: 1.8 }, { k: 'overhead', m: 2.2, t: 0.95, aoe: 3.2 }] },
  dolche: { name: 'Dolche', combo: [{ k: 'stab2', m: 1, t: 0.24 }, { k: 'stab2', m: 1, t: 0.24 }, { k: 'stab2', m: 1.1, t: 0.24 }, { k: 'stab2', m: 1.5, t: 0.34 }] },
  speer: { name: 'Speer', combo: [{ k: 'thrust', m: 1, t: 0.45 }, { k: 'thrust', m: 1, t: 0.45 }, { k: 'thrust', m: 1.7, t: 0.6, r: 1.2 }] },
  sense: { name: 'Sense', combo: [{ k: 'spin', m: 1, t: 0.6, arc: 360 }, { k: 'spin', m: 1.4, t: 0.7, arc: 360 }] },
  stab: { name: 'Kampfstab', combo: [{ k: 'slash', m: 1, t: 0.4 }, { k: 'slash', m: 1, t: 0.4 }, { k: 'spin', m: 1.5, t: 0.6, arc: 360 }] },
  klauen: { name: 'Klauen', combo: [{ k: 'stab2', m: 1, t: 0.26 }, { k: 'stab2', m: 1, t: 0.26 }, { k: 'stab2', m: 1.6, t: 0.4 }] },
  keule: { name: 'Keule', heavy: true, combo: [{ k: 'slash', m: 1, t: 0.55 }, { k: 'overhead', m: 1.6, t: 0.7, aoe: 2 }] },
};
// Familienwerte als Standard übernehmen
const _regMeleeBase = regMelee;
regMelee = function (o) { const f = MELEE_FAM[o.fam] || MELEE_FAM.schwert; const model = o.model || (o.fam === 'keule' ? 'keule' : o.fam); return _regMeleeBase(Object.assign({ dual: o.fam === 'dolche' || o.fam === 'klauen', model }, o, { combo: o.combo || null })); };

regMelee({ id: 'kurzschwert', fam: 'schwert', name: 'Kurzschwert', dmg: 10, speed: 1.0, range: 2.3, arc: 120, knock: 3, desc: 'Ein ehrliches Schwert für ehrliche Arbeit.' });
regMelee({ id: 'breitschwert', fam: 'schwert', name: 'Breitschwert', dmg: 12, speed: 0.9, range: 2.5, arc: 130, knock: 3.5, desc: 'Breit, schwer und zuverlässig.' });
regMelee({ id: 'handbeil', fam: 'axt', name: 'Handbeil', dmg: 15, speed: 0.9, range: 2.4, arc: 140, knock: 4.5, desc: 'Spaltet Holz und Schilde.' });
regMelee({ id: 'schmiedehammer', fam: 'hammer', name: 'Schmiedehammer', dmg: 19, speed: 0.85, range: 2.5, arc: 160, knock: 6, desc: 'Gemacht für Amboss und Abenteuer.' });
regMelee({ id: 'zwillingsklingen', fam: 'dolche', name: 'Zwillingsklingen', dmg: 6, speed: 1.15, range: 1.9, arc: 90, knock: 1.5, crit: 0.08, desc: 'Zwei Klingen, ein Gedanke.' });
regMelee({ id: 'jagdspeer', fam: 'speer', name: 'Jagdspeer', dmg: 11, speed: 1.0, range: 3.4, arc: 45, knock: 3, desc: 'Hält Wölfe und Ärger auf Abstand.' });
regMelee({ id: 'erntesense', fam: 'sense', name: 'Erntesense', dmg: 12, speed: 0.95, range: 2.6, arc: 360, knock: 3, desc: 'Für Korn und Verderbte gleichermaßen.' });
regMelee({ id: 'wanderstab', fam: 'stab', name: 'Wanderstab', dmg: 9, speed: 1.05, range: 2.6, arc: 130, knock: 3.5, desc: 'Stützt müde Beine und trifft harte Köpfe.' });
regMelee({ id: 'eisenklauen', fam: 'klauen', name: 'Eisenklauen', dmg: 7, speed: 1.15, range: 1.8, arc: 100, knock: 1.5, crit: 0.12, desc: 'Scharf wie Katzenkrallen, nur größer.' });
regMelee({ id: 'sonnenklinge', fam: 'schwert', unique: true, name: 'Sonnenklinge', dmg: 13, speed: 1.0, range: 2.4, arc: 120, knock: 3, col: { metal: '#ffd27a', glow: '#ffb040', em: 0.6, acc: '#ff8030' }, trail: [1, 0.7, 0.3], fixed: [{ e: 'glut', v: 45 }], desc: 'Geschmiedet im ersten Morgenlicht.' });
