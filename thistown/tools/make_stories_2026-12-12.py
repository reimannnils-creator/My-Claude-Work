import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)

write("2026-12-12_you-voted-laugh", "sequel: you voted laugh, the whole shop now laughs", "In This Town, You Voted Laugh. So The Whole Shop Started Laughing.",
  "In This Town, you voted laugh, so the whole shop started laughing. Free stuff for everyone. Thanks for voting!", "shop_inside", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-3, -1.2], yaw=0.3), "clerk": P("mia", name="clerk", face="laugh", at=[3, -6.4], yaw=0)},
  [beat("In This Town, you voted: laugh. So I came back to the shop.", "close", "me", 8, do=[face("me", "grin"), anim("me", "wave", 0.3, 1.2)], sfx=[{"name": "riser", "at": 0}]),
   beat("I told one joke. The clerk laughed. Then the customers laughed.", "medium", ["me", "clerk"], 0, dist=11, do=[anim("me", "talk", 0.2, 1.4), anim("clerk", "laugh", 0.6, 1.4)], sfx=[{"name": "laugh", "at": 0.7}]),
   beat("Soon the whole shop was laughing. Prices dropped. Again. And again.", "wide", ["me", "clerk"], 0, do=[anim("me", "laugh", 0.3, 1.6), face("clerk", "laugh", 0.3)], sfx=[{"name": "success", "at": 0.5}, {"name": "laugh", "at": 0.8}]),
   beat("Everything cost zero. The clerk paid me to stay.", "close", "clerk", 6, do=[anim("clerk", "cheer", 0.3, 1.4), face("clerk", "grin", 0.3)], sfx=[{"name": "ding", "at": 0.5}]),
   beat("You made this happen. Thanks for voting, town.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "sparkle", "at": 0.5}])],
  ask={"say": "Next joke: dad joke or silly joke? Comment A or B.", "a": "dad", "b": "silly"}, hook="IN THIS TOWN...\nYOU VOTED LAUGH", seed=135)

write("2026-12-12_pocket-weather", "pockets carry tiny weather", "In This Town, Every Pocket Carries Its Own Tiny Weather",
  "In This Town, every pocket carries its own tiny weather. Mine was a very small storm.", "park", "day",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.8, 3], yaw=0.3), "mia": P("mia", face="smile", at=[2.8, 3], yaw=-0.3)},
  [beat("In This Town, every pocket carries its own tiny weather.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Mia's pocket had sunshine. Warm. Cozy. Perfect for gloves.", "medium", ["me", "mia"], 0, dist=11, do=[anim("mia", "cheer", 0.3, 1.6), face("mia", "grin", 0.3)], sfx=[{"name": "sparkle", "at": 0.4}]),
   beat("Mine had a storm. Thunder. Rain. Tiny lightning on my phone.", "close", "me", 6, do=[face("me", "scared", 0.3), anim("me", "cower", 0.4, 1.4)], sfx=[{"name": "thunder", "at": 0.5}]),
   beat("Mia said: you're just in a mood. I said: no, I'm just wet.", "medium", ["me", "mia"], 0, dist=11, do=[anim("mia", "talk", 0.3, 1.4), face("me", "sad", 0.5)], sfx=[{"name": "laugh", "at": 0.9}]),
   beat("We swapped pockets. Now she's soaked and I'm very warm.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.4)], sfx=[{"name": "success", "at": "60%"}])],
  ask={"say": "Sunshine or snow in your pocket? Comment A or B.", "a": "sun", "b": "snow"}, hook="IN THIS TOWN...\nPOCKETS HAVE WEATHER", seed=138)

write("2026-12-12_stairs-count", "the stairs count your steps and give a prize", "In This Town, The Stairs Count Your Steps And Give A Prize At One Hundred",
  "In This Town, the stairs count your steps and give a prize at one hundred. I kept losing count.", "suburb", "day",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.8, -5.6], yaw=0.3), "ben": P("ben", face="smirk", at=[3, -5.6], yaw=-0.3)},
  [beat("In This Town, the stairs count your steps and give a prize at one hundred.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I climbed. Ninety-nine steps. Almost there. Then I sneezed.", "medium", ["me", "ben"], 0, dist=11, do=[anim("me", "walk", 0.2, 1.6), face("me", "shock", 0.9)], sfx=[{"name": "pop", "at": 0.9}]),
   beat("The stairs said: back to zero. Ben laughed so hard he cried.", "close", "ben", 6, do=[anim("ben", "laugh", 0.3, 1.4), face("ben", "laugh", 0.3)], sfx=[{"name": "fail", "at": 0.3}, {"name": "laugh", "at": 0.7}]),
   beat("I tried again. Slowly. Silently. Holding my nose.", "medium", ["me", "ben"], 0, dist=11, do=[anim("me", "sneak", 0.2, 1.8), face("me", "worried", 0.3)]),
   beat("One hundred. The prize was a trophy. It said: nice try.", "close", "me", -8, do=[face("me", "facepalm", 0.3), anim("me", "facepalm", 0.3, 1.4)], sfx=[{"name": "bruh", "at": 0.8}])],
  ask={"say": "Stairs or elevator? Comment A or B.", "a": "stairs", "b": "elevator"}, hook="IN THIS TOWN...\nSTAIRS COUNT YOUR STEPS", seed=141)

write("2026-12-12_book-gossip", "books whisper gossip when nobody is looking", "In This Town, Books Whisper Gossip When Nobody Is Looking",
  "In This Town, books whisper gossip when nobody is looking. I heard something about the dictionary.", "classroom", "day",
  {"me": P("me", face="smirk", acc=["cap"], at=[-2.4, -3.2], yaw=0.2), "teacher": P("teacher", name="teacher", face="neutral", at=[2.8, -3.6], yaw=-0.3)},
  [beat("In This Town, books whisper gossip when nobody is looking.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I stayed very still. And listened. The math book whispered first.", "medium", ["me", "teacher"], 0, dist=10, do=[anim("me", "sneak", 0.2, 1.8), face("me", "surprised", 0.7)]),
   beat("It said: the dictionary doesn't know what half its words mean.", "close", "me", 6, do=[face("me", "shock", 0.4), {"who": "me", "at": 0.5, "emote": "!"}], sfx=[{"name": "gasp", "at": 0.5}]),
   beat("The teacher walked in. All the books went silent. Fake innocent.", "medium", ["me", "teacher"], 0, dist=10, do=[face("teacher", "worried", 0.3), anim("teacher", "talk", 0.4, 1.4)], sfx=[{"name": "record_scratch", "at": 0.3}]),
   beat("I said nothing. But I'm never trusting an encyclopedia again.", "close", "me", -8, do=[face("me", "smirk", 0.3), anim("me", "shrug", 0.3, 1.2)], sfx=[{"name": "laugh", "at": 0.8}])],
  ask={"say": "Would you listen to the books? Comment A or B.", "a": "yes", "b": "no"}, hook="IN THIS TOWN...\nBOOKS GOSSIP", seed=144)
