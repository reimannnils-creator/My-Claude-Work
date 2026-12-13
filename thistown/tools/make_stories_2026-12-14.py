import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
def S(sid, rule, title, desc, loc, tm, cast, beats, ask, hook, seed, **kw):
    write(sid, rule, title, desc, loc, tm, cast, beats, ask=ask, hook=hook, seed=seed, **kw)
B = beat
OPEN = lambda t: B(t, "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}])

S("2026-12-14_lost-sock-town", "lost socks live in a secret town", "In This Town, Every Lost Sock Moves To A Secret Town",
  "In This Town, every lost sock moves to a secret town under the washing machine. I visited.", "kitchen", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, -3.4], yaw=0.3), "grandpa": P("grandpa", face="smile", at=[2.8, -3.4], yaw=-0.3)},
  [OPEN("In This Town, every lost sock moves to a secret town under the washing machine."),
   B("I crawled in. Tiny houses. Tiny streets. A very tiny mayor.", "medium", ["me", "grandpa"], 0, dist=10, do=[anim("me", "sneak", 0.2, 1.8), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("The mayor said: you lost your left sock in March. We love him here.", "close", "grandpa", 6, do=[anim("grandpa", "talk", 0.3, 1.6), face("grandpa", "grin", 0.3)], sfx=[{"name": "laugh", "at": 1.0}]),
   B("I asked for it back. They said: he has a job now. Sock puppet.", "medium", ["me", "grandpa"], 0, dist=10, do=[face("me", "shock", 0.5), anim("me", "shrug", 0.6, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("I left him there. Now I wear two different socks. Proudly.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Matching socks or mismatched? Comment A or B.", "a": "matching", "b": "mismatched"}, "IN THIS TOWN...\nLOST SOCKS HAVE A TOWN", 159)

S("2026-12-14_birthday-shadow-cake", "your shadow gets a slice of cake too", "In This Town, Your Shadow Gets A Slice Of Every Birthday Cake",
  "In This Town, your shadow gets a slice of every birthday cake. Mine is greedy.", "living_room", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, 2.5], yaw=0.3), "ben": P("ben", face="smirk", at=[3, 2.5], yaw=-0.3)},
  [OPEN("In This Town, your shadow gets a slice of every birthday cake."),
   B("Ben cut the cake. One slice for me. One for my shadow.", "medium", ["me", "ben"], 0, dist=11, do=[anim("ben", "cheer", 0.3, 1.4), anim("me", "cheer", 0.4, 1.4)], sfx=[{"name": "ding", "at": 0.4}]),
   B("My shadow ate his slice. Then mine. Then Ben's.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "pop", "at": 0.6}, {"name": "bruh", "at": 1.0}]),
   B("Ben tried to hide the rest. The shadow found it. Instantly.", "medium", ["me", "ben"], 0, dist=11, do=[anim("ben", "cower", 0.3, 1.4), face("ben", "worried", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("We ordered a second cake. Just for the shadow. Peace.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Chocolate or vanilla cake? Comment A or B.", "a": "chocolate", "b": "vanilla"}, "IN THIS TOWN...\nSHADOWS WANT CAKE", 162)

S("2026-12-14_bus-driver-jokes", "the bus driver only starts after one joke", "In This Town, The Bus Only Starts After You Tell The Driver A Joke",
  "In This Town, the bus only starts after you tell the driver a joke. I only know bad ones.", "street", "day",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.6, -7.4], yaw=0.3), "dan": P("cop", name="dan", face="neutral", at=[3.2, -7.4], yaw=-0.3)},
  [OPEN("In This Town, the bus only starts after you tell the driver a joke."),
   B("I said: why did the chicken cross the road? The driver didn't move.", "medium", ["me", "dan"], 0, dist=11, do=[anim("me", "talk", 0.2, 1.6), face("dan", "neutral", 0.3)], sfx=[{"name": "record_scratch", "at": 1.2}]),
   B("Everyone behind me groaned. The bus even honked. Sarcastically.", "close", "dan", 6, do=[face("dan", "smirk", 0.3), anim("dan", "shrug", 0.4, 1.2)], sfx=[{"name": "fail", "at": 0.5}]),
   B("So I made one up. About a bus that was late. He laughed.", "medium", ["me", "dan"], 0, dist=11, do=[anim("dan", "laugh", 0.5, 1.4), face("me", "grin", 0.4)], sfx=[{"name": "laugh", "at": 0.7}]),
   B("The bus started. Everyone clapped. I was late anyway.", "close", "me", -8, do=[face("me", "facepalm", 0.3), anim("me", "facepalm", 0.3, 1.4)], sfx=[{"name": "success", "at": 0.5}])],
  {"say": "Dad jokes or silly jokes? Comment A or B.", "a": "dad", "b": "silly"}, "IN THIS TOWN...\nBUSES NEED JOKES", 165)

S("2026-12-14_mirror-compliment", "the mirror only says one nice thing a day", "In This Town, Your Mirror Says One Nice Thing Per Day. Choose Wisely.",
  "In This Town, your mirror says one nice thing per day. Mine used it before breakfast.", "bedroom", "day",
  {"me": P("me", face="smirk", acc=["cap"], at=[-2.2, 1.2], yaw=0.3), "mirror": P("me", name="mirror", skin="yellow", shirt="#1f6fd0", face="grin", at=[3, 1.2], yaw=-0.3)},
  [OPEN("In This Town, your mirror says one nice thing per day."),
   B("I woke up. The mirror said: nice hair. Before I even combed it.", "medium", ["me", "mirror"], 0, dist=10, do=[face("mirror", "wink", 0.4), face("me", "surprised", 0.5)], sfx=[{"name": "ding", "at": 0.5}]),
   B("That was it. All day. Nothing. Not even a thumbs up.", "close", "me", 6, do=[face("me", "sad", 0.4), anim("me", "sad", 0.4, 1.4)], sfx=[{"name": "fail", "at": 0.6}]),
   B("At night I asked: any more? He said: you look tired.", "medium", ["me", "mirror"], 0, dist=10, do=[face("mirror", "smirk", 0.4), anim("mirror", "shrug", 0.5, 1.2)], sfx=[{"name": "laugh", "at": 0.9}]),
   B("Mirrors have no filter. But I still love him. Mostly.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.4)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Honest mirror or nice mirror? Comment A or B.", "a": "honest", "b": "nice"}, "IN THIS TOWN...\nMIRRORS GIVE ONE COMPLIMENT", 168, mood="lofi")
