// Hauptmenue, Arenen, Kits und Verwaltung.
import { system, world } from "@minecraft/server";
import { ARENAS } from "./maps.js";
import { KITS } from "./kits.js";
import * as kitstore from "./kitstore.js";
import * as game from "./game.js";
import { openEditorHome, kitIcon } from "./editor.js";
import { openForges } from "./tools.js";
import { page, confirm, BACK } from "./forms.js";

const preview = (map) => "textures/ui/pvpkit/arena_" + map.key;

function mainEntries(player) {
  const out = [];
  const lastArena = game.prefs.get(player, "lastArena");
  const lastKit = game.prefs.get(player, "lastKit");
  const lastName = game.kitName(lastKit);
  if (lastArena !== undefined && ARENAS[lastArena] && lastName) {
    out.push({ text: `§aNochmal§r\n${ARENAS[lastArena].name}`, icon: "textures/items/netherite_sword", value: "again" });
  }
  out.push({ text: "Arenen", icon: "textures/items/diamond_sword", value: "arenas" });
  out.push({ text: "Kits", icon: "textures/items/diamond_chestplate", value: "kits" });
  out.push({ text: "Kit-Editor", icon: "textures/items/book_writable", value: "editor" });
  out.push({ text: "Schmieden", icon: "textures/items/diamond_axe", value: "forges" });
  if (game.isAdmin(player)) out.push({ text: "Verwaltung", icon: "textures/items/name_tag", value: "admin" });
  if (game.isSaved(player)) out.push({ text: "Verlassen", icon: "textures/items/door_wood", value: "leave" });
  return out;
}

/** Jede Unterseite gibt "back" zurueck, wenn das Hauptmenue wieder erscheinen soll. */
export async function openMain(player) {
  for (;;) {
    const saved = game.isSaved(player);
    const what = await page(player, "tiles", "PvPKit", mainEntries(player),
      saved ? "Dein Inventar ist gesichert. Verlassen gibt es zurück." : "Arena wählen, Kit nehmen, los.");
    let result;
    if (what === "again") return game.joinArena(player, game.prefs.get(player, "lastArena"), game.prefs.get(player, "lastKit"));
    else if (what === "arenas") result = await openArenas(player);
    else if (what === "kits") result = await openKits(player);
    else if (what === "editor") result = await openEditorHome(player);
    else if (what === "forges") result = await openForges(player);
    else if (what === "admin") result = await openAdmin(player);
    else if (what === "leave") return game.leave(player);
    if (result !== "back") return;
    await system.waitTicks(1);
  }
}

const arenaCards = () => ARENAS.map((map, i) => {
  const n = game.playersIn("arena:" + i).length;
  return { text: n ? `${map.name} §a(${n})` : map.name, icon: preview(map), value: i };
});

export async function openArenas(player) {
  for (;;) {
    const index = await page(player, "cards", "Arenen", [{ ...BACK, icon: undefined }, ...arenaCards()], "Tippe eine Arena an");
    if (index === undefined) return;
    if (index === "back") return "back";
    const extra = [];
    const lastKit = game.prefs.get(player, "lastKit");
    if (game.kitName(lastKit)) extra.push({ text: `§aWie zuletzt§r\n${game.kitName(lastKit)}`, icon: "textures/items/totem", value: lastKit });
    if (game.isSaved(player) || game.isAdmin(player)) extra.push({ text: "Ohne neues Kit", icon: "textures/items/bucket_empty", value: "keep" });
    const ref = await pickKit(player, ARENAS[index].name + ": Kit", extra);
    if (ref === undefined) return;
    if (ref !== "back") return game.joinArena(player, index, ref === "keep" ? null : ref);
    await system.waitTicks(1);
  }
}

/** Alle Kits auf einer Seite: erst die eigenen, dann die Standard-Kits. */
export async function pickKit(player, title, extra = []) {
  const own = kitstore.list().map((k) => ({ text: "§d" + k.name, icon: kitIcon(k.id), value: "eigen:" + k.id }));
  return page(player, "icons", title,
    [BACK, ...extra, ...own, ...KITS.map((k) => ({ text: k.name, icon: k.icon, value: k.id }))], "Tippe ein Kit an");
}

export async function openKits(player) {
  for (;;) {
    const ref = await pickKit(player, "Kits");
    if (ref === undefined) return;
    if (ref === "back") return "back";
    if (game.mayUseKitsHere(player)) return game.giveKit(player, ref);
    // Ohne Operator-Rechte gibt es Kits nur in der Arena: gleich eine aussuchen
    const index = await page(player, "cards", "Wo willst du kämpfen?", [{ ...BACK, icon: undefined }, ...arenaCards()],
      game.kitName(ref));
    if (index === undefined) return;
    if (index !== "back") return game.joinArena(player, index, ref);
    await system.waitTicks(1);
  }
}

async function pickTargets(player) {
  const t = await page(player, "list", "An wen?", [
    { text: "§aAlle Spieler", icon: "textures/items/totem", value: "all" },
    ...world.getAllPlayers().map((p) => ({ text: p.name, icon: "textures/items/name_tag", value: p.id })),
    BACK,
  ]);
  if (t === undefined || t === "back") return [];
  return world.getAllPlayers().filter((p) => t === "all" || p.id === t);
}

export async function openAdmin(player) {
  if (!game.isAdmin(player)) return;
  for (;;) {
    const what = await page(player, "tiles", "Verwaltung", [
      BACK,
      { text: "Kit an\nSpieler geben", icon: "textures/items/name_tag", value: "give" },
      { text: "Arena\nzurücksetzen", icon: "textures/items/bucket_water", value: "reset" },
    ], "Nur für Operatoren");
    if (what === undefined) return;
    if (what === "back") return "back";
    if (what === "give") {
      const ref = await pickKit(player, "Kit an Spieler geben");
      if (ref && ref !== "back") {
        const targets = await pickTargets(player);
        if (targets.length) {
          let ok = 0;
          for (const t of targets) if (await game.giveKit(t, ref, true)) ok++;
          return game.msg(player, `Kit §b${game.kitName(ref)}§r an ${ok} Spieler vergeben.`);
        }
      }
    }
    if (what === "reset") {
      const index = await page(player, "cards", "Arena zurücksetzen", [{ ...BACK, icon: undefined }, ...arenaCards()]);
      if (typeof index === "number" && (await confirm(player, "Zurücksetzen", ARENAS[index].name + " neu herrichten?"))) {
        return game.resetArena(index, player);
      }
    }
    await system.waitTicks(1);
  }
}
