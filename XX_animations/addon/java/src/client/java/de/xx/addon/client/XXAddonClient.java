package de.xx.addon.client;

import de.xx.addon.XXAddon;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.rendering.v1.ModelLayerRegistry;

import net.minecraft.client.model.geom.ModelLayerLocation;
import net.minecraft.client.core.registries.BuiltInClientRegistries;
import net.minecraft.client.renderer.entity.EntityRenderers;

public class XXAddonClient implements ClientModInitializer {
	public static final ModelLayerLocation SANTA_LAYER = new ModelLayerLocation(XXAddon.id("santa_villager"), "main");

	@Override
	public void onInitializeClient() {
		ModelLayerRegistry.registerModelLayer(SANTA_LAYER, SantaModel::createLayer);
		EntityRenderers.register(BuiltInClientRegistries.ENTITY_RENDERER, XXAddon.SANTA, SantaRenderer::new);
	}
}
