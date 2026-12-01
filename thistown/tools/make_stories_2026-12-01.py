import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)

# 1 clock rewind (living room, night)
write("2026-12-01_clock-rewind", "the clock runs backwards at midnight, redo one minute", "In This Town, The Clock Runs Backwards At Midnight",
  "In This Town, everyone gets to redo one minute at midnight. But nobody forgets the first one.", "living_room", "night",
  {"me": P("me", face="smirk", acc=["cap"], at=[-2.6, 2.5], yaw=0.3), "mia": P("mia", face="grin", at=[2.6, 2.5], yaw=-0.3)},
  [beat("In This Town, the clock runs backwards at midnight. Everyone redoes one minute.", "close", "me", 8, do=[face("me", "worried")], sfx=[{"name": "riser", "at": 0}]),
   beat("Tonight, I told my crush her new haircut looked like a helmet.", "medium", ["me", "mia"], 0, dist=11, do=[face("me", "smirk"), face("mia", "angry", 0.9), anim("me", "facepalm", 1.0)]),
   beat("Midnight struck. The whole room spun backwards.", "wide", ["me", "mia"], 0, do=[face("me", "shock")], fx=[{"name": "glitch", "at": 0.3, "dur": 1.2}], sfx=["riser"]),
   beat("I redid it. This time I said: nice haircut.", "medium", ["me", "mia"], 0, dist=11, do=[face("me", "wink"), face("mia", "smile", 0.8), {"who": "mia", "at": 1.0, "emote": "<3"}], sfx=["sparkle"]),
   beat("She smiled. Then she said: I still remember the helmet.", "close", "mia", 6, do=[face("mia", "smirk", 0.4)], sfx=["record_scratch"]),
   beat("In This Town, you can redo a minute. You can't make anyone forget it.", "close", "me", -8, do=[face("me", "sad"), anim("me", "sad", 0.3)], hold=0.5)],
  hook="IN THIS TOWN...\nTHE CLOCK RUNS BACKWARDS", seed=4)

# 2 bench (park, day)
write("2026-12-01_bench-fine", "say I'm fine three times and a bench appears", "In This Town, Say I'm Fine Three Times And A Bench Appears",
  "In This Town, if you say 'I'm fine' three times, a bench pops out of the ground. And somebody always sits down next to you.", "park", "day",
  {"me": P("me", face="smile", acc=["cap"], at=[-2.2, 3], yaw=0.2), "mrs": P("mrs", face="smile", at=[8, 3], yaw=-1.5708)},
  [beat("In This Town, say 'I'm fine' three times, and a bench appears.", "close", "me", 10, do=[hide("mrs"), hide("bench"), anim("me", "think", 0.3, 1.8)], sfx=[{"name": "riser", "at": 0}]),
   beat("Last Monday, I told everyone I was fine. My teacher. My best friend.", "medium", "me", -6, do=[face("me", "grin"), anim("me", "talk", 0.2, 2.6)]),
   beat("Then I told myself. A third time.", "close", "me", 0, do=[face("me", "sad"), anim("me", "sad", 0.4)], sfx=["heartbeat"]),
   beat("A bench popped out of the ground, right behind me.", "medium", ["me", "bench"], 0, dist=12, do=[show("bench", 0.3), face("me", "surprised", 0.3), {"who": "me", "at": 0.5, "emote": "!"}], sfx=[{"name": "pop", "at": 0.3}]),
   beat("Mrs. Pickles sat down first. She didn't say a word. She just stayed.", "medium", ["me", "mrs"], 0, dist=12, do=[show("mrs", 0.1), {"who": "mrs", "at": 0.2, "walk": [0.9, -1.9], "dur": 1.6}, {"who": "mrs", "at": 2.0, "turn": 0}, face("me", "smile", 2.2)]),
   beat("In This Town, you can't fake fine three times. Someone always shows up.", "close", "me", 8, do=[face("me", "smile"), anim("me", "nod", 0.4, 1.2)], sfx=[{"name": "success", "at": "60%"}], hold=0.5)],
  props=[{"type": "bench", "id": "bench", "at": [-0.2, 0, -1.6], "yaw": 0}], hook="IN THIS TOWN...\nSAY 'I'M FINE' 3 TIMES", mood="lofi", seed=6)

# 3 compliment button (street, day)
nt = lambda i, x, t: {"type": "note", "id": i, "at": [x, 6.4, -7.0], "yaw": 0, "scale": 1.6, "opts": {"text": t}}
write("2026-12-01_compliment-button", "a button on every corner gives everyone a compliment", "In This Town, There Is A Button On Every Corner That Gives Compliments",
  "In This Town, every corner has a button. Press it, and everyone nearby gets a compliment above their head. Mine was a roast.", "street", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-3.4, -7.4], yaw=0.3), "ben": P("ben", face="grin", at=[0.2, -7.4], yaw=0), "mia": P("mia", face="smile", at=[3.6, -7.4], yaw=-0.3)},
  [beat("In This Town, every corner has a button. Press it, and everyone gets a compliment.", "medium", ["me", "ben", "mia"], 0, dist=12, do=[hide("n1"), hide("n2"), hide("n3"), anim("me", "point", 0.3, 1.2)], sfx=[{"name": "riser", "at": 0}]),
   beat("I pressed it. Ben got: great hair. Mia got: brave soul.", "medium", ["me", "ben", "mia"], 0, dist=12, do=[show("n2", 0.3), show("n3", 0.9), face("ben", "laugh", 0.4), face("mia", "wink", 1.0)], sfx=[{"name": "ding", "at": 0.3}, {"name": "ding", "at": 0.9}]),
   beat("Mine said: still wearing that cap?", "close", "me", 8, do=[show("n1", 0.2), face("me", "shock", 0.3)], sfx=[{"name": "record_scratch", "at": 0.3}]),
   beat("The whole town was roasting me. Politely.", "medium", ["me", "ben"], 0, dist=11, do=[anim("me", "facepalm", 0.2, 1.6), anim("ben", "laugh", 0.3, 1.6)], sfx=["laugh"]),
   beat("But Mia laughed so hard, she asked me to lunch.", "medium", ["me", "mia"], 0, dist=10, do=[anim("mia", "laugh", 0.2, 1.4), face("me", "surprised", 0.8), {"who": "me", "at": 1.2, "emote": "<3"}]),
   beat("Best button ever. Worst compliment. In This Town, that's the same thing.", "close", "me", -8, do=[face("me", "wink"), anim("me", "thumbs", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.5)],
  props=[nt("n1", -3.4, "STILL WEARING THAT CAP?"), nt("n2", 0.2, "GREAT HAIR"), nt("n3", 3.6, "BRAVE SOUL")], hook="IN THIS TOWN...\nA BUTTON GIVES COMPLIMENTS", seed=9)

# 4 fridge (kitchen, night)
write("2026-12-01_fridge-3am", "your fridge holds what you need at 3 AM", "In This Town, Your Fridge Holds Exactly What You Need At 3 AM",
  "In This Town, your fridge always holds the one thing you need at 3 AM. Mine was not food.", "kitchen", "night",
  {"me": P("me", face="worried", acc=["cap"], at=[1.5, -3.2], yaw=0)},
  [beat("In This Town, your fridge holds exactly what you need at 3 AM.", "close", "me", 6, do=[hide("note1"), anim("me", "think", 0.3, 1.8)], sfx=[{"name": "riser", "at": 0}]),
   beat("My neighbor opened hers. A full roast dinner. She cried.", "medium", "me", -6, do=[face("me", "grin"), anim("me", "talk", 0.2, 2.2)]),
   beat("At 3 AM, I opened mine. Hungry. Tired. Hopeful.", "medium", "me", 0, dist=9, do=[face("me", "neutral"), {"who": "me", "at": 0.4, "face": "worried"}, anim("me", "push", 0.6, 1.2)], sfx=[{"name": "creak", "at": 0.8}]),
   beat("Inside was a single note. It said: call your grandma.", "medium", "note1", 0, dist=8, h=4.5, do=[show("note1", 0.2), face("me", "surprised", 0.4)], sfx=[{"name": "ding", "at": 0.3}]),
   beat("I stood there for ten minutes. Then I called.", "medium", "me", 10, do=[hide("note1", 0.1), face("me", "sad", 0.2), anim("me", "phone", 0.4, 3)]),
   beat("In This Town, the fridge doesn't give you what you want. It gives you what's missing.", "close", "me", -8, do=[face("me", "smile")], sfx=[{"name": "success", "at": "60%"}], hold=0.5)],
  props=[{"type": "note", "id": "note1", "at": [1.5, 5.2, -4.4], "yaw": 0, "scale": 2.0, "opts": {"text": "CALL YOUR GRANDMA"}}], hook="IN THIS TOWN...\nYOUR FRIDGE KNOWS", mood="lofi", seed=13)
