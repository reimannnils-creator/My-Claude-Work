package de.xx.addon;

import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvent;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.InteractionHand;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.damagesource.DamageSource;
import net.minecraft.world.entity.EntityType;
import net.minecraft.world.entity.Mob;
import net.minecraft.world.entity.PathfinderMob;
import net.minecraft.world.entity.ai.attributes.AttributeSupplier;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.ai.goal.FloatGoal;
import net.minecraft.world.entity.ai.goal.LookAtPlayerGoal;
import net.minecraft.world.entity.ai.goal.PanicGoal;
import net.minecraft.world.entity.ai.goal.RandomLookAroundGoal;
import net.minecraft.world.entity.ai.goal.WaterAvoidingRandomStrollGoal;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.level.Level;

/** The Santa villager: a diamond if you were good, coal if you were bad. One present per Minecraft day. */
public class SantaVillager extends PathfinderMob {
	public SantaVillager(EntityType<? extends SantaVillager> type, Level level) {
		super(type, level);
		setPersistenceRequired();
	}

	public static AttributeSupplier.Builder createAttributes() {
		return Mob.createMobAttributes().add(Attributes.MAX_HEALTH, 20.0).add(Attributes.MOVEMENT_SPEED, 0.3);
	}

	@Override
	protected void registerGoals() {
		goalSelector.addGoal(0, new FloatGoal(this));
		goalSelector.addGoal(1, new PanicGoal(this, 1.25));
		goalSelector.addGoal(6, new LookAtPlayerGoal(this, Player.class, 8.0F));
		goalSelector.addGoal(7, new WaterAvoidingRandomStrollGoal(this, 0.6));
		goalSelector.addGoal(8, new RandomLookAroundGoal(this));
	}

	@Override
	protected InteractionResult mobInteract(Player player, InteractionHand hand) {
		if (level() instanceof ServerLevel server && player instanceof ServerPlayer serverPlayer) {
			visit(server, serverPlayer);
		}
		return InteractionResult.SUCCESS;
	}

	public void visit(ServerLevel level, ServerPlayer player) {
		long day = level.getOverworldClockTime() / 24000L;
		Long last = player.getAttached(XXAddon.LAST_PRESENT);
		if (last != null && last == day) {
			player.sendOverlayMessage(Component.translatable("xx.santa.wait"));
			playSound(SoundEvents.VILLAGER_NO, 1.0F, getVoicePitch());
			return;
		}
		boolean naughty = Boolean.TRUE.equals(player.getAttached(XXAddon.NAUGHTY));
		player.setAttached(XXAddon.LAST_PRESENT, day);
		player.setAttached(XXAddon.NAUGHTY, false);
		spawnAtLocation(level, new ItemStack(naughty ? Items.COAL : Items.DIAMOND));
		playSound(naughty ? SoundEvents.VILLAGER_NO : SoundEvents.VILLAGER_YES, 1.0F, getVoicePitch());
		player.sendOverlayMessage(Component.translatable(naughty ? "xx.santa.naughty" : "xx.santa.good"));
	}

	@Override
	public boolean removeWhenFarAway(double distanceToClosestPlayer) {
		return false;
	}

	@Override
	protected SoundEvent getAmbientSound() {
		return SoundEvents.VILLAGER_AMBIENT;
	}

	@Override
	protected SoundEvent getHurtSound(DamageSource source) {
		return SoundEvents.VILLAGER_HURT;
	}

	@Override
	protected SoundEvent getDeathSound() {
		return SoundEvents.VILLAGER_DEATH;
	}
}
