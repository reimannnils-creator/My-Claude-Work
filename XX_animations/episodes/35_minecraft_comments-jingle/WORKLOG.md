# WORKLOG - Animating your strange com-ments. (Jingle)

## 1. Idea & hook
One phrase in three small steps: pitch (+3, +1.5, 0 semitones) and screen position go up / normal / down together.

## 2. Facts & numbers
Three ElevenLabs takes (spark) with identical settings, then an identical light chain (highpass 100 Hz, EQ +2 dB at 3 kHz, compressor, short echo); only tiny pitch steps with formant preserved (rubberband), no time-stretching, so the natural voice is kept. Notes: bells E5 G5 B5 E6 G6, wobble tone 523 Hz, chord C4 G4 E5 D6. Mastered to -14 LUFS, true peak -2 dBFS.

## 3. Script & timing
Lines: see `voice_lines.json` / `script.md`. Detected pauses and the event timings are in `timeline.json` and `work/logs/build_audio.log`.
Syllable timing from the processed takes (build_audio.py); the energy dip between "com" and "ments" gives the second impact; finale 0.22 s after "ments".

## 4. Visual design
Three lines at y=290 (k=17, white), 540 (k=22, yellow), 805 (k=26, green) with a slight horizontal stagger. Post: RGB split pulses on the three hits, bloom, vignette, grain, fade in/out.

## 5. Build steps
```
cd XX_animations
(voices generated with Claude Hub eleven_multilingual_v2, speed 1.1, voice spark (ElevenLabs) -> python3 pipeline/fetch_voice.py <batch.json>)
./make.sh 35_minecraft_comments-jingle --stills <times> --out /tmp/s
./make.sh 35_minecraft_comments-jingle
```

## 6. Problems & fixes
* v1/v2 used the OpenAI voice cedar plus strong pitch/time processing -> sounded computer-like. v3: ElevenLabs, almost no processing of the voice.
* Masking: the second impact now sits in the dip between the syllables, gain 0.25.

## 7. Final checks
* Masking: `work/logs/build_audio.log` (limit -9 dB under speech): worst -13.2 dB.
* Loudness: `work/checks/final_video.txt`; 4.28 s, 1080x1920, 30 fps, about -14.4 LUFS, peak -1.8 dBFS.
* Stills reviewed: 0.8, 1.3, 1.8, 2.2, 2.5, 2.8, 3.4 s, and the contact sheet.
* Open: not listened to by a human.
