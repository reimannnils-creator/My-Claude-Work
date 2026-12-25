package de.xx.addon.test;

import net.fabricmc.fabric.api.client.gametest.v1.FabricClientGameTest;
import net.fabricmc.fabric.api.client.gametest.v1.context.ClientGameTestContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestServerContext;
import net.fabricmc.fabric.api.client.gametest.v1.context.TestSingleplayerContext;

import net.minecraft.client.CameraType;

/** Builds a small scene and takes screenshots of everything the mod adds. */
public class ClientTests implements FabricClientGameTest {
	@Override
	public void runTest(ClientGameTestContext context) {
		try (TestSingleplayerContext world = context.worldBuilder().create()) {
			TestServerContext server = world.getServer();
			context.waitTicks(40);
			server.runCommand("time set noon");
			server.runCommand("weather clear");
			server.runCommand("kill @e[type=!player]");
			server.runCommand("tp @p 0.5 200 0.5 0 14");
			server.runCommand("fill -9 199 -4 9 199 12 minecraft:snow_block");
			server.runCommand("fill -9 200 -4 9 205 12 minecraft:air");
			server.runCommand("setblock -2 200 3 xx:snowy_fir");
			server.runCommand("setblock -3 200 5 xx:snowy_fir");
			server.runCommand("setblock 2 200 3 xx:mystery_present");
			server.runCommand("summon xx:santa_villager 0.5 200 4.0 {NoAI:1b,Rotation:[180f,0f]}");
			server.runCommand("gamemode creative @p");
			server.runCommand("item replace entity @p hotbar.0 with xx:santa_hat");
			server.runCommand("item replace entity @p hotbar.1 with xx:snowy_fir");
			server.runCommand("item replace entity @p hotbar.2 with xx:mystery_present");
			server.runCommand("item replace entity @p hotbar.3 with xx:santa_villager_spawn_egg");
			context.waitTicks(100);
			context.takeScreenshot("1_scene");
			server.runCommand("tp @p 0.5 200 2.2 0 8");
			context.waitTicks(20);
			context.takeScreenshot("2_santa_front");
			server.runCommand("tp @p 2.4 200 3.9 90 8");
			context.waitTicks(20);
			context.takeScreenshot("3_santa_side");
			server.runCommand("kill @e[type=xx:santa_villager]");
			server.runCommand("tp @p 0.5 200 1.5 0 6");
			server.runCommand("summon armor_stand -0.2 200 3.5 {Rotation:[180f,0f],ShowArms:1b,equipment:{head:{id:\"xx:santa_hat\",count:1}}}");
			server.runCommand("summon armor_stand 1.3 200 3.5 {Rotation:[90f,0f],equipment:{head:{id:\"xx:santa_hat\",count:1}}}");
			context.waitTicks(30);
			context.takeScreenshot("4_hat_on_stands");
			server.runCommand("kill @e[type=armor_stand]");
			server.runCommand("item replace entity @p armor.head with xx:santa_hat");
			context.runOnClient(client -> client.options.setCameraType(CameraType.THIRD_PERSON_FRONT));
			context.waitTicks(30);
			context.takeScreenshot("5_hat_on_player");
			context.runOnClient(client -> client.options.setCameraType(CameraType.FIRST_PERSON));
		}
	}
}
