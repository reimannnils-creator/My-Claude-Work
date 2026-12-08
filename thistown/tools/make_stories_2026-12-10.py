import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)

write("2026-12-10_umbrella-friend", "an umbrella follows you only if you share it", "In This Town, Your Umbrella Only Follows You If You Share It",
  "In This Town, your umbrella only follows you if you share it. Mine followed Ben all day.", "street", "day",
  {"me": P("me", face="sad", acc=["cap"], at=[-2.6, -7.4], yaw=0.3), "ben": P("ben", face="smirk", at=[3.2, -7.4], yaw=-0.3)},
  [beat("In This Town, your umbrella only follows you if you share it.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("It started raining. My umbrella floated over to Ben. Rude.", "medium", ["me", "ben"], 0, dist=11, do=[face("me", "shock", 0.4), anim("ben", "cheer", 0.4, 1.4)], sfx=[{"name": "whoosh", "at": 0.4}]),
   beat("I got soaked. Ben stayed dry. He said: nice weather.", "close", "ben", 6, do=[face("ben", "grin", 0.3), anim("ben", "talk", 0.3, 1.4)], sfx=[{"name": "laugh", "at": 0.9}]),
   beat("Then he felt bad. He shared it. The umbrella got bigger.", "wide", ["me", "ben"], 0, do=[anim("ben", "wave", 0.3, 1.2), face("me", "smile", 0.5)], sfx=[{"name": "sparkle", "at": 0.5}]),
   beat("Now we walk everywhere together. Under one big umbrella.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.4)], sfx=[{"name": "success", "at": "60%"}])],
  ask={"say": "Share your umbrella or keep it? Comment A or B.", "a": "share", "b": "keep"}, hook="IN THIS TOWN...\nUMBRELLAS CHOOSE SIDES", mood="lofi", seed=111)

write("2026-12-10_echo-park", "echoes answer with the truth", "In This Town, The Park Echo Answers With The Truth",
  "In This Town, the echo in the park answers with the truth. I asked it one question.", "park", "sunset",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "mia": P("mia", face="smile", at=[2.8, 3], yaw=-0.3)},
  [beat("In This Town, the echo in the park answers with the truth.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I shouted: am I good at singing? The echo said: no.", "medium", ["me", "mia"], 0, dist=11, do=[anim("me", "talk", 0.2, 1.4), face("me", "shock", 0.9)], sfx=[{"name": "bruh", "at": 0.9}]),
   beat("Mia tried. She shouted: does he like me? The echo said: yes.", "close", "mia", 6, do=[anim("mia", "talk", 0.2, 1.4), face("mia", "surprised", 0.9)], sfx=[{"name": "ding", "at": 0.9}]),
   beat("She blushed. I blushed. The echo said: awkward.", "wide", ["me", "mia"], 0, do=[face("mia", "worried", 0.3), face("me", "worried", 0.3), anim("me", "cower", 0.4, 1.4)], sfx=[{"name": "laugh", "at": 0.8}]),
   beat("We ran home. The echo kept laughing. For an hour.", "close", "me", -8, do=[face("me", "facepalm", 0.3), anim("me", "facepalm", 0.3, 1.4)], sfx=[{"name": "laugh", "at": 0.5}])],
  ask={"say": "Would you ask the echo something? Comment A or B.", "a": "yes", "b": "no way"}, hook="IN THIS TOWN...\nTHE ECHO TELLS THE TRUTH", seed=114)

write("2026-12-10_homework-cat", "pets do your homework if you feed them", "In This Town, Your Cat Does Your Homework If You Feed It On Time",
  "In This Town, your cat does your homework if you feed it on time. I was ten minutes late.", "bedroom", "night",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.2, 1.2], yaw=0.3), "kid": P("kid", name="kid", face="smirk", at=[3, 1.2], yaw=-0.3)},
  [beat("In This Town, your cat does your homework if you feed it on time.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I fed him ten minutes late. He stared at me. Judging.", "medium", ["me", "kid"], 0, dist=10, do=[face("me", "worried", 0.3), anim("me", "cower", 0.4, 1.4)], sfx=[{"name": "bruh", "at": 0.6}]),
   beat("He did my homework. Every answer was: meow.", "close", "kid", 6, do=[anim("kid", "talk", 0.3, 1.4), face("kid", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.9}]),
   beat("The teacher gave me an A. For creativity. I'm not sure why.", "wide", ["me", "kid"], 0, do=[anim("me", "cheer", 0.4, 1.4), face("me", "shock", 0.4)], sfx=[{"name": "success", "at": 0.5}]),
   beat("Now I feed him early. Every day. With fancy treats.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "ding", "at": 0.5}])],
  ask={"say": "Would you trust a cat with your homework? Comment A or B.", "a": "yes", "b": "no"}, hook="IN THIS TOWN...\nCATS DO HOMEWORK", mood="lofi", seed=117)

write("2026-12-10_shop-price", "prices in the shop change with your mood", "In This Town, Everything In The Shop Costs Less If You Laugh",
  "In This Town, everything in the shop costs less if you laugh. I tried to fake it.", "shop_inside", "day",
  {"me": P("me", face="smirk", acc=["cap"], at=[-3, -1.2], yaw=0.3), "clerk": P("mia", name="clerk", face="neutral", at=[3, -6.4], yaw=0)},
  [beat("In This Town, everything in the shop costs less if you laugh.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I tried a fake laugh. Ha. Ha. Ha. The clerk didn't move.", "medium", ["me", "clerk"], 0, dist=11, do=[anim("me", "laugh", 0.2, 1.4), face("clerk", "neutral", 0.3)], sfx=[{"name": "record_scratch", "at": 1.0}]),
   beat("The price went up. Fake laughs cost extra.", "close", "clerk", 6, do=[face("clerk", "smirk", 0.3), anim("clerk", "shrug", 0.4, 1.2)], sfx=[{"name": "fail", "at": 0.5}]),
   beat("Then I remembered a joke. A real one. I laughed so hard I cried.", "wide", ["me", "clerk"], 0, do=[face("me", "laugh", 0.2), anim("me", "laugh", 0.2, 1.6)], sfx=[{"name": "laugh", "at": 0.3}]),
   beat("Everything was free. The clerk even gave me a bag. Laughing.", "close", "me", -8, do=[face("me", "grin", 0.3), anim("me", "cheer", 0.3, 1.4)], sfx=[{"name": "success", "at": "60%"}])],
  ask={"say": "Would you rather laugh or pay? Comment A or B.", "a": "laugh", "b": "pay"}, hook="IN THIS TOWN...\nLAUGHING MAKES IT FREE", seed=120)
