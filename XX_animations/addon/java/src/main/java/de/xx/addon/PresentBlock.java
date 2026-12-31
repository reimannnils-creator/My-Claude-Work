package de.xx.addon;

import net.minecraft.core.BlockPos;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.server.level.ServerLevel;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.InteractionResult;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.level.BlockGetter;
import net.minecraft.world.level.Level;
import net.minecraft.world.level.block.Block;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.block.state.BlockState;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.shapes.CollisionContext;
import net.minecraft.world.phys.shapes.VoxelShape;

/** The mystery present. Tap it: a gift or a bang. */
public class PresentBlock extends Block {
	private static final VoxelShape OUTLINE = Block.box(1, 0, 1, 15, 15, 15);
	private static final VoxelShape COLLISION = Block.box(2, 0, 2, 14, 12, 14);

	public PresentBlock(BlockBehaviour.Properties properties) {
		super(properties);
	}

	@Override
	protected VoxelShape getShape(BlockState state, BlockGetter level, BlockPos pos, CollisionContext context) {
		return OUTLINE;
	}

	@Override
	protected VoxelShape getCollisionShape(BlockState state, BlockGetter level, BlockPos pos, CollisionContext context) {
		return COLLISION;
	}

	@Override
	protected InteractionResult useWithoutItem(BlockState state, Level level, BlockPos pos, Player player, BlockHitResult hit) {
		if (level instanceof ServerLevel server) {
			open(server, pos, server.getRandom().nextDouble() * 100);
		}
		return InteractionResult.SUCCESS;
	}

	/** roll is 0..100: the gifts come first, the rest is the bang. */
	public static void open(ServerLevel level, BlockPos pos, double roll) {
		level.removeBlock(pos, false);
		for (Values.Gift gift : Values.GIFTS) {
			roll -= gift.percent();
			if (roll < 0) {
				level.playSound(null, pos, SoundEvents.PLAYER_LEVELUP, SoundSource.BLOCKS, 1.0F, 1.0F);
				Block.popResource(level, pos, new ItemStack(gift.item(), gift.count()));
				return;
			}
		}
		level.playSound(null, pos, SoundEvents.TNT_PRIMED, SoundSource.BLOCKS, 1.0F, 1.0F);
		level.sendParticles(ParticleTypes.SMOKE, pos.getX() + 0.5, pos.getY() + 0.5, pos.getZ() + 0.5, 20, 0.2, 0.2, 0.2, 0.02);
		XXAddon.light(level, pos);
	}
}
