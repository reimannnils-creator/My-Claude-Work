# WORKLOG - Animating your strange com-ments. (Jingle)

## 1. Idea & hook
The jingle itself: one phrase, three heights (picture AND pitch), ending on a low impact + resolving chord.

## 2. Facts & numbers
Voice post-processing (ffmpeg): "Animating your" rubberband pitch 1.1225 (+2 st), formant preserved, EQ +3 dB at 3.2 kHz, compressor, short echo; "strange" tempo 1.1, EQ +2 dB at 2.4 kHz, echo; "comments." pitch 0.75 (-5 st) and tempo 0.6, low shelf +5 dB at 150 Hz, -2 dB at 3 kHz, lowpass 6.5 kHz, compressor, two echoes. Mix: bells C5-E5-G5-C6-E6 under line 1, wobbling 392 Hz tone + diminished pad (G3 Bb3 Db4) under line 2, sub impacts and a C-G-E-D chord with bells at the end; mastered to -14 LUFS, true peak -2 dBFS.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Syllable timing from the processed takes (build_audio.py): line speech windows, the energy dip between "com" and "ments" gives the second impact; letters of line 1 appear spread over its speech window, the finale (flash, sparkles) 0.3 s after "ments".

## 4. Visual design
Three lines at y=280 (k=15, white), 535 (k=22, yellow) and 830 (k=27, green) with slight horizontal stagger; Minecraft bitmap font with outline and shadow. Post: RGB split pulses on the three hits (up to 10 px), bloom (two blurs), vignette, film grain overlay, fade in/out.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts (3 takes + 1 reference take), voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 35_minecraft_comments-jingle --stills <times> --out /tmp/s
./make.sh 35_minecraft_comments-jingle
```

## 6. Problems & fixes
* Masking: the low impacts sat on the voice (+4.5 dB) -> lower pitch of the thuds, gain 0.3, placed 0.12 s ahead; remaining worst value -9.6 dB in the gap between the syllables.
* First render was 55 MB (grain at crf 17) -> crf 23 via format.json (10.8 MB).

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): worst -9.6 dB (between "com" and "ments"), everything else silent or below -10 dB.
* Loudness: `work/checks/final_video.txt`; 6.52 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.5, 1.0, 1.5, 2.2, 3.0, 3.4, 3.7, 4.2, 4.6, 5.2, 6.0 s and 1.2, 3.5, 5.3 s, and the contact sheet.
* Open: not listened to by a human.
