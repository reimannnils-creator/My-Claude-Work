package de.xx.addon.client;

import de.xx.addon.SantaVillager;
import de.xx.addon.XXAddon;

import net.minecraft.client.renderer.entity.EntityRendererProvider;
import net.minecraft.client.renderer.entity.MobRenderer;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.resources.Identifier;

public class SantaRenderer extends MobRenderer<SantaVillager, LivingEntityRenderState, SantaModel> {
	private static final Identifier TEXTURE = XXAddon.id("textures/entity/santa_villager.png");

	public SantaRenderer(EntityRendererProvider.Context context) {
		super(context, new SantaModel(context.bakeLayer(XXAddonClient.SANTA_LAYER)), 0.5F);
	}

	@Override
	public Identifier getTextureLocation(LivingEntityRenderState state) {
		return TEXTURE;
	}

	@Override
	public LivingEntityRenderState createRenderState() {
		return new LivingEntityRenderState();
	}
}
