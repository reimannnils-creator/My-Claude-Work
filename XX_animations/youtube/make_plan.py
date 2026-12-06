"""Writes youtube/plan.csv (title, description, tags, category per episode). Edit the table below, run:  python make_plan.py"""
import csv
import pathlib
import re

HERE = pathlib.Path(__file__).resolve().parent
MC = "20"      # Gaming
EDU = "27"     # Education
TAGS_MC = "minecraft,minecraft animation,stickman,shorts"
TAGS_MA = "math,mathematics,math animation,shorts"
CT = " Animating your strange comments."
ROWS = [
 # episode folder, title, one-line description, extra tags, category
 ("07_math_golden-angle", "Math! The golden angle: 137.5 degrees", "Why a sunflower turns 137.5 degrees for every new seed.", "golden angle,sunflower", EDU),
 ("08_math_gauss-5050", "Math! Gauss adds 1 to 100 in seconds", "The story of Gauss and 5050, with the picture that proves it.", "gauss,sum", EDU),
 ("09_math_exponential-paper-folds", "Math! Fold a paper 42 times", "Exponential growth: 30 folds reach space, 42 folds reach the Moon.", "exponential growth,paper folding", EDU),
 ("10_math_hilberts-hotel", "Math! The hotel that is full - and still has room", "Hilbert's hotel: infinity does not behave like a number.", "hilbert hotel,infinity", EDU),
 ("11_minecraft_nether-bed", "Never sleep in the Nether (Minecraft)", "Beds explode in the Nether.", "nether,bed,explosion", MC),
 ("12_minecraft_fishing-boots", "Minecraft fishing: only leather boots", "When the lake only gives you boots.", "fishing,leather boots", MC),
 ("13_minecraft_pickaxe-tiers", "Minecraft pickaxe tiers: wood to netherite", "Every pickaxe tier mines its ore - the gold one is only wood tier.", "pickaxe,netherite", MC),
 ("15_minecraft_shift-craft", "Minecraft shift-click crafting", "One shift-click and 18 hoes appear.", "crafting,shift click", MC),
 ("20_minecraft_ghast-tears", "I tried to comfort a crying ghast (Minecraft)", "Return to sender, with a ghast tear as reward.", "ghast,ghast tear,nether", MC),
 ("21_math_fibonacci-golden-ratio", "Math! Fibonacci and the golden ratio", "Squares, a spiral, and the number 1.618.", "fibonacci,golden ratio", EDU),
 ("23_math_zero-point-nine-repeating", "Math! 0.999... = 1 (three proofs)", "Three short proofs that 0.999... is exactly 1.", "0.999,infinity,proof", EDU),
 ("25_minecraft_happy-ghast-fortress", "Happy Ghast vs Nether fortress (Minecraft)", "Riding the happy ghast to a Nether fortress.", "happy ghast,nether fortress", MC),
 ("26_math_pascal-fibonacci", "Math! Pascal's triangle hides Fibonacci", "Add the shallow diagonals and the Fibonacci numbers appear.", "pascal triangle,fibonacci", EDU),
 ("27_math_halving-series", "Math! 1 + 1/2 + 1/4 + ... = 2", "Infinitely many terms, a finite sum.", "series,infinity,limit", EDU),
 ("28_math_ulam-spiral", "Math! The Ulam spiral: primes on diagonals", "Write the numbers in a spiral and mark the primes.", "prime numbers,ulam spiral", EDU),
 ("32_math_no-biggest-prime", "The shortest proof that there is no biggest prime", "Multiply the primes and add one: 2x3x5x7x11x13+1 = 30031 = 59 x 509.", "prime numbers,euclid,proof", EDU),
 ("36_minecraft_comment-food-saturation", "Minecraft food: hunger and saturation" + "" , "Answer to a viewer comment:" + " how much hunger and saturation do steak, golden apple, bread, apple and melon give?", "food,saturation,hunger", MC),
 ("37_minecraft_comment-elytra", "Minecraft elytra: jump from the height limit", "Answer to a viewer comment: can you animate the elytra fall? Sure.", "elytra,fall", MC),
 ("38_minecraft_comment-stack-limit", "What is the limit of stacking blocks in Minecraft?", "Answer to a viewer comment: build limit Y 319, world height 384 blocks.", "build limit,pillar", MC),
 ("39_minecraft_comment-hockey", "Minecraft hockey with a creeper goalie", "Answer to a viewer comment: here is hockey.", "hockey,creeper", MC),
 ("40_minecraft_cant-sleep", "Why can't I sleep in Minecraft?!", "You may not rest now, there are monsters nearby. How often did this happen to you? Tell us in the comments!", "sleep,zombie,bed", MC),
 ("41_minecraft_powder-snow", "Never walk on powder snow without leather boots", "You sink, you freeze, you cannot climb out - leather boots are the fix. Did you ever get stuck in powder snow? Tell us in the comments!", "powder snow,leather boots,tips", MC),
 ("42_minecraft_diamond-level", "Where to find diamonds in Minecraft (Y -59)", "Best diamond level, lava below Y -54, and strip mining. Which Y level do YOU mine at? Tell us in the comments!", "diamonds,y level,tips", MC),
 ("43_math_collatz-27", "Math! Collatz: 27 takes 111 steps", "Halve if even, triple and add one if odd - nobody can prove it always ends at 1. Which start number is your favourite? Tell us in the comments!", "collatz,3n+1,unsolved", EDU),
 ("44_math_rope-around-earth", "Math! A rope around the Earth, one metre longer", "How high does it float? 15.9 cm - for every circle.", "pi,circles", EDU),
 ("46_minecraft_fishing-part-2", "Fishing part 2: I caught Mending #minecraftanimation", "Boots, boots... and then an enchanted book. Out of habit.", "fishing,mending,enchanted book,boots", MC),
 ("48_minecraft_comment-villager", "Never hit villagers #minecraftanimation", "A viewer asked: what happens if you hit a villager? The iron golem saw it.", "villager,iron golem,never", MC),
 ("49_math_tetration", "Math! You were right: 9 tetrated to 9", "Answering your comments: tetration, power towers and why 9^^9 beats 9^9^9.", "tetration,big numbers,power tower,hyperoperation", EDU),
 ("47_minecraft_sword-tiers", "Minecraft sword tiers: hits to kill a zombie #minecraftanimation", "Wood to netherite: how many hits each sword needs.", "sword,netherite,zombie,tiers", MC),
    ("53_minecraft_comment-crossbow", "Make him kill a zombie with a gun? #minecraftanimation", "A viewer asked for a gun. Minecraft has none - so here is a crossbow.", "crossbow,zombie,comment,weapons", MC),
    ("54_minecraft_obsidian-time", "How long does it take to mine obsidian? #minecraftanimation", "Diamond, netherite and Efficiency V compared.", "obsidian,pickaxe,efficiency,nether portal", MC),
 ("50_math_zero-factorial", "Math! Why is 0! = 1?", "Zero factorial is one - three ways to see it.", "factorial,zero,combinatorics", EDU),
    ("51_math_one-equals-two", "Math! 1 = 2? Find the mistake", "Every step looks fine. One of them is not.", "algebra,proof,division by zero,puzzle", EDU),
    ("52_math_ones-squared", "Math! 111111111 x 111111111 = 12345678987654321", "Why the digits climb up and back down.", "multiplication,pattern,repunit", EDU),
    ("55_math_one-over-89", "Math! 1/89 hides the Fibonacci numbers", "Shift the Fibonacci numbers and add them up: 0.0112359...", "fibonacci,1/89,decimal,pattern", EDU),
    ("56_math_pizza-cuts", "Math! Four cuts, eleven pizza pieces", "The lazy caterer sequence: n(n+1)/2 + 1.", "pizza,combinatorics,sequence,geometry", EDU),
    ("57_minecraft_pickaxe-durability", "How many blocks can each pickaxe mine? #minecraftanimation", "Gold 32, wood 59, stone 131, iron 250, diamond 1561, netherite 2031.", "pickaxe,durability,netherite,tiers", MC),
    ("58_minecraft_furnace-fuel", "How many items does each fuel smelt in Minecraft? #minecraftanimation", "Planks, coal, blaze rod, dried kelp block and lava bucket compared.", "furnace,fuel,lava bucket,coal", MC),
    ("59_math_odd-numbers-squares", "Math! Odd numbers add up to squares", "1 + 3 + 5 + 7 = 16 = 4 squared - and why.", "odd numbers,square numbers,proof without words", EDU),
    ("60_math_142857", "Math! 142857: the number that rotates", "Multiply 142857 by 2 to 6 and the digits rotate. By 7 you get 999999.", "142857,cyclic number,1/7,pattern", EDU),
    ("61_math_pizza-size", "18-inch pizza or two 12-inch pizzas? Which is MORE? (Math)", "One big 18-inch pizza or two 12-inch pizzas - which one is more pizza? Comment A or B before you watch the answer!", "pizza,area,math puzzle,geometry,funny", EDU),
    ("62_math_watermelon-water", "100 kg of watermelons dry out by 1% - how heavy now? (Math puzzle)", "99% water becomes 98% water. How much do they weigh now? Write your guess in the comments!", "watermelon,percent,math puzzle,brain teaser,funny", EDU),
    ("63_math_socks-dark", "How many socks do you grab in the dark? (Math puzzle)", "Red and blue socks in the dark: how many to be sure of a matching pair? Comment how many socks YOU have lost!", "socks,pigeonhole principle,math puzzle,funny", EDU),
    ("64_math_manhole-round", "Why are manhole covers round? (Math)", "A square cover falls into its own hole - a circle never does. What else should be round? Comment your idea!", "manhole cover,geometry,math,funny,circle", EDU),
    ("65_minecraft_creeper-hug", "Why do creepers explode? Nobody hugs them #minecraftanimation", "Would you hug a creeper? Comment yes or no! (A charged creeper explodes twice as strong.)", "creeper,minecraft animation,stickman,funny,thunderstorm", MC),
    ("69_minecraft_ancient-debris", "Where to find Netherite in Minecraft (Y 16)", "Ancient debris is most common at Y 16 in the Nether - and a full netherite set needs 40 of them. So he tried beds. How many ancient debris have you found? Comment your number!", "netherite,ancient debris,y level,tips,funny", MC),
    ("70_minecraft_gravel-trap", "Never dig straight up under gravel! #minecraftanimation", "Gravel falls when the block under it is gone, and inside it you suffocate. Dig stairs instead! Have you ever been buried in gravel? Comment yes or no!", "gravel,suffocation,never dig,mining,tips,funny", MC),
    ("71_math_1001-trick", "Pick any 3-digit number. This math trick always works!", "Write any 3-digit number twice (472 -> 472472), then divide by 7, by 11 and by 13: you get your number back, because 7 x 11 x 13 = 1001. Which number did you pick? Comment it!", "math trick,1001,number trick,divisibility,math puzzle,funny", EDU),
    ("72_minecraft_animation-inception", "Animation inside an animation inside an animation (your idea!) #minecraftanimation", "A viewer asked: animate an animation, which animated an animation, which animated an animator, which animated a video. Here it is - and the last level is this very video. Send me your weirdest idea in the comments!", "animation inside animation,infinite zoom,droste effect,viewer idea,funny", MC),
    ("89_minecraft_fishing-odds", "Fishing part 3: how rare are boots really? #minecraftanimation", "Leather boots are a 1 in 100 catch (junk is 10% of all catches, boots are 10 of 100 junk weight). Two in a row: 1 in 10,000. Fifty in a row: 1 in a googol - a 1 with 100 zeros. Lucky or unlucky? Comment!", "fishing,leather boots,probability,googol,minecraft fishing,funny", MC),
    ("90_math_hilbert-buses", "Hilbert's Hotel Part 2: infinitely many buses (you asked!)", "A viewer asked: what if infinitely many buses arrive, each with infinitely many guests? Hotel guests move to room 2^n, bus k uses the powers of its own prime (3^n, 5^n, 7^n, ...). Powers of different primes never collide - and rooms like 6, 10 and 12 even stay empty. What should the hotel survive next? Comment!", "hilbert hotel,infinity,prime numbers,infinite buses,math paradox,viewer question", EDU),
    ("91_minecraft_spear-shift-craft", "Shift-craft part 2: the spear (you asked!) #minecraftanimation", "You said I missed the spear. A diamond spear (1.21.11) costs 1 diamond + 2 sticks - and shift-click crafts until something runs out: 64 sticks = 32 spears. How many spears do YOU need? Comment!", "spear,diamond spear,shift click,crafting,1.21.11,mounts of mayhem,funny", MC),
    ("92_math_six-divided-two", "6 ÷ 2(1+2) = ? Solve it in 3 seconds!", "Left to right (division and multiplication have the same rank): 6 ÷ 2 × 3 = 9. Some calculators treat 2(3) as one block and say 1. Team 9 or team 1? Comment your answer!", "math puzzle,order of operations,pemdas,viral math problem,6÷2(1+2),brain teaser", EDU),
    ("93_minecraft_dig-down-realistic", "Never dig straight down part 2 (realistic edition) #minecraftanimation", "You asked: who finds diamonds right under the dirt? So here is the realistic version: dirt, stone, 20 minutes of stone, deepslate (2x slower), diamonds at Y -57 ... and lava right under them. Have you ever lost diamonds in lava? Comment!", "never dig straight down,diamonds,lava,deepslate,y level,mining,funny", MC),
    ("94_math_pentation", "You asked: 9 pentated to 9 (Math)", "Tetration is a power tower (9↑↑9 = a tower of nine 9s). Pentation stacks towers: 9↑↑↑3 is a tower of 9s whose height is 9↑↑9, and 9↑↑↑9 nests this with nine 9s. With four arrows, Graham's number only begins. Which giant number next? Comment!", "pentation,tetration,big numbers,graham's number,hyperoperation,up arrow notation", EDU),
    ("95_minecraft_gta", "Minecraft, but it's GTA #minecraftanimation", "You asked for GTA in Minecraft. He punched a villager for bread - one star, two stars, the iron police... He escaped, but villagers never forget: now his bread costs 64 emeralds. What should be part 2? Comment!", "minecraft but,parody,iron golem,villager,wanted level,funny,stickman", MC),
    ("96_math_omega-zeros", "0.000...1 with infinitely many zeros: is it a number? (Math)", "You asked about 0.000...1 with omega zeros. Every decimal digit sits at place 1, 2, 3, ... - there is no place omega. And 0.1, 0.01, 0.001 shrink to exactly 0. Infinitely small numbers only exist in systems like the hyperreals. Team 0 or team tiny? Comment!", "infinity,omega,infinitesimal,hyperreal,decimal,math paradox", EDU),
    ("97_math_gauss-quiz", "Add all numbers from 1 to 100 in 5 seconds! (Math trick)", "1 + 2 + ... + 100 in your head: pair 1+100, 2+99, ... - every pair is 101, and 50 pairs make 5050. Did you get it in 5 seconds? Comment your answer, and subscribe for a new puzzle every day!", "math trick,gauss,mental math,brain teaser,math puzzle,5050", EDU),
    ("98_minecraft_end-bed", "Never sleep in the End (Minecraft) #minecraftanimation", "No monsters, no lava... but beds explode in the End too - and the void is right below. Like for part 3, and subscribe so you don't miss it!", "end,bed,explosion,void,never,funny", MC),
    ("99_minecraft_wood-pickaxe-diamonds", "POV: you mine diamonds with a wooden pickaxe #minecraftanimation", "Diamond ore only drops diamonds with an iron pickaxe or better - wood, stone and gold get nothing. Has this ever happened to you? Comment, and subscribe for part 2!", "diamonds,wooden pickaxe,iron pickaxe,mining,fail,funny,stickman", MC),
    ("100_math_mind-reading-3", "I can read your mind: you got 3! (Math trick)", "Think of any number, double it, add 6, divide by 2, subtract your number: it is always 3, because your number cancels out. Which number did you pick? Comment it, and subscribe for more tricks!", "math trick,mind reading,think of a number,mental math,algebra,magic trick", EDU),
    ("103_minecraft_iron-pickaxe-obsidian", "POV: you mine obsidian with an iron pickaxe #minecraftanimation", "Obsidian only drops with a diamond (or netherite) pickaxe - iron takes forever and gives you nothing. Should he build a Nether portal next? Comment, and subscribe for part 3!", "obsidian,iron pickaxe,diamond pickaxe,mining,fail,funny,stickman", MC),
    ("104_minecraft_gold-pickaxe", "POV: you think the gold pickaxe is the best #minecraftanimation", "The golden pickaxe really is the fastest pickaxe - but it mines like wood (iron ore drops nothing) and breaks after 32 blocks. Which pickaxe is your favorite? Comment below!", "gold pickaxe,golden pickaxe,iron ore,durability,mining,fail,funny,stickman", MC),
    ("105_minecraft_milestone-400", "We hit 400 subscribers! Thank you ❤️ #minecraftanimation", "One week ago we were at 337 - now 400+. Thank you so much! Next goal: 500, and then he finally gets a netherite pickaxe. Subscribe and help him get there!", "milestone,400 subscribers,thank you,stickman,netherite pickaxe,minecraft animation", MC),
    ("106_minecraft_glass", "POV: you mine glass #minecraftanimation", "The only way to get glass back is Silk Touch - he mined glass and got nothing! What should he mine next? Comment below!", "glass,silk touch,mining,never,fail,funny,stickman", MC),
    ("107_minecraft_ice", "POV: you mine ice #minecraftanimation", "Ice only stays ice with Silk Touch - otherwise it melts into water. Hit like if this happened to you! Which block should he try next? Comment below!", "ice,silk touch,water,mining,fail,funny,stickman", MC),
    ("108_math_1089-trick", "The 1089 trick: every number ends at 1089! (Math)", "Pick a 3-digit number (first and last digit differ by 2+), reverse it, subtract the smaller from the bigger, reverse the result and add: you always get 1089! Which number did you pick? Comment it, and subscribe for more tricks!", "1089 trick,math trick,mental math,magic number,math puzzle,brain teaser", EDU),
    ("109_math_8-div-2", "8 ÷ 2(2+2) = ? Solve it in 5 seconds! (Math)", "Left to right (division and multiplication have the same rank): 8 ÷ 2 × 4 = 16. Some calculators glue 2(2+2) together and say 1. Team 16 or team 1? Comment below, and like if you were right!", "order of operations,math puzzle,viral math problem,8\u00f72(2+2),pemdas,brain teaser", EDU),
    ("110_minecraft_tier-pickaxes", "Ranking EVERY pickaxe: S to F tier list (Minecraft)", "Netherite 2031 blocks, diamond 1561, iron 250, stone 131, wood 59 - and gold is the fastest but breaks after 32 blocks. Do you agree with the tier list? Like if yes, comment your own, and subscribe for the next ranking!", "tier list,pickaxe,minecraft tier list,netherite pickaxe,durability,ranking,minecraft facts", MC),
    ("111_math_which-bigger", "Which is bigger? 3 quick math duels (can you get 3/3?)", "3^4 or 4^3? 2^100 or 100^10? e^pi or pi^e? Three seconds each! Comment your score, and subscribe for more duels!", "which is bigger,math quiz,exponents,pi,euler's number,math challenge,brain teaser", EDU),
    ("112_minecraft_ancient-debris", "POV: you mine ancient debris with an iron pickaxe", "Ancient debris (netherite!) only drops with a diamond or netherite pickaxe - iron mines it for ages and gives you nothing. How many ancient debris have you found? Comment your number!", "ancient debris,netherite,diamond pickaxe,iron pickaxe,nether,mining,fail,funny,stickman", MC),
    ("113_math_one-equals-minus-one", "Proof that 1 = -1 (find the mistake!)", "1 = sqrt(1) = sqrt((-1)(-1)) = sqrt(-1) * sqrt(-1) = i * i = -1. Where is the mistake? Splitting a root only works if at least one of the numbers is positive. Comment your answer, and subscribe for more proofs!", "1 equals -1,math proof,find the mistake,imaginary numbers,square root,math paradox,brain teaser", EDU),
    ("114_minecraft_spawner", "POV: you mine a spawner with a diamond pickaxe", "A spawner never drops as an item - not even with Silk Touch. Mining it only gives experience. What should he mine next? Comment below, and subscribe so he gets Silk Touch!", "spawner,silk touch,diamond pickaxe,mob spawner,mining,fail,funny,stickman", MC),
    ("115_minecraft_bookshelf", "POV: you mine a bookshelf and only get 3 books", "A bookshelf drops three books - to keep the shelf itself you need Silk Touch. Hit like and he gets it! Which block should he mine next? Comment below!", "bookshelf,silk touch,library,enchanting,mining,fail,funny,stickman", MC),
    ("116_minecraft_food-tier-list", "Ranking EVERY Minecraft food: S to F tier list", "Steak 8 hunger points, golden carrot has the best saturation, bread 5, apple 4, cookie 2 - and rotten flesh can give you hunger instead. Do you agree? Comment your own tier list, and subscribe for the next ranking!", "tier list,food,steak,golden carrot,hunger,saturation,ranking,minecraft food", MC),
    ("117_math_zero-to-zero", "0 to the power of 0 = ? Mathematicians disagree! (Math)", "Anything to the power of zero is 1, but zero to any power is 0 - so what is 0^0? Many mathematicians define it as 1 because that keeps formulas working, others leave it undefined. Team 1 or team undefined? Comment below!", "zero to the power of zero,0^0,exponents,math debate,undefined,math facts,brain teaser", EDU),
    ("118_math_is-zero-even", "Is zero even, odd or neither? (Math)", "A number is even if it splits into pairs with nothing left over. Zero things make zero pairs and nothing is left, so zero is even - and it fits the odd, even, odd pattern. Did you get it right? Comment your answer, and subscribe for more number facts!", "is zero even,even and odd,zero,number facts,math facts,parity,brain teaser", EDU),
    ("119_minecraft_bee-nest", "POV: you mine a bee nest with an axe", "Without Silk Touch a bee nest drops nothing - and the bees come out angry. With Silk Touch you keep the nest and the bees stay calm. Hit like and he gets it! Which block should he mine next? Comment below!", "bee nest,bees,silk touch,honey,axe,mining,fail,funny,stickman", MC),
    ("120_minecraft_sword-tier-list", "Ranking EVERY Minecraft sword: S to F tier list", "Netherite 8 damage, diamond 7, iron 6, stone 5, wood 4 - and gold hits as weak as wood and breaks after 32 hits. Do you agree? Comment your own tier list, and subscribe for the next ranking!", "tier list,swords,netherite sword,diamond sword,damage,ranking,minecraft swords,pvp", MC),
    ("121_minecraft_gravel-flint", "POV: you mine gravel for flint (only 10% chance!)", "Gravel drops flint only 10% of the time - Fortune III makes it 100%. He dug and dug... Hit like and he gets Fortune! How long did you dig for flint? Comment below!", "gravel,flint,fortune,shovel,flint and steel,mining,fail,funny,stickman", MC),
    ("122_math_37-trick", "222 ÷ 6 = 37 and 555 ÷ 15 = 37: the 37 trick (Math)", "Take a number with three equal digits, divide it by the sum of its digits - always 37! Why: aaa = 111 x a, the digit sum is 3a, and 111 = 3 x 37. Did it work for your number? Comment it, and subscribe for more tricks!", "37 trick,math trick,number trick,digits,division,math tricks,mental math,brain teaser", EDU),
    ("123_math_minus-three-equals-three", "Proof that -3 = 3 (find the mistake!)", "(-3)^2 = 3^2, so take the square root: -3 = 3?! Where is the mistake? The square root of a square is the absolute value: sqrt((-3)^2) = |-3| = 3. Comment your answer, and subscribe for more proofs!", "-3 equals 3,math proof,find the mistake,square root,absolute value,math paradox,brain teaser", EDU),
    ("124_minecraft_bedrock", "POV: you mine bedrock (it never breaks in survival)", "Bedrock cannot be broken in survival mode - not even with a netherite pickaxe. He dug and dug... Hit like and he gets a netherite pickaxe! What should he mine instead? Comment below!", "bedrock,survival,netherite pickaxe,unbreakable,mining,fail,funny,stickman", MC),
    ("125_minecraft_armor-tier-list", "Ranking EVERY Minecraft armor: S to F tier list", "Armor points of a full set: netherite 20, diamond 20, iron 15, chainmail 12, gold 11, leather 7. Agree? Hit like. Disagree? Comment your own tier list, and subscribe for the next ranking!", "armor,tier list,netherite armor,diamond armor,iron armor,leather armor,ranking,minecraft tier list", MC),
    ("126_minecraft_leaves-apple", "POV: you break oak leaves for an apple (1 in 200!)", "Oak leaves drop an apple only 0.5% of the time (1 in 200). He broke leaf after leaf... Hit like and he gets lucky! Did you ever get an apple? Comment below!", "apple,oak leaves,drop rate,leaves,luck,funny,stickman,minecraft facts", MC),
    ("127_math_half-of-2-plus-2", "Half of 2 + 2 = ? Solve it in 3 seconds! (Math)", "What is half of 2 + 2? Strict order of operations gives 3 (half of 2 is 1, plus 2). Many people hear half of 4 = 2. Team 3 or team 2? Comment your team, and subscribe for more!", "half of 2 plus 2,order of operations,PEMDAS,math puzzle,brain teaser,math debate,mental math", EDU),
    ("128_math_missing-dollar", "The missing dollar riddle: where did it go? (Math)", "Three friends pay $30, the room costs $25, the bellboy keeps $2 and gives back $3. They paid $27 + $2 = $29. Where is the missing dollar? Nothing is missing: the $27 already includes the $2. Comment your answer, and subscribe for more puzzles!", "missing dollar,riddle,math riddle,brain teaser,puzzle,math paradox,find the mistake", EDU),
    ("129_math_zero-factorial", "What does 0! = 1 really mean? (Math)", "Why is zero factorial equal to 1? Factorial counts the ways to arrange things: 3! = 6, 2! = 2, 1! = 1, and there is exactly one way to arrange nothing. Follow for more math!", "zero factorial,0 factorial,factorial,why 0! = 1,math explained,math facts,math shorts,neon math", EDU),
    ("130_math_function-sounds", "If Math Functions had a Sound (Math)", "What would sin x, x squared, floor x, 1/x, e^x and tan x sound like if the pitch followed the curve? Which sound is your favorite? Comment below and follow for more math!", "math functions,sound of math,sonification,sin x,tan x,exponential function,math visualization,neon math", EDU),
    ("131_math_learning-curve", "Why learning feels slower over time (Math)", "Skill grows like a logarithm: the first hour adds a lot, later hours add less, but the curve never stops rising. You are not slowing down, progress just gets harder to see. Follow for more math!", "logarithm,ln x,learning curve,diminishing returns,math explained,motivation,math shorts,neon math", EDU),
    ("132_minecraft_lapis-stone-pickaxe", "POV: you mine lapis ore with a wooden pickaxe", "Lapis ore needs a stone pickaxe or better. With a wooden pickaxe nothing drops; with the right tool you get 4 to 9 lapis per ore. Hit like and he gets a stone pickaxe! Did you enchant today? Comment below!", "lapis lazuli,lapis ore,stone pickaxe,enchanting,minecraft facts,minecraft tips,funny,stickman", MC),
    ("133_minecraft_glowstone-silk-touch", "POV: you break glowstone and only get dust", "Glowstone drops only 2 to 4 glowstone dust. To keep the block you need Silk Touch. Hit like and he gets Silk Touch! What should he build next? Comment below!", "glowstone,silk touch,nether,minecraft facts,minecraft tips,pov,funny,stickman", MC),
    ("134_minecraft_milestone-500", "We hit 500 subscribers! He gets his netherite pickaxe", "500 subscribers! Two weeks ago we were at 337 - thank you so much! A promise is a promise: he finally gets his netherite pickaxe. Next goal: 600. Subscribe and help him get there!", "milestone,500 subscribers,thank you,netherite pickaxe,minecraft animation,stickman,minecraft funny", MC),
    ("135_minecraft_diamond-stone-pickaxe", "POV: you mine diamond ore with a stone pickaxe", "Diamond ore needs an iron pickaxe or better. With a stone pickaxe it breaks and nothing drops; with the right tool you get 1 diamond (more with Fortune). Hit like and he gets an iron pickaxe! Did you know that? Comment below!", "diamond ore,diamonds,iron pickaxe,stone pickaxe,minecraft facts,minecraft tips,pov,funny,stickman", MC),
    ("136_math_birthday-paradox", "How many people for a shared birthday? (Math)", "How many people do you need for a 50-50 chance that two share a birthday? Not 183 - only 23! 23 people make 253 pairs, and with 57 people it is already 99 percent. Did you guess right? Comment your number and follow for more math!", "birthday paradox,birthday problem,probability,math explained,math facts,math shorts,counterintuitive,neon math", EDU),
    ("137_math_zero-point-nine-repeating", "Is 0.999... really equal to 1? (Math)", "Is 0.999... repeating equal to 1? One third is 0.333..., times 3 gives 0.999... - but 3/3 is exactly 1. The gap between them shrinks to zero. Did that convince you? Comment yes or no and follow for more math!", "0.999,repeating decimal,0.999 equals 1,infinite series,math explained,math facts,math shorts,neon math", EDU),
    ("138_minecraft_bedrock-creative", "POV: you mine bedrock in creative mode", "In creative mode bedrock breaks instantly - one swing and it is gone. But creative mode never drops blocks, so you cannot keep it. Hit like and the bedrock lands in his hands! What should he break next? Comment below!", "bedrock,creative mode,minecraft facts,minecraft tips,pov,minecraft funny,stickman,minecraft animation", MC),
    ("139_minecraft_where-to-find-gold", "Where to find gold in Minecraft (Y -16)", "Where do you find gold in Minecraft? Gold ore generates between Y -64 and Y 32 (1.18+) and is most common at Y -16. Below Y -54 lava lakes appear, so be careful. Strip mine at Y -16! Follow for more ore levels!", "gold ore,where to find gold,y level,minecraft tips,minecraft facts,mining,strip mining,stickman", MC),
    ("140_minecraft_cobweb-sword", "POV: you break a cobweb with a pickaxe", "A cobweb breaks slowly with a pickaxe and drops nothing. You need a sword or shears to get string! Hit like and he gets a sword. Did you know that? Comment below!", "cobweb,string,sword,shears,minecraft facts,minecraft tips,pov,minecraft funny,stickman", MC),
    ("141_minecraft_true-or-false-myths", "True or false? Minecraft myths", "Four Minecraft myths - true or false? Cats scare away creepers (true). You can place water in the Nether (false, it evaporates). Piglins ignore you if you wear gold (true). A bed in the Nether is safe (false, it explodes). How many did you get right? Comment your score!", "minecraft myths,true or false,minecraft quiz,minecraft facts,minecraft trivia,piglins,nether,stickman", MC),
    ("142_math_odd-numbers-squares", "Add up the odd numbers: what do you get? (Math)", "1 + 3 = 4, plus 5 = 9, plus 7 = 16 - the sum of the first n odd numbers is always n squared! Each odd number wraps a new layer around the square, so ten odd numbers add up to exactly 100. Did you know that? Comment below and follow for more math!", "odd numbers,square numbers,sum of odd numbers,math patterns,visual proof,math explained,math facts,math shorts", EDU),
    ("143_math_x-squared-vs-two-to-x", "x squared vs 2 to the x: which grows faster? (Math)", "Which grows faster: x squared or 2 to the power of x? At x = 1: 1 vs 2. At x = 2: 4 and 4, a tie. At x = 3: 9 vs 8. At x = 4: 16 and 16, another tie. From x = 5 on, 2^x wins forever - the curves cross twice! Did you know that? Comment below and follow for more math!", "exponential growth,x squared,2 to the x,exponential vs polynomial,math explained,math facts,math shorts,visual math", EDU),
 ("45_math_point-one-plus-point-two", "Math! 0.1 + 0.2 is not 0.3", "Why computers answer 0.30000000000000004.", "floating point,binary,programming", EDU),
]
COMMENT_EPS = {r[0] for r in ROWS if "_comment-" in r[0]}
# longform episodes (16:9, 6-8 min): title, description (with chapters), tags and the first comment come from the episode's own UPLOAD.md
LONG = [("66_longform_minecraft-numbers", MC), ("67_longform_math-paradoxes", EDU), ("68_longform_hardcore-stick", MC),
        ("85_longform_bedwars-3d-cowbell", MC), ("86_longform_speedrun-3d-ariamath", MC)]
# 3D-style shorts (episodes 78-84): text from the episode's own UPLOAD.md
SHORTS = [("87_minecraft_bedwars-3d-short-cowbell", MC), ("88_minecraft_speedrun-3d-short-ariamath", MC)]   # side product shorts uploaded on request (owner, 22.11.)


def short_from_upload(ep, cat):
    text = (HERE.parent / "episodes" / ep / "UPLOAD.md").read_text(encoding="utf-8")
    title = re.search(r"\*\*Title:\*\* (.+)", text).group(1).strip()
    desc = re.search(r"\*\*Description:\*\*\s*```\n(.*?)\n```", text, re.S).group(1).strip()
    tags = re.search(r"\*\*Tags:\*\* (.+)", text).group(1).strip().replace(", ", ",")
    comment = re.search(r"\*\*First comment:\*\* (.+)", text).group(1).strip()
    return [ep, title[:100], desc, tags, cat, comment]


def longform(ep, cat):
    text = (HERE.parent / "episodes" / ep / "UPLOAD.md").read_text(encoding="utf-8")
    title = re.search(r"\*\*Title:\*\* (.+)", text).group(1).strip()
    desc = re.search(r"\*\*Description:\*\*\s*```\n(.*?)\n```", text, re.S).group(1).strip()
    tags = re.search(r"\*\*Tags:\*\* (.+)", text).group(1).strip().replace(", ", ",")
    comment = re.search(r"\*\*Pinned comment:\*\* (.+)", text).group(1).strip()
    return [ep, title[:100], desc, tags, cat, comment]


# Hashtag experiment (owner wish 30.11.): from episode 106 on the description hashtags rotate through three sets per
# category (episode number mod 3) so the views can be compared per set (see HASHTAGS.md). Older episodes keep the old line.
HASHTAG_SETS = {
    MC: ["#shorts #minecrafttips #minecraftfacts", "#shorts #minecraft #stickman #minecrafthumor", "#shorts #minecraftshorts #gamingfails #minecraftmemes"],
    EDU: ["#shorts #mathtrick #mentalmath", "#shorts #mathpuzzle #brainteaser", "#shorts #mindblown #mathfacts #learnsomethingnew"],
}


def hashtags(ep, cat):
    n = int(ep.split("_")[0])
    if n < 106:
        return "#shorts #" + ("minecraft" if cat == MC else "math")
    return HASHTAG_SETS[cat][n % 3]


with open(HERE / "plan.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["episode", "title", "description", "tags", "category", "first_comment"])
    for ep, title, desc, extra, cat in ROWS:
        tags = (TAGS_MC if cat == MC else TAGS_MA) + "," + extra
        if ep in COMMENT_EPS:
            title = title
        w.writerow([ep, title[:100], desc + "\n\nMore animations every day - follow for more!\n" + hashtags(ep, cat), tags, cat, ""])
    for ep, cat in LONG:
        w.writerow(longform(ep, cat))
    for ep, cat in SHORTS:
        w.writerow(short_from_upload(ep, cat))
print("plan.csv:", len(ROWS) + len(LONG) + len(SHORTS), "rows")
