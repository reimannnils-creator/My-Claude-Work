# WORKLOG - Never dig straight up!

## 1. Idea & hook
Two-line warning title in the first frame over a visible lava lake: the viewer knows what is above, he does not. Narration "You never know what is above you" makes the danger the hook.

## 2. Facts & numbers
In Minecraft you can place a block into flowing lava (it replaces it) and a placed block needs a neighbouring face to attach to - here the shaft wall. Cutting the lava flow at the source makes the flowing lava below recede, so one block is enough (the earlier version placed three blocks into the lake, which was not realistic). Lava spreads slowly, so it takes about a second and a half to reach his head. Digging up through unknown ground is dangerous; a staircase keeps a solid roof above you.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Pauses of the generated lines drive everything: cycles start after "Never dig straight up." and end right before "Last one"; the last block breaks in the pause after "Last one..."; lava reaches him on "Lava!"; the block is placed on "block it!"; zoom-out on "Phew."; stairs panel on "Always dig stairs instead."; FOLLOW on "Follow for more." (all in build_audio.py, no hand-set times).

## 4. Visual design
World drawn in block units (130 px, camera follows the pillar, zoom 1 -> 0.42 at the end), stone back wall darkened, air cells black, cobblestone pillar, animated lava, faint orange glow, red damage flash while lava is on him, stairs panel with cobblestone steps.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts (with delivery instructions), voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 29_minecraft_dig-straight-up --stills <times> --out /tmp/s
./make.sh 29_minecraft_dig-straight-up
```

## 6. Problems & fixes
* v1: the lake was hidden until the last block and three blocks were placed into the lava (unrealistic, story unclear). Now: lake visible from the start, one block above the head, lava drains, new narration (new voice lines a1-a6).
* Masking: effects lowered (SFX level 0.45).

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): all effects at or below -12 dB under speech (see log).
* Loudness: `work/checks/final_video.txt`; 21.71 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.7, 3.5, 5.2, 6.8, 8.3, 8.7, 9.2, 9.9, 10.8, 11.5, 11.9, 12.5, 13.6, 15.0, 17.2, 19.9 s, and the contact sheet.
* Open: not listened to by a human.
