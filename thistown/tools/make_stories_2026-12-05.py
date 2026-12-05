import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
N = lambda i, x, y, z, t, s=1.6: {"type": "note", "id": i, "at": [x, y, z], "yaw": 0, "scale": s, "opts": {"text": t}}

# ============ DEC 5 ============
# 1 crosswalk smile (street, day)
write("2026-12-05_smile-crosswalk", "the crosswalk only turns green if you smile first", "In This Town, The Crosswalk Only Turns Green If You Smile First",
  "In This Town, the crosswalk only turns green when you smile. A real smile. I was having a bad morning.", "street", "day",
  {"me": P("me", face="angry", acc=["cap"], at=[-2.6, -7.4], yaw=0.3), "dan": P("cop", name="dan", face="neutral", at=[3.2, -7.4], yaw=-0.3)},
  [beat("In This Town, the crosswalk only turns green if you smile first.", "close", "me", 8, do=[face("me", "angry"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I woke up grumpy. Spilled my cereal. Stepped in a puddle.", "medium", ["me", "dan"], 0, dist=10, do=[face("me", "angry", 0.2), anim("me", "facepalm", 0.8, 1.2)]),
   beat("The light stayed red. I tried a fake smile. Still red.", "close", "me", -8, do=[face("me", "grin", 0.3), face("me", "worried", 1.2)], sfx=[{"name": "bruh", "at": 1.4}]),
   beat("Officer Dan crossed his arms. He whispered: it knows.", "close", "dan", 6, do=[face("dan", "neutral", 0.2), anim("dan", "point", 0.6, 1.2)]),
   beat("So I thought about pizza. A real smile finally happened.", "medium", ["me", "dan"], 0, dist=10, do=[face("me", "laugh", 0.6), {"who": "me", "at": 0.8, "emote": "<3"}], sfx=[{"name": "ding", "at": 0.7}, {"name": "sparkle", "at": 0.9}]),
   beat("In This Town, even traffic lights need good vibes.", "close", "me", 8, do=[face("me", "wink"), anim("me", "thumbs", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nCROSSWALKS WANT A SMILE", seed=60)

# 2 phone truth (bedroom, night)
write("2026-12-05_phone-truth", "your phone tells you one honest answer a day", "In This Town, Your Phone Tells You One Honest Answer Per Day",
  "In This Town, your phone answers exactly one question honestly every day. I wasted mine.", "bedroom", "night",
  {"me": P("me", face="smirk", acc=["cap"], at=[-1.8, 1.2], yaw=0.2), "mia": P("mia", face="grin", at=[3, 1.2], yaw=-0.3)},
  [beat("In This Town, your phone tells you one honest answer per day.", "close", "me", 8, do=[hide("mia"), {"who": "me", "at": 0.2, "hold": {"item": "phone", "hand": "right", "pos": [0, -0.2, 0.5], "rot": [0, 1.2, 0], "scale": 1.4}}, face("me", "smirk")], sfx=[{"name": "riser", "at": 0}]),
   beat("My first question was important. Does my new haircut look good?", "medium", "me", 8, do=[anim("me", "phone", 0.2, 2.4), face("me", "grin", 0.4)]),
   beat("The phone buzzed. One word. No.", "close", "me", -8, do=[face("me", "shock", 0.4), anim("me", "shock", 0.4, 1.0)], sfx=[{"name": "record_scratch", "at": 0.4}]),
   beat("Mia walked in and laughed so hard she fell over.", "wide", ["me", "mia"], 0, do=[show("mia", 0.1), anim("mia", "laugh", 0.3, 1.8), face("me", "sad", 0.8)], sfx=[{"name": "laugh", "at": 0.4}]),
   beat("I got one more try. I asked: does Mia like me?", "close", "me", 8, do=[face("me", "worried", 0.2)], sfx=[{"name": "heartbeat", "at": 0.3}]),
   beat("The phone said: ask her yourself. I hate this town.", "medium", ["me", "mia"], 0, dist=10, do=[face("me", "facepalm", 0.3), anim("me", "facepalm", 0.4, 1.2), face("mia", "wink", 1.0)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nYOUR PHONE TELLS THE TRUTH", mood="lofi", seed=63)

# 3 fountain wish costs a memory (park, sunset)
write("2026-12-05_wish-fountain", "the fountain grants wishes but charges one memory", "In This Town, The Fountain Grants Any Wish. It Just Charges A Memory.",
  "In This Town, the fountain grants any wish, but it charges one memory. I made a very bad trade.", "park", "sunset",
  {"me": P("me", face="grin", acc=["cap"], at=[3, -0.5], yaw=0.2), "ben": P("ben", face="smile", at=[-1.5, 2], yaw=0.5)},
  [beat("In This Town, the fountain grants any wish. But it charges one memory.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I had a huge test. So I wished for a perfect score.", "medium", ["me", "ben"], 0, dist=11, do=[anim("me", "pray", 0.3, 2.0), face("ben", "worried", 0.6)]),
   beat("The fountain glowed. Something left my head. Poof.", "close", "me", -8, do=[face("me", "shock", 0.4)], fx=[{"name": "flash", "at": 0.5, "dur": 0.4}], sfx=[{"name": "sparkle", "at": 0.5}, {"name": "whoosh", "at": 0.6}]),
   beat("I got an A plus. But I forgot what pizza tastes like.", "medium", ["me", "ben"], 0, dist=10, do=[face("me", "sad", 0.4), anim("me", "sad", 0.4, 1.6), face("ben", "shock", 1.0)], sfx=[{"name": "bruh", "at": 1.4}]),
   beat("Ben handed me a slice. I took one bite and cried.", "close", "me", 8, do=[face("me", "cry", 0.4), anim("me", "cry", 0.4, 1.6)], sfx=[{"name": "ding", "at": 0.3}]),
   beat("In This Town, wishes are cheap. Pizza memories are priceless.", "close", "me", -8, do=[face("me", "laugh"), anim("me", "cheer", 0.3, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nWISHES COST A MEMORY", mood="mystery", seed=66)

# 4 chalk truth (classroom, day)
write("2026-12-05_truth-chalk", "the teacher's chalk only writes the truth", "In This Town, The Teacher's Chalk Only Writes The Truth",
  "In This Town, the teacher's chalk only writes the truth. I tried to explain why my homework was late.", "classroom", "day",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.6, -3.2], yaw=0.2), "teach": P("teacher", name="teach", face="neutral", at=[2.8, -3.6], yaw=-0.3)},
  [beat("In This Town, the teacher's chalk only writes the truth.", "close", "me", 8, do=[hide("t1"), hide("t2"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("My homework was late. I told her my dog ate it.", "medium", ["me", "teach"], 0, dist=10, do=[face("me", "grin", 0.2), anim("me", "talk", 0.3, 1.6), face("teach", "angry", 1.2)]),
   beat("The chalk floated up and wrote: he has no dog.", "medium", ["me", "teach"], 0, dist=10, do=[show("t1", 0.4), face("me", "shock", 0.6)], sfx=[{"name": "ding", "at": 0.4}]),
   beat("I said: fine, I forgot. The chalk wrote: and played games.", "close", "me", -8, do=[face("me", "sad", 0.2), show("t2", 1.2)], sfx=[{"name": "record_scratch", "at": 1.2}]),
   beat("She sighed and said: finally, someone honest.", "close", "teach", 6, do=[face("teach", "smile", 0.4), anim("teach", "nod", 0.6, 1.2)]),
   beat("In This Town, the chalk wins. But honesty gets extra time.", "close", "me", 8, do=[face("me", "wink"), anim("me", "thumbs", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  props=[N("t1", 0, 6.0, -6.6, "HE HAS NO DOG", 2.0), N("t2", 0, 6.0, -6.6, "AND PLAYED GAMES", 2.0)], world_extra={"frontClear": True}, hook="IN THIS TOWN...\nCHALK ONLY WRITES TRUTH", seed=69)

# ============ DEC 6 ============
# 5 house named gary (suburb, sunset)
write("2026-12-06_house-gary", "every house has a name and opinions", "In This Town, Every House Has A Name. Mine Is Gary.",
  "In This Town, every house has a name and an opinion. Mine is Gary, and he has a lot to say.", "suburb", "sunset",
  {"me": P("me", face="smirk", acc=["cap"], at=[-2.8, -5.6], yaw=0.3)},
  [beat("In This Town, every house has a name. Mine is Gary.", "close", "me", 8, do=[hide("g1"), hide("g2"), hide("g3"), face("me", "grin"), anim("me", "point", 0.4, 1.2)], sfx=[{"name": "riser", "at": 0}]),
   beat("I came home late. Gary was waiting. He was not happy.", "medium", "me", 0, dist=11, do=[face("me", "worried", 0.3), show("g1", 0.6)], sfx=[{"name": "stinger", "at": 0.6}]),
   beat("He said: wipe your feet. I said: I did. He said: again.", "close", "me", 8, do=[face("me", "shock", 0.3), show("g2", 0.9), hide("g1", 0.9)], sfx=[{"name": "bruh", "at": 1.0}]),
   beat("Then he turned on the porch light. Like a spotlight. Just for me.", "medium", "me", 0, dist=10, do=[face("me", "scared", 0.3), hide("g2", 0.3), show("g3", 0.4)], sfx=[{"name": "alarm", "at": 0.4}]),
   beat("I apologized. The door opened by itself. Warm cookies inside.", "wide", "me", 0, do=[face("me", "surprised", 0.3), anim("me", "bow", 0.4, 1.4)], sfx=[{"name": "sparkle", "at": 1.0}]),
   beat("In This Town, houses aren't homes until they like you.", "close", "me", -8, do=[face("me", "smile"), anim("me", "nod", 0.4, 1.2)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  props=[N("g1", -2.8, 6.2, -7.4, "WIPE YOUR FEET", 1.8), N("g2", -2.8, 6.2, -7.4, "AGAIN.", 1.8), N("g3", -2.8, 6.2, -7.4, "I'M WATCHING YOU", 1.8)], hook="IN THIS TOWN...\nHOUSES HAVE OPINIONS", mood="lofi", seed=72)

# 6 bus says hi (street, day)
write("2026-12-06_bus-hi", "a bus only drives when every passenger says hi", "In This Town, The Bus Only Drives If Every Passenger Says Hi",
  "In This Town, the bus won't move until every passenger says hi to the driver. Ben forgot.", "street", "day",
  {"me": P("me", face="smile", acc=["cap"], at=[-3.6, -7.4], yaw=0.3), "ben": P("ben", face="worried", at=[0.4, -7.4], yaw=0), "driver": P("chef", name="driver", face="angry", acc=[], at=[4.2, -7.4], yaw=-0.3)},
  [beat("In This Town, the bus only drives if every passenger says hi.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "wave", 0.3, 1.4)], sfx=[{"name": "riser", "at": 0}]),
   beat("I said hi. Mia said hi. Even the grandma said hi.", "medium", ["me", "ben", "driver"], 0, dist=11, do=[anim("me", "wave", 0.2, 1.4), face("driver", "neutral", 0.4)]),
   beat("Ben just stared at his phone. The bus did not move.", "close", "ben", 6, do=[face("ben", "worried", 0.2), anim("ben", "phone", 0.2, 2.0)], sfx=[{"name": "heartbeat", "at": 0.3}]),
   beat("Ten minutes later, the driver was still glaring. Ben mumbled: hey.", "medium", ["ben", "driver"], 0, dist=10, do=[face("driver", "angry", 0.2), anim("ben", "wave", 1.2, 1.0), face("ben", "sad", 1.0)]),
   beat("The driver said: louder. Ben screamed: HI! Everyone clapped.", "wide", ["me", "ben", "driver"], 0, do=[anim("ben", "cheer", 0.4, 1.4), anim("me", "cheer", 0.6, 1.4), face("driver", "grin", 0.6)], sfx=[{"name": "laugh", "at": 0.5}, {"name": "horn", "at": 1.2}]),
   beat("In This Town, politeness is the fuel.", "close", "me", 8, do=[face("me", "wink"), anim("me", "thumbs", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nBUSES NEED A 'HI'", seed=75)

# 7 homework pet (school dawn)
write("2026-12-06_homework-pet", "ignored homework turns into a pet", "In This Town, Homework You Ignore Turns Into A Pet",
  "In This Town, if you ignore your homework long enough, it turns into a pet. Mine is a very needy dog.", "school", "dawn",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.4, -9], yaw=0.3)},
  [beat("In This Town, homework you ignore turns into a pet.", "close", "me", 8, do=[hide("hw"), hide("nt"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I ignored my math homework for exactly one week.", "medium", "me", 0, dist=10, do=[face("me", "smirk", 0.2), anim("me", "shrug", 0.4, 1.4)]),
   beat("Monday morning, something scratched at my door.", "close", "me", -8, do=[face("me", "surprised", 0.4)], sfx=[{"name": "knock", "at": 0.3}, {"name": "creak", "at": 0.9}]),
   beat("A tiny dog made of numbers, wagging its pencil tail.", "wide", ["me", "hw"], 0, dist=12, do=[show("hw", 0.2), show("nt", 0.2), face("me", "shock", 0.4)], sfx=[{"name": "pop", "at": 0.2}, {"name": "sparkle", "at": 0.5}]),
   beat("It followed me to school. It chewed up my worksheet. Yes, really.", "medium", ["me", "hw"], 0, dist=11, do=[anim("me", "walk", 0.2, 1.6), face("me", "grin", 0.8)], sfx=[{"name": "laugh", "at": 1.2}]),
   beat("In This Town, you can't avoid homework. You can only adopt it.", "close", "me", 8, do=[face("me", "wink"), anim("me", "shrug", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  props=[{"type": "dog", "id": "hw", "at": [-0.4, 0, -6.6], "yaw": 0.2, "scale": 0.8}, N("nt", -0.4, 4.6, -6.6, "2 + 2 = WOOF", 1.5)], hook="IN THIS TOWN...\nHOMEWORK BECOMES A PET", seed=78)

# 8 sofa swallows remotes (living room, night)
write("2026-12-06_sofa-remotes", "the sofa swallows one remote a year", "In This Town, The Sofa Swallows Exactly One Remote Every Year",
  "In This Town, every sofa swallows one remote a year. I found out how many our sofa has swallowed.", "living_room", "night",
  {"me": P("me", face="worried", acc=["cap"], at=[0, 1.6], yaw=0), "kid": P("kid", name="kid", face="grin", at=[5, 1.8], yaw=-0.4)},
  [beat("In This Town, every sofa swallows exactly one remote a year.", "close", "me", 8, do=[hide("r1"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("I lost the remote. So I reached into the sofa.", "medium", "me", 0, dist=9, do=[face("me", "worried", 0.2), anim("me", "push", 0.4, 1.6)], sfx=[{"name": "creak", "at": 0.5}]),
   beat("My hand found one remote. Then another. Then forty more.", "close", "me", -8, do=[face("me", "shock", 0.6), anim("me", "shock", 0.6, 1.2)], sfx=[{"name": "gasp", "at": 0.6}]),
   beat("There was a remote from nineteen eighty-three. Still blinking.", "medium", ["me", "r1"], 0, dist=9, do=[show("r1", 0.2), face("me", "surprised", 0.4)], sfx=[{"name": "ding", "at": 0.3}]),
   beat("My little brother yelled: finders keepers! He took them all.", "wide", ["me", "kid"], 0, do=[anim("kid", "cheer", 0.3, 1.6), face("kid", "laugh", 0.3), face("me", "facepalm", 0.8)], sfx=[{"name": "laugh", "at": 0.4}]),
   beat("In This Town, sofas have bank accounts. Nobody asks about interest.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "shrug", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  props=[N("r1", 1.4, 3.6, -0.6, "LOST: REMOTE #41 (1983)", 1.6)], hook="IN THIS TOWN...\nSOFAS SWALLOW REMOTES", mood="lofi", seed=81)
