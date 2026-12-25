package de.xx.addon;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.function.Function;

import com.mojang.serialization.Codec;

import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.attachment.v1.AttachmentRegistry;
import net.fabricmc.fabric.api.attachment.v1.AttachmentType;
import net.fabricmc.fabric.api.creativetab.v1.CreativeModeTabEvents;
import net.fabricmc.fabric.api.entity.event.v1.ServerLivingEntityEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerTickEvents;
import net.fabricmc.fabric.api.object.builder.v1.entity.FabricDefaultAttributeRegistry;

import net.minecraft.core.BlockPos;
import net.minecraft.core.Registry;
import net.minecraft.core.dispenser.DispenseBehaviorIds;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.registries.Registries;
import net.minecraft.resources.Identifier;
import net.minecraft.resources.ResourceKey;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.entity.EquipmentSlotGroup;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.entity.MobCategory;
import net.minecraft.world.entity.ai.attributes.AttributeModifier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.animal.feline.Cat;
import net.minecraft.world.entity.animal.wolf.Wolf;
import net.minecraft.world.entity.npc.villager.AbstractVillager;
import net.minecraft.world.item.BlockItem;
import net.minecraft.world.item.CreativeModeTabs;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.SpawnEggItem;
import net.minecraft.world.item.component.ItemAttributeModifiers;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.sounds.BlockSoundSets;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.material.MapColor;
import net.minecraft.world.level.material.PushReaction;

public class XXAddon implements ModInitializer {
	public static final String ID = "xx";

	public static Identifier id(String path) {
		return Identifier.fromNamespaceAndPath(ID, path);
	}

	// part 1 and 2
	public static final Block SNOWY_FIR = block("snowy_fir", FirBlock::new,
			BlockBehaviour.Properties.of().mapColor(MapColor.PLANT).strength(0.2F).sound(BlockSoundSets.GRASS).noOcclusion().pushReaction(PushReaction.POPPED));
	public static final Block MYSTERY_PRESENT = block("mystery_present", PresentBlock::new,
			BlockBehaviour.Properties.of().mapColor(MapColor.COLOR_RED).strength(0.3F).sound(BlockSoundSets.WOOL).noOcclusion().pushReaction(PushReaction.POPPED));

	// part 3
	private static final ResourceKey<EntityType<?>> SANTA_KEY = ResourceKey.create(Registries.ENTITY_TYPE, id("santa_villager"));
	public static final EntityType<SantaVillager> SANTA = Registry.register(BuiltInRegistries.ENTITY_TYPE, SANTA_KEY,
			EntityType.Builder.of(SantaVillager::new, MobCategory.CREATURE).sized(0.6F, 1.95F).eyeHeight(1.62F).clientTrackingRange(10).build(SANTA_KEY));
	public static final Item SANTA_HAT = item("santa_hat", Item::new, new Item.Properties().stacksTo(1).equippable(EquipmentSlot.HEAD)
			.attributes(ItemAttributeModifiers.builder()
					.add(Attributes.ARMOR, new AttributeModifier(id("santa_hat"), 1.0, AttributeModifier.Operation.ADD_VALUE), EquipmentSlotGroup.HEAD)
					.build()));
	public static final Item SANTA_EGG = item("santa_villager_spawn_egg", SpawnEggItem::new,
			new Item.Properties().spawns(SANTA).dispensed(DispenseBehaviorIds.SPAWN_EGG));

	public static final AttachmentType<Boolean> NAUGHTY = AttachmentRegistry.create(id("naughty"), b -> b.persistent(Codec.BOOL).copyOnDeath());
	public static final AttachmentType<Long> LAST_PRESENT = AttachmentRegistry.create(id("last_present"), b -> b.persistent(Codec.LONG).copyOnDeath());

	/** Presents that are about to go off. */
	private record Fuse(ServerLevel level, BlockPos pos, long at) {
	}

	private static final List<Fuse> FUSES = new ArrayList<>();

	static void light(ServerLevel level, BlockPos pos) {
		FUSES.add(new Fuse(level, pos.immutable(), level.getGameTime() + Values.FUSE_TICKS));
	}

	@Override
	public void onInitialize() {
		FabricDefaultAttributeRegistry.register(SANTA, SantaVillager.createAttributes());
		ServerLivingEntityEvents.AFTER_DAMAGE.register((entity, source, base, taken, blocked) -> markNaughty(entity, source));
		ServerLivingEntityEvents.AFTER_DEATH.register(XXAddon::markNaughty);
		ServerTickEvents.END_LEVEL_TICK.register(XXAddon::tickFuses);
		ServerLifecycleEvents.SERVER_STOPPED.register(server -> FUSES.clear());

		CreativeModeTabEvents.modifyOutputEvent(CreativeModeTabs.NATURAL_BLOCKS).register(tab -> tab.accept(SNOWY_FIR));
		CreativeModeTabEvents.modifyOutputEvent(CreativeModeTabs.FUNCTIONAL_BLOCKS).register(tab -> tab.accept(MYSTERY_PRESENT));
		CreativeModeTabEvents.modifyOutputEvent(CreativeModeTabs.COMBAT).register(tab -> tab.accept(SANTA_HAT));
		CreativeModeTabEvents.modifyOutputEvent(CreativeModeTabs.SPAWN_EGGS).register(tab -> tab.accept(SANTA_EGG));
	}

	/** Bad = the player hurt a villager, a trader, a cat, a wolf or Santa. */
	private static void markNaughty(LivingEntity victim, DamageSource source) {
		boolean friend = victim instanceof AbstractVillager || victim instanceof Cat || victim instanceof Wolf || victim instanceof SantaVillager;
		if (friend && source.getEntity() instanceof ServerPlayer player) {
			player.setAttached(NAUGHTY, true);
		}
	}

	private static void tickFuses(ServerLevel level) {
		List<BlockPos> due = new ArrayList<>();
		for (Iterator<Fuse> it = FUSES.iterator(); it.hasNext();) {
			Fuse fuse = it.next();
			if (fuse.level() == level && level.getGameTime() >= fuse.at()) {
				due.add(fuse.pos());
				it.remove();
			}
		}
		for (BlockPos pos : due) {
			// hurts, but breaks no blocks
			level.explode(null, pos.getX() + 0.5, pos.getY() + 0.5, pos.getZ() + 0.5, Values.POWER, Level.ExplosionInteraction.NONE);
		}
	}

	private static <T extends Block> T block(String name, Function<BlockBehaviour.Properties, T> make, BlockBehaviour.Properties properties) {
		ResourceKey<Block> key = ResourceKey.create(Registries.BLOCK, id(name));
		T block = Registry.register(BuiltInRegistries.BLOCK, key, make.apply(properties.setId(key)));
		item(name, p -> new BlockItem(block, p), new Item.Properties().useBlockDescriptionPrefix());
		return block;
	}

	private static Item item(String name, Function<Item.Properties, Item> make, Item.Properties properties) {
		ResourceKey<Item> key = ResourceKey.create(Registries.ITEM, id(name));
		return Registry.register(BuiltInRegistries.ITEM, key, make.apply(properties.setId(key)));
	}
}
