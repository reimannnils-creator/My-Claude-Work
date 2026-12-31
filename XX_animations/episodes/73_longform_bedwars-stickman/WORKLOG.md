# WORKLOG - Minecraft Bedwars stickman animation (longform)

## 1. Idea & hook
Order from the channel owner (21.11.2026): videos in the style of the two analysed Alan-Becker-like re-upload Shorts (block-place animation, vanilla sounds or music, particles, chest opening, ...),
every idea as Short AND long video, "minecraft bedwars stickman Animation (1.3 min)". The long video opens on a title slam that lands on the big hit of the music, shows a countdown with
a close-up of each team, and then never stops: a new event every 1-2 seconds, the bed explosion at 0:47 and the last chord of the music on VICTORY (1:06).

## 2. Facts & game rules used
Bedwars rules as played on public servers: beds respawn a player until they are destroyed ("You will no longer respawn!"), iron generators, item shop villager, TNT, ender pearls,
fireballs can be hit back, last team standing wins. Everything else is stylised. No claims about game numbers are made in the video.

## 3. Storyboard (story seconds)
| time | scene |
|---|---|
| 0.0 | wide shot, title slam "BED WARS" on the big music hit (0.6 s), countdown 5..1 with rising dings, close-ups RED (3.2) / BLUE (4.2) |
| 6.1 | GO!: RED builds planks + wool around his bed, 13 place pops, tempo and pitch rise |
| 8.8 | iron generator (items hop out, spin, bob), RED picks up iron, shop villager, hotbar gets wool + axe |
| 12.5 | bridge race: RED 15 blocks, BLUE 13 blocks, ramp 0.44 -> 0.26 s per block; BLUE has to jump the last 3 blocks |
| 18.5 | loot chest: lid opens + glow, four items hop out and fly into RED; stand-off push-in |
| 23.3 | first fight: 10 hits, hearts drop to 1, last hit sends BLUE into the void gap |
| 33.1 | RED eats the golden apple, bridges the gap, sprints; BLUE respawns and builds two walls; RED chops them with the axe (cracks, chips) |
| 40.0 | fight at BLUE's island, RED places TNT next to the wool wall, fuse blinks 2.3 s |
| 46.9 | BED DESTROYED: explosion, shell + bed gone, title, dragon growl |
| 49.1 | final duel: sword trade, three arrows (two dodged), fireball reflected, pearl teleport, BLUE knocks RED off the edge, block clutch, flank jump, last hit |
| 66.3 | VICTORY (colour comes back with a flash), fireworks, confetti, RED cheers; 73.5 end card (GG / subscribe) |

## 4. Visual design
Stickmen: 1.8 blocks tall, coloured line + black outline, faces (smile / wide eyes / x), item in the hand follows the forearm. World from the vanilla textures (grass, dirt, stone, wool,
planks, TNT, chest model with swinging lid, villager model); backgrounds: gradient sky, pixel sun, flat pixel clouds with parallax, small distant floating islands.
Camera keyframes per scene (wide 60-75 blocks, fights 11-14, close-ups 8-10); portrait uses 0.55 of the width. HUD like the game: hotbar (4x / 5x), hearts, chat, kill feed, sidebar.
Effects: place pop (scale 0.55 -> 1 with overshoot), crack stages 0-9 + chips, explosion (pixel fireball + vanilla smoke frames + chips + shake + flash), speed streaks,
death desaturation (grade) on the clutch and the last fall.

## 5. Sound & music
Vanilla sounds from `sounds.json` of 1.21.11 (place / break / step per material, chest, pickup, hits, hurt, explosion, TNT fuse, villager, bow, shield, blaze, enderman teleport, firework,
toast, level-up, dragon growl) with random variant + pitch; synthesised dings / whooshes / booms for the countdown. Music: "Hunted" by Scott Buckley (CC BY 4.0) from 30.7 s of the
track, so the big hit lands on the title and the last chord on VICTORY; a soft synthesised outro (channel music) under the end card. Side-chain ducking under loud effects.

## 6. Build steps
```
cd XX_animations
bash pipeline/download_textures.sh ; python3 pipeline/download_sounds.py ; bash pipeline/download_music.sh
python3 pipeline/stagelib.py textures episodes/73_longform_bedwars-stickman
STAGE_NOAUDIO=1 ./make.sh 73_longform_bedwars-stickman --stills 3,12.5,47 --out <scratch>     # look first
./make.sh 73_longform_bedwars-stickman
python3 episodes/73_longform_bedwars-stickman/make_thumbnail.py
```

## 7. Problems & fixes
* Sky looked like noise: the vanilla `clouds.png` is dense -> own flat pixel clouds; far islands scaled with the zoom and became grey slabs -> fixed pixel size.
* Title overlapped the countdown number -> title moved up, number down.
* Confetti drew random long lines (random numbers inside the position function) -> per-particle values drawn once.
* Camera followed the midpoint of both fighters although BLUE had fallen 16 blocks -> follow only the survivor after the last hit.
* Final mix peaked at +0.6 dBFS after AAC (explosions) -> soft limiter first, loudness target with -4 dBFS true peak before encoding; final file -2.7 dBFS.
* Story was 12 s too short for the music structure -> stand-off, two extra exchanges, second wall, longer fuse, clutch tension.
* BLUE's shop villager stood exactly where the fight starts -> removed.

## 8. Final checks
* Stills reviewed at every scene and every effect time (contact sheets); loudness `work/checks/final_video.txt`: 78.0 s, 1920x1080, 30 fps, -14.5 LUFS, LRA 4.8 LU, true peak -2.7 dBFS.
* `python3 youtube/check_longform.py episodes/73_longform_bedwars-stickman` -> OK (title 49 characters, sentence line, #minecraftanimation, 10 tags, thumbnail present).
* Open: not listened to by a human; thumbnail upload needs the channel's phone verification.
