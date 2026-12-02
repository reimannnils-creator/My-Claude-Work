import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)

# A soup mood (kitchen, day)
write("2026-12-04_mood-soup", "soup tastes like the mood of the cook", "In This Town, Soup Tastes Like The Mood Of Whoever Cooked It",
  "In This Town, soup tastes exactly like the mood of whoever cooked it. Grandpa was having a very bad day.", "kitchen", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, -3.4], yaw=0.3), "grandpa": P("grandpa", face="angry", at=[2.8, -3.4], yaw=-0.3)},
  [beat("In This Town, soup tastes exactly like the mood of whoever cooked it.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Grandpa made soup. He had just lost at chess. To a squirrel.", "medium", ["me", "grandpa"], 0, dist=9, do=[face("grandpa", "angry", 0.2), anim("grandpa", "point", 0.4, 1.4)], sfx=[{"name": "bruh", "at": 1.6}]),
   beat("I took one sip. It tasted like a thunderstorm in a bowl.", "close", "me", -8, do=[face("me", "shock", 0.5), anim("me", "shock", 0.5, 1.2)], sfx=[{"name": "boom", "at": 0.6}], fx=[{"name": "shake", "at": 0.6, "dur": 0.4, "amp": 0.3}]),
   beat("So I told him a joke. He laughed. Just a little.", "medium", ["me", "grandpa"], 0, dist=9, do=[anim("me", "talk", 0.2, 1.6), face("grandpa", "smirk", 1.4), face("grandpa", "laugh", 2.0)], sfx=[{"name": "laugh", "at": 2.0}]),
   beat("Second sip. Sunshine, warm bread, and a hug.", "close", "me", 8, do=[face("me", "grin", 0.2), {"who": "me", "at": 0.5, "emote": "<3"}], sfx=[{"name": "sparkle", "at": 0.5}]),
   beat("In This Town, you can fix the soup by fixing the cook.", "close", "me", -8, do=[face("me", "wink"), anim("me", "thumbs", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nSOUP TASTES LIKE MOODS", seed=45)

# B streetlight brave (street, night)
write("2026-12-04_brave-light", "streetlights flicker when someone is about to say something brave", "In This Town, Streetlights Flicker Right Before Someone Says Something Brave",
  "In This Town, the streetlights flicker right before someone says something brave. Tonight it was Axel.", "street", "night",
  {"axel": P("lumber", name="axel", face="worried", at=[-2.8, -7.4], yaw=0.3), "mia": P("mia", face="smile", at=[2.8, -7.4], yaw=-0.3), "me": P("me", face="smirk", acc=["cap"], at=[9, -7.4], yaw=-1.2)},
  [beat("In This Town, streetlights flicker right before someone says something brave.", "close", "axel", 8, do=[face("axel", "worried"), anim("axel", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Tonight, the whole street flickered. I looked over. It was Axel.", "wide", ["axel", "mia", "me"], 0, do=[face("me", "surprised", 0.5)], fx=[{"name": "glitch", "at": 0.3, "dur": 0.8}], sfx=[{"name": "switch", "at": 0.4}]),
   beat("He has been in love with Mia for three years.", "medium", ["axel", "mia"], 0, dist=9, do=[face("axel", "worried", 0.2), {"who": "axel", "at": 0.8, "emote": "<3"}, face("mia", "smile", 0.4)]),
   beat("The lights buzzed. He took a deep breath.", "close", "axel", -8, do=[face("axel", "neutral", 0.2), face("axel", "scared", 0.9)], sfx=[{"name": "heartbeat", "at": 0.2}], fx=[{"name": "glitch", "at": 1.0, "dur": 0.5}]),
   beat("He said: Mia, do you want to get pizza? She said: finally.", "medium", ["axel", "mia"], 0, dist=9, do=[anim("axel", "talk", 0.1, 1.6), face("mia", "grin", 1.8), anim("mia", "cheer", 1.9, 1.2)], sfx=[{"name": "ding", "at": 1.8}]),
   beat("In This Town, the lights don't flicker for fear. They flicker for courage.", "close", "me", 8, do=[face("me", "smile"), anim("me", "nod", 0.4, 1.2)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nLIGHTS FLICKER BEFORE COURAGE", mood="lofi", seed=48)

# C goodbye desks (classroom, sunset)
write("2026-12-04_goodbye-desks", "the last student to leave must say goodbye to every desk", "In This Town, The Last Student To Leave Must Say Goodbye To Every Desk",
  "In This Town, the last student to leave class must say goodbye to every desk. The desks answer.", "classroom", "sunset",
  {"me": P("me", face="worried", acc=["cap"], at=[0, -3.2], yaw=0)},
  [beat("In This Town, the last student to leave must say goodbye to every desk.", "close", "me", 8, do=[face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("It was 5 PM. Everyone left. Except me. And twenty-four desks.", "wide", "me", 0, do=[face("me", "neutral")], fx=[{"name": "fade_in", "at": 0, "dur": 0.5}]),
   beat("I said: goodbye, desk one. Goodbye, desk two. This took forever.", "medium", "me", 10, do=[anim("me", "wave", 0.2, 2.4), face("me", "sad", 0.4)]),
   beat("At desk twenty-four, something whispered: see you later.", "close", "me", -8, do=[face("me", "shock", 0.5), {"who": "me", "at": 0.6, "emote": "!"}], sfx=[{"name": "creak", "at": 0.4}, {"name": "stinger", "at": 0.6}]),
   beat("I screamed. The desk laughed. Politely. Then slammed shut.", "medium", "me", 0, dist=9, do=[anim("me", "scared", 0.1, 1.2), face("me", "scared", 0.1)], sfx=[{"name": "thud", "at": 1.4}, {"name": "laugh", "at": 1.0}]),
   beat("In This Town, even furniture has manners. Mine just has better timing.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "shrug", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  world_extra={"frontClear": True}, hook="IN THIS TOWN...\nDESKS SAY GOODBYE", mood="mystery", seed=51)

# D pillow secret (bedroom, night)
write("2026-12-04_pillow-secret", "every pillow keeps exactly one secret, then sells it", "In This Town, Every Pillow Keeps Exactly One Secret. Then Sells It.",
  "In This Town, your pillow keeps exactly one secret. Then it sells it. Choose carefully.", "bedroom", "night",
  {"me": P("me", face="worried", acc=[], at=[-1.6, 1.2], yaw=0.2), "kid": P("kid", name="kid", face="smirk", at=[3.2, 1.2], yaw=-0.3)},
  [beat("In This Town, every pillow keeps exactly one secret. Then it sells it.", "close", "me", 8, do=[hide("kid"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Last night, I whispered mine into the pillow. I love pineapple pizza.", "medium", "me", 8, do=[face("me", "sad", 0.4), anim("me", "sad", 0.4, 2.0)]),
   beat("By morning, the whole town knew. Even the mailman.", "wide", ["me", "kid"], 0, do=[show("kid", 0.1), face("kid", "laugh", 0.5), anim("kid", "point", 0.6, 1.4), face("me", "shock", 0.8)], sfx=[{"name": "gasp", "at": 0.6}]),
   beat("A kid pointed at me and yelled: pineapple! In the street!", "close", "kid", 6, do=[face("kid", "laugh", 0.1), anim("kid", "laugh", 0.2, 1.4)], sfx=[{"name": "laugh", "at": 0.3}]),
   beat("I got my revenge. I whispered my second secret to his pillow.", "medium", ["me", "kid"], 0, dist=9, do=[face("me", "smirk", 0.2), anim("me", "think", 0.4, 1.6), face("kid", "worried", 1.4)]),
   beat("In This Town, secrets are free. The pillow just charges interest.", "close", "me", -8, do=[face("me", "wink"), anim("me", "shrug", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nPILLOWS SELL SECRETS", mood="lofi", seed=54)
