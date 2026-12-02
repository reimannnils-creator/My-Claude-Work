import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)
H = lambda item, **k: dict({"item": item, "hand": "right", "pos": [0, -0.2, 0.5], "rot": [0, 1.2, 0], "scale": 1.2}, **k)

# A wave x3 (suburb, day)
write("2026-12-03_four-waves", "wave exactly three times at new neighbors, a fourth wave means they stay forever", "In This Town, A Fourth Wave Means Your Neighbors Stay Forever",
  "In This Town, you wave at new neighbors exactly three times. A fourth wave means they stay forever. My hand slipped.", "suburb", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-3.2, -5.6], yaw=0.3), "mia": P("mia", face="smile", at=[3.2, -5.6], yaw=-0.3)},
  [beat("In This Town, wave at new neighbors exactly three times. A fourth wave means they stay forever.", "close", "me", 8, do=[hide("mia"), face("me", "worried"), anim("me", "think", 0.3, 1.8)], sfx=[{"name": "riser", "at": 0}]),
   beat("A new family moved in next door. I waved. Once. Twice. Three times.", "medium", ["me", "mia"], 0, dist=11, do=[show("mia", 0.1), anim("me", "wave", 0.5, 2.6), face("mia", "smile", 0.6), anim("mia", "wave", 1.0, 1.5)]),
   beat("Perfect. Then my hand slipped. And waved a fourth time.", "close", "me", -8, do=[face("me", "shock", 0.8), anim("me", "wave", 0.9, 1.0), {"who": "me", "at": 1.0, "emote": "!"}], sfx=[{"name": "record_scratch", "at": 1.0}]),
   beat("Boom. The moving truck vanished. Their house grew a garden.", "wide", ["me", "mia"], 0, do=[face("me", "scared", 0.4), face("mia", "grin", 0.8)], fx=[{"name": "flash", "at": 0.5, "dur": 0.3}], sfx=[{"name": "boom", "at": 0.5}, {"name": "sparkle", "at": 1.2}]),
   beat("Mia said: welcome to forever. I said: nice to meet you. Gulp.", "medium", ["me", "mia"], 0, dist=10, do=[anim("mia", "talk", 0.1, 2.0), face("me", "worried", 1.0), anim("me", "shrug", 1.6, 1.2)]),
   beat("In This Town, four waves means forever. Choose your waves wisely.", "close", "me", 8, do=[face("me", "wink"), anim("me", "wave", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nA 4TH WAVE = FOREVER", seed=33)

# B dogs vote (park, day)
write("2026-12-03_dogs-vote", "dogs vote in every election, cats refuse", "In This Town, Dogs Vote In Every Election. Cats Refuse.",
  "In This Town, dogs vote in every election. Cats refuse. This year I ran against my best friend.", "park", "day",
  {"me": P("me", face="grin", acc=["cap"], at=[-3, 3], yaw=0.3), "ben": P("ben", face="grin", at=[3, 3], yaw=-0.3)},
  [beat("In This Town, dogs vote in every election. Cats refuse.", "close", "me", 8, do=[hide("dog1"), hide("cat1"), face("me", "smirk")], sfx=[{"name": "riser", "at": 0}]),
   beat("This year, Ben promised free pizza. I promised free bones.", "medium", ["me", "ben"], 0, dist=11, do=[anim("ben", "point_up", 0.2, 1.4), anim("me", "point", 1.4, 1.2), face("ben", "laugh", 0.6)]),
   beat("Every dog in town showed up. Even Mrs. Pickles' dog, Biscuit.", "wide", ["me", "ben", "dog1"], 0, do=[show("dog1", 0.3)], sfx=[{"name": "pop", "at": 0.3}]),
   beat("The votes came in. Dogs: one hundred percent for me.", "close", "me", -8, do=[face("me", "shock", 0.3), anim("me", "cheer", 0.5, 1.4)], sfx=[{"name": "success", "at": 0.4}]),
   beat("Then the cat walked in, stared at us, and voted for nobody.", "medium", ["me", "ben", "cat1"], 0, dist=12, do=[show("cat1", 0.2), face("ben", "worried", 0.8), face("me", "worried", 0.8)], sfx=[{"name": "stinger", "at": 0.3}]),
   beat("In This Town, dogs decide who wins. Cats decide who's embarrassed.", "close", "me", 8, do=[face("me", "wink"), anim("me", "shrug", 0.4, 1.4)], sfx=[{"name": "laugh", "at": "50%"}], hold=0.4)],
  props=[{"type": "dog", "id": "dog1", "at": [0, 0, 2.2], "yaw": 0.2}, {"type": "cat", "id": "cat1", "at": [5.8, 0, 1.6], "yaw": -1.2}], hook="IN THIS TOWN...\nDOGS VOTE. CATS REFUSE.", seed=36)

# C shadow day off (park, sunset)
write("2026-12-03_shadow-day-off", "your shadow gets one day off a year", "In This Town, Your Shadow Gets One Day Off A Year",
  "In This Town, your shadow takes one day off every year. Mine chose a very relaxing one.", "park", "sunset",
  {"me": P("me", face="worried", acc=["cap"], at=[-3, 3], yaw=0.3), "shadow": P("me", name="shadow", skin="gray", shirt="#1c1c22", pants="#121216", face="smirk", acc=["cap_black", "sunglasses"], graphic={"type": "star", "color": "#444"}, at=[4, 2], yaw=-0.4)},
  [beat("In This Town, your shadow gets one day off a year.", "close", "me", 8, do=[hide("shadow"), face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("Mine chose today. I looked down. Nothing. Just grass.", "medium", "me", 0, dist=10, do=[face("me", "shock", 0.4), anim("me", "shrug", 0.8, 1.4)], sfx=[{"name": "record_scratch", "at": 0.4}]),
   beat("I found it at the park. Wearing sunglasses. Eating ice cream.", "medium", ["me", "shadow"], 0, dist=12, do=[show("shadow", 0.2), {"who": "shadow", "at": 0.3, "hold": H("icecream")}, face("shadow", "grin", 0.5), face("me", "surprised", 0.8)], sfx=[{"name": "pop", "at": 0.2}]),
   beat("I yelled: get back here! It waved. Lazily.", "close", "shadow", 8, do=[anim("shadow", "wave", 0.6, 1.4), face("shadow", "smirk", 0.5)], sfx=[{"name": "laugh", "at": 0.8}]),
   beat("At sunset, it came back. Exhausted. It whispered: you should try vacation.", "medium", ["me", "shadow"], 0, dist=10, do=[{"who": "shadow", "at": 0.1, "walk": [-1.6, 3], "dur": 1.2}, face("shadow", "sleep", 0.9), face("me", "sad", 1.0)]),
   beat("In This Town, even your shadow knows you work too hard.", "close", "me", -8, do=[face("me", "smile"), anim("me", "nod", 0.4, 1.2)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  hook="IN THIS TOWN...\nYOUR SHADOW TAKES A DAY OFF", mood="lofi", seed=39)

# D compliments are money (shop)
write("2026-12-03_compliment-cash", "you can pay for anything with a compliment", "In This Town, You Can Pay For Anything With A Compliment",
  "In This Town, kindness is cash. I tried to buy a pizza with a very lazy compliment.", "shop_inside", "day",
  {"me": P("me", face="smirk", acc=["cap"], at=[-3, -1.2], yaw=0.3), "clerk": P("mia", name="clerk", face="smirk", at=[3, -6.4], yaw=0)},
  [beat("In This Town, you can pay for anything with a compliment.", "close", "me", 8, do=[hide("pz"), face("me", "grin"), anim("me", "point_up", 0.3, 1.4)], sfx=[{"name": "riser", "at": 0}]),
   beat("I wanted a pizza. I told the cashier: nice shirt.", "medium", ["me", "clerk"], 0, dist=7.5, do=[anim("me", "talk", 0.2, 1.4), face("clerk", "neutral", 0.8)]),
   beat("She said: too cheap. That's a one-slice compliment.", "close", "clerk", 6, do=[face("clerk", "smirk", 0.2), anim("clerk", "shake_head", 0.5, 1.4)], sfx=[{"name": "record_scratch", "at": 0.2}]),
   beat("So I upgraded. I said: your smile makes people forget their problems.", "medium", ["me", "clerk"], 0, dist=7.5, do=[face("me", "wink", 0.3), anim("me", "talk", 0.4, 2.2), face("clerk", "surprised", 2.0)]),
   beat("She gave me the whole pizza. A coupon. And a blush.", "medium", ["me", "clerk"], 0, dist=7.5, do=[show("pz", 0.3), face("clerk", "smile", 0.4), {"who": "clerk", "at": 0.6, "emote": "<3"}, face("me", "grin", 0.8)], sfx=[{"name": "ding", "at": 0.3}, {"name": "sparkle", "at": 0.7}]),
   beat("In This Town, kindness is cash. And I'm finally rich.", "close", "me", -8, do=[face("me", "laugh"), anim("me", "cheer", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.4)],
  props=[{"type": "pizza_box", "id": "pz", "at": [0, 3.55, -4], "yaw": 0, "scale": 1.2}], hook="IN THIS TOWN...\nCOMPLIMENTS ARE MONEY", seed=42)
