import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)

write("2026-12-07_monday-person", "every Monday walks around as a person", "In This Town, Every Monday Walks Around As A Person. Nobody Likes Him.",
  "In This Town, every Monday walks around as a person. He's grumpy, he's loud, and he ate my cereal.", "street", "day",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.8, -7.4], yaw=0.3), "monday": P("punk", name="monday", skin="gray", shirt="#555a66", pants="#2c2c34", face="angry", hair={"style": "messy", "color": "gray"}, graphic={"type": "text", "text": "MON", "color": "#ffffff", "size": 0.12}, at=[3.2, -7.4], yaw=-0.3)},
  [beat("In This Town, every Monday walks around as a person. Nobody likes him.", "close", "me", 8, do=[hide("monday"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Monday showed up at my door at six AM. With a terrible attitude.", "medium", ["me", "monday"], 0, dist=10, do=[show("monday", 0.2), face("monday", "angry", 0.3), anim("monday", "point", 0.5, 1.4), face("me", "shock", 0.8)], sfx=[{"name": "stinger", "at": 0.3}]),
   beat("He ate my cereal. Turned off my alarm. Told me: you're welcome.", "close", "monday", 6, do=[face("monday", "smirk", 0.3), anim("monday", "shrug", 0.8, 1.2)], sfx=[{"name": "bruh", "at": 1.6}]),
   beat("At school, he slowed down the clock. Math lasted five hours.", "medium", ["me", "monday"], 0, dist=10, do=[anim("me", "sad", 0.2, 2.0), anim("monday", "laugh", 0.3, 1.6)]),
   beat("That night I said: Monday, you're awful. He teared up. He whispered: I know.", "close", "monday", -6, do=[face("monday", "cry", 0.6), anim("monday", "cry", 0.6, 1.6)], sfx=[{"name": "heartbeat", "at": 0.4}]),
   beat("In This Town, even Mondays need a friend. Mine now brings pancakes.", "medium", ["me", "monday"], 0, dist=10, do=[face("monday", "smile", 0.3), face("me", "grin", 0.3), anim("me", "cheer", 0.6, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nMONDAY IS A PERSON", seed=84)

write("2026-12-07_borrow-luck", "you can borrow someone's luck for one minute", "In This Town, You Can Borrow Someone's Luck For Exactly One Minute",
  "In This Town, you can borrow a friend's luck for exactly one minute. I used it for one penalty kick.", "park", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "mia": P("mia", face="smile", at=[2.8, 3], yaw=-0.3)},
  [beat("In This Town, you can borrow someone's luck for exactly one minute.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I borrowed Mia's luck. Just for one penalty kick.", "medium", ["me", "mia"], 0, dist=11, do=[anim("me", "wave", 0.3, 1.0), face("mia", "worried", 0.8)], sfx=[{"name": "sparkle", "at": 0.6}]),
   beat("The ball hit a tree, bounced off a bird, and scored.", "close", "me", -8, do=[face("me", "shock", 0.5), anim("me", "cheer", 0.7, 1.4)], sfx=[{"name": "ding", "at": 0.6}, {"name": "success", "at": 1.0}]),
   beat("Mia, now unlucky, sat on a wet bench. Then dropped her ice cream.", "medium", ["me", "mia"], 0, dist=11, do=[face("mia", "sad", 0.3), anim("mia", "facepalm", 0.6, 1.4)], sfx=[{"name": "splash", "at": 1.0}]),
   beat("I gave it back. She stared at me and said: pizza's on you.", "close", "mia", 6, do=[face("mia", "smirk", 0.3), anim("mia", "point", 0.8, 1.2)], sfx=[{"name": "laugh", "at": 1.2}]),
   beat("In This Town, luck is free. Friendship costs a pizza.", "close", "me", 8, do=[face("me", "wink"), anim("me", "shrug", 0.4, 1.2)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nLUCK CAN BE BORROWED", seed=87)

write("2026-12-07_story-book", "bedtime stories read themselves if you fall asleep first", "In This Town, Never Fall Asleep Before The Bedtime Book Does",
  "In This Town, if you fall asleep during a bedtime story, the book keeps reading by itself. And rewrites the ending.", "bedroom", "night",
  {"me": P("me", face="worried", acc=[], at=[-2, 1.2], yaw=0.3), "kid": P("kid", name="kid", face="smile", at=[3, 1.2], yaw=-0.3)},
  [beat("In This Town, if you fall asleep first, the bedtime story keeps reading itself.", "close", "me", 8, do=[hide("bk"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I was reading to my little brother. I was so sleepy.", "medium", ["me", "kid"], 0, dist=10, do=[face("me", "sleep", 0.8), face("kid", "smile", 0.2)]),
   beat("I dozed off. The book kept going. In a spooky voice.", "close", "me", -8, do=[face("me", "sleep"), anim("me", "sleep", 0.3, 2.0), show("bk", 0.4)], sfx=[{"name": "creak", "at": 0.5}, {"name": "stinger", "at": 0.8}]),
   beat("It changed the ending. The dragon became a vegetarian.", "medium", ["me", "kid"], 0, dist=10, do=[face("kid", "laugh", 0.3), anim("kid", "cheer", 0.5, 1.4)], sfx=[{"name": "laugh", "at": 0.5}]),
   beat("I woke up. The book winked at me. I think it wants a raise.", "close", "me", 8, do=[face("me", "shock", 0.3), anim("me", "shock", 0.3, 1.0)], sfx=[{"name": "sparkle", "at": 0.6}]),
   beat("In This Town, never fall asleep before the book does.", "close", "me", -8, do=[face("me", "wink"), anim("me", "nod", 0.4, 1.2)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  props=[{"type": "book", "id": "bk", "at": [0.5, 3.6, 0.4], "yaw": 0, "scale": 1.6}], hook="IN THIS TOWN...\nBOOKS READ THEMSELVES", mood="lofi", seed=90)

write("2026-12-07_sorry-trees", "the forest only lets you in if you apologize to the trees", "In This Town, The Forest Only Opens If You Say Sorry To The Trees",
  "In This Town, the forest only lets you in if you apologize to the trees. I kicked one in second grade.", "forest", "night",
  {"me": P("me", face="worried", acc=["cap"], at=[0, 9], yaw=0)},
  [beat("In This Town, the forest only opens if you say sorry to the trees.", "close", "me", 8, do=[face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("In second grade, I kicked a tree. It remembered.", "medium", "me", 0, dist=10, do=[face("me", "sad", 0.3), anim("me", "sad", 0.4, 1.6)], sfx=[{"name": "thud", "at": 0.3}]),
   beat("The path closed. The branches crossed like arms.", "wide", "me", 0, do=[face("me", "scared", 0.3), anim("me", "scared", 0.3, 1.6)], fx=[{"name": "shake", "at": 0.4, "dur": 0.5, "amp": 0.25}], sfx=[{"name": "creak", "at": 0.4}]),
   beat("I said: sorry, tree. I really mean it.", "close", "me", -8, do=[face("me", "sad", 0.3), anim("me", "bow", 0.4, 1.4)]),
   beat("The leaves rustled. The path opened. An acorn dropped on my head.", "medium", "me", 0, dist=9, do=[face("me", "surprised", 0.3), anim("me", "shock", 0.8, 1.0)], sfx=[{"name": "sparkle", "at": 0.4}, {"name": "pop", "at": 1.0}]),
   beat("In This Town, nature forgives. But it keeps score.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "shrug", 0.4, 1.2)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  weather="fog", hook="IN THIS TOWN...\nSAY SORRY TO TREES", mood="mystery", seed=93)
