# Script - 15 Shift-click crafting

| id | voice | speed | line | length |
|---|---|---|---|---|
| s1 | sunny | 1.05 | Crafting diamond tools in Minecraft. | 2.325 s |
| s2 | sunny | 1.05 | Sword. Axe. Shovel. Hoe. | 1.698 s |
| s3 | sunny | 1.05 | And now the pickaxe. Shift-click! | 2.038 s |
| s4 | honey | 1.0 | Wait... where did all my diamonds go?! | 2.09 s |
| s5 | sunny | 1.05 | Shift-click crafts everything you can. Follow for more! | 3.37 s |

## Storyboard (times from `timeline.json`)
* 0.0 hook: the real crafting GUI with 64 diamonds and 64 sticks in the hotbar, title "DIAMOND TOOLS", the stickman (the player) below.
* s2 (about 2.6 - 4.3 s): four quick crafts, one per word: sword (2 diamonds + stick), axe (3 + 2), shovel (1 + 2), hoe (2 + 2); each result flies into the inventory.
* s3 (4.5 - 6.5 s): picks up the diamond stack (56), left-drag over the top row (18/18/18, 2 stay on the cursor and go back), picks up the sticks (57), drags over the middle and bottom centre (28/28, 1 goes back); the pickaxe appears in the result slot; SHIFT key appears; shift-click at "Shift-click!".
* flood (6.5 - 9.4 s): 18 crafts, each one removes 1 diamond per top slot and 1 stick per stick slot and puts a pickaxe into the hotbar (right to left), then the inventory (bottom right first); counter "PICKAXES: n"; then "54 DIAMONDS = 18 PICKAXES".
* s4: stickman: "Wait... where did all my diamonds go?!" (bubble, shocked).
* s5: "Shift-click crafts everything you can. Follow for more!" + FOLLOW button.

## Upload text
**Title:** Minecraft: never shift-click the pickaxe recipe
**Description:** Shift-click crafting uses up every ingredient in the grid. 54 diamonds became 18 diamond pickaxes. Follow for more!
**Tags:** minecraft, crafting, shift click, diamond pickaxe, minecraft tips, funny, shorts

## Fact notes
* Shift-clicking the result slot crafts repeatedly until the ingredients in the grid run out or the inventory is full; the results go to the hotbar from the right, then the inventory (bottom right first). Pickaxes do not stack, so every pickaxe takes one slot.
* Left-click drag over slots splits the held stack evenly; the remainder stays on the cursor (56 diamonds / 3 slots = 18 each, 2 left; 57 sticks / 2 slots = 28 each, 1 left). The counts in the video are simulated with exactly these rules.
* Recipes: sword = 2 diamonds + 1 stick, axe = 3 + 2, shovel = 1 + 2, hoe = 2 + 2, pickaxe = 3 diamonds + 2 sticks. The four tools use 8 diamonds and 7 sticks (64 -> 56 diamonds, 64 -> 57 sticks).
* Not verified in a live game here (no Minecraft available): the exact result-slot order of shift-click crafting is from memory of the vanilla behaviour.
