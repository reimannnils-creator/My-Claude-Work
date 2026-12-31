# WORKLOG - The Monty Hall problem

## 1. Idea & hook
Three doors from the first second, a pick, an opened door and the question "stay or switch?" - the viewer has an opinion immediately. One aha: the 1/3 never changes, so the other door holds 2/3. Punchline: 1000 simulated games.

## 2. Facts & numbers
In `scene.js` (console.assert): the three cases give STAY_WINS = 1 and SWITCH_WINS = 2. The simulation uses `rng(22)`: car and pick random per game, the host opens a random goat door that is not the pick, switching goes to the remaining door; result 329 stay wins (32.9 %) and 671 switch wins (67.1 %) of 1000. The narration says only "about one third / two thirds".

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
m1: doors on "Three doors", legend after the first pause, pick marker after the third pause. m2: eye on "knows", door opens after the pause, buttons after the second. m3: cases appear one by one after the first pause, totals after "never changes", doors with 1/3-2/3-0 after the second pause. m4: grids fill during the first two clauses, percentages hang on the words "one third" and "two thirds".

## 4. Visual design
Black background, yellow / green / red / blue; doors 220x360 px at x = 210 / 540 / 870, header y=320, grids 600x240 px (cell 12) with the percentages at the right; captions y=1190. Goat drawn with floppy ears, horizontal pupils and beard (the first version with horns only looked like a devil).

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, voice river -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 22_math_monty-hall --stills <times> --out /tmp/s
./make.sh 22_math_monty-hall
```

## 6. Problems & fixes
* Percentages under the first grid overlapped the label of the second -> percentages moved to the right of each grid, cell 12 px.
* Red goat with horns looked like a devil -> ears, pupils, beard.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -11.2 dB (m1), the others between -11.8 and -24.4 dB.
* Loudness: `work/checks/final_video.txt`; 32.53 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.4, 1.3, 1.6, 2, 4.4, 6.5, 8, 8.5, 9.3, 11.3, 12.4, 13.2, 14.6, 16.8, 18, 20.5, 22.3, 23.6, 24, 25.1, 25.4, 27, 29, 31.5 s, and the contact sheet.
* Open: not listened to by a human.
