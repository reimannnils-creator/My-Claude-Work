// Persistenter Spielstand (localStorage, robust gegen gesperrten Speicher).
import { bus } from './events.js';

const KEY = 'domnic-dash-save-v1';

export function defaultSave() {
  return {
    version: 1,
    playerName: 'Spieler',
    shards: 0,            // Splitter (Soft-Währung)
    prisms: 5,            // Prismen (Premium-Währung, nur im Spiel verdienbar)
    highScore: 0,
    bestDistance: 0,
    ownedSkins: ['domnic'],
    equippedSkin: 'domnic',
    upgrades: { magnet: 0, shield: 0, multiplier: 0, dash: 0, headStart: 0 }, // Stufen 0..5
    consumables: { headStart: 0, shield: 0, scoreBoost: 0 },                 // Vor-Lauf-Boosts (Anzahl)
    missions: { active: [], rank: 1, completed: 0 },                         // rank = Punkte-Multiplikator
    daily: { lastClaim: null, streak: 0, lastSpin: null, challengeDate: null, challengeProgress: {} },
    achievements: {},     // id -> Zeitstempel
    stats: {              // Lebenszeit-Statistiken
      runs: 0, distance: 0, shards: 0, prisms: 0, enemies: 0, jumps: 0, shrinks: 0, tricks: 0,
      dashes: 0, bosses: 0, powerups: 0, revives: 0, homing: 0, loops: 0, playTime: 0,
    },
    leaderboard: [],      // [{name, score, distance, skin, date}] lokale Top 10
    settings: {
      musicVolume: 0.6,
      sfxVolume: 0.8,
      quality: 'high',    // low | medium | high | ultra
      cameraShake: true,
      showFps: false,
      touchButtons: 'auto', // auto | on | off
      reducedMotion: false,
    },
    tutorialDone: false,
    lastPlayed: null,
  };
}

function deepMerge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(base)) return over ?? base;
  const out = { ...base };
  for (const k of Object.keys(over)) {
    const b = base[k];
    out[k] = b && typeof b === 'object' && !Array.isArray(b) ? deepMerge(b, over[k]) : over[k];
  }
  return out;
}

let storageOk = true;
function readRaw() {
  try { return window.localStorage.getItem(KEY); } catch { storageOk = false; return null; }
}
function writeRaw(str) {
  try { window.localStorage.setItem(KEY, str); } catch { storageOk = false; }
}

export const save = {
  data: defaultSave(),
  get storageAvailable() { return storageOk; },
  load() {
    const raw = readRaw();
    if (raw) {
      try { this.data = deepMerge(defaultSave(), JSON.parse(raw)); } catch { this.data = defaultSave(); }
    }
    return this.data;
  },
  _timer: null,
  /** Speichert (entprellt). */
  persist(immediate = false) {
    clearTimeout(this._timer);
    const doIt = () => writeRaw(JSON.stringify(this.data));
    if (immediate) doIt(); else this._timer = setTimeout(doIt, 250);
  },
  reset() { this.data = defaultSave(); this.persist(true); bus.emit('save:changed', { key: '*' }); },

  // ---- Währungen ----
  addShards(n) { this.data.shards += Math.max(0, Math.floor(n)); this._changed('shards'); },
  addPrisms(n) { this.data.prisms += Math.max(0, Math.floor(n)); this._changed('prisms'); },
  spend(currency, n) {
    const key = currency === 'prisms' ? 'prisms' : 'shards';
    if (this.data[key] < n) return false;
    this.data[key] -= n; this._changed(key); return true;
  },

  // ---- Skins ----
  ownsSkin(id) { return this.data.ownedSkins.includes(id); },
  unlockSkin(id) { if (!this.ownsSkin(id)) { this.data.ownedSkins.push(id); this._changed('skins'); } },
  equipSkin(id) { if (this.ownsSkin(id)) { this.data.equippedSkin = id; this._changed('equippedSkin'); } },

  // ---- Einstellungen ----
  setSetting(key, value) { this.data.settings[key] = value; this._changed('settings.' + key); },

  _changed(key) { this.persist(); bus.emit('save:changed', { key }); },
};
