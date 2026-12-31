"""Downloads the original Minecraft sounds used by the stage videos (mcasset.cloud, version of download_textures.sh).

    python3 pipeline/download_sounds.py

Reads sounds.json of the game version, resolves each event below to its ogg files and saves them under
assets/minecraft/sounds/<name>.ogg plus assets/minecraft/sounds/manifest.json (event -> [names]).
The sounds are Mojang's property; they stay out of git (see ../.gitignore), only this script is committed.
"""
import json
import pathlib
import sys
import urllib.request

VERSION = "1.21.11"
HOST = f"https://assets.mcasset.cloud/{VERSION}/assets/minecraft"
OUT = pathlib.Path(__file__).resolve().parent.parent / "assets" / "minecraft" / "sounds"
EVENTS = """block.bell.use block.bell.resonate block.wooden_door.open block.wooden_door.close block.grindstone.use block.brewing_stand.brew block.campfire.crackle item.armor.equip_leather block.stone.place block.stone.break block.stone.step block.wood.place block.wood.break block.wood.step block.grass.place block.grass.break block.grass.step
block.wool.place block.wool.break block.wool.step block.glass.break block.gravel.break block.sand.break block.deepslate.break block.nether_bricks.break block.netherrack.break
block.chest.open block.chest.close entity.player.attack.strong entity.player.attack.weak entity.player.attack.knockback entity.player.attack.crit entity.player.attack.sweep
entity.player.hurt entity.player.levelup entity.experience_orb.pickup entity.item.pickup entity.generic.explode entity.tnt.primed entity.villager.yes entity.villager.no
entity.villager.trade entity.villager.ambient entity.arrow.shoot entity.arrow.hit entity.enderman.teleport entity.ender_dragon.growl entity.ender_dragon.flap
entity.ender_dragon.hurt entity.ender_dragon.death entity.firework_rocket.launch entity.firework_rocket.blast entity.firework_rocket.twinkle ui.toast.challenge_complete
block.anvil.land block.anvil.use block.portal.ambient block.portal.trigger block.portal.travel item.flintandsteel.use item.bucket.empty_lava item.bucket.empty
item.bucket.fill_lava block.lava.pop block.fire.ambient entity.blaze.shoot entity.blaze.death entity.blaze.hurt block.end_portal.spawn block.end_portal_frame.fill
entity.ender_eye.launch entity.ender_eye.death item.armor.equip_iron block.furnace.fire_crackle ui.button.click entity.player.big_fall entity.player.small_fall
entity.player.splash entity.lightning_bolt.thunder item.shield.block item.axe.strip entity.sheep.shear entity.puffer_fish.blow_up entity.zombie.hurt block.amethyst_block.chime
block.beacon.activate entity.generic.eat
block.lava.extinguish item.bucket.fill entity.enderman.scream entity.enderman.death entity.enderman.hurt entity.arrow.hit_player entity.ender_pearl.throw
entity.dragon_fireball.explode entity.blaze.ambient entity.generic.burn block.fire.extinguish entity.generic.splash block.wood.hit block.stone.hit block.gravel.hit
block.sand.hit block.grass.hit block.wool.hit block.note_block.pling block.note_block.hat block.note_block.bell block.note_block.bass
entity.pig.ambient entity.pig.hurt entity.pig.death entity.creeper.primed entity.creeper.hurt entity.creeper.death entity.cow.ambient entity.sheep.ambient entity.chicken.ambient entity.chicken.egg entity.chicken.hurt entity.husk.ambient entity.husk.hurt entity.cat.ambient entity.cat.purr entity.wolf.ambient entity.villager.hurt entity.villager.celebrate entity.snow_golem.ambient entity.snow_golem.hurt entity.snow_golem.shoot entity.iron_golem.hurt entity.enderman.stare entity.zombie.ambient entity.player.burp entity.player.breath entity.generic.drink entity.player.hurt_drown block.water.ambient block.lava.ambient entity.firework_rocket.large_blast entity.goat.screaming.ambient entity.player.levelup entity.item.break block.snow.break block.snow.hit block.snow.step block.snow.place block.snow.fall item.armor.equip_netherite block.chest.open block.powder_snow.step block.powder_snow.break entity.skeleton.converted_to_stray""".split()


# added with "Deep Freeze": only in the newer sounds.json
NEW_VERSION = "26.4"
NEW_EVENTS = """entity.frostbite.ambient entity.frostbite.hurt entity.frostbite.step entity.ice_ball.throw entity.ice_ball.break""".split()


def fetch_new(manifest):
    host = f"https://assets.mcasset.cloud/{NEW_VERSION}/assets/minecraft"
    with urllib.request.urlopen(f"{host}/sounds.json", timeout=60) as r:
        sj = json.loads(r.read())
    for ev in NEW_EVENTS:
        names = [s["name"] if isinstance(s, dict) else s for s in sj[ev]["sounds"]]
        for n in names:
            dst = OUT / f"{n}.ogg"
            if not dst.exists():
                dst.parent.mkdir(parents=True, exist_ok=True)
                with urllib.request.urlopen(f"{host}/sounds/{n}.ogg", timeout=60) as r:
                    dst.write_bytes(r.read())
        manifest[ev] = names


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(f"{HOST}/sounds.json", timeout=60) as r:
        sj = json.loads(r.read())
    manifest, ok, fail = {}, 0, 0
    for ev in EVENTS:
        if ev not in sj:
            print("no such event:", ev)
            continue
        names = []
        for s in sj[ev]["sounds"]:
            n = s["name"] if isinstance(s, dict) else s
            if n not in names:
                names.append(n)
        got = []
        for n in names:
            dst = OUT / f"{n}.ogg"
            if not dst.exists():
                dst.parent.mkdir(parents=True, exist_ok=True)
                try:
                    with urllib.request.urlopen(f"{HOST}/sounds/{n}.ogg", timeout=60) as r:
                        dst.write_bytes(r.read())
                except Exception as e:
                    print("FAILED", n, e)
                    fail += 1
                    continue
            got.append(n)
            ok += 1
        manifest[ev] = got
    fetch_new(manifest)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1))
    print(f"minecraft {VERSION}: {len(manifest)} events, {ok} files present, {fail} failed -> {OUT}")
    sys.exit(1 if fail else 0)


if __name__ == "__main__":
    main()
