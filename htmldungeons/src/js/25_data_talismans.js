// Talismane (10): passive Boni mit 3 Stufen. desc mit {v}. stat(S, v) oder Hooks. Symbol: ICON_PAINT['tal:<icon>'] in 24a_icons_loot.js.
regTalisman({ id: 'eisenfaust', name: 'Eisenfaust', col: '#c0c8d0', tiers: [10, 18, 28], desc: 'Nahkampfschaden +{v}%', stat: (S, v) => { S.melee += v / 100; } });
regTalisman({ id: 'adlerauge', name: 'Adlerauge', col: '#e0c080', tiers: [10, 18, 28], desc: 'Fernkampfschaden +{v}%', stat: (S, v) => { S.ranged += v / 100; } });
regTalisman({ id: 'herzstein', name: 'Herzstein', col: '#ff6060', tiers: [1, 2, 3.5], desc: 'Regeneration +{v} LP/s außerhalb des Kampfes', stat: (S, v) => { S.regen += v; } });
regTalisman({ id: 'fuchsgeist', name: 'Fuchsgeist', col: '#80e0ff', tiers: [1, 1.5, 2], desc: 'Ein Geisterfuchs begleitet dich (Stärke ×{v})', stat: (S, v) => { (S.flags.companions = S.flags.companions || []).push({ kind: 'fox', slot: 'fuchs', power: v }); } });
regTalisman({ id: 'wolfszahn', name: 'Wolfszahn', col: '#d8d8e0', tiers: [1, 1.5, 2.2], desc: 'Ein treuer Wolf begleitet dich (Stärke ×{v})', stat: (S, v) => { (S.flags.companions = S.flags.companions || []).push({ kind: 'wolf', slot: 'wolfszahn', power: v }); } });
regTalisman({ id: 'kriegstrommel', name: 'Kriegstrommel', col: '#e0703a', tiers: [4, 7, 11], desc: 'Kritische Trefferchance +{v}%', stat: (S, v) => { S.crit += v / 100; } });
regTalisman({ id: 'steinherz', name: 'Steinherz', col: '#9aa8b8', tiers: [20, 40, 70], desc: 'Maximale Lebenspunkte +{v}', stat: (S, v) => { S.maxHp += v; } });
regTalisman({ id: 'sturmfeder', name: 'Sturmfeder', col: '#9affd8', tiers: [4, 7, 11], desc: 'Lauftempo +{v}%', stat: (S, v) => { S.speed *= 1 + v / 100; } });
regTalisman({ id: 'essenzquell', name: 'Essenzquell', col: '#c58aff', tiers: [0.4, 0.8, 1.4], desc: 'Essenz-Regeneration +{v} pro Sekunde', stat: (S, v) => { S.essRegen += v; } });
regTalisman({ id: 'kleeblatt', name: 'Glückskleeblatt', col: '#7ae06a', tiers: [10, 20, 35], desc: 'Beute-Glück +{v}% (bessere Gegenstände)', stat: (S, v) => { S.loot += v / 100; } });
