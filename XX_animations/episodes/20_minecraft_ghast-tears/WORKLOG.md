# WORKLOG - Ghast tears

## 1. Idea & hook
A huge crying ghast in the first frame, the stickman walking in at the second sentence - and the audience knows ghasts shoot, so the "friends" moment is the setup. Punchline: the deflected fireball kills the friend, a ghast tear drops, "Sorry, buddy."

## 2. Facts & numbers
Reflecting a ghast fireball and killing the ghast with it is the real advancement "Return to Sender"; ghast tears are the ghast drop used for regeneration potions. The ghast model uses the vanilla UV unfolding for a 32x32x32 box: front face = texture rect (32,32,32,32), tear start points (u 9 / 22, v 13) and mouth (16, 25) were read off the texture.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Tears start at the end of the long pause in l1 ("And it's crying"), l2 words hang on the two pauses (walk-in before "Hey, buddy", arms open at "I'm here for you"), happy face on "See?", petting on "We're friends now!". l4 starts with 0.5 s of silence for the charge; the shot leaves right after "Uh oh."; punch, return and explosion fill the 0.9 s before "Sorry, buddy."; the toast follows the first word; the FOLLOW button hangs on the last pause.

## 4. Visual design
Dark red Nether palette, white ghast as the brightest object, 14 px per texel (448 px cube), yaw -32 degrees / pitch 8 so the face looks toward him; slow zoom-in during the first line; shake and white flash on the explosion; the ghast tips over (roll -92 degrees), falls and fades with a block blast.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 20_minecraft_ghast-tears --stills <times> --out /tmp/s
./make.sh 20_minecraft_ghast-tears
```

## 6. Problems & fixes
* The stickman was hidden behind the tentacles while petting -> he is drawn after the ghast.
* Tears were too small to read -> 20x32 px drops with a highlight.
* The explosion thud masked the first word of l5 (-9.6 dB) -> shorter, quieter, 0.03 s earlier.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): loudest effect under speech is -11.2 dB (l4), all others -13.9 dB or lower.
* Loudness: `work/checks/final_video.txt`; 18.40 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.5, 3, 5, 6.3, 7.4, 8.6, 10.2, 11, 12.3, 13.2, 13.7, 14.05, 14.3, 14.6, 15.2, 16.3 s and the 12-frame contact sheet, and the contact sheet.
* Open: not listened to by a human.
