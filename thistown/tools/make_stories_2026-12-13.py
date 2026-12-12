import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
def S(sid, rule, title, desc, loc, tm, cast, beats, ask, hook, seed, **kw):
    write(sid, rule, title, desc, loc, tm, cast, beats, ask=ask, hook=hook, seed=seed, **kw)
B = beat

S("2026-12-13_you-voted-snow", "sequel: you voted snow day", "In This Town, You Voted Snow Day. So The Sky Obeyed.",
  "In This Town, you voted snow day, so the sky obeyed. Thanks for voting!", "park", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "mia": P("mia", face="smile", at=[2.8, 3], yaw=-0.3)},
  [B("In This Town, you voted snow day. So the sky listened.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "point", 0.3, 1.2)], sfx=[{"name": "riser", "at": 0}]),
   B("Snowflakes fell. Mia built a snowman. In four seconds.", "medium", ["me", "mia"], 0, dist=11, do=[anim("mia", "cheer", 0.3, 1.6)], sfx=[{"name": "sparkle", "at": 0.3}]),
   B("I tried a snowball. It hit the snowman. He took it personally.", "close", "me", 6, do=[face("me", "shock", 0.6), anim("me", "push", 0.2, 1.0)], sfx=[{"name": "pop", "at": 0.6}]),
   B("The snowman chased us. Slowly. Very slowly. Then he melted.", "wide", ["me", "mia"], 0, do=[anim("me", "run", 0.3, 1.6), anim("mia", "run", 0.3, 1.6)], sfx=[{"name": "whoosh", "at": 0.4}, {"name": "laugh", "at": 1.0}]),
   B("School was cancelled. Thanks, town. You're the best.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Next vote: hot chocolate or snowball fight? Comment A or B.", "a": "cocoa", "b": "fight"}, "IN THIS TOWN...\nYOU VOTED SNOW", 147, weather="snow")

S("2026-12-13_phone-sleeps", "phones go to sleep at nine and cannot be woken", "In This Town, Every Phone Goes To Sleep At Nine And Nothing Can Wake It",
  "In This Town, every phone goes to sleep at nine. Mine fell asleep mid call.", "bedroom", "night",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.2, 1.2], yaw=0.3), "kid": P("kid", name="kid", face="smirk", at=[3, 1.2], yaw=-0.3)},
  [B("In This Town, every phone goes to sleep at nine. And nothing can wake it.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "phone", 0.3, 1.4)], sfx=[{"name": "riser", "at": 0}]),
   B("At eight fifty-nine I was in the middle of a very important game.", "medium", ["me", "kid"], 0, dist=10, do=[anim("me", "phone", 0.2, 1.6), face("me", "grin", 0.3)]),
   B("At nine, my phone yawned. Stretched. And said: goodnight.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.8}]),
   B("I shook it. I begged it. My little brother laughed.", "medium", ["me", "kid"], 0, dist=10, do=[anim("kid", "laugh", 0.3, 1.4), face("me", "cry", 0.4)], sfx=[{"name": "laugh", "at": 0.5}]),
   B("So I read a book. For the first time. It was actually good.", "close", "me", -8, do=[face("me", "smile", 0.3), anim("me", "nod", 0.3, 1.2)], sfx=[{"name": "ding", "at": 0.6}])],
  {"say": "Phone or book tonight? Comment A or B.", "a": "phone", "b": "book"}, "IN THIS TOWN...\nPHONES NEED SLEEP", 150, mood="lofi")

S("2026-12-13_pizza-opinion", "pizza has opinions about toppings", "In This Town, Pizza Has Strong Opinions About Its Toppings",
  "In This Town, pizza has strong opinions about its toppings. I tried pineapple.", "kitchen", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, -3.4], yaw=0.3), "chef": P("chef", name="chef", face="neutral", at=[2.8, -3.4], yaw=-0.3)},
  [B("In This Town, pizza has strong opinions about its toppings.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   B("I put pineapple on it. The pizza slid off the plate. Offended.", "medium", ["me", "chef"], 0, dist=10, do=[anim("me", "shrug", 0.3, 1.2), face("chef", "shock", 0.5)], sfx=[{"name": "record_scratch", "at": 0.5}]),
   B("The chef gasped. The pizza said: I'm calling my mother.", "close", "chef", 6, do=[face("chef", "angry", 0.4), anim("chef", "talk", 0.4, 1.4)], sfx=[{"name": "gasp", "at": 0.4}]),
   B("I apologized. Added extra cheese. The pizza forgave me. Barely.", "medium", ["me", "chef"], 0, dist=10, do=[anim("me", "bow", 0.3, 1.2), face("chef", "smile", 0.6)], sfx=[{"name": "ding", "at": 0.8}]),
   B("Now we're friends. But he still hates olives. Very loudly.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.4)], sfx=[{"name": "laugh", "at": 0.6}])],
  {"say": "Pineapple on pizza? Comment A or B.", "a": "yes", "b": "never"}, "IN THIS TOWN...\nPIZZA HAS OPINIONS", 153)

S("2026-12-13_bench-wifi", "benches have wifi but only for friends", "In This Town, The Park Bench Has Wifi, But Only For Friends",
  "In This Town, the park bench has wifi, but only if two friends sit together. I sat alone.", "park", "sunset",
  {"me": P("me", face="sad", acc=["cap"], at=[-2.8, 3], yaw=0.3), "ben": P("ben", face="smirk", at=[2.8, 3], yaw=-0.3)},
  [B("In This Town, the park bench has wifi. But only if two friends sit on it.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   B("I sat alone. The wifi said: lonely connection. Very slow.", "medium", ["me", "ben"], 0, dist=11, do=[face("me", "sad", 0.3), anim("me", "sad", 0.3, 1.4)], sfx=[{"name": "fail", "at": 0.6}]),
   B("Then Ben sat next to me. Full speed. Instant. Beautiful.", "close", "ben", 6, do=[anim("ben", "wave", 0.3, 1.2), face("ben", "grin", 0.3)], sfx=[{"name": "success", "at": 0.5}]),
   B("We watched videos. The bench played us a song. Cute.", "wide", ["me", "ben"], 0, do=[anim("me", "dance", 0.3, 1.6), anim("ben", "dance", 0.3, 1.6)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("Ben left to get snacks. The wifi died. He came back instantly.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.4)], sfx=[{"name": "laugh", "at": 0.6}])],
  {"say": "Who would you bring to the bench? Comment A or B.", "a": "best friend", "b": "pet"}, "IN THIS TOWN...\nBENCH WIFI NEEDS FRIENDS", 156)
