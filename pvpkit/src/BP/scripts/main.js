// PvPKit - Einstieg: Registrierungen, Befehle, Ereignisse.
import {
  system, world, Player, GameMode, ItemStack, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus,
} from "@minecraft/server";
import { ARENAS } from "./maps.js";
import { startAtmosphere, clearFog } from "./atmosphere.js";
import { KITS } from "./kits.js";
import * as kitstore from "./kitstore.js";
import * as game from "./game.js";
import { giveStack, hasItem, MENU_ITEM } from "./items.js";
import { openMain } from "./menu.js";
import { menuPending } from "./forms.js";
import { openEditorHome } from "./editor.js";
import { openArmorForge, openWeaponForge } from "./tools.js";

const DIM = game.DIM;
const run = (fn) => system.run(() => Promise.resolve(fn()).catch((e) => console.warn(`[PvPKit] ${e} ${e?.stack ?? ""}`)));

// ------------------------------------------------------------ Befehle
system.beforeEvents.startup.subscribe((ev) => {
  ev.dimensionRegistry.registerCustomDimension(DIM);
  const reg = ev.customCommandRegistry;
  reg.registerEnum("pvpkit:kitname", KITS.map((k) => k.id));
  reg.registerEnum("pvpkit:arenaname", ARENAS.map((a) => a.id));

  const command = (name, description, mandatory, optional, fn) =>
    reg.registerCommand(
      {
        name: "pvpkit:" + name,
        description,
        permissionLevel: CommandPermissionLevel.Any,
        cheatsRequired: false,
        mandatoryParameters: mandatory,
        optionalParameters: optional,
      },
      (origin, ...args) => {
        const self = origin.sourceEntity instanceof Player ? origin.sourceEntity : undefined;
        const error = fn(self, ...args);
        return error
          ? { status: CustomCommandStatus.Failure, message: error }
          : { status: CustomCommandStatus.Success };
      },
    );

  const PLAYERS = { type: CustomCommandParamType.PlayerSelector, name: "spieler" };
  const needSelf = "Nur für Spieler.";

  /** Ziele pruefen: fuer andere braucht man Operator-Rechte (Befehlsblock/Konsole duerfen immer). */
  const give = (self, ref, targets) => {
    const list = targets ?? (self ? [self] : []);
    if (!list.length) return "Kein Spieler angegeben.";
    if (self && !game.isAdmin(self) && list.some((p) => p.id !== self.id)) return "Nur Operatoren geben anderen Kits.";
    run(async () => {
      // selbst: wie im Menue; fuer andere: sie bleiben, wo sie sind
      for (const p of list) await game.giveKit(p, ref, !self || p.id !== self.id);
    });
  };

  command("menu", "PvP-Menü öffnen", [], [], (self) => (self ? void run(() => openMain(self)) : needSelf));
  command("kit", "Kit geben", [{ type: CustomCommandParamType.Enum, name: "pvpkit:kitname" }], [PLAYERS],
    (self, kit, targets) => give(self, kit, targets));
  command("eigen", "Eigenes Kit geben", [{ type: CustomCommandParamType.String, name: "name" }], [PLAYERS],
    (self, name, targets) => {
      // nach dem Aufruf suchen: Scoreboard-Zugriffe sind erst ausserhalb des Befehls sicher
      run(async () => {
        const entry = kitstore.list().find((k) => k.name.toLowerCase() === String(name).toLowerCase());
        if (!entry) return self && game.msg(self, "§cKein eigenes Kit mit diesem Namen.");
        const error = give(self, "eigen:" + entry.id, targets);
        if (error && self) game.msg(self, "§c" + error);
      });
    });
  command("arena", "In eine Arena gehen", [{ type: CustomCommandParamType.Enum, name: "pvpkit:arenaname" }],
    [{ type: CustomCommandParamType.Enum, name: "pvpkit:kitname" }], (self, arena, kit) => {
      if (!self) return needSelf;
      const index = ARENAS.findIndex((a) => a.id === arena);
      run(() => game.joinArena(self, index, kit ?? game.prefs.get(self, "lastKit") ?? "standard"));
    });
  command("leave", "PvP verlassen, Inventar zurück", [], [], (self) => (self ? void run(() => game.leave(self)) : needSelf));
});

// ------------------------------------------------------------ Gegenstaende benutzen
const lastUse = new Map();
function useItem(player, typeId) {
  const now = system.currentTick;
  if (menuPending(player) || now - (lastUse.get(player.id) ?? -100) < 10) return;
  lastUse.set(player.id, now);
  const sneak = player.isSneaking;
  run(() => {
    if (typeId === MENU_ITEM) return openMain(player);
    if (typeId === "pvpkit:armor_forge") return openArmorForge(player, sneak);
    if (typeId === "pvpkit:weapon_forge") return openWeaponForge(player, sneak);
    if (typeId === "pvpkit:kit_book") return openEditorHome(player);
  });
}

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack?.typeId.startsWith("pvpkit:")) useItem(source, itemStack.typeId);
});

world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
  const id = ev.itemStack?.typeId;
  if (id?.startsWith("pvpkit:")) {
    ev.cancel = true;
    if (ev.isFirstEvent) useItem(ev.player, id);
    return;
  }
  const map = game.arenaAt(ev.block.dimension, ev.block.location);
  if (!map) return;
  // Endertruhen wuerden Kit-Sachen in die normale Welt tragen
  if (ev.block.typeId === "minecraft:ender_chest" && ev.player.getGameMode() !== GameMode.Creative) {
    ev.cancel = true;
    return;
  }
  // Eimer, Feuerzeug usw. veraendern die Arena
  if (id && /bucket|flint_and_steel|fire_charge|_axe$|_shovel$|_hoe$|bone_meal/.test(id)) {
    const location = { ...ev.block.location };
    system.run(() => game.markDirty(map, location));
  }
});

// ------------------------------------------------------------ Beitritt, Tod, Wiedereinstieg
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) {
    clearFog(player); // Nebel aus der letzten Sitzung
    game.unpark(player); // waehrend eines Zuruecksetzens gegangen
    // im Tod das Spiel verlassen: beim naechsten Beitritt zurueck in die Arena
    if (game.prefs.get(player, "respawn")) backAfterDeath(player, 40);
    if (!game.prefs.get(player, "welcomed")) {
      system.runTimeout(() => {
        if (!player.isValid) return;
        // ohne Sperre: in der normalen Welt darf man ihn weglegen
        if (!hasItem(player, MENU_ITEM)) giveStack(player, new ItemStack(MENU_ITEM, 1));
        game.prefs.set(player, "welcomed", true);
        game.msg(player, "Benutze das §dPvP-Menü§r (oder §e/pvpkit:menu§r).");
      }, 40);
    }
    return;
  }
  if (game.prefs.get(player, "respawn")) backAfterDeath(player, 5);
});

/** Sofort wieder in dieselbe Arena mit demselben Kit. */
function backAfterDeath(player, delay) {
  game.prefs.set(player, "respawn", false);
  system.runTimeout(() => {
    if (!player.isValid) return;
    const arena = game.prefs.get(player, "lastArena") ?? 0;
    const kit = game.prefs.get(player, "lastKit");
    run(() => game.joinArena(player, arena, game.kitName(kit) ? kit : "standard"));
  }, delay);
}

world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
  if (!(deadEntity instanceof Player) || !game.locationOf(deadEntity)) return;
  game.prefs.set(deadEntity, "respawn", true);
  game.prefs.set(deadEntity, "loc", "tot"); // zaehlt nicht mehr zur Arena, kein zweiter Absturz-Tod
  const dim = deadEntity.dimension;
  if (dim.id !== DIM) return;
  const location = { ...deadEntity.location };
  // Kit-Gegenstaende nicht auf dem Arenaboden liegen lassen
  system.runTimeout(() => {
    for (const type of ["minecraft:item", "minecraft:xp_orb"]) {
      for (const e of dim.getEntities({ type, location, maxDistance: 10 })) e.remove();
    }
  }, 3);
}, { entityTypes: ["minecraft:player"] });

// ------------------------------------------------------------ Arena-Schutz: nur Selbstgebautes ist abbaubar
const key = (p) => `${p.x},${p.y},${p.z}`;

world.beforeEvents.playerBreakBlock.subscribe((ev) => {
  const map = game.arenaAt(ev.block.dimension, ev.block.location);
  if (!map || ev.player.getGameMode() === GameMode.Creative) return;
  if (!game.placedOf(map).has(key(ev.block.location))) ev.cancel = true;
});

world.afterEvents.playerPlaceBlock.subscribe(({ block }) => {
  const map = game.arenaAt(block.dimension, block.location);
  if (!map) return;
  game.placedOf(map).add(key(block.location));
  game.markDirty(map, block.location);
});

world.afterEvents.playerBreakBlock.subscribe(({ block }) => {
  const map = game.arenaAt(block.dimension, block.location);
  if (map) game.markDirty(map, block.location);
});

world.beforeEvents.explosion.subscribe((ev) => {
  if (ev.dimension.id !== DIM) return;
  const impacted = ev.getImpactedBlocks();
  if (!impacted.length) return;
  ev.setImpactedBlocks(impacted.filter((block) => {
    const map = game.arenaAt(ev.dimension, block.location);
    return !map || game.placedOf(map).has(key(block.location));
  }));
});

// ------------------------------------------------------------ Dauer-Aufgaben
function watchPlayers() {
  for (const p of world.getAllPlayers()) {
    const loc = game.locationOf(p);
    if (!loc.startsWith("arena:") || !p.isValid || game.isBusy(p)) continue;
    if (system.currentTick < (game.graceUntil.get(p.id) ?? 0)) continue;
    if (!(p.getComponent("minecraft:health")?.currentValue > 0)) continue; // schon tot
    if (p.dimension.id !== DIM) {
      // ohne Operator-Rechte aus der Arena-Welt geraten: eigenes Inventar zurueck
      if (!game.isAdmin(p)) run(() => game.leave(p));
      continue;
    }
    const map = ARENAS[Number(loc.slice(6))];
    if (!map) continue;
    const { x, y, z } = p.location;
    const o = map.origin;
    const mode = p.getGameMode();
    const fighting = mode === GameMode.Survival || mode === GameMode.Adventure;
    if (y < map.killY) {
      if (fighting) p.kill();
    } else if (fighting && (y > o.y + map.size.y + 90 || x < o.x || z < o.z || x > o.x + map.size.x || z > o.z + map.size.z)) {
      game.teleportTo(p, game.pickSpawn(map, []));
    }
  }
}

world.afterEvents.worldLoad.subscribe(() => {
  startAtmosphere();
  system.runInterval(watchPlayers, 10);

  // keine Monster in den Arenen, benutzte leere Arenen wiederherstellen
  system.runInterval(() => {
    if (world.getAllPlayers().some((p) => p.dimension.id === DIM)) {
      for (const e of world.getDimension(DIM).getEntities({ families: ["monster"] })) e.remove();
    }
    game.restoreEmptyArenas();
  }, 100);
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  lastUse.delete(playerId);
  game.graceUntil.delete(playerId);
});
