import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)

write("2026-12-11_toast-jump", "toast only pops up if you say good morning", "In This Town, Your Toaster Only Works If You Say Good Morning",
  "In This Town, your toaster only works if you say good morning. I'm not a morning person.", "kitchen", "day",
  {"me": P("me", face="angry", acc=["cap"], at=[-2.2, -3.4], yaw=0.3), "grandpa": P("grandpa", face="smile", at=[2.8, -3.4], yaw=-0.3)},
  [beat("In This Town, your toaster only works if you say good morning.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I grumbled: morning. Nothing happened. The toaster stared at me.", "medium", ["me", "grandpa"], 0, dist=10, do=[face("me", "angry", 0.3), anim("me", "shrug", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.8}]),
   beat("Grandpa said it sweetly. Toast flew out. Perfect. Golden.", "close", "grandpa", 6, do=[anim("grandpa", "cheer", 0.4, 1.4), face("grandpa", "grin", 0.3)], sfx=[{"name": "pop", "at": 0.5}, {"name": "success", "at": 0.7}]),
   beat("I tried again. With a smile. The toaster gave me a thumbs up.", "medium", ["me", "grandpa"], 0, dist=10, do=[face("me", "grin", 0.3), anim("me", "thumbs", 0.5, 1.2)], sfx=[{"name": "ding", "at": 0.6}]),
   beat("Now I'm the nicest guy in the morning. Because of toast.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.4)], sfx=[{"name": "laugh", "at": 0.6}])],
  ask={"say": "Toast or cereal in this town? Comment A or B.", "a": "toast", "b": "cereal"}, hook="IN THIS TOWN...\nTOASTERS WANT MANNERS", seed=123)

write("2026-12-11_late-bus-clock", "the clock gives you ten extra minutes if you ask nicely", "In This Town, Every Clock Gives You Ten Extra Minutes If You Ask Nicely",
  "In This Town, every clock gives you ten extra minutes if you ask nicely. I was very late for school.", "street", "day",
  {"me": P("me", face="scared", acc=["cap"], at=[-2.6, -7.4], yaw=0.3), "dan": P("cop", name="dan", face="neutral", at=[3.2, -7.4], yaw=-0.3)},
  [beat("In This Town, every clock gives you ten extra minutes if you ask nicely.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I was late. Super late. I yelled at the town clock: give me time!", "medium", ["me", "dan"], 0, dist=11, do=[anim("me", "scared", 0.2, 1.4), face("me", "angry", 0.3)], sfx=[{"name": "bruh", "at": 0.9}]),
   beat("Nothing. The officer shook his head. He said: try please.", "close", "dan", 6, do=[anim("dan", "talk", 0.3, 1.4), face("dan", "smirk", 0.3)], sfx=[{"name": "record_scratch", "at": 0.3}]),
   beat("I said: please, dear clock. It went ding. Ten extra minutes.", "wide", ["me", "dan"], 0, do=[face("me", "grin", 0.3), anim("me", "bow", 0.3, 1.2)], fx=[{"name": "flash", "at": 0.5, "dur": 0.3}], sfx=[{"name": "sparkle", "at": 0.5}, {"name": "ding", "at": 0.7}]),
   beat("I made it to class. Early. The teacher fainted.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "cheer", 0.3, 1.4)], sfx=[{"name": "laugh", "at": 0.8}])],
  ask={"say": "What would you do with ten extra minutes? Comment A or B.", "a": "sleep", "b": "snack"}, hook="IN THIS TOWN...\nCLOCKS GIVE YOU TIME", seed=126)

write("2026-12-11_shadow-race", "your shadow races you home", "In This Town, Your Shadow Races You Home Every Night",
  "In This Town, your shadow races you home every night. Mine always wins.", "park", "sunset",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "mia": P("mia", face="smile", at=[2.8, 3], yaw=-0.3)},
  [beat("In This Town, your shadow races you home every night.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Mine always wins. He doesn't even get tired. Show-off.", "medium", ["me", "mia"], 0, dist=11, do=[anim("me", "run", 0.2, 1.6), face("me", "worried", 0.5)], sfx=[{"name": "whoosh", "at": 0.3}]),
   beat("Mia's shadow is slower. Because she keeps stopping for snacks.", "close", "mia", 6, do=[face("mia", "grin", 0.3), anim("mia", "shrug", 0.4, 1.2)], sfx=[{"name": "laugh", "at": 0.8}]),
   beat("Tonight I trained. Stretching. Running. Jumping. My shadow laughed.", "wide", ["me", "mia"], 0, do=[anim("me", "jump", 0.2, 1.4), face("me", "angry", 0.4)], sfx=[{"name": "bruh", "at": 0.9}]),
   beat("I lost again. By one second. Next time, I'm taking a shortcut.", "close", "me", -8, do=[face("me", "smirk", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "ding", "at": 0.5}])],
  ask={"say": "Would you race your shadow? Comment A or B.", "a": "yes", "b": "no"}, hook="IN THIS TOWN...\nYOUR SHADOW RACES YOU", seed=129)

write("2026-12-11_snow-day-bell", "the school bell rings snow days when the town is happy", "In This Town, School Is Cancelled Whenever The Whole Town Is Happy",
  "In This Town, school is cancelled whenever the whole town is happy at the same time. We tried everything.", "classroom", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.4, -3.2], yaw=0.2), "teacher": P("teacher", name="teacher", face="neutral", at=[2.8, -3.6], yaw=-0.3)},
  [beat("In This Town, school is cancelled whenever the whole town is happy at once.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("So we organized it. Everybody smiled. Everybody danced.", "medium", ["me", "teacher"], 0, dist=10, do=[anim("me", "dance", 0.2, 1.8), face("teacher", "neutral", 0.3)], sfx=[{"name": "success", "at": 0.4}]),
   beat("Almost there. Then Mr. Grumble sneezed. Meter dropped.", "close", "teacher", 6, do=[face("teacher", "angry", 0.4), anim("teacher", "talk", 0.4, 1.4)], sfx=[{"name": "fail", "at": 0.5}]),
   beat("We gave him a cookie. He smiled. For one second.", "medium", ["me", "teacher"], 0, dist=10, do=[face("teacher", "smile", 0.5), anim("me", "cheer", 0.5, 1.4)], sfx=[{"name": "ding", "at": 0.6}]),
   beat("The bell rang. School cancelled. Mr. Grumble went home. Smiling.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.4)], sfx=[{"name": "success", "at": "60%"}])],
  ask={"say": "Snow day or sunny day? Comment A or B.", "a": "snow", "b": "sun"}, hook="IN THIS TOWN...\nHAPPY TOWN = NO SCHOOL", seed=132)
