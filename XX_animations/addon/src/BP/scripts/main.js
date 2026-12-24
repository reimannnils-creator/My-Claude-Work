// XX Viewer Addon: the mystery present. Tap it: 70% a gift, 30% a bang (hurts, breaks no blocks).
import { system, ItemStack } from "@minecraft/server";

// [item, amount, percent]
const GIFTS = [
  ["minecraft:emerald", 3, 15],
  ["minecraft:gold_ingot", 4, 15],
  ["minecraft:cookie", 8, 20],
  ["minecraft:diamond", 2, 10],
  ["minecraft:cake", 1, 10],
];

system.beforeEvents.startup.subscribe((event) => {
  event.blockComponentRegistry.registerCustomComponent("xx:open_present", {
    onPlayerInteract({ block }) {
      const dimension = block.dimension;
      const at = block.center();
      block.setType("minecraft:air");
      let roll = Math.random() * 100;
      for (const [item, amount, percent] of GIFTS) {
        roll -= percent;
        if (roll < 0) {
          dimension.playSound("random.levelup", at);
          dimension.spawnItem(new ItemStack(item, amount), at);
          return;
        }
      }
      dimension.playSound("random.fuse", at);
      dimension.spawnParticle("minecraft:basic_smoke_particle", at);
      system.runTimeout(() => {
        dimension.createExplosion(at, 2.5, { breaksBlocks: false, causesFire: false });
      }, 30);
    },
  });
});
