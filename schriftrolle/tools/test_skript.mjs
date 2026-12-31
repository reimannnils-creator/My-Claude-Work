// Testet addon/BP/scripts/main.js gegen eine nachgebaute Script-API (kein Spiel!).
// Aufruf: node tools/test_skript.mjs
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "rolle-"));
const mod = (name, code) => {
  const d = join(dir, "node_modules/@minecraft", name);
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, "package.json"), JSON.stringify({ type: "module", main: "index.js" }));
  writeFileSync(join(d, "index.js"), code);
};
mod("server", "export const system = globalThis.__system; export const world = globalThis.__world;");
mod("server-ui", "export const ModalFormData = globalThis.__Form;");
writeFileSync(join(dir, "package.json"), '{"type":"module"}');
copyFileSync(join(root, "addon/BP/scripts/main.js"), join(dir, "main.js"));

// ---------------------------------------------------------------- Nachbau
const props = (o) => Object.assign(o, {
  p: new Map(),
  getDynamicProperty(k) { return this.p.get(k); },
  setDynamicProperty(k, v) { v === undefined ? this.p.delete(k) : this.p.set(k, v); },
});
const Item = (typeId) => props({
  typeId, nameTag: undefined,
  clone() { const c = Item(this.typeId); c.p = new Map(this.p); c.nameTag = this.nameTag; return c; },
});
const Container = (size) => ({
  size, s: Array(size),
  getItem(i) { return this.s[i]?.clone(); },           // wie im Spiel: getItem liefert eine Kopie
  setItem(i, v) { this.s[i] = v?.clone(); },
});

const timers = [];
let tick = 0, ids = 0;
const handlers = {};
const signal = (n) => ({ subscribe: (f) => (handlers[n] = f) });
globalThis.__system = {
  get currentTick() { return tick; },
  beforeEvents: { startup: signal("startup") },
  run: (f) => timers.push({ at: tick + 1, f }),
  runTimeout: (f, n = 1) => timers.push({ at: tick + n, f }),
  runInterval: (f, n) => timers.push({ at: tick + n, f, every: n }),
};
async function laufe(n) {
  for (let i = 0; i < n; i++) {
    tick++;
    for (const t of [...timers]) {
      if (t.at > tick) continue;
      if (t.every) t.at = tick + t.every; else timers.splice(timers.indexOf(t), 1);
      t.f();
    }
    for (let k = 0; k < 10; k++) await null;
  }
}

const entities = [];
const geladen = new Set();                                // parkende Chunks ohne Ticking Area: ungeladen
const dims = {};
const Dim = (id) => (dims[id] = {
  id, heightRange: { min: -64, max: 320 },
  getEntities: () => entities.filter((e) => e.dimension.id === id && !e.entladen && e.isValid),
  spawnEntity(typeId, location) {
    const c = Container(27);
    const e = props({
      id: "e" + ++ids, typeId, location: { ...location }, dimension: this, isValid: true, nameTag: "",
      getComponent: () => ({ container: c }),
      teleport(l, o) { this.location = { ...l }; if (o?.dimension) this.dimension = o.dimension; },
      remove() { this.isValid = false; entities.splice(entities.indexOf(this), 1); },
    });
    entities.push(e);
    return e;
  },
});
["overworld", "nether", "the_end"].forEach(Dim);

const meldungen = [];
const inv = Container(36);
const player = {
  id: "p1", selectedSlotIndex: 0, isSneaking: false, dimension: dims.overworld,
  getComponent: () => ({ container: inv }),
  getHeadLocation: () => ({ x: 10, y: 65.6, z: 10 }), getViewDirection: () => ({ x: 0, y: 0, z: 1 }),
  onScreenDisplay: { setActionBar: (t) => meldungen.push(t) },
  sendMessage: (t) => meldungen.push(t), playSound() {},
};
let ladbar = true;
globalThis.__world = props({
  afterEvents: { entityContainerOpened: signal("auf"), entityContainerClosed: signal("zu") },
  getDimension: (id) => dims[id.replace("minecraft:", "")],
  getEntity: (id) => entities.find((e) => e.id === id && !e.entladen),
  getAllPlayers: () => [player],
  tickingAreaManager: {
    createTickingArea: async () => { if (ladbar) entities.forEach((e) => (e.entladen = false)); },
    removeTickingArea() {},
  },
});

let naechsteAntwort, letztesFormular;
globalThis.__Form = class {
  constructor() { this.felder = []; letztesFormular = this; }
  title(t) { this.titel = t; return this; }
  textField(label, ph, o) { this.felder.push({ art: "text", wert: o?.defaultValue }); return this; }
  toggle(label, o) { this.felder.push({ art: "haken", wert: o?.defaultValue }); return this; }
  divider() { this.felder.push({ art: "linie" }); return this; }
  submitButton() { return this; }
  async show() { const a = naechsteAntwort; a.vorher?.(); return a; }
};
// Antwort wie im Spiel: Trenner liefern keinen Wert (das Skript filtert nach Typ, beides ginge).
const antwort = (titel, zeilen, faecher) => ({ canceled: false,
  formValues: [titel, undefined, ...Array.from({ length: 10 }, (_, i) => zeilen[i] ?? ""), undefined, faecher] });

await import(pathToFileURL(join(dir, "main.js")));
let benutze;
handlers.startup({ itemComponentRegistry: { registerCustomComponent: (n, c) => { assert.equal(n, "schriftrolle:benutzen"); benutze = () => c.onUse({ source: player }); } } });
const druecke = async (sneak = false) => { player.isSneaking = sneak; benutze(); await laufe(3); };
const rolle = () => inv.getItem(0);
const fach = () => entities[0];
const oeffnen = async () => { handlers.auf({ entity: fach() }); await laufe(2); };
const schliessen = async () => { handlers.zu({ entity: fach() }); await laufe(3); };
let n = 0;
const ok = (t) => console.log(`  ✓ ${++n}. ${t}`);

inv.setItem(0, Item("schriftrolle:schriftrolle"));

naechsteAntwort = antwort("Testament", ["Zeile eins", "Zeile zwei"], false);
await druecke();
assert.equal(rolle().p.get("schriftrolle:titel"), "Testament");
assert.deepEqual(JSON.parse(rolle().p.get("schriftrolle:zeilen")).slice(0, 3), ["Zeile eins", "Zeile zwei", ""]);
assert.equal(rolle().nameTag, "§rTestament");
assert.match(letztesFormular.titel, /^§0§1§2§r/);
ok("Text und Überschrift werden an der Rolle gespeichert");

naechsteAntwort = { canceled: true };
await druecke();
assert.deepEqual(letztesFormular.felder.filter((f) => f.art === "text").slice(0, 2).map((f) => f.wert), ["Testament", "Zeile eins"]);
assert.equal(rolle().p.get("schriftrolle:titel"), "Testament");
ok("Erneutes Öffnen zeigt den Text; Abbrechen ändert nichts");

await druecke(true);
assert.equal(entities.length, 0);
ok("Ohne Haken keine Fächer");

naechsteAntwort = antwort("Testament", ["Zeile eins"], true);
await druecke();
await druecke(true);
assert.equal(entities.length, 1);
assert.match(fach().nameTag, /^§0§1§3§r/);
assert.ok(Math.abs(fach().location.z - 11.4) < 1e-9);
ok("Schleichen + Benutzen holt das Fach vor den Spieler");

await oeffnen();
fach().getComponent().container.setItem(4, Item("minecraft:diamond"));
await schliessen();
assert.equal(entities.length, 1);
assert.equal(fach().location.y, 317);
assert.equal(globalThis.__world.getDynamicProperty(`schriftrolle:voll_${rolle().p.get("schriftrolle:id")}`), true);
ok("Volles Fach wird nach dem Schließen oben geparkt, nicht entfernt");

naechsteAntwort = antwort("Testament", [], false);
await druecke();
assert.equal(rolle().p.get("schriftrolle:faecher"), true);
ok("Fächer mit Inhalt lassen sich nicht abschalten");

fach().entladen = true;
ladbar = false;
await druecke(true);
await laufe(120);
assert.equal(entities.length, 1);
ok("Chunk lädt nicht: kein zweites (leeres) Fach, nichts überschrieben");

ladbar = true;
await druecke(true);
await laufe(20);
assert.equal(entities.length, 1);
assert.ok(Math.abs(fach().location.y - 65.15) < 1e-9);
assert.equal(fach().getComponent().container.getItem(4).typeId, "minecraft:diamond");
ok("Geparktes Fach wird wiedergefunden, Diamant ist noch da");

await laufe(220);
assert.equal(fach().location.y, 317);
ok("Nicht angetippt: Fach wird nach 10 s wieder geparkt");

await druecke(true);
await oeffnen();
fach().getComponent().container.setItem(4, undefined);
await schliessen();
assert.equal(entities.length, 0);
assert.equal([...globalThis.__world.p.keys()].length, 0);
ok("Leeres Fach wird entfernt und vergessen");

naechsteAntwort = { ...antwort("Neu", [], false), vorher: () => inv.setItem(0, Item("minecraft:stick")) };
await druecke();
assert.equal(inv.getItem(0).typeId, "minecraft:stick");
assert.equal(inv.getItem(0).p.size, 0);
ok("Rolle während des Formulars weg: nichts wird überschrieben");

console.log(`\n${n} von ${n} Prüfungen bestanden.`);
