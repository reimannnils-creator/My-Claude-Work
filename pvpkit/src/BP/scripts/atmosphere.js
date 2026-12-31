// Nebel und schwebende Nebellichter in den Arenen.
import { system, world } from "@minecraft/server";
import { ARENAS } from "./maps.js";
import * as game from "./game.js";

const FOG_TAG = "pvpkit_arena";
const fogged = new Map();

export function clearFog(player) {
  fogged.delete(player.id);
  try { player.runCommand(`fog @s remove ${FOG_TAG}`); } catch (e) { /* kein Nebel gesetzt */ }
}

function arenaOf(player) {
  const loc = game.locationOf(player);
  if (player.dimension.id !== game.DIM || !loc.startsWith("arena:")) return undefined;
  return ARENAS[Number(loc.slice(6))];
}

export function startAtmosphere() {
  let beat = 0;
  system.runInterval(() => {
    beat++;
    for (const p of world.getAllPlayers()) {
      if (!p.isValid) continue;
      const map = arenaOf(p);
      if (map?.key !== fogged.get(p.id)) {
        clearFog(p);
        if (map) {
          p.runCommand(`fog @s push pvpkit:fog_${map.key} ${FOG_TAG}`);
          fogged.set(p.id, map.key);
        }
      }
      if (!map) continue;
      const here = p.location;
      // jede feste Lichtquelle alle 4 Takte (4 s), gleichmaessig verteilt
      for (let i = beat % 4; i < map.lights.length; i += 4) {
        const l = map.lights[i];
        if (Math.hypot(l.x - here.x, l.z - here.z) > 110) continue;
        try { p.spawnParticle(`pvpkit:nebellicht_${map.key}`, { x: l.x, y: l.y + 0.5, z: l.z }); } catch (e) { /* Chunk fehlt */ }
      }
      if (beat % 2 === 0) {
        try { p.spawnParticle(`pvpkit:schwebe_${map.key}`, { x: here.x, y: here.y + 6, z: here.z }); } catch (e) { /* Chunk fehlt */ }
      }
    }
  }, 20);
  world.afterEvents.playerLeave.subscribe(({ playerId }) => fogged.delete(playerId));
}
