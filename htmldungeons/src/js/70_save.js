// Spielstand: Profil, Autosave (Browser), Export/Import als Textdatei „.spielstand“.

const SAVE_VERSION = 1;
const DEFAULT_SETTINGS = { quality: 2, camera: 'third', master: 0.8, music: 0.55, sfx: 0.8, sens: 1, invertY: false, fov: 72, camDist: 1.2, dmgNumbers: true, shake: true, telegraphSound: true, autosave: true, difficulty: 'normal' };

function newProfile(heroId, name) {
  const r = RNG((Math.random() * 1e9) | 0);
  const prof = {
    version: SAVE_VERSION, created: Date.now(), saved: Date.now(), hero: heroId || 'liora', name: name || '', level: 1, xp: 0, gold: 50, shards: 0, runePoints: 0,
    equip: { melee: null, ranged: null, helm: null, chest: null, legs: null, boots: null, art0: null, art1: null, art2: null, tal0: null, tal1: null, tal2: null },
    inv: [], stash: [], progress: { done: {}, threatMax: 1, secrets: {}, riftMax: 0, chapter: 1, best: {} }, quests: { active: [], done: [] },
    flags: {}, stats: { kills: 0, deaths: 0, playtime: 0, sides: 0, levels: 0 }, smith: 1, merchantSeed: r.int(1, 1e6), current: null,
  };
  // Startausrüstung
  const starter = [['melee', 'kurzschwert'], ['ranged', 'jagdbogen_alt'], ['helm', 'wanderer'], ['chest', 'wanderer'], ['legs', 'wanderer'], ['boots', 'wanderer']];
  for (const [kind, ref] of starter) { const it = genItem(r, { kind, ref, rarity: 0, power: 1 }); it.isNew = false; prof.equip[kind] = it; }
  const art = genItem(r, { kind: 'artifact', ref: DB.artifacts.wurfbeutel ? 'wurfbeutel' : undefined, rarity: 0, power: 1 }); art.isNew = false; prof.equip.art0 = art;
  return prof;
}
function fixUids(prof) {
  let max = 0;
  const all = [...prof.inv, ...(prof.stash || []), ...Object.values(prof.equip).filter(Boolean)];
  for (const it of all) max = Math.max(max, it.uid || 0);
  ITEM_UID = Math.max(ITEM_UID, max + 1);
  for (const it of all) { if (!it.uid) it.uid = ITEM_UID++; it.effects = it.effects || []; it.enchants = it.enchants || []; }
}
// Ungültige Referenzen (z. B. aus älteren Ständen) entfernen
function sanitizeProfile(prof) {
  const ok = (it) => it && itemBase(it);
  prof.inv = (prof.inv || []).filter(ok);
  prof.stash = (prof.stash || []).filter(ok);
  for (const k of EQUIP_SLOTS) if (prof.equip[k] && !ok(prof.equip[k])) prof.equip[k] = null;
  for (const it of [...prof.inv, ...Object.values(prof.equip).filter(Boolean)]) { it.effects = (it.effects || []).filter((e) => DB.effects[e.id]); it.enchants = (it.enchants || []).filter((e) => DB.enchants[e.id]); }
  prof.progress = Object.assign({ done: {}, threatMax: 1, secrets: {}, riftMax: 0, chapter: 1, best: {} }, prof.progress || {});
  prof.quests = Object.assign({ active: [], done: [] }, prof.quests || {});
  prof.flags = prof.flags || {}; prof.stats = prof.stats || {};
  return prof;
}

const SAVE = {
  slotKey: 'htmldungeons_profil',
  autosave() {
    if (!G.profile) return;
    G.profile.saved = Date.now();
    if (G.run && G.run.kind === 'level' && !G.run.finished) G.profile.current = G.run.snapshot(); else if (!G.run || G.run.kind !== 'level') G.profile.current = null;
    store.set(this.slotKey, G.profile);
  },
  loadLocal() { const p = store.get(this.slotKey, null); if (!p || !p.version) return null; try { fixUids(p); return sanitizeProfile(p); } catch (e) { return null; } },
  hasLocal() { return !!store.get(this.slotKey, null); },
  // ---- Datei ----
  toText(prof) {
    const hero = HEROES.find((h) => h.id === prof.hero) || HEROES[0];
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const where = prof.current ? (LEVEL_BY_ID[prof.current.levelId] ? LEVEL_BY_ID[prof.current.levelId].name : 'Splitterriss') : 'Lager Lichtwacht';
    const done = Object.keys(prof.progress.done).length;
    const head = [
      '# ================================================',
      '#  HTML DUNGEONS – SPIELSTAND',
      '# ================================================',
      `# Held:        ${hero.name}${prof.name ? ' („' + prof.name + '“)' : ''}`,
      `# Stufe:       ${prof.level}`,
      `# Ort:         ${where}`,
      `# Level:       ${done} abgeschlossen`,
      `# Gold:        ${prof.gold}   Splitter: ${prof.shards}`,
      `# Spielzeit:   ${fmtTime(prof.stats.playtime || 0)}`,
      `# Gespeichert: ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
      '#',
      '# Diese Datei ist ein normales Textdokument. Laden über',
      '# „Spielstand laden“ im Hauptmenü oder Pausemenü.',
      '# Nicht von Hand ändern – sonst kann der Stand ungültig werden.',
      '# ------------------------------------------------',
      `FORMAT=htmldungeons-spielstand;VERSION=${SAVE_VERSION}`,
      '---',
    ];
    return head.join('\n') + '\n' + JSON.stringify(prof, null, 1) + '\n';
  },
  fromText(txt) {
    if (!/FORMAT=htmldungeons-spielstand/.test(txt)) throw new Error('Das ist keine HTML-Dungeons-Spielstanddatei.');
    const i = txt.indexOf('\n---');
    const json = txt.slice(i + 4).trim();
    const prof = JSON.parse(json);
    if (!prof || !prof.equip || !prof.progress) throw new Error('Der Spielstand ist unvollständig.');
    fixUids(prof);
    return sanitizeProfile(prof);
  },
  fileName(prof) { const hero = HEROES.find((h) => h.id === prof.hero) || HEROES[0]; const d = new Date(); return `${hero.name}_Stufe${prof.level}_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.spielstand`; },
  async exportFile() {
    if (!G.profile) return;
    this.autosave();
    const txt = this.toText(G.profile), name = this.fileName(G.profile);
    try {
      if (window.showSaveFilePicker) {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'HTML-Dungeons-Spielstand', accept: { 'text/plain': ['.spielstand'] } }] });
        const w = await h.createWritable(); await w.write(txt); await w.close();
        UI.toast('Spielstand gespeichert: ' + h.name, 'good'); AUDIO.play('save', 0.8); return true;
      }
    } catch (e) { if (e && e.name === 'AbortError') return false; }
    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.download = name; a.href = url; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    UI.toast('Spielstand gespeichert: ' + name, 'good'); AUDIO.play('save', 0.8);
    return true;
  },
  importFile() {
    return new Promise((res) => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.spielstand,.txt,text/plain';
      inp.onchange = () => {
        const f = inp.files && inp.files[0]; if (!f) return res(null);
        const rd = new FileReader();
        rd.onload = () => { try { const prof = SAVE.fromText(String(rd.result)); res(prof); } catch (e) { UI.toast('Laden fehlgeschlagen: ' + e.message, 'warn'); res(null); } };
        rd.onerror = () => { UI.toast('Datei konnte nicht gelesen werden.', 'warn'); res(null); };
        rd.readAsText(f, 'utf-8');
      };
      inp.click();
    });
  },
};
function loadSettings() { G.settings = Object.assign({}, DEFAULT_SETTINGS, store.get('htmldungeons_settings', {})); applySettings(); }
function saveSettings() { store.set('htmldungeons_settings', G.settings); applySettings(); }
function applySettings() {
  const s = G.settings;
  AUDIO.vol.master = s.master; AUDIO.vol.music = s.music; AUDIO.vol.sfx = s.sfx; AUDIO.applyVolume();
  if (G.R && G.R.quality !== s.quality) G.R.setQuality(s.quality);
  if (G.camCtl) G.camCtl.setMode(s.camera);
  UI.syncBlock && UI.syncBlock();
}
