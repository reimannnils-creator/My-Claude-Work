# WORKLOG - Animating your strange com-ments. (Jingle)

## 1. Idea & hook
One phrase in three steps: the pitch (+5, +3.5, +2 semitones) and the position on screen go up/normal/down together, but only slightly.

## 2. Facts & numbers
All three takes were generated with the identical delivery instruction, then run through the identical ffmpeg chain (highpass 120 Hz, rubberband tempo 1.12 with formant preserved, EQ +2.5 dB at 3 kHz, compressor, short echo); only the pitch differs (2^(5/12), 2^(3.5/12), 2^(2/12)). Notes were moved up as well (bells E5 G5 B5 E6 G6, wobble tone at 523 Hz, chord C4 G4 E5 D6). Mastered to -14 LUFS, true peak -2 dBFS.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Syllable timing from the processed takes (build_audio.py): gaps 0.07 s and 0.09 s between the words, the energy dip between "com" and "ments" gives the second impact; finale 0.22 s after "ments".

## 4. Visual design
Three lines at y=290 (k=17, white), 540 (k=22, yellow), 805 (k=26, green) with a slight horizontal stagger; Minecraft bitmap font with outline and shadow. Post: RGB split pulses on the three hits, bloom, vignette, grain, fade in/out.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub gpt_4o_mini_tts, voice cedar -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 35_minecraft_comments-jingle --stills <times> --out /tmp/s
./make.sh 35_minecraft_comments-jingle
```

## 6. Problems & fixes
* v1 (6.5 s) had three differently styled takes (high/normal/deep-slowed) that sounded like three voices -> v2 uses identical delivery and chain.
* Masking: low impacts raised in pitch and placed 0.12 s ahead of the syllables.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): worst -11.1 dB (impact between "com" and "ments"), the rest below.
* Loudness: `work/checks/final_video.txt`; 4.29 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.8, 1.3, 1.8, 2.2, 2.5, 2.8, 3.4 s and the contact sheet, and the contact sheet.
* Open: not listened to by a human.
