#!/usr/bin/env bash
# Downloads the original Minecraft textures used by the Minecraft episodes from
# mcasset.cloud (raw file host: assets.mcasset.cloud).  Re-run any time; existing files are skipped.
#
#   bash download_textures.sh            # default version
#   MC_VERSION=26.1 bash download_textures.sh
#
# The textures are Mojang's property. They stay out of git (see ../.gitignore); only this
# script is committed. Use them under Mojang's usage guidelines for videos / fan content.
set -euo pipefail

MC_VERSION="${MC_VERSION:-1.21.11}"
# things added later ("Deep Freeze", 26.4) come from the newer version
NEW_VERSION="26.4"
NEW_FILES=(entity/zombie/frostbite.png item/ice_ball.png)
HOST="https://assets.mcasset.cloud/${MC_VERSION}/assets/minecraft/textures"
OUT="$(cd "$(dirname "$0")/.." && pwd)/assets/minecraft/textures"

FILES=(
  block/dark_oak_log_top.png block/stripped_spruce_log_top.png block/spruce_door_top.png block/spruce_door_bottom.png block/oak_door_top.png block/oak_door_bottom.png block/candle.png block/candle_lit.png block/iron_chain.png block/barrel_side.png block/barrel_top.png block/cauldron_side.png block/smooth_stone.png block/quartz_block_side.png block/brown_wool.png block/black_wool.png block/brown_concrete.png block/stripped_spruce_log.png block/sea_lantern.png block/campfire_fire.png block/campfire_log_lit.png block/polished_blackstone.png block/mud_bricks.png block/cherry_planks.png block/white_terracotta.png block/red_terracotta.png block/cyan_terracotta.png block/brown_terracotta.png block/blue_ice.png block/shroomlight.png block/flower_pot.png block/gray_wool.png block/light_gray_concrete.png entity/bed/red.png entity/bed/white.png
  block/grass_block_side.png block/grass_block_side_overlay.png block/grass_block_top.png
  block/dirt.png block/stone.png block/cobblestone.png block/deepslate.png
  block/coal_ore.png block/iron_ore.png block/gold_ore.png block/diamond_ore.png
  block/diamond_block.png block/deepslate_diamond_ore.png block/oak_log.png block/oak_leaves.png
  block/tnt_side.png block/crafting_table_front.png block/lava_still.png
  block/destroy_stage_0.png block/destroy_stage_1.png block/destroy_stage_2.png block/destroy_stage_3.png
  block/destroy_stage_4.png block/destroy_stage_5.png block/destroy_stage_6.png block/destroy_stage_7.png
  block/destroy_stage_8.png block/destroy_stage_9.png
  item/wooden_pickaxe.png item/stone_pickaxe.png item/iron_pickaxe.png item/diamond_pickaxe.png
  item/diamond.png item/stick.png block/torch.png item/diamond_spear.png block/deepslate_coal_ore.png block/deepslate_iron_ore.png
  item/paper.png item/red_dye.png
  entity/creeper/creeper.png
  font/ascii.png
  environment/celestial/sun.png environment/clouds.png
  block/netherrack.png block/soul_sand.png block/glowstone.png block/red_wool.png block/white_wool.png block/oak_planks.png
  block/fire_0.png block/water_still.png block/nether_bricks.png block/magma.png block/blackstone.png block/lily_pad.png block/sand.png
  block/copper_ore.png block/ancient_debris_side.png block/ancient_debris_top.png block/nether_gold_ore.png block/oak_log_top.png
  item/fishing_rod.png item/fishing_rod_cast.png item/leather_boots.png item/leather_boots_overlay.png entity/fishing_hook.png
  item/copper_pickaxe.png item/golden_pickaxe.png item/netherite_pickaxe.png
  gui/sprites/hud/heart/container.png gui/sprites/hud/heart/full.png gui/sprites/hud/heart/half.png
  item/water_bucket.png item/bucket.png block/hay_block_side.png block/hay_block_top.png block/slime_block.png block/stone_bricks.png block/white_concrete.png
  entity/ghast/ghast.png entity/ghast/ghast_shooting.png item/ghast_tear.png item/fire_charge.png item/glass_bottle.png
  entity/ghast/happy_ghast.png entity/ghast/happy_ghast_baby.png entity/ghast/happy_ghast_ropes.png
  block/dried_ghast_hydration_0_north.png block/dried_ghast_hydration_1_north.png block/dried_ghast_hydration_2_north.png block/dried_ghast_hydration_3_north.png
  block/dried_ghast_hydration_0_east.png block/dried_ghast_hydration_0_south.png block/dried_ghast_hydration_0_west.png block/dried_ghast_hydration_0_top.png block/dried_ghast_hydration_0_bottom.png
  block/soul_soil.png block/basalt_side.png block/basalt_top.png block/bone_block_side.png block/bone_block_top.png block/soul_fire_0.png block/soul_torch.png
  block/dried_ghast_hydration_0_bottom.png block/dried_ghast_hydration_0_east.png block/dried_ghast_hydration_0_north.png block/dried_ghast_hydration_0_south.png block/dried_ghast_hydration_0_tentacles.png block/dried_ghast_hydration_0_top.png block/dried_ghast_hydration_0_west.png block/dried_ghast_hydration_1_bottom.png block/dried_ghast_hydration_1_east.png block/dried_ghast_hydration_1_north.png block/dried_ghast_hydration_1_south.png block/dried_ghast_hydration_1_tentacles.png block/dried_ghast_hydration_1_top.png block/dried_ghast_hydration_1_west.png block/dried_ghast_hydration_2_bottom.png block/dried_ghast_hydration_2_east.png block/dried_ghast_hydration_2_north.png block/dried_ghast_hydration_2_south.png block/dried_ghast_hydration_2_tentacles.png block/dried_ghast_hydration_2_top.png block/dried_ghast_hydration_2_west.png block/dried_ghast_hydration_3_bottom.png block/dried_ghast_hydration_3_east.png block/dried_ghast_hydration_3_north.png block/dried_ghast_hydration_3_south.png block/dried_ghast_hydration_3_tentacles.png block/dried_ghast_hydration_3_top.png block/dried_ghast_hydration_3_west.png
  block/obsidian.png block/nether_portal.png block/sand.png block/oak_leaves.png block/oak_log.png block/oak_log_top.png block/short_grass.png block/dandelion.png block/poppy.png
  item/raw_copper.png item/raw_iron.png item/raw_gold.png item/netherite_scrap.png item/gold_ingot.png item/gold_nugget.png
  gui/sprites/hud/food_full.png gui/sprites/hud/food_half.png gui/sprites/hud/food_empty.png
  gui/sprites/hud/heart/full.png gui/sprites/hud/heart/half.png gui/sprites/hud/heart/container.png gui/sprites/hud/heart/frozen_full.png
  item/cooked_beef.png item/cooked_porkchop.png item/golden_apple.png item/apple.png item/bread.png item/melon_slice.png
  item/leather_boots.png item/leather_boots_overlay.png item/firework_rocket.png item/rotten_flesh.png
  entity/equipment/wings/elytra.png entity/zombie/zombie.png item/enchanted_book.png entity/villager/villager.png entity/iron_golem/iron_golem.png entity/villager/profession/farmer.png item/iron_sword.png item/wooden_sword.png item/stone_sword.png item/golden_sword.png item/diamond_sword.png item/netherite_sword.png item/emerald.png
  entity/zombie/husk.png entity/chicken/temperate_chicken.png
  item/crossbow_standby.png item/crossbow_pulling_0.png item/crossbow_pulling_1.png item/crossbow_pulling_2.png item/crossbow_arrow.png item/arrow.png
  item/coal.png item/blaze_rod.png item/lava_bucket.png block/dried_kelp_side.png block/furnace_front.png block/furnace_front_on.png block/furnace_side.png block/furnace_top.png block/oak_planks.png item/stick.png
  item/charcoal.png item/iron_ingot.png item/experience_bottle.png item/ender_pearl.png item/egg.png item/snowball.png block/cobweb.png block/slime_block.png block/oak_log.png block/red_wool.png block/white_wool.png block/deepslate_diamond_ore.png block/lava_still.png block/water_still.png item/totem_of_undying.png item/leather_boots.png block/oak_leaves.png block/spruce_sapling.png block/crafting_table_top.png block/crafting_table_side.png
  entity/equipment/humanoid/leather.png entity/equipment/humanoid/leather_overlay.png item/leather_helmet.png item/leather_helmet_overlay.png block/iron_block.png block/gold_block.png
  block/powder_snow.png block/cracked_stone_bricks.png block/mossy_stone_bricks.png block/chiseled_stone_bricks.png block/polished_andesite.png block/deepslate_tiles.png block/red_nether_bricks.png block/dark_oak_planks.png block/dark_oak_log.png block/birch_log.png block/birch_log_top.png block/birch_leaves.png block/azalea_leaves.png block/flowering_azalea_leaves.png block/fern.png block/cornflower.png block/oxeye_daisy.png block/lantern.png block/mossy_cobblestone.png block/redstone_block.png item/netherite_leggings.png item/netherite_boots.png item/wooden_shovel.png block/snow.png block/packed_ice.png block/ice.png block/iron_bars.png block/black_concrete.png block/bedrock.png
  gui/sprites/hud/heart/container_hardcore.png gui/sprites/hud/heart/hardcore_full.png gui/sprites/hud/heart/hardcore_half.png gui/sprites/hud/heart/frozen_hardcore_full.png
  item/bow.png item/cod.png item/flint_and_steel.png block/end_stone.png environment/celestial/moon/full_moon.png block/fire_0.png block/short_grass.png
  item/netherite_ingot.png block/gravel.png
  entity/enderdragon/dragon.png entity/enderdragon/dragon_eyes.png entity/enderdragon/dragon_exploding.png entity/enderdragon/dragon_fireball.png entity/end_crystal/end_crystal_beam.png
  gui/sprites/hud/hotbar.png gui/sprites/hud/hotbar_selection.png particle/flash.png
  particle/explosion_0.png particle/explosion_1.png particle/explosion_2.png particle/explosion_3.png particle/explosion_4.png particle/explosion_5.png particle/explosion_6.png particle/explosion_7.png
  particle/explosion_8.png particle/explosion_9.png particle/explosion_10.png particle/explosion_11.png particle/explosion_12.png particle/explosion_13.png particle/explosion_14.png particle/explosion_15.png
  particle/generic_0.png particle/generic_1.png particle/generic_2.png particle/generic_3.png particle/generic_4.png particle/generic_5.png particle/generic_6.png particle/generic_7.png
  particle/big_smoke_0.png particle/big_smoke_1.png particle/big_smoke_2.png particle/big_smoke_3.png particle/big_smoke_4.png particle/big_smoke_5.png particle/big_smoke_6.png particle/big_smoke_7.png particle/big_smoke_8.png particle/big_smoke_9.png particle/big_smoke_10.png particle/big_smoke_11.png
  block/blue_wool.png block/green_wool.png block/yellow_wool.png block/lime_wool.png block/orange_wool.png block/light_blue_wool.png block/purple_wool.png
  block/iron_block.png block/gold_block.png block/diamond_block.png block/emerald_block.png block/end_portal_frame_side.png block/end_portal_frame_top.png block/end_portal_frame_eye.png block/glass.png
  block/sandstone.png block/sandstone_top.png entity/chest/normal.png entity/chest/ender.png entity/enderman/enderman.png entity/enderman/enderman_eyes.png entity/end_crystal/end_crystal.png entity/blaze.png
  item/ender_eye.png item/diamond_sword.png item/golden_sword.png item/stone_sword.png item/iron_axe.png item/wooden_axe.png item/stone_axe.png item/diamond_axe.png item/emerald.png item/flint.png item/shears.png
  item/redstone.png item/iron_helmet.png item/iron_boots.png item/diamond_pickaxe.png block/crafting_table_top.png block/crafting_table_side.png block/spruce_log.png block/spruce_planks.png block/stripped_oak_log.png
  block/tnt_top.png block/tnt_bottom.png block/lava_flow.png block/water_flow.png block/white_concrete.png block/red_concrete.png block/blue_concrete.png block/green_concrete.png block/yellow_concrete.png
  block/magma.png block/glowstone.png block/gravel.png block/snow.png block/jack_o_lantern.png block/carved_pumpkin.png block/pumpkin_side.png item/bucket.png block/cobblestone.png block/obsidian.png
  item/blaze_powder.png item/bone_meal.png block/furnace_front_on.png block/crying_obsidian.png block/nether_wart_stage2.png entity/bed/red.png
  entity/player/wide/steve.png entity/player/wide/alex.png entity/player/wide/ari.png entity/player/wide/kai.png entity/player/wide/noor.png entity/player/wide/zuri.png
  entity/player/wide/sunny.png entity/player/wide/efe.png entity/player/wide/makena.png entity/player/slim/alex.png entity/villager/villager.png
  entity/equipment/humanoid/iron.png entity/equipment/humanoid/diamond.png entity/equipment/humanoid/leather.png entity/equipment/humanoid/leather_overlay.png
  entity/equipment/humanoid_leggings/iron.png entity/equipment/humanoid_leggings/diamond.png entity/equipment/humanoid_leggings/leather.png
  entity/piglin/piglin.png entity/bed/blue.png entity/end_portal.png environment/end_sky.png block/end_portal_frame_eye.png
  block/spawner.png block/bookshelf.png item/book.png item/golden_carrot.png item/cooked_chicken.png item/cookie.png item/pumpkin_pie.png item/baked_potato.png item/mushroom_stew.png item/carrot.png item/potato.png item/beetroot.png item/dried_kelp.png item/sweet_berries.png item/cake.png item/golden_axe.png
  block/bee_nest_front.png block/bee_nest_side.png block/bee_nest_top.png block/bee_nest_bottom.png item/iron_shovel.png item/diamond_shovel.png
  item/netherite_chestplate.png item/diamond_chestplate.png item/iron_chestplate.png item/chainmail_chestplate.png item/golden_chestplate.png item/leather_chestplate.png block/bedrock.png block/oak_leaves.png item/apple.png item/stick.png item/golden_helmet.png item/lapis_lazuli.png block/lapis_ore.png item/glowstone_dust.png block/deepslate_gold_ore.png item/string.png item/water_bucket.png
  block/emerald_ore.png item/porkchop.png item/bone.png item/raw_copper.png block/oak_planks.png block/glass.png block/redstone_ore.png item/spider_eye.png item/netherite_axe.png item/rotten_flesh.png item/gunpowder.png item/cod.png item/clock_00.png item/saddle.png item/carrot.png item/leather.png item/beef.png item/wheat.png item/milk_bucket.png item/golden_pickaxe.png block/deepslate_lapis_ore.png block/deepslate_emerald_ore.png block/deepslate_copper_ore.png block/dripstone_block.png block/andesite.png block/granite.png block/tuff.png
  entity/snow_golem.png entity/pig/temperate_pig.png
  block/snow.png block/grass_block_snow.png block/spruce_log.png block/spruce_log_top.png block/spruce_leaves.png block/oak_log_top.png block/carved_pumpkin.png block/pumpkin_side.png block/pumpkin_top.png block/packed_ice.png block/bricks.png block/sand.png block/dirt_path_top.png block/cobblestone.png entity/iron_golem/iron_golem.png
  block/tnt_top.png block/tnt_bottom.png block/copper_block.png block/emerald_block.png block/lapis_block.png block/netherite_block.png block/iron_block.png block/bedrock.png item/netherite_pickaxe.png item/golden_pickaxe.png item/iron_ingot.png item/gold_ingot.png item/netherite_ingot.png item/wooden_pickaxe.png item/stick.png
  item/leather_helmet.png item/leather_helmet_overlay.png item/mushroom_stew.png item/ender_pearl.png item/nether_star.png item/firework_star.png item/firework_star_overlay.png item/apple.png item/bowl.png item/cake.png block/spruce_leaves.png block/red_concrete.png block/white_concrete.png
  block/green_wool.png block/yellow_wool.png block/lime_wool.png
  item/elytra.png item/copper_ingot.png item/iron_leggings.png item/diamond_helmet.png item/diamond_leggings.png item/diamond_boots.png item/leather_helmet.png item/leather_leggings.png item/netherite_helmet.png item/spyglass.png item/shears.png block/copper_block.png block/exposed_copper.png block/weathered_copper.png block/oxidized_copper.png
)

ok=0; fail=0
for f in "${FILES[@]}"; do
  dest="$OUT/$f"
  if [[ -s "$dest" ]]; then ok=$((ok + 1)); continue; fi
  mkdir -p "$(dirname "$dest")"
  if curl -sS --fail -m 30 -o "$dest" "$HOST/$f"; then
    ok=$((ok + 1))
  else
    echo "FAILED  $f" >&2; rm -f "$dest"; fail=$((fail + 1))
  fi
done
echo "minecraft $MC_VERSION: $ok files present, $fail failed  ->  $OUT"

# plains-green oak leaves for the apple short (the vanilla texture is grey and tinted by the biome in game)
python3 - "$OUT" <<'PY'
import sys, pathlib
from PIL import Image
out = pathlib.Path(sys.argv[1]) / "block"
src, dst = out / "oak_leaves.png", out / "oak_leaves_tinted.png"
if src.exists() and not dst.exists():
    im = Image.open(src).convert("RGBA"); bg = Image.new("RGBA", im.size, (40, 78, 22, 255))
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]; px[x, y] = (r * 119 // 255, g * 171 // 255, b * 47 // 255, a)
    bg.alpha_composite(im); bg.save(dst)
PY

for f in "${NEW_FILES[@]}"; do
  [ -s "$OUT/$f" ] && continue
  mkdir -p "$(dirname "$OUT/$f")"
  curl -fsS -o "$OUT/$f" "https://assets.mcasset.cloud/${NEW_VERSION}/assets/minecraft/textures/$f"
done
