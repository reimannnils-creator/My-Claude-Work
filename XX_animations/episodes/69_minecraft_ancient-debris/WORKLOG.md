# WORKLOG - Where to find netherite (Y 16)

## 1. Idea & hook
Retention data of 19.11.2026 (YouTube Analytics via Zernio): short Minecraft stories and tips of 15-22 s hold viewers best (nether bed 1.63 average views per viewer, pickaxe tiers 1.09, fishing boots 1.02), math videos over 30 s drop to 0.6-0.7. "Where to find diamonds (Y -59)" got 3.8k views in a day, so the same practical-tip formula for netherite, with a joke at the end (bed mining is the real trick, here as a cartoon) and a question that is easy to answer (how many have you found?).
Hook: the question is the first sentence, the title card and a growing bar chart are on screen from frame 0.

## 2. Facts & numbers
All checked on the Minecraft Wiki (Ancient Debris, Netherite Ingot), see `script.md`. Note: many guides say Y 15; the wiki says "On average, Y-level 16 has the most ancient debris" (triangle distribution 8-24), so the video says 16. 10 ingots x 4 debris = 40 (one debris smelts to one scrap). The bed explosion is a cartoon: only "immune to normal explosions" is claimed.
The chart is a schematic of the triangle distribution (peak 16, zero at 8 and 24); the second cluster (evenly 8-119) is not drawn.

## 3. Script & timing
Seven lines (voice_lines.json), pauses detected in `work/logs/build_audio.log` / `timeline.json`: Y 16 bar lights up after the pause in e1, recipe rows on "four" and "ten", boom in the 1.0 s gap after "Beds.".

## 4. Visual design
Side cross-section of the Nether (netherrack, ancient debris textures, block size 100 px), tunnel 3 blocks high, buried debris shown dimmed (x-ray). Chart and recipe card in the same panel area (y 330-780), HUD "Y: 16" and "DEBRIS FOUND n / 40" in the top zone, captions at y 1470, question card y 520, subscribe button y 1640 (the Shorts UI covers the bottom). Bed = planks + red/white wool textures as in episode 11. The crater is a jittered circle around the bed; debris cells are never removed, so they float in the cavity and pulse white.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub (sunny + honey)
bash pipeline/download_textures.sh                 # added item/netherite_ingot.png to the list
./make.sh 69_minecraft_ancient-debris --stills 0.0,1.9,3.3,... --out <scratch>
./make.sh 69_minecraft_ancient-debris
```

## 6. Problems & fixes
* First render: title and HUD overlapped for 0.3 s -> title leaves earlier, HUD later.
* Label "Y 16 = MOST" ran off the right edge -> "MOST!".
* The speech bubble "Forty?! Okay. Beds." covered the "= 40 DEBRIS" row -> only a small red "?!" over his head (the captions carry the words).
* "31 TO GO" was hidden behind the bubble -> moved to the right side of the crater.
* Debris veins formed two diagonals -> three small veins plus one single block.
* `item/red_bed.png` does not exist in 1.21.11 -> bed drawn from wool and planks textures.
* Pop and sparkle on "Found one!" masked the first word (-11 dB) -> sparkle later (-20 dB).

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest -16.3 dB (e7), no line flagged.
* Loudness: `work/checks/final_video.txt`; 21.60 s, 1080x1920, 30 fps, -14.4 LUFS integrated, LRA 2.4 LU, peak -1.9 dBFS.
* Stills reviewed: 0.0-20.5 s at every event, contact sheet.
* Open: not listened to by a human.
