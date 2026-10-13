// Fernkampfwaffen. Eigene Namen und Designs.
// {id, name, model:'bogen'|'langbogen'|'armbrust', dmg, speed (Pfeiltempo), charge (s, 0 = Armbrust), reload, pierce, shots, spread, proj:'arrow'|'bolt', unique, fixed:[{e,v}], col, desc}
regRanged({ id: 'jagdbogen_alt', name: 'Alter Jagdbogen', model: 'bogen', dmg: 8, speed: 32, charge: 0.45, desc: 'Hat schon viele Hasen verfehlt.' });
regRanged({ id: 'langbogen', name: 'Langbogen', model: 'langbogen', dmg: 15, speed: 46, charge: 0.95, pierce: 1, desc: 'Weitreichend, voll gespannt verheerend.' });
regRanged({ id: 'armbrust', name: 'Armbrust', model: 'armbrust', dmg: 20, speed: 40, charge: 0, reload: 0.9, pierce: 2, proj: 'bolt', desc: 'Schwerer Bolzen, durchschlägt Gegner.' });
regRanged({ id: 'sturmbogen', name: 'Sturmbogen', unique: true, model: 'bogen', dmg: 11, speed: 38, charge: 0.5, col: { wood: '#5a6a8a', acc: '#a0c0ff', em: 0.4 }, fixed: [{ e: 'funkenflug', v: 30 }], desc: 'Die Sehne knistert vor Spannung.' });
