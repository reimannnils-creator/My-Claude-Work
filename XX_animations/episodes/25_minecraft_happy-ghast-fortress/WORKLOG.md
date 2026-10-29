# WORKLOG - Happy ghast: the Nether fortress (sequel)

## 1. Idea & hook
The happy ghast from the last video, in the first frame with the stickman on its back; the fortress and three wild ghasts raise the stakes within six seconds. Punchline: the harness deflects the last fireball without any help.

## 2. Facts & numbers
Reflecting a ghast fireball with a hit is the real advancement "Return to Sender"; the fortress is a Nether structure. That the harness bounces a fireball is a joke, the video does not claim it as a game mechanic.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
w4 starts after 1.6 s of silence in which the first ghast charges; the first punch lands on the "sen|der" of the first shout (after its micro pause), the second punch on the second shout; the third fireball is shot in the 1.8 s of silence after w4 and is dead before "Good boy!"; the toast follows the first explosion; FOLLOW on the last pause.

## 4. Visual design
Dark red Nether palette, white ghasts as the brightest objects; happy ghast 13 px per texel (416 px cube) at (400, 1000), wild ghasts 6.5 px per texel on the right; the fortress is built from the nether-brick texture on three parallax layers; screen shake and white flashes on each explosion.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 25_minecraft_happy-ghast-fortress --stills <times> --out /tmp/s
./make.sh 25_minecraft_happy-ghast-fortress
```

## 6. Problems & fixes
* The punch sound landed on the word "sender" (-7.3 dB) -> quieter punch, final masking -10.1 dB.
* The FOLLOW button sat on the happy ghast -> moved to y=1450.
* Sequence detail: with the pause structure of w4 (micro pause inside the first shout) the hit is placed after it, not on the first syllable.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -10.1 dB (w4), w5 -11.3 dB, the others -15 dB or lower.
* Loudness: `work/checks/final_video.txt`; 19.16 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.8, 2.9, 4.5, 6.8, 7.8, 9.3, 10.8, 11.3, 11.9, 12.9, 13.7, 14.2, 14.6, 15.2, 16.2, 17.5 s and the 12-frame contact sheet, and the contact sheet.
* Open: not listened to by a human.
