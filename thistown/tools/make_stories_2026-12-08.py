import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
N = lambda i, x, y, z, t, s=1.6: {"type": "note", "id": i, "at": [x, y, z], "yaw": 0, "scale": s, "opts": {"text": t}}

# ================= DEC 8 =================
write("2026-12-08_age-swap", "you can swap ages with someone for one hour", "In This Town, You Can Swap Ages With Someone For One Hour",
  "In This Town, you can swap ages with someone for exactly one hour. I swapped with Grandpa.", "park", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "grandpa": P("grandpa", face="smile", at=[2.8, 3], yaw=-0.3)},
  [beat("In This Town, you can swap ages with someone for exactly one hour.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I swapped with Grandpa. Because he never stops complaining about his back.", "medium", ["me", "grandpa"], 0, dist=11, do=[anim("grandpa", "talk", 0.3, 1.8), face("grandpa", "angry", 0.4)]),
   beat("Poof. He ran around the park like a puppy. I got a very sore back.", "wide", ["me", "grandpa"], 0, do=[anim("grandpa", "dance", 0.4, 2.0), face("me", "sad", 0.6), anim("me", "sad", 0.6, 1.6)], fx=[{"name": "flash", "at": 0.3, "dur": 0.3}], sfx=[{"name": "sparkle", "at": 0.3}, {"name": "laugh", "at": 0.9}]),
   beat("He did ten cartwheels. I took a nap on a bench.", "medium", ["me", "grandpa"], 0, dist=11, do=[anim("grandpa", "spin", 0.2, 1.6), face("me", "sleep", 1.0)]),
   beat("The hour ended. We swapped back. He said: you're welcome. I said: never again.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.4)], sfx=[{"name": "success", "at": "60%"}])],
  ask={"say": "Would you swap with a kid or a grandpa? Comment A or B.", "a": "kid", "b": "grandpa"}, hook="IN THIS TOWN...\nSWAP AGES FOR AN HOUR", seed=96)

write("2026-12-08_mirror-out", "your reflection can leave the mirror for ten minutes", "In This Town, Your Reflection Can Leave The Mirror For Ten Minutes",
  "In This Town, your reflection can leave the mirror for ten minutes. Mine went straight to the pizza place.", "bedroom", "night",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.2, 1.2], yaw=0.3), "mirror": P("me", name="mirror", skin="yellow", shirt="#1f6fd0", face="smirk", acc=["cap", "sunglasses"], at=[3, 1.2], yaw=-0.3)},
  [beat("In This Town, your reflection can leave the mirror for ten minutes.", "close", "me", 8, do=[hide("mirror"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Last night, mine stepped out. Winked at me. And walked to the door.", "medium", ["me", "mirror"], 0, dist=10, do=[show("mirror", 0.3), face("mirror", "wink", 0.5), anim("mirror", "wave", 0.6, 1.2), face("me", "shock", 0.6)], sfx=[{"name": "pop", "at": 0.3}, {"name": "sparkle", "at": 0.5}]),
   beat("I followed him. He went to the pizza place. And ordered for two.", "medium", ["me", "mirror"], 0, dist=10, do=[anim("mirror", "cheer", 0.4, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "ding", "at": 0.4}]),
   beat("He ate both slices. In front of me. Then said: you're welcome.", "close", "mirror", 6, do=[face("mirror", "grin", 0.3), anim("mirror", "thumbs", 0.6, 1.2)], sfx=[{"name": "laugh", "at": 0.8}]),
   beat("Ten minutes passed. He jumped back into the mirror. Burping.", "close", "me", -8, do=[face("me", "facepalm", 0.4), anim("me", "facepalm", 0.4, 1.4)], sfx=[{"name": "bruh", "at": 0.8}])],
  ask={"say": "What would your reflection do? Comment A or B.", "a": "party", "b": "sleep"}, hook="IN THIS TOWN...\nYOUR REFLECTION LEAVES", mood="lofi", seed=99)

write("2026-12-08_mood-doorbell", "every doorbell plays the mood of the person ringing", "In This Town, Every Doorbell Plays The Mood Of Whoever Rings It",
  "In This Town, every doorbell plays the mood of whoever rings it. Mine plays a very sad trombone.", "suburb", "day",
  {"me": P("me", face="sad", acc=["cap"], at=[-2.8, -5.6], yaw=0.3), "mia": P("mia", face="grin", at=[3, -5.6], yaw=-0.3)},
  [beat("In This Town, every doorbell plays the mood of whoever rings it.", "close", "me", 8, do=[hide("n1"), hide("n2"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Mia rang it. Happy music. Birds. A tiny parade.", "medium", ["me", "mia"], 0, dist=11, do=[anim("mia", "cheer", 0.3, 1.6), show("n1", 0.3)], sfx=[{"name": "success", "at": 0.3}, {"name": "ding", "at": 0.5}]),
   beat("Then I rang it. A sad trombone. Slowly. In a minor key.", "close", "me", -8, do=[hide("n1", 0.1), show("n2", 0.3), face("me", "sad", 0.3)], sfx=[{"name": "fail", "at": 0.3}]),
   beat("My whole street looked out their windows. Awkward.", "wide", ["me", "mia"], 0, do=[anim("me", "cower", 0.3, 1.4), face("mia", "worried", 0.5)], sfx=[{"name": "bruh", "at": 0.6}]),
   beat("Mia hugged me. The doorbell switched to violins. Dramatic ones.", "medium", ["me", "mia"], 0, dist=10, do=[anim("mia", "pray", 0.2, 1.6), face("me", "cry", 0.4)], sfx=[{"name": "sparkle", "at": 0.6}])],
  props=[N("n1", 0, 6.4, -7.4, "♪ HAPPY PARADE ♪", 1.8), N("n2", 0, 6.4, -7.4, "♪ SAD TROMBONE ♪", 1.8)],
  ask={"say": "What would your doorbell play? Comment A or B.", "a": "party", "b": "trombone"}, hook="IN THIS TOWN...\nDOORBELLS PLAY YOUR MOOD", seed=102)

write("2026-12-08_librarian-hears", "the librarian can hear you think", "In This Town, The Librarian Can Hear You Think",
  "In This Town, the librarian can hear what you think. I thought about pizza in the quiet section.", "classroom", "day",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.4, -3.2], yaw=0.2), "lib": P("teacher", name="lib", face="neutral", at=[2.8, -3.6], yaw=-0.3)},
  [beat("In This Town, the librarian can hear what you think.", "close", "me", 8, do=[hide("t1"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I walked into the library. Stayed quiet. Very quiet.", "medium", ["me", "lib"], 0, dist=10, do=[anim("me", "sneak", 0.2, 1.8), face("lib", "neutral", 0.3)]),
   beat("Then I thought: this book is boring. The librarian gasped.", "close", "lib", 6, do=[face("lib", "shock", 0.8), {"who": "lib", "at": 0.9, "emote": "!"}], sfx=[{"name": "gasp", "at": 0.8}]),
   beat("I thought: pizza. Her stomach growled. Out loud. In the quiet section.", "medium", ["me", "lib"], 0, dist=10, do=[show("t1", 0.4), face("lib", "worried", 0.4), face("me", "grin", 0.6)], sfx=[{"name": "laugh", "at": 0.9}]),
   beat("She whispered: one slice, and I'll forget this ever happened.", "close", "lib", 6, do=[face("lib", "wink", 0.4), anim("lib", "talk", 0.4, 1.6)], sfx=[{"name": "success", "at": 1.4}])],
  props=[N("t1", 0, 6.2, -6.6, "PIZZA... PIZZA...", 2.0)], world_extra={"frontClear": True},
  ask={"say": "Would you want to read minds? Comment A or B.", "a": "yes", "b": "no"}, hook="IN THIS TOWN...\nTHE LIBRARIAN HEARS YOU", seed=105)

# ================= DEC 9 =================
write("2026-12-09_three-day-birthday", "birthdays last three days if nobody forgets", "In This Town, Your Birthday Lasts Three Days. If Nobody Forgets.",
  "In This Town, your birthday lasts three days, but only if nobody forgets it. Day one went great.", "living_room", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, 2.5], yaw=0.3), "ben": P("ben", face="smirk", at=[3, 2.5], yaw=-0.3)},
  [beat("In This Town, your birthday lasts three days. If nobody forgets it.", "close", "me", 8, do=[hide("cake"), face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Day one was perfect. Cake. Presents. Confetti in the fridge.", "medium", ["me", "ben"], 0, dist=11, do=[show("cake", 0.2), anim("me", "cheer", 0.4, 1.6), anim("ben", "dance", 0.5, 1.6)], sfx=[{"name": "success", "at": 0.3}, {"name": "sparkle", "at": 0.6}]),
   beat("Day two, Ben forgot. The cake turned into a salad.", "close", "ben", 6, do=[face("ben", "worried", 0.2), hide("cake", 0.5)], sfx=[{"name": "record_scratch", "at": 0.5}]),
   beat("I looked at him. He looked at me. He ran to the store.", "medium", ["me", "ben"], 0, dist=11, do=[face("me", "angry", 0.3), anim("ben", "run", 0.7, 1.4)], sfx=[{"name": "whoosh", "at": 0.7}]),
   beat("He came back with a giant gift. Day three was saved. Barely.", "wide", ["me", "ben"], 0, do=[show("cake", 0.2), anim("ben", "cheer", 0.4, 1.4), face("me", "laugh", 0.5)], sfx=[{"name": "ding", "at": 0.3}])],
  props=[{"type": "cake", "id": "cake", "at": [0, 1.55, 0.6], "yaw": 0, "scale": 0.9}],
  ask={"say": "Birthday for one day or three? Comment A or B.", "a": "1 day", "b": "3 days"}, hook="IN THIS TOWN...\nBIRTHDAYS LAST 3 DAYS", seed=108)

write("2026-12-09_whisper-moon", "at night you must whisper or the moon gets loud", "In This Town, You Must Whisper At Night Or The Moon Gets Loud",
  "In This Town, you have to whisper at night or the moon gets loud. Ben forgot.", "street", "night",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.8, -7.4], yaw=0.3), "ben": P("ben", face="grin", at=[3, -7.4], yaw=-0.3)},
  [beat("In This Town, you must whisper at night. Or the moon gets loud.", "close", "me", 8, do=[hide("m1"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("We were walking home. Ben was telling a story. Very loudly.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "talk", 0.2, 2.0), face("ben", "grin", 0.3), face("me", "worried", 0.6)]),
   beat("The moon turned its head. It looked angry. And enormous.", "wide", ["me", "ben"], 0, do=[face("me", "scared", 0.4), show("m1", 0.5)], fx=[{"name": "shake", "at": 0.6, "dur": 0.4, "amp": 0.3}], sfx=[{"name": "stinger", "at": 0.5}]),
   beat("Then it yelled: QUIET! Every window in town shook.", "close", "ben", 6, do=[face("ben", "scared", 0.2), anim("ben", "cower", 0.3)], fx=[{"name": "shake", "at": 0.2, "dur": 0.6, "amp": 0.4}], sfx=[{"name": "boom", "at": 0.2}]),
   beat("Ben whispered the rest of the story. It was much better.", "medium", ["me", "ben"], 0, dist=10, do=[face("ben", "wink", 0.4), anim("ben", "talk", 0.4, 1.6), face("me", "laugh", 0.8)], sfx=[{"name": "success", "at": 1.6}])],
  props=[N("m1", 0, 9.0, -9.0, "SHHHHH!", 3.0)],
  ask={"say": "Would you whisper or risk it? Comment A or B.", "a": "whisper", "b": "risk it"}, hook="IN THIS TOWN...\nWHISPER AT NIGHT", mood="mystery", seed=111)

write("2026-12-09_memory-icecream", "every ice cream flavor is someone's memory", "In This Town, Every Ice Cream Flavor Is Someone's Memory",
  "In This Town, every ice cream flavor is a real memory. I picked the one labeled 'first snow'.", "street", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, -7.4], yaw=0.3), "vendor": P("chef", name="vendor", face="smile", acc=[], at=[3, -7.4], yaw=-0.3)},
  [beat("In This Town, every ice cream flavor is someone's memory.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("The vendor handed me a cone. The label said: first snow.", "medium", ["me", "vendor"], 0, dist=10, do=[anim("vendor", "carry", 0.2, 1.6), face("me", "surprised", 0.6)], sfx=[{"name": "ding", "at": 0.4}]),
   beat("One lick. Suddenly I was five. Sledding. With my grandpa.", "close", "me", -8, do=[face("me", "grin", 0.3), anim("me", "laugh", 0.4, 1.6), {"who": "me", "at": 0.5, "emote": "<3"}], sfx=[{"name": "sparkle", "at": 0.4}]),
   beat("I asked who donated it. The vendor smiled. He said: your grandpa.", "close", "vendor", 6, do=[face("vendor", "smile", 0.3), anim("vendor", "nod", 0.6, 1.2)]),
   beat("I called him. We talked for an hour. About nothing.", "medium", ["me", "vendor"], 0, dist=10, do=[anim("me", "phone", 0.2, 2.4), face("me", "smile", 0.4)], sfx=[{"name": "success", "at": 1.4}])],
  ask={"say": "Which memory flavor? Comment A or B.", "a": "first snow", "b": "summer night"}, hook="IN THIS TOWN...\nICE CREAM IS A MEMORY", mood="lofi", seed=114)

write("2026-12-09_sneeze-mascot", "the mascot is whoever sneezes first on mascot day", "In This Town, The Town Mascot Is Whoever Sneezes First",
  "In This Town, the mascot is whoever sneezes first on mascot day. Ben has allergies.", "park", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "ben": P("ben", face="worried", acc=["crown"], at=[3, 3], yaw=-0.3)},
  [beat("In This Town, the mascot is whoever sneezes first on mascot day.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Everyone held their breath. Everyone except Ben, who had allergies.", "medium", ["me", "ben"], 0, dist=11, do=[face("ben", "worried", 0.2), anim("ben", "think", 0.4, 1.4)], sfx=[{"name": "heartbeat", "at": 0.3}]),
   beat("Achoo! He sneezed so loudly, a pigeon fainted.", "close", "ben", 6, do=[face("ben", "shock", 0.3), anim("ben", "shock", 0.3, 1.0)], fx=[{"name": "shake", "at": 0.4, "dur": 0.3, "amp": 0.3}], sfx=[{"name": "boom", "at": 0.4}, {"name": "laugh", "at": 0.9}]),
   beat("They gave him a big foam suit. He wore it with pride.", "medium", ["me", "ben"], 0, dist=11, do=[anim("ben", "flex", 0.3, 1.8), face("ben", "grin", 0.4)], sfx=[{"name": "success", "at": 0.4}]),
   beat("By Friday, he was selling his sneezes online. Ten dollars each.", "close", "me", -8, do=[face("me", "facepalm", 0.3), anim("me", "facepalm", 0.3, 1.4)], sfx=[{"name": "bruh", "at": 0.8}])],
  ask={"say": "Would you be the mascot? Comment A or B.", "a": "yes!", "b": "no way"}, hook="IN THIS TOWN...\nSNEEZE = MASCOT", seed=117)
