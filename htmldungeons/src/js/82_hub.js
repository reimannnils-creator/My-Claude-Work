// Lager Lichtwacht: lebendiges Dorf mit Händlern, Kartenzelt, Leuchtfeuer, Portal.
// Gelände, Gebäude, Ausstattung und Kollision: 83_hub_welt.js; Mesh-Baukasten: 83_hub_kit.js, 83_hub_kit_bauten.js.

class MapTable extends Prop {
  constructor(x, y, z, o = {}) { super('maptable', x, y, z, o); this.interact = () => UI.open('worldmap'); this.iRange = 2.8; }
  get prompt() { return 'Kartentisch: Mission wählen'; }
  draw(R) {
    if (!R.pushMeshAt('hub_kartentisch', this.x, this.y, this.z, this.yaw)) {
      R.pushCube(this.x, this.y + 0.45, this.z, 2.6, 0.12, 1.6, 0.55, 0.38, 0.22, 0, this.yaw, 1, 0, MAT.wood);
    }
    // schwebende Markierungen über der Karte
    const t = G.time;
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + t * 0.4, x = this.x + Math.cos(a) * 0.55, z = this.z + Math.sin(a) * 0.35, y = this.y + 1.25 + Math.sin(t * 2 + i) * 0.06;
      R.pushMeshAt('hub_marker', x, y, z, t * 1.5 + i, 1, 1, 1, 1, 0.6);
    }
    R.pushDecal(this.x, this.y + 0.04, this.z, 2.0, 4, 1, 0.85, 0.4, 0.3 + Math.sin(t * 2) * 0.08);
  }
}
class StashChest extends Chest {
  constructor(x, y, z, o = {}) { super(x, y, z, Object.assign({ tier: 'gold' }, o)); this.interact = () => UI.open('stash'); this.id = 'stash'; }
  get prompt() { return 'Lagertruhe öffnen'; }
  update(dt) { this.t += dt; }
}
class TrainingDummy extends Enemy {
  constructor(x, y, z) {
    super(ENEMIES.trainingspuppe, x, y, z, {});
    this.home = [x, z];
  }
  update(dt) { this.t += dt; if (this.flash > 0) this.flash -= dt; if (this.hurtT > 0) this.hurtT -= dt; this.kx = 0; this.kz = 0; this.x = this.home[0]; this.z = this.home[1]; if (this.hp < this.maxHp * 0.2) this.hp = this.maxHp; this.status = {}; this.animateE(dt, 0); }
  die() { this.hp = this.maxHp; }
}
// Kleiner Kartenmarker (Raute) für den Kartentisch
regMesh('hub_marker', (m) => { m.color('#ffe070', 1.2).mat('gem'); m.crystal(0.06, 0.14, { seg: 4 }); m.save().s(1, -1, 1); m.crystal(0.06, 0.1, { seg: 4 }); m.restore(); });

// Orte der Figuren (relativ zur Dorfmitte)
const HUB_ORTE = {
  start: [0.5, 10.0], hilde: [-14.05, -7.8, (Math.PI / 2)], oswin: [17.6, -2.5, 0.2], mara: [13.5, -14.55, 0], ida: [-10, -12.4, 0], wenna: [3.4, -10.4, -0.32],
  karte: [5.5, -13.0, 0], portal: [0, -27.6, 0], truhe: [-6.6, 3.9, 0.9], puppe: [-14, 5.5],
};
const HUB_LEUTE = [
  { name: 'Bauer Gerd', at: [9.5, 22.0, Math.PI], look: 1, lines: ['Der Weizen steht gut dieses Jahr.', 'Die Krähen fürchten meine Vogelscheuche nicht mehr.'] },
  { name: 'Kind Lotte', at: [5.9, 4.6, -2.4], look: 2, lines: ['Ich hab einen Frosch im Brunnen gesehen!', 'Wenn ich groß bin, werd ich auch Heldin!'] },
  { name: 'Wache Bernd', at: [-2.6, -23.4, Math.PI * 0.95], look: 4, lines: ['Das Portal summt heute lauter als sonst.', 'Ich halte hier die Stellung. Geh nur.'] },
  { name: 'Fischerin Ulla', at: [9.3, 15.9, Math.PI * 0.9], look: 5, lines: ['Im Bach beißen heute nur die Kleinen.', 'Das Wasser kommt von den Frostgipfeln – schmeckt man.'] },
  { name: 'Müller Jost', at: [14.4, 23.4, Math.PI], look: 3, lines: ['Solange der Wind weht, gibt es Brot.', 'Die Flügel quietschen. Ich sollte sie ölen.'] },
  { name: 'Bäckerin Frieda', at: [17.95, -10.8, -(Math.PI / 2)], look: 0, lines: ['Frisches Brot! Noch warm!', 'Das Mehl kommt von Josts Mühle.'] },
  { name: 'Hirtin Mila', at: [-9.0, 20.2, Math.PI * 0.85], look: 2, lines: ['Die Pferde mögen dich.', 'Im Stall ist es warm, auch im Winter.'] },
  { name: 'Alter Bodo', at: [-2.7, -10.2, 2.6], look: 4, lines: ['Unter dieser Linde wurde Lichtwacht gegründet.', 'Früher war ich auch Abenteurer … bis ich einen Pfeil ins Knie bekam. Nein, Spaß.'] },
];

function buildHubRun(titleMode) {
  const spec = { id: 'hub', name: 'Lichtwacht', biome: 'lager', seed: 4242, chapter: 0, baseLevel: 1 };
  const run = new Run(spec, { kind: titleMode ? 'title' : 'hub' });
  const C = hubBaueWelt(run, titleMode);
  const base = HUB_BASE, cx = HUB_CX, cz = HUB_CZ;
  const A = (p) => [cx + p[0], cz + p[1]];
  run.objDef = { name: 'Lichtwacht', lines: () => [], portalOpen: () => true };
  run.hubCenter = [cx, base, cz];
  run.title = 'Lichtwacht – Lager';
  const sp = A(HUB_ORTE.start);
  run.start = [sp[0], base, sp[1]]; run.startYaw = Math.PI;
  run.checkpoint = { x: cx + 3.5, y: base, z: cz + 4.5 };
  // Umgebungsleben (Hühner, Katzen, Vögel …) aus einem anderen Paket
  if (typeof spawnWildlife === 'function') { try { spawnWildlife(run); } catch (e) { console.error('Wildlife: ' + (e && e.message)); } }
  if (titleMode) return run;
  // --- Requisiten & NPCs ---
  const k = A(HUB_ORTE.karte);
  run.addProp(new MapTable(k[0], base, k[1], { id: 'maptable', yaw: HUB_ORTE.karte[2] }));
  const pp = A(HUB_ORTE.portal);
  const portal = run.addProp(new Portal(pp[0], base + 0.08, pp[1], { id: 'hubportal', yaw: 0, color: [1, 0.8, 0.4], label: 'Abenteuerportal: Mission wählen' }));
  portal.onEnter = () => UI.open('worldmap');
  const tr = A(HUB_ORTE.truhe);
  run.addProp(new StashChest(tr[0], base, tr[1], { yaw: HUB_ORTE.truhe[2] }));
  const pu = A(HUB_ORTE.puppe);
  const dummy = new TrainingDummy(pu[0], base, pu[1]); run.entities.push(dummy);
  const npc = (o) => { const p = hubFreierPlatz(run, cx + o.at[0], cz + o.at[1]); const n = new NPC(p[0], base, p[1], Object.assign({ yaw: o.at[2] || 0 }, o)); n.homeYaw = n.yaw; run.entities.push(n); return n; };
  run.npcs = {
    smith: npc({ at: HUB_ORTE.hilde, name: 'Hilde', title: 'Schmiedin', role: 'smith', look: { skin: '#d8a07a', hair: '#8a3a1a', shirt: '#6a4a3a', pants: '#3a3030', belt: '#3a2a1a', armor: '#5a4a3a', longHair: true, nose: '#c08a6a' }, onTalk: () => UI.open('smith') }),
    enchanter: npc({ at: HUB_ORTE.oswin, name: 'Oswin', title: 'Runenschmied', role: 'enchanter', look: { skin: '#e8c0a0', hair: '#c8c8d8', beard: '#d8d8e8', shirt: '#4a3a8a', pants: '#2a2050', robe: '#4a3a8a', hat: 'spitz', hatCol: '#3a2a6a', nose: '#d8a888' }, onTalk: () => UI.open('enchanter') }),
    merchant: npc({ at: HUB_ORTE.mara, name: 'Mara', title: 'Händlerin', role: 'merchant', look: { skin: '#a06a48', hair: '#2a1810', shirt: '#c08a3a', pants: '#4a3a2a', longHair: true, nose: '#8a5a3a', belt: '#7a4a2a' }, onTalk: () => UI.open('shop', { kind: 'hub' }) }),
    elder: npc({ at: HUB_ORTE.ida, name: 'Älteste Ida', title: 'Aufträge', role: 'quests', look: { skin: '#e0b896', hair: '#e8e8e8', shirt: '#6a2a3a', robe: '#5a2030', pants: '#3a2a2a', nose: '#d0a080', longHair: true }, onTalk: () => UI.open('quests') }),
    cart: npc({ at: HUB_ORTE.wenna, name: 'Wenna', title: 'Kartografin', role: 'map', look: { skin: '#f0c8a8', hair: '#c4552a', shirt: '#3a6a8a', pants: '#3a3a2a', hat: 'kappe', hatCol: '#2a4a6a', nose: '#e0b090' }, onTalk: () => UI.open('worldmap') }),
  };
  // Dorfbewohner (Atmosphäre) mit eigenen Sätzen
  for (const o of HUB_LEUTE) {
    const p = hubFreierPlatz(run, cx + o.at[0], cz + o.at[1]);
    const v = new NPC(p[0], base, p[1], { name: o.name, look: VILLAGER_LOOKS[o.look % VILLAGER_LOOKS.length], yaw: o.at[2] });
    let n = 0;
    v.interact = () => { const pool = o.lines.concat(HUB_CHATTER); const line = n < o.lines.length ? o.lines[n] : rnd.pick(pool); n++; UI.floatText(v.x, v.y + 2.3, v.z, line, '#ffffff', 0.85); AUDIO.play('uiClick', 0.4); };
    run.entities.push(v);
  }
  run.questLines = () => {
    const out = [{ title: 'Lichtwacht' }];
    out.push({ text: 'Kartentisch oder Portal: Mission wählen', done: false });
    if (typeof hubQuestLines === 'function') for (const l of hubQuestLines()) out.push(l);
    return out;
  };
  run.questMarkers = () => [[k[0], k[1], '#ffe060']];
  return run;
}
// Nächster Platz ohne Hindernis (für Figuren, die fest an einem Ort stehen)
function hubFreierPlatz(run, x, z) {
  const ob = run.world && run.world.hubHindernis; if (!ob) return [x, z];
  const ok = (px, pz) => { for (const [ox, oz] of [[0, 0], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) if (ob.at(px + ox, pz + oz) > HUB_BASE + 0.5) return false; return true; };
  if (ok(x, z)) return [x, z];
  for (let rr = 0.15; rr < 2; rr += 0.15) for (let a = 0; a < TAU; a += 0.4) { const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr; if (ok(px, pz)) return [px, pz]; }
  return [x, z];
}
const HUB_CHATTER = ['Schönes Wetter heute!', 'Pass auf dich auf da draußen.', 'Hast du die Schmiedin schon besucht?', 'Das Leuchtfeuer brennt seit hundert Jahren.', 'Mein Huhn ist weggelaufen …', 'Oswin redet mit seinen Büchern.', 'Ich hab gehört, im Nebelforst gibt es Irrlichter.', 'Bring mir was Schönes mit!', 'Die Älteste hat Aufträge für dich.', 'Wenna kennt jeden Weg in Aldenmark.', 'Riechst du das? Frieda backt wieder.', 'Die Mühle dreht sich, also ist alles gut.', 'Nachts sieht man das Leuchtfeuer bis zu den Frostgipfeln.'];
