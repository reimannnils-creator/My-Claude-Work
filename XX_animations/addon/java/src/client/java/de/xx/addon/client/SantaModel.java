package de.xx.addon.client;

import net.minecraft.client.model.EntityModel;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.geom.builders.LayerDefinition;
import net.minecraft.client.model.geom.builders.MeshDefinition;
import net.minecraft.client.model.geom.builders.MeshTransformer;
import net.minecraft.client.model.geom.builders.PartDefinition;
import net.minecraft.client.model.npc.VillagerModel;
import net.minecraft.client.renderer.entity.state.LivingEntityRenderState;
import net.minecraft.util.Mth;

/** The villager shape with a pointed hat and a beard. */
public class SantaModel extends EntityModel<LivingEntityRenderState> {
	private final ModelPart head;
	private final ModelPart rightLeg;
	private final ModelPart leftLeg;

	public SantaModel(ModelPart root) {
		super(root);
		this.head = root.getChild("head");
		this.rightLeg = root.getChild("right_leg");
		this.leftLeg = root.getChild("left_leg");
	}

	public static LayerDefinition createLayer() {
		MeshDefinition mesh = VillagerModel.createBodyModel();
		PartDefinition head = mesh.getRoot().getChild("head");
		head.clearChild("hat").clearRecursively(); // the profession hat and its rim
		SantaShapes.add(head);
		return LayerDefinition.create(mesh, 128, 64).apply(MeshTransformer.scaling(0.9375F));
	}

	@Override
	public void setupAnim(LivingEntityRenderState state) {
		super.setupAnim(state);
		head.yRot = state.yRot * Mth.DEG_TO_RAD;
		head.xRot = state.xRot * Mth.DEG_TO_RAD;
		rightLeg.xRot = Mth.cos(state.walkAnimationPos * 0.6662F) * 0.7F * state.walkAnimationSpeed;
		leftLeg.xRot = Mth.cos(state.walkAnimationPos * 0.6662F + Mth.PI) * 0.7F * state.walkAnimationSpeed;
	}
}
