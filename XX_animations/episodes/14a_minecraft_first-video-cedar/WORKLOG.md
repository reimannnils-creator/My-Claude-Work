# WORKLOG - 14 My first video

## 1. Idea & hook
The classic "first video" joke: the stickman makes a big entrance through a door, greets the viewer - and has nothing to say. Hook: title "MY FIRST VIDEO" and the stickman already walking in at t=0. Punchline: the awkward "Uh... follow for more?" with a shrug.

## 2. Facts & numbers
None.

## 3. Script & timing
(One single view, he comes OUT of the hut; closing plea added. Voice variant `cedar` - twin folder has the other voice; earlier voices `honey` and `verse` were rejected.) and the `honey` voice - replaced on request.)
Voice clips: see `voice_lines.json` (durations) and `timeline.json` (speech and pauses).

## 4. Visual design
Outside: sky, grass, a 5-block oak wall with a 2-block door (170 px blocks). The door is a squashed panel hinged on its left (angle 0-82 deg); when he steps in he moves back in depth (scale 1 -> 0.6, 52 px up) and is clipped to the doorway. Inside: dark spruce wall, plank floor, torch with glow, crafting table; the doorway shows the bright outside. He grows out of the doorway (clipped), then walks in front. Speech bubbles, thought dots, FOLLOW button.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>
./make.sh 14_minecraft_first-video --stills 0.5,1.5,2.5,2.9,3.4,3.9,4.2,4.8,5.4,6.3,7.0,8.5,10.2,11.2 --out /tmp/s14
./make.sh 14_minecraft_first-video
```

## 6. Problems & fixes
* The closed door was drawn over the stickman standing in front of it (only the head showed) -> before he enters, door first, stickman after; during the entry the order is interior, clipped stickman, open door sliver.

## 7. Final checks
* Masking: see `work/logs/build_audio.log` (all lines far below -9 dB; effects sit in pauses).
* Loudness: see `work/checks/final_video.txt`; 16.41 s, 1080x1920, 30 fps.
* Stills reviewed at 0.5, 1.5, 2.3, 2.5, 2.6, 2.9, 3.2, 3.4, 3.9, 4.2, 4.8, 5.4, 6.3, 7.0, 8.5, 10.2, 11.2 s and the contact sheet.
* Stills (v2) reviewed at 0.1, 0.8, 1.5, 2.2, 2.7, 4.0, 8.5, 13.0, 17.2, 19.5, 21.5 s.
* Open: not listened to by a human (the `cedar` voice was chosen by its description, not by ear); thinking dots and wave only checked in stills.
