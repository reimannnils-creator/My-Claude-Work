// Villager Talk – talk to villagers.
//
// In the game (stable APIs only): a villager turns to you, stops, shows a 3D speech bubble above its
// head (words appear as it speaks), and says "Hm?" / "Hmmm..." in the villager voice.
// The thinking (Claude) and the spoken answers (villager TTS, microphone) come from the
// "Villager Talk Bridge" on a PC, connected with /connect. Without the bridge: /vt:talk for small talk.
//
// Commands used by the bridge (all return quickly, world changes run in system.run):
//   /vt:context [player]                         -> JSON: nearest villager + world context
//   /vt:state <villager> <listen|think|idle> [player]
//   /vt:say <villager> <text> [seconds] [mumble] [player]
//   /vt:bridge <on|off>                          -> heartbeat (shows the "just talk" hints)
// For players: /vt:talk (small talk), /vt:help, /vt:debug

import {
  system,
  world,
  Player,
  CommandPermissionLevel,
  CustomCommandParamType,
  CustomCommandStatus,
  TextPrimitive,
} from "@minecraft/server";
import { MessageFormData } from "@minecraft/server-ui";
import { LINES, DURATIONS } from "./lines.js";

const TALKERS = [
  "minecraft:villager_v2",
  "minecraft:villager",
  "minecraft:wandering_trader",
  "minecraft:zombie_villager_v2",
  "minecraft:zombie_villager",
];
const TALK_RADIUS = 8;          // blocks: the nearest villager in this radius is the one you talk to
const HINT_RADIUS = 4;
const BRIDGE_TIMEOUT = 20 * 30; // ticks without heartbeat until the bridge counts as gone
const WRAP = 30;                // characters per bubble line

// villager_v2 "minecraft:variant" -> profession
const PROFESSIONS = [
  ["unemployed", "Arbeitslos"], ["farmer", "Bauer"], ["fisherman", "Fischer"], ["shepherd", "Schäfer"],
  ["fletcher", "Pfeilmacher"], ["librarian", "Bibliothekar"], ["cartographer", "Kartograf"],
  ["cleric", "Geistlicher"], ["armorer", "Rüstungsschmied"], ["weaponsmith", "Waffenschmied"],
  ["toolsmith", "Werkzeugschmied"], ["butcher", "Metzger"], ["leatherworker", "Gerber"],
  ["mason", "Steinmetz"], ["nitwit", "Nichtsnutz"],
];
// "minecraft:mark_variant" -> village type (skin)
const SKINS = ["plains", "desert", "jungle", "savanna", "snow", "swamp", "taiga"];
const NAMES = [
  "Bärbel", "Heinrich", "Gustav", "Hilde", "Otto", "Frieda", "Klaus", "Greta", "Bruno", "Ilse",
  "Egon", "Waltraud", "Fritz", "Lotte", "Herbert", "Erna", "Kurt", "Elfriede", "Willi", "Trude",
  "Hubert", "Gisela", "Rudi", "Marianne", "Bernd", "Ursel", "Horst", "Anneliese", "Dieter", "Liesl",
];

let bridgeSeen = -1e9;             // tick of the last bridge heartbeat
const talks = new Map();           // villager id -> { bubble, timer, until, mode, playerId }
const nearState = new Map();       // player id -> villager id last hinted

// ------------------------------------------------------------------ helpers
/** FNV-1a 32 bit – same function in the bridge (voice style per villager). */
function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function isBaby(e) {
  try { return !!e.getComponent("minecraft:is_baby"); } catch { return false; }
}

/** Voice of a villager: babies "hoch", the others villager/tief/hoch by id (as in the bridge). */
function styleOf(e) {
  if (isBaby(e)) return "hoch";
  if (e.typeId.includes("zombie")) return "tief";
  const r = fnv1a(e.id) % 4;
  return r === 2 ? "tief" : r === 3 ? "hoch" : "villager";
}

function nameOf(e) {
  if (e.nameTag) return e.nameTag;
  let n;
  try { n = e.getDynamicProperty("vt:name"); } catch { n = undefined; }
  if (typeof n === "string" && n) return n;
  return NAMES[fnv1a(e.id + "name") % NAMES.length];
}

function rememberName(e) {
  try { if (!e.getDynamicProperty("vt:name")) e.setDynamicProperty("vt:name", nameOf(e)); } catch { /* read-only context */ }
}

function profession(e) {
  if (e.typeId === "minecraft:wandering_trader") return ["wandering trader", "Fahrender Händler"];
  if (e.typeId.includes("zombie")) return ["zombie villager", "Zombie-Dorfbewohner"];
  let v = 0;
  try { v = e.getComponent("minecraft:variant")?.value ?? 0; } catch { v = 0; }
  return PROFESSIONS[v] ?? PROFESSIONS[0];
}

function skin(e) {
  try { return SKINS[e.getComponent("minecraft:mark_variant")?.value ?? 0] ?? "plains"; } catch { return "plains"; }
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function findPlayer(name, origin) {
  if (name) {
    const p = world.getPlayers({ name })[0];
    if (p) return p;
  }
  const src = origin?.sourceEntity ?? origin?.initiator;
  if (src instanceof Player) return src;
  return world.getPlayers()[0];
}

function nearestVillager(player, radius = TALK_RADIUS) {
  let best, bd = Infinity;
  for (const type of TALKERS) {
    for (const e of player.dimension.getEntities({ type, location: player.location, maxDistance: radius })) {
      const d = dist(e.location, player.location);
      if (d < bd) { bd = d; best = e; }
    }
  }
  return best;
}

function villagerById(id, player) {
  if (id && id !== "nearest") {
    try {
      const e = world.getEntity(id);
      if (e && e.isValid) return e;
    } catch { /* unknown id */ }
  }
  return player ? nearestVillager(player) : undefined;
}

function wrap(text, width = WRAP) {
  const out = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && (line + " " + w).length > width) { out.push(line); line = w; }
    else line = line ? line + " " + w : w;
  }
  if (line) out.push(line);
  return out.slice(0, 8).join("\n");
}

function headOffset(e) {
  return { x: 0, y: isBaby(e) ? 1.45 : 2.55, z: 0 };
}

// ------------------------------------------------------------------ speech bubble + talking pose
function stopTalk(id) {
  const t = talks.get(id);
  if (!t) return;
  if (t.timer !== undefined) system.clearRun(t.timer);
  try { t.bubble?.remove(); } catch { /* already gone */ }
  talks.delete(id);
}

function bubble(e, text) {
  const t = new TextPrimitive(headOffset(e), text);
  t.attachedTo = e;
  t.backgroundColorOverride = { red: 0.16, green: 0.11, blue: 0.06, alpha: 0.78 };
  t.maximumRenderDistance = 24;
  t.depthTest = true;
  world.primitiveShapesManager.addText(t, e.dimension);
  return t;
}

/** Villager turns to the player and stands still for `ticks`. */
function face(e, player, ticks) {
  try { e.addEffect("slowness", Math.max(20, ticks), { amplifier: 255, showParticles: false }); } catch { /* immune */ }
  if (player?.isValid) {
    try { e.teleport(e.location, { facingLocation: player.getHeadLocation() }); } catch { /* not allowed */ }
  }
}

/**
 * Show `text` above the villager: words appear over `seconds` (the length of the spoken answer),
 * then stay a moment. mumble: villager "hmm" sounds while speaking (when no voice audio plays).
 */
function say(e, player, text, seconds, mumble, sound) {
  stopTalk(e.id);
  rememberName(e);
  const words = text.split(/\s+/).filter(Boolean);
  const total = Math.max(1, Math.round((seconds > 0 ? seconds : 0.33 * words.length + 0.6) * 20));
  const hold = 60;
  const b = bubble(e, "§f" + (words[0] ?? ""));
  b.timeLeft = (total + hold) / 20 + 2;
  if (sound) e.dimension.playSound(sound, e.location, { volume: 1.0 });
  face(e, player, total + hold);
  let tick = 0, shown = 0;
  const pitch = isBaby(e) ? 1.5 : 1.0;
  const timer = system.runInterval(() => {
    if (!e.isValid) { stopTalk(e.id); return; }
    tick += 2;
    const want = Math.min(words.length, Math.ceil((tick / (total * 0.92)) * words.length));
    if (want !== shown) {
      shown = want;
      try { b.setText("§f" + wrap(words.slice(0, shown).join(" "))); } catch { /* removed */ }
    }
    if (mumble && tick < total && tick % 10 === 0) {
      e.dimension.playSound("mob.villager.ambient", e.location, { pitch: pitch * (0.9 + Math.random() * 0.25), volume: 0.7 });
    }
    if (tick % 20 === 0 && tick < total) face(e, player, 30);
    if (tick >= total + hold) stopTalk(e.id);
  }, 2);
  talks.set(e.id, { bubble: b, timer, mode: "say" });
}

/** "Listening" / "thinking" bubble with the villager's own hum. */
function setState(e, player, state) {
  if (state === "idle") { stopTalk(e.id); return; }
  stopTalk(e.id);
  rememberName(e);
  const st = styleOf(e);
  const b = bubble(e, state === "listen" ? "§7..." : "§7Hmm");
  b.timeLeft = 30;
  face(e, player, 200);
  e.dimension.playSound(`villager_talk.${st}.${state === "listen" ? "hm" : "think"}`, e.location, { volume: 1.0 });
  let tick = 0;
  const timer = system.runInterval(() => {
    if (!e.isValid) { stopTalk(e.id); return; }
    tick += 5;
    const dots = ".".repeat((tick / 5) % 4);
    try { b.setText(state === "listen" ? "§7" + (dots || ".") + "§r§7?" : "§7Hmm" + dots); } catch { /* removed */ }
    if (tick % 20 === 0) face(e, player, 30);
    if (state === "think" && tick % 60 === 0) {
      e.dimension.spawnParticle("minecraft:villager_happy", { x: e.location.x, y: e.location.y + 2.2, z: e.location.z });
    }
    if (tick > 20 * 30) stopTalk(e.id);       // safety: the bridge did not answer
  }, 5);
  talks.set(e.id, { bubble: b, timer, mode: state });
}

// ------------------------------------------------------------------ context for the bridge
function context(player, villager) {
  const ctx = { ok: true, version: 1 };
  let holding = "nothing";
  try {
    const inv = player.getComponent("minecraft:inventory")?.container;
    holding = inv?.getItem(player.selectedSlotIndex)?.typeId ?? "nothing";
  } catch { /* no inventory */ }
  let health;
  try { health = Math.round(player.getComponent("minecraft:health")?.currentValue ?? 20); } catch { health = undefined; }
  ctx.player = { name: player.name, holding, health, dimension: player.dimension.id };
  if (!villager) return { ok: false, error: "no_villager", player: ctx.player };
  const [prof, profDe] = profession(villager);
  ctx.villager = {
    id: villager.id,
    type: villager.typeId.replace("minecraft:", ""),
    name: nameOf(villager),
    profession: prof,
    profession_de: profDe,
    village: skin(villager),
    baby: isBaby(villager),
    style: styleOf(villager),
    distance: Math.round(dist(villager.location, player.location) * 10) / 10,
  };
  let biome = "unknown";
  try { biome = player.dimension.getBiome(villager.location).id.replace("minecraft:", ""); } catch { /* unloaded */ }
  const near = (type, r = 24) => {
    try { return player.dimension.getEntities({ type, location: villager.location, maxDistance: r }).length; } catch { return 0; }
  };
  ctx.world = {
    time_of_day: world.getTimeOfDay(),           // 0 = sunrise, 6000 noon, 12000 sunset, 18000 midnight
    day: world.getDay(),
    biome,
    villagers_nearby: near("minecraft:villager_v2") - 1,
    iron_golems_nearby: near("minecraft:iron_golem"),
    zombies_nearby: near("minecraft:zombie") + near("minecraft:zombie_villager_v2"),
    cats_nearby: near("minecraft:cat"),
  };
  return ctx;
}

// ------------------------------------------------------------------ help / small talk
function bridgeActive() {
  return system.currentTick - bridgeSeen < BRIDGE_TIMEOUT;
}

function smallTalk(player) {
  const v = nearestVillager(player);
  if (!v) { player.onScreenDisplay.setActionBar("§7Kein Villager in der Nähe."); return; }
  const st = styleOf(v);
  let last;
  try { last = v.getDynamicProperty("vt:last_line"); } catch { last = undefined; }
  let pick = LINES[Math.floor(Math.random() * LINES.length)];
  if (pick[0] === last) pick = LINES[(LINES.indexOf(pick) + 1) % LINES.length];
  try { v.setDynamicProperty("vt:last_line", pick[0]); } catch { /* fine */ }
  const secs = DURATIONS[st]?.[pick[0]] ?? 2.5;
  say(v, player, `${pick[1]} §7(${pick[2]})`, secs, false, `villager_talk.${st}.${pick[0]}`);
}

function showHelp(player, tries = 0) {
  const status = bridgeActive() ? "§averbunden" : "§cnicht verbunden";
  new MessageFormData()
    .title("Villager Talk")
    .body(
      `Brücke (PC): ${status}§r\n\n` +
      "§lSprechen:§r Stell dich vor einen Villager und rede einfach (Mikrofon am PC mit der Brücke) " +
      "oder schreib in den Chat. Er dreht sich zu dir, überlegt und antwortet mit seiner Stimme.\n\n" +
      "§lEinrichten:§r Am PC die Villager-Talk-Brücke starten, dann im Spiel:\n" +
      "§e/connect localhost:19131§r (Minecraft auf einem anderen Gerät: statt localhost die IP des PCs).\n" +
      "Cheats müssen an sein. In den Einstellungen 'Verschlüsselte WebSockets erforderlich' ausschalten " +
      "oder die Brücke mit --encrypt starten.\n\n" +
      "§lOhne PC:§r §e/vt:talk§r – ein Villager in der Nähe plaudert ein bisschen.\n" +
      "§e/vt:debug§r – zeigt, was das Add-on gerade sieht."
    )
    .button1("OK")
    .button2("Plaudern")
    .show(player)
    .then((r) => {
      if (r.canceled && r.cancelationReason === "UserBusy" && tries < 20) system.runTimeout(() => showHelp(player, tries + 1), 10);
      else if (!r.canceled && r.selection === 1) smallTalk(player);
    })
    .catch(() => { /* player left */ });
}

// ------------------------------------------------------------------ commands
system.beforeEvents.startup.subscribe((ev) => {
  const reg = ev.customCommandRegistry;
  reg.registerEnum("vt:state", ["listen", "think", "idle"]);
  reg.registerEnum("vt:onoff", ["on", "off"]);

  reg.registerCommand({
    name: "vt:context",
    description: "Villager Talk: nächster Villager und Umgebung als JSON (für die Brücke)",
    permissionLevel: CommandPermissionLevel.GameDirectors,
    cheatsRequired: false,
    optionalParameters: [{ type: CustomCommandParamType.String, name: "player" }],
  }, (origin, playerName) => {
    const p = findPlayer(playerName, origin);
    if (!p) return { status: CustomCommandStatus.Failure, message: JSON.stringify({ ok: false, error: "no_player" }) };
    return { status: CustomCommandStatus.Success, message: JSON.stringify(context(p, nearestVillager(p))) };
  });

  reg.registerCommand({
    name: "vt:state",
    description: "Villager Talk: Villager hört zu / überlegt / still",
    permissionLevel: CommandPermissionLevel.GameDirectors,
    cheatsRequired: false,
    mandatoryParameters: [
      { type: CustomCommandParamType.String, name: "villager" },
      { type: CustomCommandParamType.Enum, name: "vt:state" },
    ],
    optionalParameters: [{ type: CustomCommandParamType.String, name: "player" }],
  }, (origin, id, state, playerName) => {
    const p = findPlayer(playerName, origin);
    system.run(() => {
      const v = villagerById(id, p);
      if (v) setState(v, p, state);
    });
    return { status: CustomCommandStatus.Success };
  });

  reg.registerCommand({
    name: "vt:say",
    description: "Villager Talk: Villager sagt einen Text (Sprechblase)",
    permissionLevel: CommandPermissionLevel.GameDirectors,
    cheatsRequired: false,
    mandatoryParameters: [
      { type: CustomCommandParamType.String, name: "villager" },
      { type: CustomCommandParamType.String, name: "text" },
    ],
    optionalParameters: [
      { type: CustomCommandParamType.Float, name: "seconds" },
      { type: CustomCommandParamType.Boolean, name: "mumble" },
      { type: CustomCommandParamType.String, name: "player" },
    ],
  }, (origin, id, text, seconds, mumble, playerName) => {
    const p = findPlayer(playerName, origin);
    system.run(() => {
      const v = villagerById(id, p);
      if (!v) { p?.onScreenDisplay.setActionBar("§7Kein Villager in der Nähe."); return; }
      say(v, p, String(text).slice(0, 400), seconds ?? 0, mumble ?? false);
      if (p) p.sendMessage(`§6<${nameOf(v)}>§r ${text}`);
    });
    return { status: CustomCommandStatus.Success };
  });

  reg.registerCommand({
    name: "vt:bridge",
    description: "Villager Talk: Lebenszeichen der Brücke",
    permissionLevel: CommandPermissionLevel.GameDirectors,
    cheatsRequired: false,
    mandatoryParameters: [{ type: CustomCommandParamType.Enum, name: "vt:onoff" }],
  }, (_origin, onoff) => {
    bridgeSeen = onoff === "on" ? system.currentTick : -1e9;
    return { status: CustomCommandStatus.Success, message: "ok" };
  });

  reg.registerCommand({
    name: "vt:talk",
    description: "Villager Talk: mit dem nächsten Villager plaudern",
    permissionLevel: CommandPermissionLevel.Any,
    cheatsRequired: false,
  }, (origin) => {
    const p = findPlayer(undefined, origin);
    if (!(p instanceof Player)) return { status: CustomCommandStatus.Failure, message: "Nur für Spieler." };
    system.run(() => smallTalk(p));
    return { status: CustomCommandStatus.Success };
  });

  reg.registerCommand({
    name: "vt:help",
    description: "Villager Talk: Hilfe und Status",
    permissionLevel: CommandPermissionLevel.Any,
    cheatsRequired: false,
  }, (origin) => {
    const p = findPlayer(undefined, origin);
    if (!(p instanceof Player)) return { status: CustomCommandStatus.Failure, message: "Nur für Spieler." };
    system.runTimeout(() => showHelp(p), 10);
    return { status: CustomCommandStatus.Success };
  });

  reg.registerCommand({
    name: "vt:debug",
    description: "Villager Talk: Diagnose",
    permissionLevel: CommandPermissionLevel.Any,
    cheatsRequired: false,
  }, (origin) => {
    const p = findPlayer(undefined, origin);
    if (!(p instanceof Player)) return { status: CustomCommandStatus.Failure, message: "Nur für Spieler." };
    const c = context(p, nearestVillager(p));
    const age = bridgeSeen > -1e8 ? Math.round((system.currentTick - bridgeSeen) / 20) + " s" : "nie";
    return {
      status: CustomCommandStatus.Success,
      message: `Brücke: ${bridgeActive() ? "aktiv" : "nicht aktiv"} (letztes Signal: ${age}), ` +
        `Sprechblasen: ${world.primitiveShapesManager.getShapes().length}, Kontext: ${JSON.stringify(c)}`,
    };
  });
});

// ------------------------------------------------------------------ hints near villagers
world.afterEvents.worldLoad.subscribe(() => {
  system.runInterval(() => {
    for (const p of world.getPlayers()) {
      const v = nearestVillager(p, HINT_RADIUS);
      const last = nearState.get(p.id);
      if (!v) { nearState.delete(p.id); continue; }
      if (last === v.id || talks.has(v.id)) continue;
      nearState.set(p.id, v.id);
      const [, profDe] = profession(v);
      p.onScreenDisplay.setActionBar(bridgeActive()
        ? `§a${nameOf(v)} §7(${profDe})§a hört dir zu – sprich einfach.`
        : `§7${nameOf(v)} (${profDe}) – §e/vt:talk§7 zum Plaudern`);
    }
  }, 20);
});

world.afterEvents.entityRemove.subscribe((ev) => stopTalk(ev.removedEntityId));
