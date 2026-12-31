# WORKLOG - 11 Sleeping in the Nether

## 1. Idea & hook
Hook (first frame): the title "SLEEPING IN / THE NETHER" in the Minecraft bitmap font, the Nether (lava lake, glowstone ceiling, embers) and the stickman already walking in with a bed. One aha: the tip sounds wise ("find a safe place to sleep") but the stickman picks the single place where it kills him. Punchline: boom, then the narrator names the rule ("Beds explode in the Nether") with a vanilla tooltip and the in-game death message.

## 2. Facts & numbers
* Bed explosion in the Nether/End (Java and Bedrock): known game rule, explosion power 5 plus fire. Not re-verified against a live game in this session (no Minecraft available); stated as common knowledge.
* Death message "[Intentional Game Design]" is the vanilla text for bed explosions.
* No numbers are shown on screen.

## 3. Script & timing
Voice clips come from `voice_lines.json` (generated once, `pipeline/fetch_voice.py`). Detected speech/pauses (`timeline.json`):
* n1 0.40-3.65 s, speech 0.46-3.35, pause 1.72-1.94 ("...survival tip:" | "find a safe place to sleep.")
* b1 5.10-7.75 s, speech 5.16-7.54, pause 5.78-6.21 ("Long day." | "Finally, bed. Good night!")
* n2 11.35-13.95 s, speech 11.44-13.79, pause 12.71-12.94 ("Beds explode in the Nether." | "Follow for more!")
Events: walk 0.2->3.55, place 4.1, step_on 5.4 (thud 5.8, inside the b1 pause), turn 5.72, fall 7.05->7.6 (lands as "night!" ends at 7.54), zzz 7.75, click 9.07, boom 9.25, tooltip 11.35, follow 12.94 (= n2 pause end, "Follow for more!").

## 4. Visual design
World drawn with a 1.2x camera (centre 560,1040) so the small stickman reads on a phone; HUD (title, bubbles, tooltip, chat, captions) stays unscaled. Ground line y=1100. Bed = oak-planks base (24 px) + red wool mattress (190 px) + white wool pillow (110 px), 300 px long, built from the original textures (no bed texture needed). Stickman falls as a rigid body around his feet (rotation 0->90 deg, power 2.2 curve = accelerating plank), damped bounce afterwards. Slow camera push-in (+10 %) from Zzz to the click, punch-out and screen shake on the bang. Explosion: `blast()` + shock ring + 0.3 s warm flash, stickman replaced by `ragdoll()` pieces, floor switches to the crater variant (lava at the bottom), flames on the rim. Captions only for narrator lines (y=1330), stickman lines as speech bubbles.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # (earlier) voice clips -> audio/voice, voice_lines.json
./make.sh 11_minecraft_nether-bed --stills 0.2,1.5,3.9,5.3,6.4,6.95,7.2,7.4,7.9,8.9,9.3,9.55,10.0,11.6 --out /tmp/s11   # iterations
./make.sh 11_minecraft_nether-bed                 # final build (37 s)
```

## 6. Problems & fixes
* b1 masked by the landing thud (-8.4 dB at 5.66 s) -> hop onto the mattress moved so the thud lands inside the pause (5.8 s); masking now -99 dB (no effect inside b1 speech).
* First draft: stickman and bed too small / scene empty -> 1.2x world camera, walk-in start moved to x=150.
* Zzz letters overlapped each other -> spawn spacing 0.6 s, bigger size, steeper drift.
* Speech bubbles are in screen space; anchor recomputed through the camera zoom.
* Unused textures (soul sand, magma) removed from `textures.list`.

## 7. Final checks
* masking report: n1 -11.2 dB, b1 -99 dB (no overlap), n2 -18.3 dB -> all <= -9 dB.
* Loudness -14.1 LUFS, LRA 4.8 LU, true peak -1.8 dBFS (`work/checks/final_video.txt`); 14.97 s, 1080x1920, 30 fps.
* Stills reviewed: 0.2, 1.5, 3.9, 5.3, 6.4, 6.95, 7.2, 7.4, 7.9, 8.9, 9.3, 9.55, 10.0, 11.6 s and the 12-frame contact sheet.
* Open: sound not listened to by a human (checked via numbers and stems only); the bed explosion rule is from memory.
