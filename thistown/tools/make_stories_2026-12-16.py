import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
def S(sid, rule, title, desc, loc, tm, cast, beats, ask, hook, seed, **kw):
    write(sid, rule, title, desc, loc, tm, cast, beats, ask=ask, hook=hook, seed=seed, **kw)
B = beat
OPEN = lambda t: B(t, "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}])


S("2026-12-15_cloud-nametags", "every cloud wears a tiny name tag", "In This Town, Every Cloud Wears A Tiny Name Tag",
  "In This Town, every cloud wears a tiny name tag. Mine is called Gary.", "park", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.8, 3], yaw=0.3), "ben": P("ben", name="ben", face="smirk", at=[2.8, 3], yaw=-0.3)},
  [OPEN("In This Town, every cloud wears a tiny name tag."),
   B("I looked up. A big white cloud said: hi, I'm Gary.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("Gary followed me all day. Even into the bathroom window.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Ben's cloud was called Susan. She rained on his lunch. Twice.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "cower", 0.4, 1.4), face("ben", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now Gary is my best friend. He just forgets to leave.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Gary or Susan? Comment A or B.", "a": "Gary", "b": "Susan"}, "IN THIS TOWN...\nCLOUDS HAVE NAMES", 201)

S("2026-12-15_alarm-please", "the alarm clock only rings if you say please", "In This Town, Your Alarm Clock Only Rings If You Say Please",
  "In This Town, your alarm clock only rings if you say please. I forgot. For a week.", "bedroom", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, 1.2], yaw=0.3), "clock": P("me", name="clock", face="smirk", at=[3, 1.2], yaw=-0.3)},
  [OPEN("In This Town, your alarm clock only rings if you say please."),
   B("Monday I said nothing. The clock stayed silent. I slept till noon.", "medium", ["me", "clock"], 0, dist=10, do=[anim("clock", "shrug", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("Tuesday I yelled: ring! It looked at me. Offended.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Wednesday I whispered: please. It sang an entire opera.", "medium", ["me", "clock"], 0, dist=10, do=[anim("clock", "laugh", 0.4, 1.4), face("clock", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now I say please every night. And thank you. He's sensitive.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Polite alarm or loud alarm? Comment A or B.", "a": "polite", "b": "loud"}, "IN THIS TOWN...\nALARMS WANT MANNERS", 202)

S("2026-12-15_teacher-snacks", "every teacher has a secret snack drawer", "In This Town, Every Teacher Has A Secret Snack Drawer",
  "In This Town, every teacher has a secret snack drawer. I opened one.", "classroom", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, -3.2], yaw=0.3), "teacher": P("grandpa", name="teacher", face="worried", at=[3, -3.6], yaw=-0.3)},
  [OPEN("In This Town, every teacher has a secret snack drawer."),
   B("I needed a pen. I opened the drawer. Cookies. Lots of cookies.", "medium", ["me", "teacher"], 0, dist=10, do=[anim("teacher", "cower", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("The teacher saw me. He went pale. Very quietly he said: sit.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("He gave me one. Then a deal: you never saw this drawer.", "medium", ["me", "teacher"], 0, dist=10, do=[anim("teacher", "talk", 0.4, 1.4), face("teacher", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("I kept the deal. Now I get an A. And a cookie. Friday.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Chocolate cookie or plain cookie? Comment A or B.", "a": "chocolate", "b": "plain"}, "IN THIS TOWN...\nTEACHERS HIDE SNACKS", 203)

S("2026-12-15_door-knocks", "doors knock before you do", "In This Town, Doors Knock Before You Do",
  "In This Town, doors knock before you do. Mine is very polite.", "suburb", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, -5.6], yaw=0.3), "cop": P("cop", name="cop", face="neutral", at=[3.2, -5.6], yaw=-0.3)},
  [OPEN("In This Town, doors knock before you do."),
   B("I walked to my own door. It knocked on itself. Twice.", "medium", ["me", "cop"], 0, dist=10, do=[anim("cop", "shrug", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("Then it said: who is it? I said: it's me, your owner. It said: prove it.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("I sang the song I always hum. The door opened. Smiling.", "medium", ["me", "cop"], 0, dist=10, do=[anim("cop", "laugh", 0.4, 1.4), face("cop", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("The officer next door has the same problem. His door wants a hug.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Polite door or grumpy door? Comment A or B.", "a": "polite", "b": "grumpy"}, "IN THIS TOWN...\nDOORS KNOCK FIRST", 204)

S("2026-12-16_wish-reply", "every birthday wish gets a reply letter", "In This Town, Every Birthday Wish Gets A Reply Letter",
  "In This Town, every birthday wish gets a reply letter. Mine said: maybe next year.", "living_room", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, 2.5], yaw=0.3), "ben": P("ben", name="ben", face="smirk", at=[3, 2.5], yaw=-0.3)},
  [OPEN("In This Town, every birthday wish gets a reply letter."),
   B("I blew out the candles. A letter slid out of the cake. Real paper.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("It said: dear me, a pony is too big. Maybe a very small one.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Ben's letter said: no. Just: no. With a drawing of a frown.", "medium", ["me", "ben"], 0, dist=10, do=[anim("ben", "cower", 0.4, 1.4), face("ben", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("I got a tiny pony. A toy one. It's still the best day ever.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Tiny pony or big robot? Comment A or B.", "a": "pony", "b": "robot"}, "IN THIS TOWN...\nWISHES WRITE BACK", 205)

S("2026-12-16_fridge-light", "the fridge light stays on to keep secrets", "In This Town, The Fridge Light Stays On To Keep Secrets",
  "In This Town, the fridge light stays on to keep secrets. Tonight it told one.", "kitchen", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.2, -3.4], yaw=0.3), "grandpa": P("grandpa", name="grandpa", face="smile", at=[2.8, -3.4], yaw=-0.3)},
  [OPEN("In This Town, the fridge light only stays on to keep secrets."),
   B("At midnight I opened it. The light whispered: your grandpa eats cake here.", "medium", ["me", "grandpa"], 0, dist=10, do=[anim("grandpa", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("I turned around. Grandpa stood there. Fork in hand. Frozen.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("He said: this fridge talks too much. I said: so do you.", "medium", ["me", "grandpa"], 0, dist=10, do=[anim("grandpa", "talk", 0.4, 1.4), face("grandpa", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("We shared the cake. The fridge promised to stay quiet. It won't.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Midnight cake or midnight pizza? Comment A or B.", "a": "cake", "b": "pizza"}, "IN THIS TOWN...\nFRIDGES KEEP SECRETS", 206)

S("2026-12-16_lamps-wink", "every street lamp winks at midnight", "In This Town, Every Street Lamp Winks At Midnight",
  "In This Town, every street lamp winks at midnight. Do not wink back.", "street", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-2.6, -7.4], yaw=0.3), "cop": P("cop", name="cop", face="neutral", at=[3.2, -7.4], yaw=-0.3)},
  [OPEN("In This Town, every street lamp winks at midnight."),
   B("I walked home late. The first lamp winked. I winked back. Mistake.", "medium", ["me", "cop"], 0, dist=10, do=[anim("cop", "shrug", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("All lamps winked. Then they flickered. Then they started dancing.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("The officer said: you winked back? Everyone knows you never do.", "medium", ["me", "cop"], 0, dist=10, do=[anim("cop", "talk", 0.4, 1.4), face("cop", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("Now I hide when I walk home. The lamps wave. I don't.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Dancing lamps or sleepy lamps? Comment A or B.", "a": "dancing", "b": "sleepy"}, "IN THIS TOWN...\nLAMPS WINK AT NIGHT", 207)

S("2026-12-16_shop-change", "the shop gives change in compliments", "In This Town, The Shop Gives Change In Compliments",
  "In This Town, the shop gives change in compliments. I paid with a ten.", "shop_inside", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-3, -1.2], yaw=0.3), "clerk": P("grandpa", name="clerk", face="grin", at=[3, -6.4], yaw=-0.3)},
  [OPEN("In This Town, the shop gives change in compliments."),
   B("I bought gum. One dollar. I paid ten. The clerk smiled.", "medium", ["me", "clerk"], 0, dist=10, do=[anim("clerk", "wave", 0.3, 1.4), face("me", "surprised", 0.5)], sfx=[{"name": "sparkle", "at": 0.4}]),
   B("He gave me nine compliments. Out loud. In a row. I blushed.", "close", "me", 6, do=[face("me", "shock", 0.5), anim("me", "scared", 0.5, 1.2)], sfx=[{"name": "bruh", "at": 0.9}]),
   B("Another customer said: wow, nine? You overpaid. Everyone laughed.", "medium", ["me", "clerk"], 0, dist=10, do=[anim("clerk", "laugh", 0.4, 1.4), face("clerk", "grin", 0.3)], sfx=[{"name": "laugh", "at": 0.8}]),
   B("I left with gum and nine nice words. Best deal ever.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "thumbs", 0.3, 1.2)], sfx=[{"name": "success", "at": "60%"}])],
  {"say": "Gum or candy? Comment A or B.", "a": "gum", "b": "candy"}, "IN THIS TOWN...\nCHANGE IS COMPLIMENTS", 208)
