// XX Viewer Addon. The mystery present. Tap it: 70% a gift, 30% a bang (hurts, breaks no blocks).
import { system, world, ItemStack } from "@minecraft/server";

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

// part 3: the Santa villager. Good: a diamond. Hurt a villager, trader, cat, wolf or Santa: coal. Once per day.
const FRIENDS = new Set(["minecraft:villager", "minecraft:villager_v2", "minecraft:wandering_trader", "minecraft:cat", "minecraft:wolf", "xx:santa_villager"]);

function markNaughty(victim, source) {
  const by = source?.damagingEntity;
  if (by?.typeId === "minecraft:player" && FRIENDS.has(victim.typeId)) by.setDynamicProperty("xx:naughty", true);
}
world.afterEvents.entityHurt.subscribe((event) => markNaughty(event.hurtEntity, event.damageSource));
world.afterEvents.entityDie.subscribe((event) => markNaughty(event.deadEntity, event.damageSource));

world.afterEvents.playerInteractWithEntity.subscribe(({ player, target }) => {
  if (target.typeId !== "xx:santa_villager") return;
  const dimension = target.dimension;
  const say = (key) => player.onScreenDisplay.setActionBar({ translate: key });
  const day = world.getDay();
  if (player.getDynamicProperty("xx:santa_day") === day) {
    say("xx.santa.wait");
    dimension.playSound("mob.villager.no", target.location);
    return;
  }
  const naughty = player.getDynamicProperty("xx:naughty") === true;
  player.setDynamicProperty("xx:santa_day", day);
  player.setDynamicProperty("xx:naughty", false);
  dimension.spawnItem(new ItemStack(naughty ? "minecraft:coal" : "minecraft:diamond", 1), target.location);
  dimension.playSound(naughty ? "mob.villager.no" : "mob.villager.yes", target.location);
  say(naughty ? "xx.santa.naughty" : "xx.santa.good");
});
