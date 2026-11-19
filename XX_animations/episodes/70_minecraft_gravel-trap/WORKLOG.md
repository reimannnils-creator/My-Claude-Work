# WORKLOG - Never dig straight up under gravel

## 1. Idea & hook
Retention data of 19.11.2026: "Never dig straight up" (6.2k views) and "Never dig straight down" are among the best Minecraft shorts, stories of 15-22 s hold viewers best. Same brand, new block: gravel. Hook = the rule in the first sentence, the title card and the Stick under the gravel layer in frame 0; punchline = he is buried, a hand waves out; the tip (stairs) is shown, not only told; the question (yes/no) is easy to answer.

## 2. Facts & numbers
Minecraft Wiki: gravel is a falling block, "When gravel falls on a player or mob, it can result in suffocation inside gravel". No damage values are shown (hearts drain as a cartoon: one heart per 0.27 s, not a game number). Staircase = common advice, not a claim about a game rule.

## 3. Script & timing
Six lines, pauses from `work/logs/build_audio.log`; the last stone breaks right after "What could go wrong?", hearts drain during "Inside it, you suffocate.", the scene changes in the gap before "Dig stairs instead.", the second fall right after it.

## 4. Visual design
Side cross-section (block 100 px): dirt row, gravel layer (3 rows in scene 1, 2 rows in scene 2), bluish stone so the grey gravel stands out; shaft 3 blocks high; falling blocks use constant gravity (3200 px/s^2) and land one after another; the pile hides him, only an arm (white, black outline) waves; hearts from the original GUI textures at the top; captions y 1470, question card y 520, subscribe y 1640.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub (sunny + honey)
bash pipeline/download_textures.sh                 # block/gravel.png added to the list
./make.sh 70_minecraft_gravel-trap --stills 0.3,1.5,... --out <scratch>
./make.sh 70_minecraft_gravel-trap
```

## 6. Problems & fixes
* The fail horn (2.1 s) would have run into the next line -> only its first 1.25 s with a fade.
* Heart ticks and thuds stay far below the voice (masking limit -9 dB).

## 7. Final checks
* Masking: `work/logs/build_audio.log`: loudest effect -21.7 dB under speech, no line flagged.
* Loudness: `work/checks/final_video.txt`; 16.60 s, 1080x1920, 30 fps, -14.8 LUFS integrated, LRA 2.8 LU, peak -1.9 dBFS.
* Stills reviewed: 0.3-15.0 s at every event, contact sheet.
* Open: not listened to by a human.
