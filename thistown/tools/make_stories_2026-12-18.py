import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
def S(sid, rule, title, desc, loc, tm, cast, beats, ask, hook, seed, **kw):
    write(sid, rule, title, desc, loc, tm, cast, beats, ask=ask, hook=hook, seed=seed, **kw)
B = beat
OPEN = lambda t: B(t, "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}])



S("2026-12-18_bench-saves-seat", "benches save your seat", "In This Town, Benches Save Your Seat When You Stand Up",
  "In This Town, benches save your seat when you stand up. Mine got jealous.", "park", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "ben": P("ben", name="ben", face="smirk", at=[2.8, 3], yaw=-0.3)},
  [OPEN("In This Town, benches save your seat when you stand up."),
   B("I stood up to get ice cream. The bench kept my spot warm. Weirdly warm.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I came back. A pigeon sat there. The bench glared at it. Seriously.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Ben tried to sit. The bench said: reserved. Ben said: since when?", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "laugh", 0.4, 1.4), face("ben", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now I sit down slowly. Out of respect. The bench loves it.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Warm bench or cold bench? Comment A or B.", "a": "warm", "b": "cold"}, "IN THIS TOWN...\nBENCHES SAVE SEATS", 301)

S("2026-12-18_pillow-dream", "your pillow keeps one dream for tomorrow", "In This Town, Your Pillow Keeps One Dream For Tomorrow",
  "In This Town, your pillow keeps one dream for tomorrow. Mine saved the good one.", "bedroom", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, 1.2], yaw=0.3), "pillow": P("me", name="pillow", face="wink", at=[3, 1.2], yaw=-0.3)},
  [OPEN("In This Town, your pillow keeps one dream for tomorrow."),
   B("I woke up. My pillow whispered: you flew last night. I was amazed.", "medium", ["me", "pillow"], 0, dist=10, do=[anim("pillow", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I asked for more. It said: only one per day. Rules are rules.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("I begged. It sighed and gave me a tiny preview. A flying cat.", "medium", ["me", "pillow"], 0, dist=10, do=[anim("pillow", "laugh", 0.4, 1.4), face("pillow", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("So tonight I sleep early. Tomorrow I fly. With the cat.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Flying cat or flying pizza? Comment A or B.", "a": "cat", "b": "pizza"}, "IN THIS TOWN...\nPILLOWS SAVE DREAMS", 302)

S("2026-12-18_toaster-shy", "the toaster only pops when nobody watches", "In This Town, The Toaster Only Pops When Nobody Watches",
  "In This Town, the toaster only pops when nobody watches. I tried everything.", "kitchen", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, -3.4], yaw=0.3), "grandpa": P("grandpa", name="grandpa", face="smile", at=[2.8, -3.4], yaw=-0.3)},
  [OPEN("In This Town, the toaster only pops when nobody watches."),
   B("I stared at it for ten minutes. The bread stayed in. Stubborn little guy.", "medium", ["me", "grandpa"], 0, dist=10, do=[anim("grandpa", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I looked away for one second. Pop. Perfect toast. Smug.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Grandpa laughed: that toaster is shy. Same as your uncle.", "medium", ["me", "grandpa"], 0, dist=10, do=[anim("grandpa", "laugh", 0.4, 1.4), face("grandpa", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now I read a book next to it. Never look. The toast is amazing.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Dark toast or light toast? Comment A or B.", "a": "dark", "b": "light"}, "IN THIS TOWN...\nTOASTERS ARE SHY", 303)

S("2026-12-18_early-bell", "the last bell rings early if everyone smiles", "In This Town, The Last Bell Rings Early If Everyone Smiles",
  "In This Town, the last bell rings early if everyone smiles. Nobody smiles on Fridays.", "classroom", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, -3.2], yaw=0.3), "teacher": P("grandpa", name="teacher", face="worried", at=[3, -3.6], yaw=-0.3)},
  [OPEN("In This Town, the last bell rings early if everyone smiles."),
   B("It was Friday. Everyone looked tired. The clock was not moving.", "medium", ["me", "teacher"], 0, dist=10, do=[anim("teacher", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I whispered: guys, smile. Thirty faces made the weirdest smile.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("The teacher gasped. The bell rang. Twenty minutes early.", "medium", ["me", "teacher"], 0, dist=10, do=[anim("teacher", "laugh", 0.4, 1.4), face("teacher", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("We ran out laughing. The teacher smiled too. The bell rang again.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Early bell or extra snack? Comment A or B.", "a": "early bell", "b": "extra snack"}, "IN THIS TOWN...\nSMILES RING THE BELL", 304)
