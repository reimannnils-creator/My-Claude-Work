# WORKLOG - Where to find diamonds in Minecraft (Y -59)

## 1. Idea & hook
A question every player searches for.

## 2. Facts & numbers
Since 1.18 diamond ore generates between Y -64 and 16 and is most common around Y -59; caves below about Y -54 contain lava. The bars are a schematic frequency curve, not exact data.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Descent starts after "Not at the surface.", Y 16 label on "either", arrival at -59 at the end of its line, line -54 on "below minus fifty-four", lava on "caves fill with lava", strip mining on the last line.

## 4. Visual design
Tile world 44 px per block (stone, deepslate, bedrock, ores by frequency), Y ruler, labels, lava (animated), stickman 2 blocks tall.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts (with delivery instructions), voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 42_minecraft_diamond-level --stills <times> --out /tmp/s
./make.sh 42_minecraft_diamond-level
```

## 6. Problems & fixes
* Hiss/pop masked "Be careful" (-7.5 dB) -> gains lowered (all now below -10 dB).

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects below -10 dB under speech.
* Loudness: `work/checks/final_video.txt`; 21.65 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 1.5, 3.5, 5.7, 7.5, 9.8, 11.9, 13.9, 14.8, 18.4, 19.8 s, and the contact sheet.
* Open: not listened to by a human.
