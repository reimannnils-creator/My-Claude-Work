// Talismane: passive Boni mit 3 Stufen. desc mit {v}. stat(S, v) oder Hooks.
regTalisman({ id: 'eisenfaust', name: 'Eisenfaust', col: '#c0c8d0', tiers: [10, 18, 28], desc: 'Nahkampfschaden +{v}%', stat: (S, v) => { S.melee += v / 100; } });
regTalisman({ id: 'adlerauge', name: 'Adlerauge', col: '#e0c080', tiers: [10, 18, 28], desc: 'Fernkampfschaden +{v}%', stat: (S, v) => { S.ranged += v / 100; } });
regTalisman({ id: 'herzstein', name: 'Herzstein', col: '#ff6060', tiers: [1, 2, 3.5], desc: 'Regeneration +{v} LP/s außerhalb des Kampfes', stat: (S, v) => { S.regen += v; } });
regTalisman({ id: 'fuchsgeist', name: 'Fuchsgeist', col: '#80e0ff', tiers: [1, 1.5, 2], desc: 'Ein Geisterfuchs begleitet dich (Stärke ×{v})', stat: (S, v) => { (S.flags.companions = S.flags.companions || []).push({ kind: 'fox', slot: 'fuchs', power: v }); } });
