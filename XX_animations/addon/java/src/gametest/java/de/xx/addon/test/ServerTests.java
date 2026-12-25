package de.xx.addon.test;

import de.xx.addon.PresentBlock;
import de.xx.addon.SantaVillager;
import de.xx.addon.XXAddon;
import net.fabricmc.fabric.api.gametest.v1.GameTest;

import net.minecraft.core.BlockPos;
import net.minecraft.core.registries.Registries;
import net.minecraft.gametest.framework.GameTestHelper;
import net.minecraft.network.chat.Component;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.entity.EntityTypes;
import net.minecraft.world.entity.animal.pig.Pig;
import net.minecraft.world.entity.npc.villager.Villager;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.TypedEntityData;
import net.minecraft.world.level.block.Blocks;

public class ServerTests {
	private static void floor(GameTestHelper helper) {
		for (int x = 0; x < 8; x++) {
			for (int z = 0; z < 8; z++) {
				helper.setBlock(new BlockPos(x, 1, z), Blocks.STONE);
			}
		}
	}

	private static void check(GameTestHelper helper, boolean ok, String what) {
		if (!ok) {
			throw helper.assertionException(Component.literal(what));
		}
	}

	@GameTest
	public void firStandsAndDrops(GameTestHelper helper) {
		floor(helper);
		BlockPos pos = new BlockPos(2, 2, 2);
		helper.setBlock(pos, XXAddon.SNOWY_FIR);
		helper.assertBlockPresent(XXAddon.SNOWY_FIR, pos);
		check(helper, XXAddon.SNOWY_FIR.asItem() != Items.AIR, "fir has no item");
		helper.getLevel().destroyBlock(helper.absolutePos(pos), true);
		helper.assertItemEntityPresent(XXAddon.SNOWY_FIR.asItem(), pos, 2.0);
		BlockPos other = new BlockPos(5, 2, 5);
		helper.setBlock(other, XXAddon.SNOWY_FIR);
		helper.setBlock(other.below(), Blocks.AIR);
		helper.runAfterDelay(2, () -> {
			helper.assertBlockPresent(Blocks.AIR, other);
			helper.succeed();
		});
	}

	@GameTest
	public void presentGivesGifts(GameTestHelper helper) {
		floor(helper);
		ServerLevel level = helper.getLevel();
		BlockPos first = new BlockPos(1, 2, 1), last = new BlockPos(6, 2, 6);
		helper.setBlock(first, XXAddon.MYSTERY_PRESENT);
		PresentBlock.open(level, helper.absolutePos(first), 0.0);
		helper.assertBlockPresent(Blocks.AIR, first);
		helper.assertItemEntityCountIs(Items.EMERALD, first, 2.0, 3);
		helper.setBlock(last, XXAddon.MYSTERY_PRESENT);
		PresentBlock.open(level, helper.absolutePos(last), 69.9);
		helper.assertItemEntityCountIs(Items.CAKE, last, 2.0, 1);
		helper.succeed();
	}

	@GameTest(maxTicks = 100)
	public void presentBangHurtsButBreaksNothing(GameTestHelper helper) {
		floor(helper);
		BlockPos pos = new BlockPos(3, 2, 3);
		helper.setBlock(pos, XXAddon.MYSTERY_PRESENT);
		Pig pig = helper.spawn(EntityTypes.PIG, new BlockPos(4, 2, 3));
		pig.setNoAi(true);
		PresentBlock.open(helper.getLevel(), helper.absolutePos(pos), 99.0);
		check(helper, pig.getHealth() == pig.getMaxHealth(), "the bang has to wait for the fuse");
		helper.runAfterDelay(45, () -> {
			check(helper, pig.getHealth() < pig.getMaxHealth(), "the bang did not hurt");
			helper.assertBlockPresent(Blocks.STONE, new BlockPos(3, 1, 3));
			helper.assertBlockPresent(Blocks.STONE, new BlockPos(4, 1, 3));
			helper.succeed();
		});
	}

	@GameTest
	public void santaGivesDiamondOrCoal(GameTestHelper helper) {
		floor(helper);
		ServerLevel level = helper.getLevel();
		SantaVillager santa = helper.spawn(XXAddon.SANTA, new BlockPos(3, 2, 3));
		santa.setNoAi(true);
		BlockPos pos = new BlockPos(3, 2, 3);
		ServerPlayer player = helper.makeMockServerPlayerInLevel();

		santa.visit(level, player);
		helper.assertItemEntityCountIs(Items.DIAMOND, pos, 2.0, 1);
		santa.visit(level, player); // same day: nothing
		helper.assertItemEntityCountIs(Items.DIAMOND, pos, 2.0, 1);
		helper.assertItemEntityNotPresent(Items.COAL, pos, 2.0);

		Villager villager = helper.spawn(EntityTypes.VILLAGER, new BlockPos(5, 2, 5));
		villager.hurtServer(level, level.damageSources().playerAttack(player), 1.0F);
		check(helper, Boolean.TRUE.equals(player.getAttached(XXAddon.NAUGHTY)), "hitting a villager is naughty");
		player.setAttached(XXAddon.LAST_PRESENT, -1L); // a new day
		santa.visit(level, player);
		helper.assertItemEntityCountIs(Items.COAL, pos, 2.0, 1);
		check(helper, Boolean.FALSE.equals(player.getAttached(XXAddon.NAUGHTY)), "coal makes good again");

		Pig pig = helper.spawn(EntityTypes.PIG, new BlockPos(1, 2, 5));
		pig.hurtServer(level, level.damageSources().playerAttack(player), 1.0F);
		check(helper, !Boolean.TRUE.equals(player.getAttached(XXAddon.NAUGHTY)), "a pig is food, not naughty");
		player.discard();
		helper.succeed();
	}

	@GameTest
	public void recipesAndEggAreThere(GameTestHelper helper) {
		var recipes = helper.getLevel().getServer().getRecipeManager();
		for (String name : new String[] {"snowy_fir", "mystery_present", "santa_hat", "santa_villager_spawn_egg"}) {
			check(helper, recipes.byKey(ResourceKey.create(Registries.RECIPE, XXAddon.id(name))).isPresent(), "recipe missing: " + name);
		}
		check(helper, TypedEntityData.getType(new ItemStack(XXAddon.SANTA_EGG)) == XXAddon.SANTA, "the egg spawns something else");
		helper.succeed();
	}
}
