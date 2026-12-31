# Script - 91_minecraft_spear-shift-craft

Voices `sunny` (narrator) + `honey` (stickman), ElevenLabs eleven_multilingual_v2 via Claude Hub.

| id | voice | line | length |
|---|---|---|---|
| n1 | sunny 1.0 | You said I forgot the spear. It costs one diamond and two sticks. | 3.76 s |
| s1 | honey 1.0 | Just one spear. No shift-click this time! | 2.53 s |
| s2 | honey 1.0 | Okay... maybe one more. | 1.62 s |
| n2 | sunny 1.0 | He pressed shift. Again. | 1.75 s |
| s3 | honey 1.0 | Thirty-two spears?! Why do I keep doing this?! | 2.74 s |
| n3 | sunny 1.0 | Shift-click crafts until the sticks run out. Follow for part three! | 3.76 s |

Storyboard: Frame 0: SHIFT-CRAFT PART 2 + the comment card over the original crafting-table GUI (new teal background with a faint spear pattern). Recipe hint: ghost diamond (top right), two ghost sticks (centre, bottom left), ghost spear in the result slot. By hand: 1 diamond, 2 sticks -> spear -> inventory ("Just one spear. No shift-click this time!"). "Okay... maybe one more.": 63 diamonds into the top right slot, 62 sticks dragged over the two stick slots (31/31), SHIFT key, the spears pour into hotbar and inventory (SPEARS: n counter). "32 spears?!" (hands up). Ending: stick slots flash red (NO STICKS LEFT), 32 diamonds glow (32 DIAMONDS SAVED), FOLLOW FOR PART 3!
Facts: Java 1.21.11 (Mounts of Mayhem): spear recipe = 1 tip material + 2 sticks in a diagonal (pcgamer.com, pcgamesn.com spear guides). Start 64 diamonds + 64 sticks; by hand 1 spear -> 63 / 62 left; drag split 31 + 31 sticks; shift-click crafts min(63, 31, 31) = 31 -> 32 spears, 32 diamonds left. Asserted in build_audio.py and scene.js (re-simulated slot state).
