# WORKLOG - 12 Fishing for boots

## 1. Idea & hook
Hook: title "FISHING IN / MINECRAFT" and the stickman already mid cast. Single aha/gag: it is a relaxing activity - but every bite is the same junk item, the stickman gets more and more annoyed (cycles get shorter and shorter) and a camera pull-back reveals the cumulative result. Punchline: deadpan "Maybe I should just buy a fish." (a fish swims by the whole time).

## 2. Facts & numbers
* Leather boots are fishing "junk" loot in Minecraft (known game fact, not verified against the live game here).
* No numbers shown on screen. Timing numbers come from `timeline.json` (see section 3).

## 3. Script & timing
Voice clips from `voice_lines.json` (generated once). Cycle schedule (all derived in `build_audio.py` from the clip ends):
* cycle 1: cast 0.55, bite 2.93, reel 3.28, boots in hand 3.68, "Boots." 4.08 -> thrown 4.91
* cycle 2: cast 5.41, bite 6.06, reel 6.31, hand 6.61, "Boots again." 6.91 -> thrown 7.89
* cycle 3: cast 8.29, bite 8.74, reel 8.99, hand 9.24, "Seriously? Boots?!" 9.49 -> thrown 10.93
* cycle 4: cast 11.28, bite 11.58, reel 11.78, hand 11.98, "More boots." 12.18 -> thrown 13.24, recast 13.79
* "Two hours later." 14.14-15.35, camera pull-back 14.44 -> 16.90, head turn 16.60, "Maybe I should just buy a fish." 16.95-18.86, FOLLOW at 19.41.
Each cycle is shorter (pause 2.0 / 1.6 / 1.25 s) to make the escalation felt.

## 4. Visual design
World camera: zoom 1.35 on the stickman (cx 1010, cy 1040) -> pull-back to zoom 0.58 (cx 300, cy 860), smooth in/out over 2.46 s. The pile (700 boots, mound profile 1120 px wide x 700 px high, dark core polygon below so no sky shows through) stands far to the left of the visible start window (left edge of view at x=610, pile right edge ~500), so nothing behind him is visible before the reveal. Throws fly out of frame to the left. Rod and bobber are the original item/entity textures; the fishing line is drawn (3 px white quadratic curve from the rod tip). Stickman sits on the dock edge: hip on the planks, legs dangle into the water, translucent water layer drawn in front of feet/hook. Speech bubbles in screen space (anchor mapped through the camera). Captions only for narrator lines f0 and fol (y=1400); "TWO HOURS LATER..." as Minecraft-font card instead of a caption.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>    # voice clips (earlier)
./make.sh 12_minecraft_fishing-boots --stills 0.4,1.5,2.95,3.45,3.9,4.5,5.05,5.8,6.3,9.5,10.2,14.7,15.6,16.4,17.6,19.7 --out /tmp/s12
./make.sh 12_minecraft_fishing-boots            # final build
```

## 6. Problems & fixes
* Landing thuds of thrown boots hit speech (fl -9.0 dB) -> `build_audio.py` skips any landing thud that falls into a spoken line (+-0.15 s).
* First pile had gaps (sky visible between boots) and was small at the final zoom -> 700 boots, bigger mound and a dark core polygon.
* Water overlay tinted the sand bed grey -> overlay limited to the water column.
* "TWO HOURS LATER" card shrank while the camera already moved -> card now ends 1.55 s after the cue start.
* Pile edge was initially visible at the left of the first frames -> pile centre moved to x=-60.

## 7. Final checks
* Masking (loudest SFX vs voice inside each line): f0 -16.2, fb1/fb2/fb3 -99 (no overlap), fb4 -13.3, fl -13.4, fe -20.6, fol -23.3 dB -> all <= -9 dB.
* Loudness -14.5 LUFS, LRA 4.0 LU, true peak -1.8 dBFS; 21.03 s, 1080x1920, 30 fps.
* Stills reviewed: 0.4, 1.5, 2.95, 3.45, 3.9, 4.5, 5.05, 5.8, 6.3, 9.5, 10.2, 14.7, 15.2, 15.6, 15.9, 16.4, 16.5, 17.4, 17.6, 19.7, 19.8 s + contact sheet.
* Open: not listened to by a human; the exact moment the thrown boots leave the frame is only checked in stills.
