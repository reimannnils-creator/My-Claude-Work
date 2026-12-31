import { system, world, BlockPermutation } from "@minecraft/server";
import { ARENAS, DATA } from "./maps.js";
import { buildArena } from "./builder.js";
import { DIM } from "./store.js";

system.beforeEvents.startup.subscribe((ev) => ev.dimensionRegistry.registerCustomDimension(DIM));
system.afterEvents.scriptEventReceive.subscribe(async () => {
  for (const map of ARENAS) {
    const t = system.currentTick, ms = Date.now();
    const state = { done: 0, total: 1 };
    try {
      await buildArena(map, state);
      console.warn(`TEST ${map.key}: ${state.done}/${state.total} Quader, ${system.currentTick - t} Ticks, ${((Date.now() - ms) / 1000).toFixed(1)} s`);
    } catch (e) {
      console.warn(`TEST FEHLER ${map.key}: ${e} ${e?.stack}`);
    }
    await system.waitTicks(100);
  }
  console.warn("TEST ENDE");
});
