# WORKLOG - Minecraft speedrun stickman animation (longform)

## 1. Idea & hook
Order from the channel owner (21.11.2026): a "Minecraft speedrun" in the style of the two analysed re-upload Shorts (block-place animation, vanilla sounds or music, particles, chest/crafting
animations, timer), every idea as Short AND long video. The run timer is the through-line: it starts on GO and ramps from 4x to 12x through the montage so the viewer feels the pace,
then freezes green on the dragon's death.

## 2. Facts & game rules used
Any%-style route as played by speedrunners: wood -> table -> pickaxe, iron via furnace, bucket, lava cast with water (obsidian needs a diamond pickaxe), portal with flint and steel,
blaze rods + ender pearls -> eyes of ender, stronghold portal room (five frames shown), crystals on the obsidian pillars heal the dragon, bed bombs while it perches, XP + exit portal.
Everything is stylised; the split times and the 11:47.32 are fictional and are part of the story.

## 3. Storyboard (story seconds)
| time | scene |
|---|---|
| 0.0 | title slam, 3-2-1, GO at 4.8 (timer starts) |
| 4.8 | sprint to the tree, four logs (cracks, chips, drops), crafting table pops in, ingredients fly in, wooden pickaxe |
| 10.6 | staircase down (9 steps, accelerating), iron ore x3, furnace (fire texture), ingots, bucket + iron pickaxe, toast "Acquire Hardware" |
| 21.8 | water bucket on the 5x2 lava slab -> obsidian column by column (steam), diamond pickaxe, ten blocks mined |
| 27.8 | portal frame (10 pops, tempo up), flint and steel, portal fills, RED steps in, purple fade, toast "We Need to Go Deeper" |
| 33.1 | Nether: bridge over lava with cobblestone, blaze (fireballs, one reflected), rods; enderman teleports twice, pearls; 12 eyes of ender |
| 53.7 | Overworld: two eyes thrown (second one dives), shaft down, stronghold, five frames filled with eyes, End portal ignites, jump in |
| 64.5 | The End: crystals shot (arrow arcs, explosions), dragon swoops down and perches, three bed bombs, death (rays, XP), timer stops 79.75 |
| 79.8 | toast "Free the End", SPEEDRUN COMPLETE, fireworks + confetti, end card |

## 4. Visual design
Same stage kit as the Bedwars pair (`pipeline/STAGE.md`) plus `stagekit_mobs.js`: enderman (vanilla model + glowing eyes), blaze (head + 12 orbiting rods), end crystal (two nested rotating cubes + glow),
ender dragon (33-cube layout, flapping wings with a second joint, perched pose with lowered head, white glow + rays when it dies), End portal starfield, beams, eye sprites in the frames.
Background switches by event (sky / cave / nether / end), underground cross-section with ores, cave room with lava slab, advancement toasts, split list as scoreboard, run timer top centre.

## 5. Sound & music
Vanilla sounds (place / break / step by material, bucket, lava hiss, furnace, flint and steel, portal trigger / travel, blaze, enderman, eye launch / death, frame fill, End portal, dragon growl / flap /
hurt / death, XP, level-up, toast). Music: "Legionnaire" by Scott Buckley (CC BY 4.0) from 96.7 s of the track so its last big chord lands on the dragon's death; soft synthesised outro under the end card.

## 6. Build steps
```
cd XX_animations
bash pipeline/download_textures.sh ; python3 pipeline/download_sounds.py ; bash pipeline/download_music.sh
python3 pipeline/stagelib.py textures episodes/75_longform_speedrun-stickman entity_enderman_enderman entity_enderman_enderman_eyes entity_blaze entity_end_crystal_end_crystal entity_enderdragon_dragon
STAGE_NOAUDIO=1 ./make.sh 75_longform_speedrun-stickman --stills 8,22,40,70 --out <scratch>
./make.sh 75_longform_speedrun-stickman ; python3 episodes/75_longform_speedrun-stickman/make_thumbnail.py
```

## 7. Problems & fixes
* Camera followed the position at call time: `follow()` was called before the movement existed -> camera stood still while RED dug down. Rule: call `follow()` after the movement is written.
* `fill(x, -1, x, -8, ...)` with y0 > y1 filled nothing (Nether had no ground) -> ranges must go upwards.
* Nether background and netherrack ground had the same colour -> background darkened, lava lake visible under the bridge.
* Stronghold room showed the sky background -> background switch to "cave" at the first shaft block.
* Bed explosions and crystal blasts covered the screen -> smaller size; dragon perch height chosen so the lowered head sits at ground level next to the beds.
* AAC encode overshot the true peak (-1.4 dBFS) -> limiter first and a -4.8 dBFS target before encoding; final file -4.1 dBFS.

## 8. Final checks
* Stills reviewed for every scene (contact sheets); loudness `work/checks/final_video.txt`: 92.0 s, 1920x1080, 30 fps, -14.1 LUFS, LRA 2.8 LU, true peak -4.1 dBFS.
* `python3 youtube/check_longform.py episodes/75_longform_speedrun-stickman` -> OK.
* Open: not listened to by a human; thumbnail upload needs the channel's phone verification.
