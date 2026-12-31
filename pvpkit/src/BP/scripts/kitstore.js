// Selbst gebaute Kits. Gespeichert im Scoreboard der Welt: so bleiben sie auch nach
// einem Update des Add-ons erhalten (neue Pack-UUIDs loeschen Dynamic Properties).
import { world } from "@minecraft/server";

const OBJECTIVE = "pvpkit_kits";
export const MAX_KITS = 60;
export const MAX_PER_PLAYER = 12;
export const SLOT_COUNT = 36;
const PARTS = ["head", "chest", "legs", "feet"];

const objective = () => world.scoreboard.getObjective(OBJECTIVE) ?? world.scoreboard.addObjective(OBJECTIVE, "PvPKit Kits");

function rows() {
  const out = [];
  for (const who of objective().getParticipants()) {
    try {
      out.push({ who, raw: JSON.parse(who.displayName) });
    } catch (e) { /* fremder Eintrag */ }
  }
  return out;
}

const number = (id) => Number(id.slice(1));
export const list = () =>
  rows().map(({ raw }) => ({ id: raw.id, name: raw.name, owner: raw.owner, ownerName: raw.ownerName }))
    .sort((a, b) => number(a.id) - number(b.id));
export const byId = (id) => list().find((k) => k.id === id);

export const emptyData = () => ({ armor: {}, offhand: null, slots: new Array(SLOT_COUNT).fill(null) });

/** Gespeicherte Daten in der Arbeitsform mit 36 Plaetzen. */
export function load(id) {
  const raw = rows().find((r) => r.raw.id === id)?.raw;
  if (!raw) return undefined;
  const data = emptyData();
  data.armor = raw.armor ?? {};
  data.offhand = raw.offhand ?? null;
  for (const [i, spec] of raw.slots ?? []) if (i < SLOT_COUNT) data.slots[i] = spec;
  return data;
}

/** Als Kit, wie es applyKit erwartet. */
export function asKit(id) {
  const data = load(id);
  return data && { id, armor: data.armor, offhand: data.offhand, slots: data.slots, items: [] };
}

export const isEmpty = (data) => !data.offhand && !Object.values(data.armor).some(Boolean) && !data.slots.some(Boolean);

/** Legt an (id = null) oder ueberschreibt. Gibt {id, name, owner, ownerName} zurueck. */
export function save(id, name, data, player) {
  const all = rows();
  const old = id && all.find((r) => r.raw.id === id);
  let entry;
  if (old) entry = { id, name, owner: old.raw.owner, ownerName: old.raw.ownerName };
  else {
    if (all.length >= MAX_KITS) throw new Error(`Es gibt schon ${MAX_KITS} eigene Kits`);
    if (all.filter((r) => r.raw.owner === player.id).length >= MAX_PER_PLAYER) {
      throw new Error(`Du hast schon ${MAX_PER_PLAYER} Kits. Lösche zuerst eins`);
    }
    const n = Math.max(0, ...all.map((r) => number(r.raw.id))) + 1;
    entry = { id: "u" + n, name, owner: player.id, ownerName: player.name };
  }
  const armor = {};
  for (const key of PARTS) if (data.armor[key]) armor[key] = data.armor[key];
  const slots = data.slots.map((spec, i) => [i, spec]).filter((e) => e[1]);
  const text = JSON.stringify({ ...entry, armor, offhand: data.offhand, slots });
  const board = objective();
  board.setScore(text, number(entry.id));
  if (old && old.who.displayName !== text) board.removeParticipant(old.who);
  return entry;
}

export function remove(id) {
  const row = rows().find((r) => r.raw.id === id);
  if (row) objective().removeParticipant(row.who);
}

/** Standard-Kit (Liste mit Anzahlen) in die Arbeitsform mit festen Plaetzen umrechnen. */
export function fromStandard(kit) {
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const data = emptyData();
  data.armor = copy(kit.armor ?? {});
  data.offhand = kit.offhand ? copy(kit.offhand) : null;
  (kit.slots ?? []).forEach((spec, n) => {
    if (spec) data.slots[n] = copy(spec);
  });
  let i = 0;
  for (const spec of kit.items) {
    const stacks = spec.potion ? spec.n : 1;
    for (let n = 0; n < stacks && i < SLOT_COUNT; n++) data.slots[i++] = copy(spec.potion ? { ...spec, n: 1 } : spec);
  }
  return data;
}
