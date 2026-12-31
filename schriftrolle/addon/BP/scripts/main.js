// Schriftrolle – Schreiben (Server-Formular im Rollen-Look) und Fächer (echter Behälter).
// Nur stabile APIs: @minecraft/server 2.8.0, @minecraft/server-ui 2.1.0.
import { system, world } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";

const ITEM = "schriftrolle:schriftrolle";
const FACH = "schriftrolle:rollenfach";
const ZEILEN = 10;
// Diese unsichtbaren Zeichenfolgen erkennt das Resource Pack und zeichnet dann die Rolle.
const FORM_TITEL = "§0§1§2§rSchriftrolle";
const FACH_NAME = "§0§1§3§rSchriftrolle";
const P_ID = "schriftrolle:id";
const P_TITEL = "schriftrolle:titel";
const P_ZEILEN = "schriftrolle:zeilen";
const P_FAECHER = "schriftrolle:faecher";
const WARTEZEIT = 200; // Ticks, bis ein nicht geöffnetes Fach wieder weggeräumt wird

/** Fächer, die gerade vor einem Spieler schweben: Rollen-ID -> Zustand */
const aktiv = new Map();
/** Spieler, für die gerade ein Fach geholt wird */
const beschaeftigt = new Set();

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  itemComponentRegistry.registerCustomComponent("schriftrolle:benutzen", {
    onUse({ source }) {
      system.run(() => benutzen(source));
    },
  });
});

function benutzen(player) {
  const hand = inDerHand(player);
  if (!hand) return;
  const fehler = (e) => console.warn(`[Schriftrolle] ${e} ${e?.stack ?? ""}`);
  if (player.isSneaking) {
    if (hand.item.getDynamicProperty(P_FAECHER)) oeffneFach(player, hand).catch(fehler);
    else player.onScreenDisplay.setActionBar("Diese Rolle hat keine Fächer. Ohne Schleichen öffnen und den Haken setzen.");
  } else schreiben(player, hand).catch(fehler);
}

function inDerHand(player) {
  const container = player.getComponent("minecraft:inventory")?.container;
  const slot = player.selectedSlotIndex;
  const item = container?.getItem(slot);
  return item?.typeId === ITEM ? { container, slot, item } : undefined;
}

/** Jede Rolle bekommt beim ersten Benutzen eine eigene Kennung. */
function kennung(hand) {
  let id = hand.item.getDynamicProperty(P_ID);
  if (typeof id !== "string") {
    id = Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
    hand.item.setDynamicProperty(P_ID, id);
    hand.container.setItem(hand.slot, hand.item);
  }
  return id;
}

function leseZeilen(item) {
  try {
    const z = JSON.parse(item.getDynamicProperty(P_ZEILEN) ?? "[]");
    return Array.from({ length: ZEILEN }, (_, i) => String(z[i] ?? ""));
  } catch {
    return Array(ZEILEN).fill("");
  }
}

async function schreiben(player, hand) {
  const id = kennung(hand);
  const titel = String(hand.item.getDynamicProperty(P_TITEL) ?? "");
  const zeilen = leseZeilen(hand.item);
  const form = new ModalFormData()
    .title(FORM_TITEL)
    .textField(" ", "Überschrift", { defaultValue: titel })
    .divider();
  zeilen.forEach((z, i) => form.textField(" ", i === 0 ? "Hier schreiben ..." : " ", { defaultValue: z }));
  form.divider()
    .toggle("Inventarfächer", { defaultValue: hand.item.getDynamicProperty(P_FAECHER) === true })
    .submitButton("Speichern");

  player.playSound("item.book.page_turn");
  const antwort = await form.show(player);
  if (antwort.canceled || !antwort.formValues) return;

  const texte = antwort.formValues.filter((v) => typeof v === "string");
  let faecher = antwort.formValues.find((v) => typeof v === "boolean") === true;

  // Die Rolle muss noch am selben Platz liegen.
  const jetzt = hand.container.getItem(hand.slot);
  if (jetzt?.typeId !== ITEM || jetzt.getDynamicProperty(P_ID) !== id) {
    player.sendMessage("§cDie Rolle ist nicht mehr an ihrem Platz, nichts gespeichert.");
    return;
  }
  if (!faecher && world.getDynamicProperty(`schriftrolle:voll_${id}`)) {
    faecher = true;
    player.sendMessage("In den Fächern liegen noch Gegenstände. Erst ausräumen, dann abschalten.");
  }
  jetzt.setDynamicProperty(P_TITEL, texte[0] ?? "");
  jetzt.setDynamicProperty(P_ZEILEN, JSON.stringify(texte.slice(1, 1 + ZEILEN)));
  jetzt.setDynamicProperty(P_FAECHER, faecher);
  jetzt.nameTag = texte[0] ? `§r${texte[0]}` : undefined;
  hand.container.setItem(hand.slot, jetzt);
  player.onScreenDisplay.setActionBar(faecher ? "Gespeichert. Schleichen + Benutzen öffnet die Fächer." : "Gespeichert.");
}

// ------------------------------------------------------------ Fächer
// Die Gegenstände liegen immer in einer echten Behälter-Entity. Sie wird nie kopiert oder neu
// gebaut, nur verschoben: vor den Spieler zum Öffnen, danach oben an die Bauhöhe.

function inventar(entity) {
  return entity.getComponent("minecraft:inventory").container;
}

function istLeer(entity) {
  const c = inventar(entity);
  for (let i = 0; i < c.size; i++) if (c.getItem(i)) return false;
  return true;
}

function merkeOrt(id, entity) {
  const p = entity.location;
  world.setDynamicProperty(`schriftrolle:ort_${id}`,
    JSON.stringify({ d: entity.dimension.id, x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) }));
}

function vergiss(id) {
  world.setDynamicProperty(`schriftrolle:ort_${id}`, undefined);
  world.setDynamicProperty(`schriftrolle:voll_${id}`, undefined);
}

function sucheGeladen(id) {
  for (const d of ["overworld", "nether", "the_end"]) {
    const e = world.getDimension(d).getEntities({ type: FACH })
      .find((x) => x.getDynamicProperty(P_ID) === id);
    if (e) return e;
  }
  return undefined;
}

const warte = (ticks) => new Promise((r) => system.runTimeout(r, ticks));

/** Holt das gespeicherte Fach; lädt dafür kurz seinen Chunk. */
async function findeFach(id) {
  const geladen = sucheGeladen(id);
  if (geladen) return { entity: geladen };
  const roh = world.getDynamicProperty(`schriftrolle:ort_${id}`);
  if (typeof roh !== "string") return { entity: undefined };
  const ort = JSON.parse(roh);
  const name = `schriftrolle_${id}`;
  const dim = world.getDimension(ort.d);
  const punkt = { x: ort.x, y: ort.y, z: ort.z };
  await world.tickingAreaManager.createTickingArea(name, { dimension: dim, from: punkt, to: punkt });
  let entity;
  for (let i = 0; i < 20 && !entity; i++) {
    await warte(5);
    entity = sucheGeladen(id);
  }
  return { entity, bereich: name, fehlt: !entity };
}

function vorDenSpieler(player) {
  const kopf = player.getHeadLocation();
  const blick = player.getViewDirection();
  const laenge = Math.hypot(blick.x, blick.z) || 1;
  return { x: kopf.x + (blick.x / laenge) * 1.4, y: kopf.y - 0.45, z: kopf.z + (blick.z / laenge) * 1.4 };
}

async function oeffneFach(player, hand) {
  const id = kennung(hand);
  if (beschaeftigt.has(player.id)) return;
  if (aktiv.get(id)?.offen) {
    player.onScreenDisplay.setActionBar("Die Fächer sind gerade offen.");
    return;
  }
  beschaeftigt.add(player.id);
  let bereich;
  try {
    const fund = await findeFach(id);
    bereich = fund.bereich;
    let entity = fund.entity;
    if (fund.fehlt && world.getDynamicProperty(`schriftrolle:voll_${id}`)) {
      // Nie ein leeres Fach über ein gefülltes legen.
      player.sendMessage("§cDie Fächer wurden nicht gefunden. Bitte gleich noch einmal versuchen.");
      return;
    }
    const ziel = vorDenSpieler(player);
    if (entity) entity.teleport(ziel, { dimension: player.dimension });
    else {
      entity = player.dimension.spawnEntity(FACH, ziel);
      entity.setDynamicProperty(P_ID, id);
    }
    entity.nameTag = FACH_NAME;
    merkeOrt(id, entity);
    aktiv.set(id, { entityId: entity.id, spielerId: player.id, offen: 0, seit: system.currentTick });
    player.onScreenDisplay.setActionBar("Schwebende Rolle antippen, um die Fächer zu öffnen.");
  } finally {
    beschaeftigt.delete(player.id);
    if (bereich) world.tickingAreaManager.removeTickingArea(bereich);
  }
}

/** Fach wegräumen: leer -> entfernen, sonst oben an der Bauhöhe parken. */
function raeumeWeg(entity) {
  if (!entity?.isValid) return;
  const id = entity.getDynamicProperty(P_ID);
  aktiv.delete(id);
  if (typeof id !== "string" || istLeer(entity)) {
    entity.remove();
    if (typeof id === "string") vergiss(id);
    return;
  }
  const p = entity.location;
  entity.teleport({ x: Math.floor(p.x) + 0.5, y: entity.dimension.heightRange.max - 3, z: Math.floor(p.z) + 0.5 });
  entity.nameTag = "";
  world.setDynamicProperty(`schriftrolle:voll_${id}`, true);
  merkeOrt(id, entity);
}

world.afterEvents.entityContainerOpened.subscribe(({ entity }) => {
  if (entity.typeId !== FACH) return;
  const id = entity.getDynamicProperty(P_ID);
  if (typeof id !== "string") return;
  // Vorsichtshalber als gefüllt merken; beim Schließen wird neu geprüft.
  world.setDynamicProperty(`schriftrolle:voll_${id}`, true);
  const z = aktiv.get(id);
  if (z) z.offen++;
});

world.afterEvents.entityContainerClosed.subscribe(({ entity }) => {
  if (entity.typeId !== FACH) return;
  const id = entity.getDynamicProperty(P_ID);
  const z = aktiv.get(id);
  if (z && --z.offen > 0) return;
  // Sofort merken, ob etwas darin liegt, dann einen Tick später wegräumen.
  if (typeof id === "string") world.setDynamicProperty(`schriftrolle:voll_${id}`, istLeer(entity) ? undefined : true);
  system.run(() => raeumeWeg(entity));
});

system.runInterval(() => {
  for (const [id, z] of aktiv) {
    const entity = world.getEntity(z.entityId);
    if (!entity?.isValid) { aktiv.delete(id); continue; }
    if (z.offen > 0) {
      // Falls der Spieler die Welt verlassen hat, ohne dass "geschlossen" ankam.
      if (!world.getAllPlayers().some((p) => p.id === z.spielerId)) raeumeWeg(entity);
      continue;
    }
    if (system.currentTick - z.seit >= WARTEZEIT) raeumeWeg(entity);
  }
}, 10);
