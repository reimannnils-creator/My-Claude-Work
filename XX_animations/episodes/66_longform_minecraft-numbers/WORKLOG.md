# WORKLOG - 10 Minecraft numbers you need to know

## 1. Idea & hook
Idea 1 of `LONGFORM_IDEAS.md`: the Tier shorts (pickaxe durability, furnace fuel, obsidian, fall challenge ...) as one structured 8-minute video. Hook: "10 MINECRAFT NUMBERS YOU NEED TO KNOW", numbers flying around the title; every chapter starts with a full-screen chapter card (number + title) and ends with a pro tip. Ends with a question (which number surprised you), a subscribe button and an 18 s end screen (two video tiles + subscribe circle).

## 2. Facts & numbers
All asserted in `build_audio.py` (Java Edition): durability list, sword damage with the zombie armor formula (HITS = 6/6/5/4/3/3; five wooden hits leave 0.32 health; critical hit x1.5 -> two diamond hits), fuel (300/1600/2400/4001/20000 ticks = 1.5/8/12/20/100 items), obsidian break time with efficiency V (9.4 / 8.35 / 2.25 s, 94 s / 22.5 s for ten blocks), fall damage = blocks - 3 (22 = 19, 23 = 20), food and saturation values, XP formulas (16 -> 352, 30 -> 1,395, 50 -> 5,345), inventory maths (36 x 64 = 2,304, 54 x 64 = 3,456, 36 x 27 x 64 = 62,208).

## 3. Script & timing
68 voice chunks, 1,109 words (`script_plan.py`), voices `sunny` (narrator) + `honey` (Stick). Silent beats: chapter cards 2.0 s, guess pauses, end screen 18 s. `longlib.items()` splits every chunk into its sentences/items (proportional to the letters, snapped to the detected pauses) so counters, bars and icons appear exactly when the number is spoken. Total 482.73 s.

## 4. Visual design
Landscape engine (`format.json` 1920x1080, crf 23), Minecraft look with original textures (Mojang), Stick (`whiteStick`) on the right with speech bubbles, boards (`lfBoard`) with icons and bars on the left, "PRO TIP" banners, HUD with chapter counter and progress bar with chapter ticks, captions at y 968. 3D box models (`mc3d.js`) for the zombie. Music: generated Minecraft-style music, crossfaded every 72 s (`music_long`).

## 5. Build steps
```
cd XX_animations
python3 pipeline/voice_batch.py episodes/66_longform_minecraft-numbers     # voice chunks from voice_map.txt (voices generated with Claude Hub eleven_multilingual_v2)
node pipeline/render.js episodes/66_longform_minecraft-numbers --stills 10,60,120 --out /tmp/s   # fast layout check (no audio rebuild)
./make.sh 66_longform_minecraft-numbers                                    # full build
```

## 6. Problems & fixes
* Chapter 4 crashed with "s is not iterable": `rows_of` produced four rows for the obsidian chapter -> the question item "And diamond with Efficiency five?" is no row, rows are selected explicitly.
* A scripted patch aborted halfway when one pattern did not match (the earlier replacements were not applied) -> patterns corrected and all changes re-applied.
* Many overlaps found on stills and fixed: the Stick hid counters/labels (props moved right), tip banner title vs icons, chapter 5 labels (22/23 blocks) and "FROM 1,000 BLOCKS" over the hearts, chapter 6 hunger UI under the tip banner (fades out), chapter 7 axis labels crowded (staggered), texts of chapters 9/10 moved, outro tiles cut off (x = 110 + c*340), end screen showed leftover tiles (separate end frame with waving Stick), HUD counter was shown in the intro.
* `make.sh --stills` re-runs the one-minute audio build; for layout work `node pipeline/render.js ... --stills` is much faster.
* Thumbnail: the first Stick pose (arms up) looked like ears on the head -> arms spread sideways.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -10.4 dB (c2c), no line flagged.
* Loudness: `work/checks/final_video.txt`; 482.73 s, 1920x1080, 30 fps, -14.5 LUFS integrated, LRA 5.7 LU, peak -0.5 dBFS measured on the final mp4 (slightly above the -1.5 dBFS target after the AAC encode, below 0 dBFS, no clipping).
* Stills reviewed: every chapter at several times, 12 evenly spaced frames + contact sheet, thumbnail.
* Open: not listened to by a human. Published on YouTube via Zernio on 18.11.2026 18:29 (Europe/Berlin): https://www.youtube.com/watch?v=zqWO6t3eACk
