# WORKLOG - 14 My first video

## 1. Idea & hook
The classic "first video" joke: the stickman makes a big entrance through a door, greets the viewer - and has nothing to say. Hook: title "MY FIRST VIDEO" and the stickman already walking in at t=0. Punchline: the awkward "Uh... follow for more?" with a shrug.

## 2. Facts & numbers
None.

## 3. Script & timing
(Version 2: one single view, he comes OUT of the hut; new acted voice `verse`; closing plea added. Version 1 had two views (walk in, cut, inside room) and the `honey` voice - replaced on request.)
Voice clips (`voice_lines.json`): a1 1.57 s, a2 1.80 s (pause 0.28-0.66 s), a3 1.62 s (pause 0.27-0.68 s). Timeline: walk 0.3-2.5, door opens 2.58, enter 3.05, cut 4.05, emerge 4.05-5.95, a1 5.95, a2 7.83, a3 10.05, end 12.93. Events in `timeline.json`.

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
* Masking: a1-a4 -99 dB (no effect inside any spoken line) -> all <= -9 dB.
* Loudness -13.8 LUFS, LRA 4.8 LU, true peak -2.0 dBFS; 23.57 s, 1080x1920, 30 fps.
* Stills reviewed at 0.5, 1.5, 2.3, 2.5, 2.6, 2.9, 3.2, 3.4, 3.9, 4.2, 4.8, 5.4, 6.3, 7.0, 8.5, 10.2, 11.2 s and the contact sheet.
* Stills (v2) reviewed at 0.1, 0.8, 1.5, 2.2, 2.7, 4.0, 8.5, 13.0, 17.2, 19.5, 21.5 s.
* Open: not listened to by a human (the new `verse` voice was chosen by its description, not by ear); thinking dots and wave only checked in stills.
