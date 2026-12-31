#!/usr/bin/env bash
# Downloads the licence-checked music used by the stage videos into assets/music/ (outside git).
#   CC0  : Juhani Junkala "5 Chiptunes (Action)" (OpenGameArt)  -> no credit needed
#   CC BY: Scott Buckley tracks (scottbuckley.com.au)           -> credit in the YouTube description, see MUSIC_CREDITS below
set -euo pipefail
OUT="$(cd "$(dirname "$0")/.." && pwd)/assets/music"
mkdir -p "$OUT"
get() { [[ -s "$OUT/$2" ]] || curl -sS -L -m 300 -o "$OUT/$2" "$1"; echo "ok $2 ($(du -h "$OUT/$2" | cut -f1))"; }
get "https://www.scottbuckley.com.au/wp-content/audio/sb_ambush.mp3" ambush.mp3
get "https://www.scottbuckley.com.au/wp-content/audio/sb_hunted.mp3" hunted.mp3
get "https://www.scottbuckley.com.au/wp-content/audio/sb_legionnaire.mp3" legionnaire.mp3
# Kevin MacLeod (incompetech.com, CC BY 4.0) - energetic electronic tracks for the 3D stage videos (episodes 77-80)
KM="https://incompetech.com/music/royalty-free/mp3-royaltyfree"
get "$KM/Furious%20Freak.mp3" km_furious_freak.mp3
get "$KM/Shiny%20Tech.mp3" km_shiny_tech.mp3
get "$KM/Voxel%20Revolution.mp3" km_voxel_revolution.mp3
get "$KM/Rhinoceros.mp3" km_rhinoceros.mp3
if [[ ! -s "$OUT/junkala_level2.wav" ]]; then
  curl -sS -L -m 300 -o "$OUT/chip.zip" "https://opengameart.org/sites/default/files/5%20Action%20Chiptunes%20By%20Juhani%20Junkala.zip"
  python3 -c "import zipfile,sys; z=zipfile.ZipFile('$OUT/chip.zip'); [open('$OUT/junkala_'+n.split('] ')[1].lower().replace(' ','_'),'wb').write(z.read(n)) for n in z.namelist() if n.endswith('.wav')]"
  rm -f "$OUT/chip.zip"
fi
# Real phonk, CC0 (Alec Penn Radio, "AI co-created", public domain dedication) - episodes 81-84
AP="https://archive.org/download/alecpennradio-phonk"
get "$AP/Midnight%20Club.mp3" ap_midnight_club.mp3
get "$AP/Burnin%27%20Rubber.mp3" ap_burnin_rubber.mp3
# Instrumental phonk loops (35 s), CC BY 4.0, credit: BudgetPixel AI (https://budgetpixel.com/background-music/<slug>) - CC BY 4.0
BP="https://cdn.budgetpixel.com/audio-library/music"
get "$BP/drift-phonk-aggressive-hard-hitting-1t0ja5c.mp3" bp_aggressive_drift_phonk_ride.mp3     # slug aggressive-drift-phonk-ride-727a1e10
get "$BP/night-phonk-eerie-slow-808-g08ga8.mp3" bp_eerie_night_phonk_bells.mp3                  # slug eerie-night-phonk-bells-f5ef1acb
ls "$OUT"
# MUSIC_CREDITS (paste into the YouTube description when the track is used):
#   Ambush by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au
#   Hunted by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au
#   Legionnaire by Scott Buckley - released under CC-BY 4.0. www.scottbuckley.com.au
#   "Furious Freak" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License https://creativecommons.org/licenses/by/4.0/
#   "Shiny Tech" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License https://creativecommons.org/licenses/by/4.0/
#   Junkala tracks are CC0: no credit needed (credit is welcome: Juhani Junkala).

# Vanilla music "Aria Math" (C418, Minecraft) for episode 85:
#   curl -o assets/music/aria_math.ogg https://assets.mcasset.cloud/1.21.11/assets/minecraft/sounds/music/game/creative/aria_math.ogg
