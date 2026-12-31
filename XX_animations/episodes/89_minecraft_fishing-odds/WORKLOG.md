# WORKLOG - Fishing part 3: how rare are boots really?

## 1. Idea & hook
Episode 12 (fishing boots) is the channel's most watched video by far; part 2 (46) stayed low, the duplicate re-upload of 12 on 22.11. got 3 views. So part 3 must look clearly new: sunset instead of blue sky, a numbers panel (odds) as second layer, a counting payoff and the googol wall. Hook = title + question in frame 0, first catch at 3.8 s, a new number every ~3 s.

## 2. Facts & numbers
Java Edition fishing without Luck of the Sea: fish 85 %, treasure 5 %, junk 10 %. Junk weights: lily pad 17, leather boots 10, leather 10, bone 10, water bottle 10, string 5, fishing rod 2, bowl 10, stick 5, ink sac 1, tripwire hook 10, rotten flesh 10 = 100 (bamboo only in jungles). Boots = 10 % x 10/100 = 1 % = 1 in 100 (minecraft.wiki, Fishing). Independent catches: 2 in a row 1/10^4, 3 in a row 1/10^6, 50 in a row (1/100)^50 = 1/10^100 = 1 in a googol. Asserted with exact fractions in `build_audio.py`.

## 3. Script & timing
Lines and lengths in `script.md`; every event time comes from the detected pauses of the voice lines (`build_audio.py`, `timeline.json`), so picture and sound share one source. Effects that sit on a spoken line are quiet (masking check in `work/logs/build_audio.log`, all lines ≤ -9 dB).

## 4. Visual design
Same lake/dock world as 46 (vanilla textures: sand, oak planks/log, water, lily pad, leather boots + overlay, fishing rod, hook, sun), new sunset grade (sky #2a1c5e -> #b4447a -> #ff7a3d -> #ffc477, tinted sun, pink clouds, warm splashes), light vignette. Odds panel + googol wall in the Minecraft font (mcText). Camera: z 1.35 on the dock, pull-back to z 0.74 with the pile left and the hero right. Captions y 1400 (narrator), speech bubbles for the stickman.

## 5. Build steps
```
cd XX_animations
python3 pipeline/fetch_voice.py <batch.json>      # voices generated with Claude Hub
./make.sh 89_minecraft_fishing-odds --stills 0,3.6,... --out <scratch>   # preview frames
./make.sh 89_minecraft_fishing-odds                                     # full build
```
Checks: stills + `work/stills/contact_sheet.png` looked through (no overlaps of caption / panels / bubbles), loudness -14.4 LUFS, true peak -1.9 dBFS.
