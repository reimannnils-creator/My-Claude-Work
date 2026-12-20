import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
def S(sid, rule, title, desc, loc, tm, cast, beats, ask, hook, seed, **kw):
    write(sid, rule, title, desc, loc, tm, cast, beats, ask=ask, hook=hook, seed=seed, **kw)
B = beat
OPEN = lambda t: B(t, "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}])





S("2026-12-20_squirrel-taxes", "squirrels collect taxes in acorns", "In This Town, Squirrels Collect Taxes In Acorns",
  "In This Town, squirrels collect taxes in acorns. I owe three.", "park", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "ben": P("ben", name="ben", face="smirk", at=[2.8, 3], yaw=-0.3)},
  [OPEN("In This Town, squirrels collect taxes in acorns."),
   B("A squirrel stopped me. He had a tiny clipboard. He said: you owe three acorns.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I had zero. He wrote it down. Very slowly. Very judgy.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Ben paid with a pinecone. The squirrel accepted. Pinecones are premium.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "laugh", 0.4, 1.4), face("ben", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now I carry acorns everywhere. Taxes are tough. But the squirrel waves.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Acorns or pinecones? Comment A or B.", "a": "acorns", "b": "pinecones"}, "IN THIS TOWN...\nSQUIRRELS COLLECT TAXES", 501)

S("2026-12-20_shadow-sunday", "your shadow takes sundays off", "In This Town, Your Shadow Takes Sundays Off",
  "In This Town, your shadow takes Sundays off. Mine went to the beach.", "bedroom", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, 1.2], yaw=0.3), "shadow": P("me", name="shadow", face="wink", at=[3, 1.2], yaw=-0.3)},
  [OPEN("In This Town, your shadow takes Sundays off."),
   B("I woke up on Sunday. My floor was bright. No shadow. Just a note: back Monday.", "medium", ["me", "shadow"], 0, dist=10, do=[anim("shadow", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I walked outside alone. Every sunny spot felt weirdly empty.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Monday he came back. Sandy. With a tiny tan. And a souvenir.", "medium", ["me", "shadow"], 0, dist=10, do=[anim("shadow", "laugh", 0.4, 1.4), face("shadow", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now I send him postcards. He sends back a wave. Best shadow ever.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Beach or mountains? Comment A or B.", "a": "beach", "b": "mountains"}, "IN THIS TOWN...\nSHADOWS GET SUNDAYS", 502)

S("2026-12-20_kettle-song", "the kettle whistles your favorite song", "In This Town, The Kettle Whistles Your Favorite Song",
  "In This Town, the kettle whistles your favorite song. Mine is terrible at it.", "kitchen", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, -3.4], yaw=0.3), "grandpa": P("grandpa", name="grandpa", face="smile", at=[2.8, -3.4], yaw=-0.3)},
  [OPEN("In This Town, the kettle whistles your favorite song."),
   B("I boiled water. The kettle started whistling. It was supposed to be my song.", "medium", ["me", "grandpa"], 0, dist=10, do=[anim("grandpa", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("It sounded like a sad pigeon. Grandpa said: that's the high note.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("He tried to help. He hummed along. Now two sad pigeons.", "medium", ["me", "grandpa"], 0, dist=10, do=[anim("grandpa", "laugh", 0.4, 1.4), face("grandpa", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("The kettle practiced all week. Now it's actually good. I'm proud.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Pop song or old song? Comment A or B.", "a": "pop", "b": "old"}, "IN THIS TOWN...\nKETTLES WHISTLE SONGS", 503)

S("2026-12-20_desk-message", "every desk keeps a message from last year", "In This Town, Every Desk Keeps A Message From Last Year",
  "In This Town, every desk keeps a message from last year. Mine was rude.", "classroom", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, -3.2], yaw=0.3), "teacher": P("grandpa", name="teacher", face="worried", at=[3, -3.6], yaw=-0.3)},
  [OPEN("In This Town, every desk keeps a message from last year."),
   B("I sat down. Tiny words glowed on the wood: this seat is cursed. Good luck.", "medium", ["me", "teacher"], 0, dist=10, do=[anim("teacher", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I leaned closer. More words: but the window seat is amazing.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("The teacher said: whoever wrote that, thank you. He sat there himself.", "medium", ["me", "teacher"], 0, dist=10, do=[anim("teacher", "laugh", 0.4, 1.4), face("teacher", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("I wrote my own message. Be kind to the next one. And bring snacks.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Window seat or back seat? Comment A or B.", "a": "window", "b": "back"}, "IN THIS TOWN...\nDESKS LEAVE MESSAGES", 504)
