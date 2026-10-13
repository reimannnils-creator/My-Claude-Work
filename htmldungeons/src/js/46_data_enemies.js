// Gegnerdaten: 35 eigene Gegner. Werte sind Basiswerte (Stufe 1); die Mission skaliert sie.

// --- Grünwacht-Auen ---
regEnemy({ id: 'moderling', name: 'Moderling', ai: 'melee', hp: 34, dmg: 7, speed: 2.7, xp: 7, gold: 1, loot: 0.05, pitch: 0.8,
  model: () => humanoidDef({ skin: '#7a9a5a', shirt: '#4a5a3a', sleeve: '#5a6a44', pants: '#3a3a2a', shoes: '#2a2a1a', eyes: '#d0ff60', eyeEm: 1, hair: '#3a4a2a', nose: '#6a8a4a' }), anim: { zombie: true }, debris: [[0.45, 0.55, 0.3]], atk: { range: 1.5, cd: 1.5, windup: 0.55, arc: 90, knock: 3 } });
regEnemy({ id: 'knochenschuetze', name: 'Knochenschütze', ai: 'ranged', hp: 26, dmg: 6, speed: 2.9, xp: 8, gold: 1, loot: 0.06, keep: 9, pitch: 1.3,
  model: () => humanoidDef({ thin: true, skin: '#e8e2d0', shirt: '#d8d2c0', sleeve: '#e0dac8', pants: '#c8c2b0', shoes: '#b8b2a0', eyes: '#202020', ribs: '#a8a290', skinMat: 'bone', shirtMat: 'bone', pantsMat: 'bone' }), weapon: 'bogen', weaponCol: { wood: '#6a5a4a' }, debris: [[0.9, 0.88, 0.8]],
  proj: { kind: 'arrow', speed: 24, cd: 2.2, windup: 0.75, grav: 4 } });
regEnemy({ id: 'zuendkaefer', name: 'Zündkäfer', ai: 'bomber', hp: 22, dmg: 9, speed: 3.6, xp: 7, gold: 1, loot: 0.04, fuseT: 1.2, blast: 3.2, blastCol: [1, 0.6, 0.2], noDropOnBlast: true, pitch: 1.4,
  model: () => bugDef({ legs: 6, scale: 0.9, col: '#3a5a2a', col2: '#ff7a2a', shellEm: 0.6, eyes: '#ffe040', eyeCount: 2 }), debris: [[0.3, 0.5, 0.2], [1, 0.5, 0.2]] });
regEnemy({ id: 'wildschwein', name: 'Verderbtes Wildschwein', ai: 'brute', charge: true, hp: 46, dmg: 9, speed: 3.4, radius: 0.55, height: 1.0, xp: 9, gold: 1, loot: 0.05, pitch: 0.7,
  model: () => quadDef({ col: '#6a4a3a', col2: '#4a3020', eyes: '#ff4040', eyeEm: 1, tusks: '#f0e8d8' }), debris: [[0.4, 0.3, 0.2]], atk: { range: 1.4, cd: 1.6, windup: 0.5, arc: 70, knock: 6 } });
regEnemy({ id: 'springspinne', name: 'Springspinne', ai: 'leaper', hp: 28, dmg: 7, speed: 4.4, radius: 0.55, height: 0.8, xp: 8, gold: 1, loot: 0.05, pitch: 1.5,
  model: () => bugDef({ scale: 0.95, col: '#3a3036', col2: '#5a3a3a', eyes: '#ff3030', eyeCount: 4, pincers: '#2a2024' }), debris: [[0.25, 0.2, 0.22]], atk: { range: 1.3, cd: 2.2, windup: 0.45, arc: 80, knock: 3, leapR: 7 } });
regEnemy({ id: 'steinbrecher', name: 'Steinbrecher', ai: 'brute', charge: true, hp: 160, dmg: 16, speed: 2.2, radius: 0.85, height: 2.6, xp: 30, gold: 4, loot: 0.25, knockRes: 0.7, pitch: 0.6,
  model: () => golemDef({ scale: 0.9, col: '#8a8478', col2: '#5a7a3a', glow: '#ffb040' }), debris: [[0.55, 0.52, 0.48]], atk: { range: 2.2, cd: 2.2, windup: 0.9, arc: 120, knock: 8, aoe: true } });
// --- Nebelforst ---
regEnemy({ id: 'nachtfalter', name: 'Nachtfalter', ai: 'flyer', fly: true, hover: 2.2, hp: 18, dmg: 5, speed: 5, radius: 0.4, height: 0.8, xp: 6, gold: 1, loot: 0.03, pitch: 1.6,
  model: () => flyerDef({ col: '#4a3a5a', wing: '#8a6aa0', eyes: '#ffe080', wingEm: 0.2, scale: 0.8 }), debris: [[0.5, 0.4, 0.6]], atk: { cd: 2.2 } });
regEnemy({ id: 'pilzling', name: 'Pilzling', ai: 'caster', spell: 'poisonCloud', castT: 1.2, cd: 5, keep: 7, hp: 30, dmg: 6, speed: 2.4, xp: 9, gold: 1, loot: 0.06, spellCol: [0.5, 1, 0.3],
  model: () => humanoidDef({ scale: 0.8, skin: '#e8d8c0', shirt: '#d8c8b0', pants: '#c0b098', head: 0.5, hat: 'kappe', hatCol: '#c03a3a', eyes: '#2a2a2a', glowCore: '#a0ff60' }), debris: [[0.8, 0.2, 0.2], [0.9, 0.85, 0.75]] });
regEnemy({ id: 'waldschrat', name: 'Waldschrat', ai: 'summoner', minion: 'moderling', minionCount: 2, maxMinions: 4, cd: 7, spell: 'circle', spellCol: [0.6, 1, 0.3], hp: 140, dmg: 12, speed: 2.3, radius: 0.9, height: 3.0, xp: 30, gold: 4, loot: 0.25, knockRes: 0.6,
  model: () => treantDef({ scale: 0.75, col: '#4a3324', leaf: '#2f6a3a', glow: '#c0ff60' }), debris: [[0.35, 0.25, 0.15], [0.2, 0.45, 0.2]] });
// --- Glutschlucht ---
regEnemy({ id: 'sandling', name: 'Sandling', ai: 'melee', hp: 38, dmg: 8, speed: 3.0, xp: 8, gold: 1, loot: 0.05, teleporter: false,
  model: () => humanoidDef({ skin: '#d6b878', shirt: '#c8a868', sleeve: '#d0b070', pants: '#b8985a', shoes: '#a8884a', eyes: '#ff8a20', eyeEm: 1.2, hood: '#a8884a', hoodOpen: true }), weapon: 'keule', weaponCol: { wood: '#8a6a3a' }, debris: [[0.85, 0.72, 0.45]], atk: { range: 1.7, cd: 1.4, windup: 0.5, arc: 100, knock: 4 } });
regEnemy({ id: 'skorpion', name: 'Glutskorpion', ai: 'melee', hp: 44, dmg: 9, speed: 3.4, radius: 0.6, height: 0.9, xp: 10, gold: 2, loot: 0.06,
  model: () => bugDef({ legs: 6, scale: 1.1, col: '#8a3a1a', col2: '#c86a2a', eyes: '#ffe040', eyeCount: 2, pincers: '#a0401a' }), debris: [[0.6, 0.25, 0.1]], atk: { range: 1.6, cd: 1.3, windup: 0.45, arc: 80, knock: 3 }, init: (e) => { e.onHitPlayer = (p) => p.addStatus('poison', 3, e.dmg * 0.25, e); } });
regEnemy({ id: 'aschenpriester', name: 'Aschenpriester', ai: 'caster', spell: 'meteor', castT: 1.3, cd: 4.5, keep: 9, hp: 36, dmg: 9, speed: 2.5, xp: 12, gold: 2, loot: 0.08, spellCol: [1, 0.5, 0.2],
  model: () => humanoidDef({ skin: '#5a4a4a', shirt: '#7a2a1a', sleeve: '#8a3a2a', pants: '#3a1a1a', robe: '#6a2a1a', hood: '#4a1a10', hoodFace: '#100808', eyes: '#ff6a20', eyeEm: 2 }), weapon: 'stab', weaponCol: { glow: '#ff7a30', wood: '#3a2a20' }, debris: [[0.5, 0.2, 0.15]] });
// --- Frostgipfel ---
regEnemy({ id: 'frostling', name: 'Frostling', ai: 'melee', hp: 40, dmg: 8, speed: 2.8, xp: 9, gold: 1, loot: 0.05, pitch: 1.1,
  model: () => humanoidDef({ skin: '#a8c8e0', shirt: '#88a8c8', sleeve: '#98b8d8', pants: '#6a88a8', shoes: '#5a7898', eyes: '#80f0ff', eyeEm: 1.5, skinMat: 'crystal' }), weapon: 'axt', weaponCol: { metal: '#c0e8ff', em: 0.3 }, debris: [[0.7, 0.85, 1]], atk: { range: 1.7, cd: 1.5, windup: 0.55, arc: 100, knock: 3 }, init: (e) => { e.onHitPlayer = (p) => p.addStatus('slow', 1.5, 1, e); } });
regEnemy({ id: 'eisschuetze', name: 'Eisschütze', ai: 'ranged', keep: 10, hp: 28, dmg: 7, speed: 2.8, xp: 9, gold: 1, loot: 0.06,
  model: () => humanoidDef({ thin: true, skin: '#c8d8e8', shirt: '#a8c0d8', pants: '#8aa0b8', hood: '#e8f0ff', hoodFace: '#203040', eyes: '#80f0ff', eyeEm: 1.5 }), weapon: 'bogen', weaponCol: { wood: '#a0c0e0', acc: '#e0f8ff' }, debris: [[0.8, 0.9, 1]],
  proj: { kind: 'orb', speed: 20, cd: 2.4, windup: 0.8, col: [0.7, 0.9, 1], size: 0.25, status: [['slow', 2, 1]], sound: 'ice' } });
regEnemy({ id: 'wolf', name: 'Frostwolf', ai: 'leaper', hp: 32, dmg: 7, speed: 5.0, radius: 0.5, height: 0.95, xp: 8, gold: 1, loot: 0.04, pitch: 1.2,
  model: () => quadDef({ col: '#c8d4e0', col2: '#e8f0ff', eyes: '#60c0ff', eyeEm: 1 }), debris: [[0.85, 0.9, 0.95]], atk: { range: 1.4, cd: 1.6, windup: 0.4, arc: 80, knock: 3, leapR: 8 } });
regEnemy({ id: 'eisgolem', name: 'Eisgolem', ai: 'brute', hp: 190, dmg: 17, speed: 2.0, radius: 0.9, height: 2.7, xp: 32, gold: 4, loot: 0.25, knockRes: 0.75,
  model: () => golemDef({ scale: 0.95, col: '#a0c8e8', col2: '#e8f4ff', glow: '#60e0ff', spikes: '#c8f0ff', spikeEm: 0.6 }), debris: [[0.7, 0.85, 1]], atk: { range: 2.3, cd: 2.3, windup: 0.95, arc: 140, knock: 8, aoe: true }, init: (e) => { e.onHitPlayer = (p) => p.addStatus('slow', 2.5, 1, e); } });
// --- Moorgrund ---
regEnemy({ id: 'moorleiche', name: 'Moorleiche', ai: 'melee', hp: 46, dmg: 8, speed: 2.4, xp: 9, gold: 1, loot: 0.05, pitch: 0.7,
  model: () => humanoidDef({ skin: '#5a6a3a', shirt: '#3a4a2a', sleeve: '#4a5a32', pants: '#2a3020', shoes: '#1a2010', eyes: '#c0ff40', eyeEm: 1.2, hair: '#2a3a1a', longHair: true }), anim: { zombie: true }, debris: [[0.35, 0.45, 0.2]], atk: { range: 1.5, cd: 1.6, windup: 0.6, arc: 90, knock: 3 }, init: (e) => { e.onHitPlayer = (p) => p.addStatus('poison', 3, e.dmg * 0.2, e); } });
regEnemy({ id: 'giftspucker', name: 'Giftspucker', ai: 'ranged', keep: 8, hp: 30, dmg: 7, speed: 2.4, radius: 0.5, height: 1.0, xp: 9, gold: 1, loot: 0.06,
  model: () => slimeDef({ col: '#6a9a3a', eyes: '#ffe040', eyeEm: 1, scale: 0.9, core: '#c0ff60', coreEm: 0.8 }), debris: [[0.4, 0.6, 0.2]],
  proj: { kind: 'orb', speed: 14, cd: 2.4, windup: 0.6, grav: 9, col: [0.5, 1, 0.2], size: 0.3, sound: 'whoosh', onEnd: (p, e) => spawnZone({ x: p.x, y: G.run.world.groundAt(p.x, p.z, p.y + 1), z: p.z, r: 1.8, life: 3.5, team: TEAM.HERO, tick: 0.5, decal: { type: 1, col: [0.4, 0.9, 0.2], a: 0.45, p: 1 }, onTick: (o) => o.addStatus('poison', 2, e.dmg * 0.25, e) }) } });
regEnemy({ id: 'schleim', name: 'Sumpfschleim', ai: 'melee', hp: 40, dmg: 7, speed: 2.6, radius: 0.5, height: 1.0, xp: 7, gold: 1, loot: 0.04,
  model: () => slimeDef({ col: '#5a8a3a', eyes: '#1a1a1a', scale: 1.0 }), debris: [[0.35, 0.55, 0.2]], atk: { range: 1.3, cd: 1.4, windup: 0.5, arc: 360, knock: 4 },
  onDeath: (e) => { if (e.scale > 0.7 && !e.noSplit) for (let i = 0; i < 2; i++) { const m = spawnEnemy('schleim_klein', e.x + rnd.range(-0.6, 0.6), e.z + rnd.range(-0.6, 0.6), { aggro: true, noDrops: true }); } } });
regEnemy({ id: 'schleim_klein', name: 'Schleimchen', ai: 'melee', hp: 14, dmg: 4, speed: 3.2, radius: 0.3, height: 0.5, xp: 2, gold: 0, loot: 0, scale: 0.55,
  model: () => slimeDef({ col: '#6a9a4a', eyes: '#1a1a1a', scale: 1.0 }), debris: [[0.4, 0.6, 0.25]], atk: { range: 1.0, cd: 1.2, windup: 0.4, arc: 360, knock: 2 } });
regEnemy({ id: 'moorhexe_min', name: 'Sumpfhexe', ai: 'summoner', minion: 'schleim', minionCount: 2, maxMinions: 4, cd: 7, spell: 'poisonCloud', spellCol: [0.5, 1, 0.3], hp: 120, dmg: 11, speed: 2.4, xp: 28, gold: 4, loot: 0.25,
  model: () => humanoidDef({ skin: '#8aa86a', shirt: '#3a4a2a', robe: '#3a4a2a', pants: '#2a3020', hat: 'spitz', hatCol: '#2a3a2a', nose: '#7a985a', eyes: '#c0ff40', eyeEm: 1.5, hair: '#5a6a5a', longHair: true }), weapon: 'stab', weaponCol: { glow: '#a0ff40' }, debris: [[0.4, 0.5, 0.25]] });
// --- Kristallhöhlen ---
regEnemy({ id: 'kristallkaefer', name: 'Kristallkäfer', ai: 'melee', hp: 42, dmg: 8, speed: 3.0, radius: 0.55, height: 0.8, xp: 9, gold: 2, loot: 0.06, knockRes: 0.3,
  model: () => bugDef({ legs: 6, col: '#2a2a3a', col2: '#60c0ff', shellEm: 0.7, eyes: '#80e0ff', eyeCount: 2 }), debris: [[0.4, 0.75, 1]], atk: { range: 1.4, cd: 1.4, windup: 0.5, arc: 80, knock: 3 } });
regEnemy({ id: 'hoehlenspinne', name: 'Höhlenspinne', ai: 'leaper', hp: 26, dmg: 7, speed: 4.6, radius: 0.5, height: 0.7, xp: 8, gold: 1, loot: 0.05, pitch: 1.6,
  model: () => bugDef({ scale: 0.8, col: '#2a3a3a', col2: '#3a5a5a', eyes: '#40ffc0', eyeCount: 6 }), debris: [[0.2, 0.3, 0.3]], atk: { range: 1.2, cd: 2.0, windup: 0.4, arc: 80, knock: 2, leapR: 7 }, init: (e) => { e.onHitPlayer = (p) => p.addStatus('poison', 2.5, e.dmg * 0.25, e); } });
regEnemy({ id: 'fledermaus', name: 'Höhlenfledermaus', ai: 'flyer', fly: true, hover: 2.0, hp: 14, dmg: 5, speed: 5.5, radius: 0.35, height: 0.6, xp: 5, gold: 1, loot: 0.02, pitch: 1.8,
  model: () => flyerDef({ col: '#3a3030', wing: '#4a3a3a', eyes: '#ff4040', scale: 0.7 }), debris: [[0.25, 0.2, 0.2]], atk: { cd: 1.8 } });
regEnemy({ id: 'splitterling', name: 'Splitterling', ai: 'ranged', keep: 8, hp: 30, dmg: 8, speed: 3.0, xp: 10, gold: 2, loot: 0.07, teleportAI: true,
  model: () => wraithDef({ col: '#4a3a7a', hood: '#6a4aa0', eyes: '#ff80ff' }), debris: [[0.6, 0.4, 0.9]], fly: false,
  proj: { kind: 'orb', speed: 16, cd: 2.0, windup: 0.6, col: [1, 0.5, 1], size: 0.28, count: 3, spread: 0.2, sound: 'magic' }, init: (e) => { e.teleporter = true; } });
regEnemy({ id: 'kristallgolem', name: 'Kristallgolem', ai: 'brute', charge: true, hp: 200, dmg: 18, speed: 2.1, radius: 0.9, height: 2.7, xp: 34, gold: 5, loot: 0.28, knockRes: 0.75,
  model: () => golemDef({ scale: 0.95, col: '#3a3a5a', col2: '#5a8ad0', glow: '#80e0ff', spikes: '#80d8ff', spikeEm: 1 }), debris: [[0.5, 0.75, 1]], atk: { range: 2.3, cd: 2.2, windup: 0.9, arc: 140, knock: 8, aoe: true } });
// --- Prismawelt ---
regEnemy({ id: 'prismling', name: 'Prismling', ai: 'melee', hp: 40, dmg: 9, speed: 3.6, xp: 10, gold: 2, loot: 0.06, pitch: 1.4,
  model: () => humanoidDef({ thin: true, skin: '#c8a0f0', shirt: '#80e0d0', sleeve: '#a0f0e0', pants: '#6a5aa0', shoes: '#5a4a90', eyes: '#ffffff', eyeEm: 2, skinMat: 'crystal', horns: '#f0a0e0' }), weapon: 'dolche', weaponCol: { metal: '#f0a0ff', em: 0.6 }, offhand: 'dolche', debris: [[0.8, 0.6, 1], [0.5, 0.9, 0.85]], atk: { range: 1.5, cd: 1.0, windup: 0.4, arc: 90, knock: 2 } });
regEnemy({ id: 'irrlicht', name: 'Irrlicht', ai: 'flyer', fly: true, hover: 1.8, hp: 22, dmg: 7, speed: 4.5, radius: 0.35, height: 0.8, xp: 8, gold: 1, loot: 0.04,
  model: () => wraithDef({ scale: 0.55, col: '#80e0ff', hood: '#c0f0ff', eyes: '#ffffff' }), debris: [[0.6, 0.9, 1]], atk: { cd: 2.5 }, proj: { kind: 'orb', speed: 13, cd: 3, col: [0.6, 0.9, 1], size: 0.22, homing: 1.2, sound: 'magic' } });
regEnemy({ id: 'hueter', name: 'Prismahüter', ai: 'caster', spell: 'shieldAllies', castT: 1.0, cd: 6, keep: 8, hp: 50, dmg: 8, speed: 2.5, xp: 14, gold: 2, loot: 0.08,
  model: () => humanoidDef({ skin: '#a0f0e0', shirt: '#5a4aa0', robe: '#5a4aa0', pants: '#3a2a6a', hat: 'krone', hatCol: '#ff90f0', eyes: '#ffffff', eyeEm: 2, glowCore: '#80ffe0' }), weapon: 'stab', weaponCol: { glow: '#ff90f0' }, debris: [[0.6, 0.9, 0.85]] });
regEnemy({ id: 'prismawaechter', name: 'Prismawächter', ai: 'brute', hp: 210, dmg: 18, speed: 2.4, radius: 0.9, height: 2.7, xp: 36, gold: 5, loot: 0.3, knockRes: 0.75,
  model: () => golemDef({ scale: 0.95, col: '#6a5aa0', col2: '#80e0d0', glow: '#ff90f0', spikes: '#f0a0e0', spikeEm: 0.8 }), debris: [[0.6, 0.5, 0.9]], atk: { range: 2.3, cd: 2.0, windup: 0.85, arc: 140, knock: 8, aoe: true } });
// --- Aschenzitadelle ---
regEnemy({ id: 'aschenritter', name: 'Aschenritter', ai: 'melee', hp: 70, dmg: 12, speed: 2.7, xp: 14, gold: 2, loot: 0.08, knockRes: 0.4,
  model: () => humanoidDef({ skin: '#3a3030', shirt: '#4a4448', sleeve: '#3a3438', pants: '#2a2428', shoes: '#1a1418', helmet: '#4a4448', crest: '#c03020', shoulders: '#5a5458', eyes: '#ff6020', eyeEm: 2, shirtMat: 'plate', pantsMat: 'chain' }), weapon: 'schwert', weaponCol: { metal: '#5a5458', acc: '#c04020' }, offhand: 'schild', debris: [[0.3, 0.28, 0.3]], atk: { range: 1.8, cd: 1.4, windup: 0.55, arc: 110, knock: 4 } });
regEnemy({ id: 'glutling', name: 'Glutling', ai: 'bomber', hp: 26, dmg: 10, speed: 3.8, xp: 8, gold: 1, loot: 0.04, fuseT: 1.0, blast: 3.0, blastCol: [1, 0.4, 0.1], noDropOnBlast: true,
  model: () => slimeDef({ col: '#ff6a20', core: '#ffe080', coreEm: 1.5, em: 0.5, eyes: '#1a0a00', scale: 0.8 }), debris: [[1, 0.5, 0.1]], init: (e) => { e.auraCol = null; } });
regEnemy({ id: 'hoellenhund', name: 'Höllenhund', ai: 'leaper', hp: 120, dmg: 15, speed: 5.0, radius: 0.7, height: 1.3, xp: 30, gold: 4, loot: 0.25, knockRes: 0.5,
  model: () => quadDef({ scale: 1.5, col: '#2a1a18', col2: '#ff6020', eyes: '#ffb020', eyeEm: 2 }), debris: [[0.2, 0.1, 0.1], [1, 0.4, 0.1]], atk: { range: 1.8, cd: 1.5, windup: 0.5, arc: 90, knock: 5, leapR: 9 }, init: (e) => { e.onHitPlayer = (p) => p.addStatus('burn', 3, e.dmg * 0.2, e); } });
// --- Sonderobjekte ---
regEnemy({ id: 'verderbniskristall', name: 'Verderbniskristall', ai: 'spawner', hp: 160, dmg: 0, speed: 0, radius: 0.9, height: 3.2, xp: 25, gold: 6, loot: 0.6, knockRes: 1, aggroR: 16,
  model: () => mkDef([{ n: 'root', piv: [0, 0, 0] }, { n: 'base', p: 'root', off: [0, 0.3, 0], s: [1.8, 0.6, 1.8], c: '#2a1a3a', m: 'stone' }, { n: 'c1', p: 'root', piv: [0, 0.6, 0], off: [0, 1.2, 0], s: [0.7, 2.4, 0.7], c: '#c040ff', em: 1.2, m: 'crystal' }, { n: 'c2', p: 'root', piv: [0.45, 0.5, 0.2], off: [0, 0.7, 0], s: [0.4, 1.4, 0.4], c: '#a030e0', em: 1.0, m: 'crystal' }, { n: 'c3', p: 'root', piv: [-0.4, 0.5, -0.3], off: [0, 0.6, 0], s: [0.45, 1.2, 0.45], c: '#d060ff', em: 1.0, m: 'crystal' }]),
  debris: [[0.8, 0.3, 1], [0.3, 0.15, 0.4]], init: (e) => { e.noGrav = false; e.knockRes = 1; e.data.spawnT = 2; } });
regEnemy({ id: 'nest', name: 'Gegnernest', ai: 'spawner', hp: 90, dmg: 0, speed: 0, radius: 0.8, height: 1.2, xp: 12, gold: 3, loot: 0.3, knockRes: 1, aggroR: 12, nestSpawn: true,
  model: () => mkDef([{ n: 'root', piv: [0, 0, 0] }, { n: 'base', p: 'root', off: [0, 0.4, 0], s: [1.4, 0.8, 1.4], c: '#4a3a2a', m: 'bark' }, { n: 'egg', p: 'root', piv: [0, 0.8, 0], off: [0, 0.2, 0], s: [0.6, 0.5, 0.6], c: '#c0ff80', em: 0.6, m: 'slime' }]), debris: [[0.4, 0.3, 0.2]] });
regEnemy({ id: 'trainingspuppe', name: 'Trainingspuppe', ai: 'passive', hp: 400, dmg: 0, speed: 0, radius: 0.5, height: 1.9, xp: 0, gold: 0, loot: 0, knockRes: 1,
  model: () => humanoidDef({ skin: '#c8a878', shirt: '#b89868', sleeve: '#a88858', pants: '#8a6a3a', shoes: '#6a4a2a', eyes: '#3a2a1a', skinMat: 'cloth', shirtMat: 'cloth' }) });

// Spawner-KI (Kristalle, Nester): ruft regelmäßig Gegner
ENEMY_AI.spawner = {
  update(e, dt) {
    e.yaw += dt * 0.3;
    if (!e.aggro) return [0, 0];
    e.data.spawnT = (e.data.spawnT ?? 2) - dt;
    const mine = e.run.entities.filter((x) => x.alive && x.summoner === e).length;
    if (e.data.spawnT <= 0 && mine < (e.type.nestSpawn ? 3 : 4)) {
      e.data.spawnT = e.type.nestSpawn ? 5 : 6;
      const pool = G.run.bio.enemies.filter((id) => ENEMIES[id] && !ENEMIES[id].boss && ENEMIES[id].hp < 100);
      const a = rnd() * TAU, x = e.x + Math.cos(a) * 2.2, z = e.z + Math.sin(a) * 2.2;
      const m = spawnEnemy(rnd.pick(pool.length ? pool : ['moderling']), x, z, { spawnFx: true, aggro: true, noDrops: true });
      if (m) { m.summoner = e; m.roomId = e.roomId; }
      FX.burst(e.x, e.y + 2, e.z, 10, { speed: 3, life: 0.6, size: 0.2, col: [0.9, 0.4, 1], up: 1 });
    }
    return [0, 0];
  },
};
