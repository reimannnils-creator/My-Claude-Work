# WORKLOG - Animation inside an animation (viewer idea)

## 1. Idea & hook
Found in the comments on 19.11.2026 (channel owner's account under "Never hit villagers"): "Animate an Animation wich animated an Animation wich animated an animtor wich animated a video." Retention data: short stories with a loop hold best (nether bed 1.63 views per viewer), the comment answer without jingle did far better than those with one. So: no jingle, the request builds up line by line on screen while the camera zooms into the monitors, 14 s, and the last frame equals the first one (the Short loops).

## 2. Facts & numbers
None to check (creative idea). The nesting factor is computed: S = min(620/900, 540/1070) = 0.505 per level.

## 3. Script & timing
Three lines; pauses in c1 (after "asked:", "animation,", "animation,") give the phrase starts, the fourth phrase ("which animated a video") is placed by letter count (24 of 43 letters of the last segment) because the comma after "animator" has no detectable pause. Each zoom lasts 0.8 s, zoom-out 2.0 s during the last line.

## 4. Visual design
Frame 900 x 1070 px at screen y 330-1400; every level draws its own background colour (hue 210 + 55 per level), a monitor whose screen shows the next level scaled by S (clipped), desk and the stickman typing. Camera = geometric zoom: scale S^-u about c(u) = MCY (1 - S^u) / (1 - S). The request lines (top zone), captions y 1470, question title y 150, subscribe y 1640 fade out in the last 0.5 s so the last frame equals the first.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub (sunny + honey)
./make.sh 72_minecraft_animation-inception --stills 0.0,1.5,... --out <scratch>
./make.sh 72_minecraft_animation-inception
```

## 6. Problems & fixes
* First render looked static: the zoom levels were combined with max() instead of a sum, so the camera sat at level 3 from t=0 (a self-similar picture looks the same at every level) -> sum of the eased steps, plus a colour per level and a tag above each monitor.
* The tag above the monitor was cut off at the frame top -> monitor moved down by 40 px.
* The question arrow covered the first tag -> question card moved to y 150.

## 7. Final checks
* Masking: `work/logs/build_audio.log`: loudest effect -17.6 dB under speech, no line flagged.
* Loudness: `work/checks/final_video.txt`; 14.20 s, 1080x1920, 30 fps, -14.3 LUFS integrated, LRA 2.0 LU, peak -1.9 dBFS.
* Stills reviewed: 0.0-13.9 s at every event, contact sheet.
* Open: not listened to by a human.
