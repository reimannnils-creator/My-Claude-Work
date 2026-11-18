# WORKLOG - Hardcore Minecraft: 100 days with a stickman

## 1. Idea & hook
Idea 3 of `LONGFORM_IDEAS.md`, as a story with a clear arc and the channel's running gags: boots (Shorts 12 + 46), the Mending book on the boot pile (46), never dig straight down (02/29), "Noted. Never hugging again." (65), powder snow + leather boots (41), Return to Sender (20/25), fall challenge (19), diamond level (42), beds explode (11). Hook: "Minecraft Hardcore. One life. If he dies, the world is lost." with a 1-life heart and the real death-screen buttons (Spectate World / Delete World). Ten chapters, each with a "DAY n" counter and the hardcore hearts in the HUD; ends on a cliffhanger and an A/B vote for part 2.

## 2. Facts & numbers (checked on the Minecraft Wiki, Java Edition 1.21)
Fishing: fish 85 % / junk 10 % / treasure 5 %, leather boots weight 10 of 100 junk = 1 % per cast (seven in a row = 0.01^7 = 1e-14 = one in a hundred trillion); creeper fuse 1.5 s (30 ticks), power 3 / charged 6, maximum damage to a player on Hard 64.5 HP (32.25 hearts) / charged 127.5; powder snow: freeze time 7 s, hurt every 2 s, leather boots let you stand on it, in Hardcore the frozen hearts have their own texture; fall damage = blocks - 3 (23 blocks = 20 = dead); obsidian 9.4 s with a diamond pickaxe, portal = 10 blocks = 94 s; one Nether block = 8 Overworld blocks; beds explode in the Nether and the End; Ender Dragon 200 HP = 100 hearts; Mending is a treasure enchantment (fishing, villagers, loot chests); iron peaks around Y 16, lava lakes below Y -54, diamonds best at Y -59; a log by hand = 3 s, 1 log = 4 planks, 4 planks = crafting table. The assertions are in `build_audio.py`. "Hardcore forces Hard difficulty; on death you can only spectate or delete the world" is the vanilla behaviour.

## 3. Script & timing
79 voice chunks, 916 words (69 first, 10 added for extra facts and gags), voices `sunny` (narrator) + `honey` (Stick), speed 1.0. Silent beats `w1`-`w6` (3.0 / 2.2 / 5.5 / 2.2 / 2.4 / 3.4 s) carry the pure animations: the first two casts, seven fast casts, the sinking in powder snow, the water-bucket fall, the three bed explosions. Total 389.41 s (6:29), shorter than the other two longforms because the story is told by pictures.

## 4. Visual design
Landscape Minecraft stage with original textures (Mojang): sky/ground with day-night change, hill and tree, cross-section (stairs, tunnel, lava, bedrock), dock + water, 3D box models for zombie / creeper / ghast (`mc3d.js`), powder-snow patch the Stick sinks into (drawn clipped at the surface), Nether portal with real portal texture, End scene with obsidian pillars, crystals, a stylised canvas dragon, boss bar, eye-of-ender ring, beds drawn on the canvas. HUD: brand + chapter counter + progress bar, hardcore hearts (blue frozen ones in chapter 5), "DAY n" counter that counts up at every chapter card.

## 5. Build steps
```
cd XX_animations
python3 pipeline/voice_batch.py episodes/68_longform_hardcore-stick       # voices generated with Claude Hub eleven_multilingual_v2 (sunny + honey)
python3 pipeline/pack_textures.py episodes/68_longform_hardcore-stick     # textures.list -> textures.js (needs bash pipeline/download_textures.sh once)
node pipeline/render.js episodes/68_longform_hardcore-stick --stills 20,60,120 --out /tmp/s
./make.sh 68_longform_hardcore-stick
```

## 6. Problems & fixes
* Masking check flagged the zombie groans (a5), a thunder boom (d10) and the bed-explosion boom (f2) over the narration -> groans lowered and moved into the gaps, booms placed right after the sentences; the six bed/ender booms moved into the silent beat `w6` (3.4 s).
* Powder snow: the Stick floated up instead of sinking (sign of the offset); now he is drawn lowered and clipped at the snow surface (head and shoulders visible), frost vignette + frozen hearts + timer text.
* The Stick (420 px) was taller than the cliff scene (head off-screen) -> cliff lowered, Stick scaled to 1.5 in that chapter; the diamond tunnel was only 2 blocks high -> 3 blocks, Stick 1.3.
* Layout fixed on stills: intro title under the speech bubble, loot-per-cast panel texts overlapping, Nether obsidian panel (counter vs formula), sprint-hit label under the bubble, end-screen Stick under the dim layer.
* The boot icon for the hotbar / pile is the grey base texture tinted leather brown (#A06540) plus the untinted overlay, as in the game.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -9.5 dB (j1c) and -9.6 dB (b4), no line flagged.
* Loudness: `work/checks/final_video.txt` 389.43 s, 1920x1080, 30 fps, -14.5 LUFS integrated, LRA 5.2 LU, peak -1.3 dBFS.
* Stills reviewed: intro, every chapter at 8-24 times, outro, end screen, thumbnail, 12 evenly spaced frames + contact sheet.
* Open: not listened to by a human; not uploaded to YouTube; Day 100 uses a stylised dragon (no original dragon model).
