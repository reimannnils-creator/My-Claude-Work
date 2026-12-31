// Alle Menueseiten sind ActionForms mit einer unsichtbaren Markierung im Titel.
// Die eigene Oberflaeche im Resource Pack erkennt daran, welches Layout sie zeigt.
import { system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason } from "@minecraft/server-ui";

const MARK = "§q§k§r";
const CODE = { tiles: "§1§r", cards: "§2§r", icons: "§3§r", editor: "§4§r", list: "§5§r" };

const PAUSE = 5; // Ticks zwischen Antwort und naechstem Fenster, damit das alte sicher zu ist
const answered = new Map(); // Spieler-ID -> Tick der letzten Antwort
const closed = new Map(); // Spieler-ID -> Tick, in dem mit X geschlossen wurde
const pending = new Map(); // Spieler-ID -> Tick, ab dem ein Fenster unterwegs ist

/** Ist gerade ein Fenster unterwegs? Dann startet ein Doppeltipp kein zweites Menue. */
export const menuPending = (player) => system.currentTick - (pending.get(player.id) ?? -99) < 30;

/**
 * Zeigt ein Formular; wartet, falls gerade der Chat o. Ae. offen ist.
 * X schliesst das ganze Menue. sub: nur diese eine Eingabe abbrechen.
 */
export async function show(form, player, sub = false) {
  const id = player.id;
  // nach X laeuft die Menuekette zurueck: keine Seite davon darf wieder aufgehen
  if (system.currentTick - (closed.get(id) ?? -99) < 2) return { canceled: true };
  pending.set(id, system.currentTick);
  try {
    const pause = (answered.get(id) ?? -99) + PAUSE - system.currentTick;
    if (pause > 0) await system.waitTicks(pause);
    for (let i = 0; i < 40; i++) {
      if (!player.isValid) break;
      const r = await form.show(player);
      if (r.canceled && r.cancelationReason === FormCancelationReason.UserBusy) {
        await system.waitTicks(5);
        continue;
      }
      answered.set(id, system.currentTick);
      if (!sub && r.canceled && r.cancelationReason === FormCancelationReason.UserClosed) closed.set(id, system.currentTick);
      return r;
    }
    return { canceled: true };
  } finally {
    pending.delete(id);
  }
}

/** entries: {text, icon?, value}. Gibt value zurueck, undefined wenn geschlossen. */
export async function page(player, kind, title, entries, hint = "") {
  const form = new ActionFormData().title(MARK + CODE[kind] + title).body(hint);
  for (const e of entries) {
    if (e.icon) form.button(e.text || "§r", e.icon);
    else form.button(e.text || "§r");
  }
  const r = await show(form, player);
  return r.canceled ? undefined : entries[r.selection]?.value;
}

export const BACK = { text: "< Zurück", icon: "textures/items/door_wood", value: "back" };

export async function confirm(player, title, hint) {
  return (await page(player, "list", title, [
    { text: "Ja", icon: "textures/items/totem", value: "yes" },
    { text: "Abbrechen", icon: "textures/items/door_wood", value: "no" },
  ], hint)) === "yes";
}

/** Naechster Wert in der Liste (am Ende wieder von vorn). */
export const next = (list, value) => list[(list.indexOf(value) + 1) % list.length];
