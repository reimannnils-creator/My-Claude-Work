# WORKLOG - Never sleep in the End

## Idea & hook
Sequel to the Nether-bed short (episode 11). He carries a bed onto an End island ("No monsters, no lava. Time to sleep!" - endermen stare in the back), the bed explodes, the blast throws him over the edge, cartoon hold over the void ("Why does nobody tell me these things?!"), he falls. Ending: LIKE = PART 3 and SUBSCRIBE! buttons with the reason ("Like for part three, and subscribe so you don't miss it").

## Facts
Beds explode when used in the Nether and in the End (Java and Bedrock); End islands float over the void. Textures: end stone, obsidian, wool, planks; own pixel-art endermen.

## Timing / checks
Event times from the voice pauses (`build_audio.py` -> `timeline.json`); masking check in `work/logs/build_audio.log` (all lines <= -9 dB); stills + contact sheet checked; loudness -14 LUFS target.

## Build
`python3 pipeline/fetch_voice.py <batch.json>` then `./make.sh 98_minecraft_end-bed`.
