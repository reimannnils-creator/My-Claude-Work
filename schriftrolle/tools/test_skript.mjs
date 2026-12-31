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
mod("server", "export const system = globalThis.__system; export const world = globalThis.__world; export const ItemStack = globalThis.__ItemStack;");
mod("server-ui", "export const ModalFormData = globalThis.__Form; export const ActionFormData = globalThis.__Aktion;");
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

globalThis.__ItemStack = class { constructor(typeId) { return Item(typeId); } };
const gefallen = [];                                      // was spawnItem ausgeworfen hat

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
  spawnItem(item) { gefallen.push(item); },
  spawnEntity(typeId, location) {
    const c = Container(54);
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

let naechsteAntwort, letztesFormular, letzteWahl;
const tipps = [];                                          // Antworten für den Setz-Bildschirm
globalThis.__Form = class {
  constructor() { this.felder = []; letztesFormular = this; }
  title(t) { this.titel = t; return this; }
  textField(label, ph, o) { this.felder.push({ art: "text", wert: o?.defaultValue }); return this; }
  toggle(label, o) { this.felder.push({ art: "haken", label, wert: o?.defaultValue }); return this; }
  divider() { this.felder.push({ art: "linie" }); return this; }
  submitButton() { return this; }
  async show() { const a = naechsteAntwort; a.vorher?.(); return a; }
};
globalThis.__Aktion = class {
  constructor() { this.knoepfe = []; letzteWahl = this; }
  title(t) { this.titel = t; return this; }
  body(t) { this.text = t; return this; }
  button(t) { this.knoepfe.push(t); return this; }
  async show() {
    const a = tipps.shift() ?? { canceled: true, cancelationReason: "UserClosed" };
    a.vorher?.();
    return typeof a === "number" ? { canceled: false, selection: a } : a;
  }
};
const antwort = (titel, zeilen, setzen) => ({ canceled: false,
  formValues: [titel, undefined, ...Array.from({ length: 10 }, (_, i) => zeilen[i] ?? ""), undefined, setzen] });

await import(pathToFileURL(join(dir, "main.js")));
let benutze;
handlers.startup({ itemComponentRegistry: { registerCustomComponent: (n, c) => { assert.equal(n, "schriftrolle:benutzen"); benutze = () => c.onUse({ source: player }); } } });
const druecke = async (sneak = false) => { player.isSneaking = sneak; benutze(); await laufe(8); };
const rolle = () => inv.getItem(0);
const fach = () => entities[0];
const inhalt = (i) => fach().getComponent().container.getItem(i)?.typeId;
const lege = (i, v) => fach().getComponent().container.setItem(i, v);
const oeffnen = async () => { handlers.auf({ entity: fach() }); await laufe(2); };
const schliessen = async () => { handlers.zu({ entity: fach() }); await laufe(3); };
const prop = (k) => globalThis.__world.getDynamicProperty(k);
const gesetzt = () => [...(rolle().p.get("schriftrolle:felder") ?? "")].flatMap((c, i) => (c === "1" ? [i] : []));
let n = 0;
const ok = (t) => console.log(`  ✓ ${++n}. ${t}`);

inv.setItem(0, Item("schriftrolle:schriftrolle"));

naechsteAntwort = antwort("Testament", ["Zeile eins", "Zeile zwei"], false);
await druecke();
assert.equal(rolle().p.get("schriftrolle:titel"), "Testament");
assert.deepEqual(JSON.parse(rolle().p.get("schriftrolle:zeilen")).slice(0, 3), ["Zeile eins", "Zeile zwei", ""]);
assert.equal(rolle().nameTag, "§rTestament");
assert.match(letztesFormular.titel, /^§0§1§2§r/);
assert.equal(letztesFormular.felder.find((f) => f.art === "haken").label, "Fächer setzen");
ok("Text und Überschrift werden an der Rolle gespeichert");

naechsteAntwort = { canceled: true };
await druecke();
assert.deepEqual(letztesFormular.felder.filter((f) => f.art === "text").slice(0, 2).map((f) => f.wert), ["Testament", "Zeile eins"]);
ok("Erneutes Öffnen zeigt den Text; Abbrechen ändert nichts");

await druecke(true);
assert.match(letzteWahl.titel, /^§0§1§4§r/);
assert.equal(letzteWahl.knoepfe.length, 55);
assert.ok(letzteWahl.knoepfe.slice(0, 54).every((k) => k === "leer"));
assert.equal(entities.length, 0);
ok("Ohne Fächer öffnet Schleichen + Benutzen den Setz-Bildschirm (54 Plätze + Fertig)");

tipps.push(3, 40, 40, 53, 54);
await druecke(true);
assert.deepEqual(gesetzt(), [3, 53]);
assert.equal(letzteWahl.text, "2 Fächer");
ok("Einzeln setzen und wieder entfernen: genau Platz 3 und 53 bleiben");

await druecke(true);
assert.equal(entities.length, 1);
assert.equal(fach().nameTag, "§0§1§3§l§3§0§l§8§5§rSchriftrolle");
for (let i = 0; i < 54; i++) assert.equal(inhalt(i), i === 3 || i === 53 ? undefined : "schriftrolle:sperre", `Platz ${i}`);
assert.ok(Math.abs(fach().location.z - 11.4) < 1e-9);
ok("Fach vor dem Spieler: Name trägt die 2 Marken, alle anderen 52 Plätze gesperrt");

await oeffnen();
lege(3, Item("minecraft:diamond"));
await schliessen();
assert.equal(fach().location.y, 317);
assert.equal(prop(`schriftrolle:voll_${rolle().p.get("schriftrolle:id")}`), true);
ok("Volles Fach wird nach dem Schließen oben geparkt");

tipps.push(3, 10, 54);
meldungen.length = 0;
await druecke(); // Schreib-Formular abgebrochen
naechsteAntwort = antwort("Testament", ["Zeile eins"], true);
await druecke();
await laufe(10);
assert.equal(letzteWahl.knoepfe[3], "voll");
assert.deepEqual(gesetzt(), [3, 10, 53]);
assert.ok(meldungen.some((m) => /Erst ausräumen/.test(m)));
ok("Haken „Fächer setzen“ öffnet den Bildschirm; belegter Platz lässt sich nicht entfernen");

fach().entladen = true;
ladbar = false;
await druecke(true);
await laufe(120);
assert.equal(entities.length, 1);
letzteWahl = undefined;
naechsteAntwort = antwort("Testament", [], true);
await druecke();
await laufe(120);
assert.equal(letzteWahl, undefined);
assert.equal(entities.length, 1);
ok("Chunk lädt nicht: kein zweites Fach und kein Umbau");

ladbar = true;
await druecke(true);
await laufe(20);
assert.equal(entities.length, 1);
assert.ok(Math.abs(fach().location.y - 65.15) < 1e-9);
assert.equal(inhalt(3), "minecraft:diamond");
assert.equal(inhalt(10), undefined);
assert.equal(inhalt(9), "schriftrolle:sperre");
ok("Geparktes Fach wiedergefunden, Diamant da, neuer Platz 10 frei");

await laufe(220);
assert.equal(fach().location.y, 317);
ok("Nicht angetippt: Fach wird nach 10 s wieder geparkt");

// kopierte Rolle mit anderer Aufteilung: nichts verschwindet
const original = rolle();
const kopie = original.clone();
kopie.setDynamicProperty("schriftrolle:felder", "0".repeat(20) + "1" + "0".repeat(33));
inv.setItem(0, kopie);
await druecke(true);
assert.equal(gefallen.length, 1);
assert.equal(gefallen[0].typeId, "minecraft:diamond");
assert.equal(inhalt(3), "schriftrolle:sperre");
ok("Kopie mit anderer Aufteilung: Gegenstand wird zurückgegeben, nicht versteckt");

await oeffnen();
await schliessen();
assert.equal(entities.length, 0);
assert.equal([...globalThis.__world.p.keys()].length, 0);
ok("Nur Platzhalter übrig: Fach wird entfernt, ohne sie fallen zu lassen");

const alt = Item("schriftrolle:schriftrolle");
alt.setDynamicProperty("schriftrolle:faecher", true);
inv.setItem(0, alt);
await druecke(true);
for (let i = 0; i < 54; i++) assert.equal(inhalt(i), i < 27 ? undefined : "schriftrolle:sperre");
await oeffnen(); await schliessen();
ok("Rolle aus 0.0.1 mit Haken: 27 Fächer bleiben erreichbar");

naechsteAntwort = { ...antwort("Neu", [], false), vorher: () => inv.setItem(0, Item("minecraft:stick")) };
await druecke();
assert.equal(inv.getItem(0).typeId, "minecraft:stick");
assert.equal(inv.getItem(0).p.size, 0);
inv.setItem(0, Item("schriftrolle:schriftrolle"));
tipps.push({ canceled: false, selection: 5, vorher: () => inv.setItem(0, Item("minecraft:stick")) });
await druecke(true);
assert.equal(inv.getItem(0).p.size, 0);
ok("Rolle während eines Formulars weg: nichts wird überschrieben");

inv.setItem(0, Item("schriftrolle:schriftrolle"));
tipps.push({ canceled: true, cancelationReason: "UserBusy" }, 7, 54);
await druecke(true);
await laufe(10);
assert.deepEqual(gesetzt(), [7]);
ok("„Beschäftigt“ direkt nach einem Formular: wird erneut versucht");

console.log(`\n${n} von ${n} Prüfungen bestanden.`);
