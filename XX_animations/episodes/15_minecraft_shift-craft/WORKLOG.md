# WORKLOG - 15 Shift-click crafting

## 1. Idea & hook
Idea from the user: original Minecraft container, someone crafts diamond tools and with the pickaxe uses up all diamonds. Hook: the real crafting table GUI with full stacks and the title "DIAMOND TOOLS" at frame 0. One aha: shift-click crafts *everything*. Punchline: 18 pickaxes, "Wait... where did all my diamonds go?!".

## 2. Facts & numbers
Simulated in `scene.js` with vanilla rules (see script.md fact notes). Result: tools use 8 diamonds / 7 sticks; remaining 56 diamonds -> 18+18+18 (2 back to the hotbar), 57 sticks -> 28+28 (1 back); pickaxes crafted = min(18, 18, 18, 28, 28) = 18; diamonds used 54, 2 left. The title shows `3 x flood.length` = 54 computed from the simulation.

## 3. Script & timing
Cues: s1 0.30-2.58, s2 2.68-4.35, s3 4.50-6.49, flood 6.49-9.39, s4 9.39-11.44, s5 11.69-15.03, end 15.23-16.23. Craft cycles 0.46 s each starting 0.05 s before s2 (word times inside s2 are estimated, the detected pause is only at 1.12 s); prep script keyed to the start of s3 (offsets in `build_audio.py`), shift-click at s3 start + 1.8 s (just after "Shift-click!" ends at 1.72 s); flood: 18 crafts with intervals 0.2 s x 0.93^i (accelerating), then 0.25 s hold; follow button at the short pause inside s5 (2.02-2.32 s).

## 4. Visual design
The GUI texture is drawn at 5.8x (1021 px wide, y 380-1343) with the original slot grid (result 124,35; grid 30,17 + 18i; inventory 8,84; hotbar 8,142). Item textures are drawn in 16x16 slots with counts in the Minecraft font; hover highlight like the game; own cursor arrow carrying the stack. The slot contents are re-simulated every frame from a list of timed operations (pure function of t). Stickman below the GUI reacts (smile -> wide eyes -> shock -> flat), speech bubble for s4, SHIFT key cap while shift is held, FOLLOW button at the end.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>
./make.sh 15_minecraft_shift-craft --stills 0.2,2.7,2.95,3.2,3.7,4.7,5.2,5.6,6.1,6.4,7.0,8.0,9.0,10.5,13.5,14.5 --out /tmp/s15
./make.sh 15_minecraft_shift-craft
```

## 6. Problems & fixes
* Follow button first appeared exactly on the word "Follow" -> moved to the pause inside s5.
* Stickman too small at the bottom -> scale 0.95.

## 7. Final checks
* Masking: s1       loudest sfx vs voice:  -99.0 dB at   0.00s; s2       loudest sfx vs voice:  -12.5 dB at   3.73s; s3       loudest sfx vs voice:  -21.8 dB at   6.02s; s4       loudest sfx vs voice:  -99.0 dB at   0.00s; s5       loudest sfx vs voice:  -99.0 dB at   0.00s (all <= -9 dB; the craft sounds sit under s2 at -12.5 dB).
* Loudness -14.7 LUFS, LRA 4.3 LU, true peak -1.9 dBFS; 16.233333 s, 1080x1920, 30 fps.
* Stills reviewed at 0.2, 2.7, 2.95, 3.2, 3.7, 4.7, 5.2, 5.6, 6.1, 6.4, 7.0, 8.0, 9.0, 10.5, 13.5, 14.5 s and the contact sheet.
* Open: not listened to by a human; individual word times in s2 are estimated.
