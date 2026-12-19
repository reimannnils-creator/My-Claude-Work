import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
def S(sid, rule, title, desc, loc, tm, cast, beats, ask, hook, seed, **kw):
    write(sid, rule, title, desc, loc, tm, cast, beats, ask=ask, hook=hook, seed=seed, **kw)
B = beat
OPEN = lambda t: B(t, "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}])




S("2026-12-19_crosswalk-thanks", "crosswalk stripes say thank you", "In This Town, Crosswalk Stripes Say Thank You When You Cross",
  "In This Town, crosswalk stripes say thank you when you cross. I got greedy.", "street", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, -7.4], yaw=0.3), "dan": P("cop", name="dan", face="neutral", at=[3.2, -7.4], yaw=-0.3)},
  [OPEN("In This Town, crosswalk stripes say thank you when you cross."),
   B("I crossed once. A tiny voice said: thanks. I crossed again. Thanks again.", "medium", ["me", "dan"], 0, dist=10, do=[anim("dan", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("So I crossed fifty times. The stripes got tired. They said: please stop.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("The officer saw it all. He said: you are officially annoying the road.", "medium", ["me", "dan"], 0, dist=10, do=[anim("dan", "laugh", 0.4, 1.4), face("dan", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now I cross once. Politely. The road waves back. Slowly.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Polite road or sassy road? Comment A or B.", "a": "polite", "b": "sassy"}, "IN THIS TOWN...\nROADS SAY THANKS", 401)

S("2026-12-19_couch-nap", "your couch remembers your best nap", "In This Town, Your Couch Remembers Your Best Nap",
  "In This Town, your couch remembers your best nap. And replays it.", "living_room", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, 2.5], yaw=0.3), "ben": P("ben", name="ben", face="smirk", at=[3, 2.5], yaw=-0.3)},
  [OPEN("In This Town, your couch remembers your best nap."),
   B("I sat down tired. The couch hummed. Suddenly I was in my best nap ever.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("Ben sat next to me. He got my nap too. We dreamed the same pizza.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Then we woke up at the same time. Same yawn. Same drool. Gross.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "laugh", 0.4, 1.4), face("ben", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now we share the couch every Saturday. The couch charges snacks.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Pizza dream or cake dream? Comment A or B.", "a": "pizza", "b": "cake"}, "IN THIS TOWN...\nCOUCHES REPLAY NAPS", 402)

S("2026-12-19_mailbox-favorite", "every mailbox has a favorite letter", "In This Town, Every Mailbox Has A Favorite Letter",
  "In This Town, every mailbox has a favorite letter. Mine loves the letter S.", "suburb", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, -5.6], yaw=0.3), "dan": P("cop", name="dan", face="neutral", at=[3.2, -5.6], yaw=-0.3)},
  [OPEN("In This Town, every mailbox has a favorite letter."),
   B("I opened my mailbox. Only letters starting with S. Nothing else. Sandwich ads. Socks.", "medium", ["me", "dan"], 0, dist=10, do=[anim("dan", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I asked why. It said: S is smooth. The rest are a bit pointy.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("The officer's mailbox only likes O. He gets round things. Donuts. Mostly.", "medium", ["me", "dan"], 0, dist=10, do=[anim("dan", "laugh", 0.4, 1.4), face("dan", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("I wrote to the mailbox. Dear Sir. It sent me a gift. Sparkles.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Letter S or letter O? Comment A or B.", "a": "S", "b": "O"}, "IN THIS TOWN...\nMAILBOXES HAVE FAVORITES", 403)

S("2026-12-19_shop-cat-boss", "the shop cat is the real boss", "In This Town, The Shop Cat Is The Real Boss",
  "In This Town, the shop cat is the real boss. The clerk just works there.", "shop_inside", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-3, -1.2], yaw=0.3), "clerk": P("grandpa", name="clerk", face="worried", at=[3, -6.4], yaw=-0.3)},
  [OPEN("In This Town, the shop cat is the real boss."),
   B("I asked for a discount. The clerk looked at the cat. The cat blinked once.", "medium", ["me", "clerk"], 0, dist=10, do=[anim("clerk", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("The clerk said: sorry. Boss said no. I said: the cat? He said: obviously.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("I brought a fish. The cat nodded. Ten percent off. Instantly.", "medium", ["me", "clerk"], 0, dist=10, do=[anim("clerk", "laugh", 0.4, 1.4), face("clerk", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now I visit twice a week. The cat knows me. I work for fish.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Cat boss or dog boss? Comment A or B.", "a": "cat", "b": "dog"}, "IN THIS TOWN...\nTHE CAT IS THE BOSS", 404)
