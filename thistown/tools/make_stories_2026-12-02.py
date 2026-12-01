import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from story_kit import *
P = lambda n, **k: dict({"preset": n, "name": n}, **k)

# 5 school bell forgiven (school, dawn)
write("2026-12-02_forgive-bell", "the school bell rings once a year just for you: you are forgiven", "In This Town, The School Bell Rings Once A Year Just For You",
  "In This Town, the school bell rings once a year only for you. It means you are forgiven. Mine was very loud.", "school", "dawn",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.2, -9], yaw=0.3), "hale": P("teacher", face="neutral", at=[2.6, -9], yaw=-0.3)},
  [beat("In This Town, the school bell rings once a year, just for you. It means you're forgiven.", "close", "me", 8, do=[face("me", "worried"), anim("me", "think", 0.3, 2)], sfx=[{"name": "riser", "at": 0}]),
   beat("Last year, I broke Mrs. Hale's window. With a very expensive soccer ball.", "medium", ["me", "hale"], 0, dist=11, do=[face("me", "scared", 0.8), face("hale", "angry", 0.6), anim("me", "cower", 1.0)], sfx=[{"name": "boom", "at": 0.9}]),
   beat("I waited all year. Every bell made me flinch.", "close", "me", -8, do=[face("me", "worried"), anim("me", "scared", 0.2, 2.0)], sfx=["heartbeat"]),
   beat("Then, one Tuesday morning, the bell rang. Only for me.", "medium", ["me", "hale"], 0, dist=11, do=[face("me", "shock", 0.3), anim("me", "shock", 0.3, 1.2), {"who": "me", "at": 0.5, "emote": "!"}], sfx=[{"name": "alarm", "at": 0.3}], fx=[{"name": "flash", "at": 0.3, "dur": 0.25}]),
   beat("Everyone turned. Mrs. Hale just nodded. Slowly.", "close", "hale", 6, do=[face("hale", "smile", 0.6), anim("hale", "nod", 0.8, 1.4)]),
   beat("In This Town, forgiveness has a sound. And it's way too loud.", "close", "me", -8, do=[face("me", "laugh", 0.3), anim("me", "laugh", 0.3, 1.6)], sfx=[{"name": "success", "at": "60%"}], hold=0.5)],
  hook="IN THIS TOWN...\nTHE BELL RINGS FOR YOU", mood="lofi", seed=21)

# 6 fog returns lost things (street, night, fog)
write("2026-12-02_fog-returns", "the fog returns what you lost at 3 AM", "In This Town, The Fog Returns Something You Lost At 3 AM",
  "In This Town, the fog returns one lost thing every night at 3 AM. Just not always to the right person.", "street", "night",
  {"me": P("me", face="sad", acc=[], at=[-2.6, -7.4], yaw=0.2), "mrs": P("mrs", face="smirk", acc=["cap"], capColor="#2a6f2a", at=[3.2, -7.4], yaw=-0.3)},
  [beat("In This Town, every night at 3 AM, the fog returns something you lost.", "close", "me", 8, do=[hide("mrs"), face("me", "sad")], sfx=[{"name": "riser", "at": 0}]),
   beat("Last week, I lost my favorite cap. I cried a little.", "medium", "me", -6, do=[face("me", "cry", 0.4), anim("me", "cry", 0.4, 2.0)]),
   beat("The fog rolled in. Thick, cold, and weirdly polite.", "wide", ["me", "mrs"], 0, do=[face("me", "worried")], fx=[{"name": "fade_in", "at": 0, "dur": 0.6}]),
   beat("It dropped a cap at my feet. Not mine.", "medium", "me", 8, do=[face("me", "surprised"), anim("me", "shrug", 0.5, 1.4)], sfx=[{"name": "thud", "at": 0.4}]),
   beat("It belonged to Mrs. Pickles. From 1974.", "medium", ["me", "mrs"], 0, dist=11, do=[show("mrs", 0.1), face("mrs", "smirk", 0.5), anim("mrs", "wave", 0.8, 1.4)], sfx=[{"name": "sparkle", "at": 0.6}]),
   beat("In This Town, the fog always returns what you lost. Just not always to you.", "close", "me", -8, do=[face("me", "smirk"), anim("me", "shrug", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.5)],
  weather="fog", hook="IN THIS TOWN...\nTHE FOG RETURNS WHAT YOU LOST", mood="mystery", seed=24)

# 7 nobody says tomorrow (classroom, day)
write("2026-12-02_no-tomorrow", "nobody is allowed to say the word tomorrow", "In This Town, Nobody Is Allowed To Say The Word Tomorrow",
  "In This Town, the word 'tomorrow' is banned. I tried to get around it in class. Creatively.", "classroom", "day",
  {"me": P("me", face="worried", acc=["cap"], at=[-2.4, -3.2], yaw=0.2), "teach": P("teacher", face="neutral", at=[2.6, -3.6], yaw=-0.3)},
  [beat("In This Town, nobody is allowed to say the word tomorrow.", "close", "me", 8, do=[face("me", "worried"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("My teacher asked when my homework would be done. I froze.", "medium", ["me", "teach"], 0, dist=11, do=[face("teach", "angry", 0.3), face("me", "scared", 0.6), anim("me", "cower", 0.8)]),
   beat("I said: the day after today. She gasped.", "close", "teach", 6, do=[face("teach", "shock", 0.8), {"who": "teach", "at": 0.9, "emote": "!"}], sfx=[{"name": "gasp", "at": 0.8}]),
   beat("She screamed: that's the same thing! Detention. For sixty seconds.", "medium", ["me", "teach"], 0, dist=11, do=[face("teach", "angry", 0.1), anim("teach", "point", 0.2, 1.6), anim("me", "facepalm", 1.0)], sfx=[{"name": "bruh", "at": 1.6}]),
   beat("Then she called me creative, and gave me a gold star.", "medium", ["me", "teach"], 0, dist=11, do=[face("teach", "smile", 0.2), face("me", "surprised", 0.6), {"who": "me", "at": 1.2, "emote": "<3"}], sfx=[{"name": "ding", "at": 1.0}]),
   beat("In This Town, you can't say tomorrow. But you can always say later.", "close", "me", -8, do=[face("me", "wink"), anim("me", "thumbs", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.5)],
  world_extra={"frontClear": True}, hook="IN THIS TOWN...\nYOU CAN'T SAY 'TOMORROW'", seed=27)

# 8 coin flip mayor (park, day)
write("2026-12-02_coin-mayor", "the mayor is chosen by a coin flip every Monday", "In This Town, The Mayor Is Chosen By A Coin Flip Every Monday",
  "In This Town, a coin flip picks a new mayor every Monday. This week it was my best friend. Chaos followed.", "park", "day",
  {"me": P("me", face="smirk", acc=["cap"], at=[-2.6, 3], yaw=0.3), "ben": P("ben", face="grin", acc=["crown"], at=[2.6, 3], yaw=-0.3)},
  [beat("In This Town, the mayor is chosen by a coin flip every Monday.", "close", "me", 8, do=[face("me", "smirk"), anim("me", "think", 0.3, 1.6)], sfx=[{"name": "riser", "at": 0}]),
   beat("This Monday, the coin landed on my best friend, Ben.", "medium", ["me", "ben"], 0, dist=11, do=[face("ben", "shock", 0.3), anim("ben", "jump", 0.5, 0.7), anim("ben", "cheer", 1.3, 1.5)], sfx=[{"name": "ding", "at": 0.3}]),
   beat("He put on the crown and said: my first law is pizza Fridays.", "close", "ben", 6, do=[face("ben", "grin"), anim("ben", "point_up", 0.4, 1.6)], sfx=["laugh"]),
   beat("Everyone cheered. Then he added: and I am never wrong.", "medium", ["me", "ben"], 0, dist=11, do=[anim("me", "cheer", 0.2, 1.2), face("ben", "smirk", 1.6), face("me", "worried", 2.0)]),
   beat("By Wednesday, he had banned homework, Mondays, and the word no.", "medium", ["me", "ben"], 0, dist=11, do=[anim("ben", "flex", 0.3, 2.0), anim("me", "facepalm", 0.8, 1.6)], sfx=[{"name": "bruh", "at": 1.5}]),
   beat("In This Town, power lasts one week. Just long enough to be dangerous.", "close", "me", -8, do=[face("me", "wink"), anim("me", "shrug", 0.4, 1.4)], sfx=[{"name": "success", "at": "60%"}], hold=0.5)],
  hook="IN THIS TOWN...\nA COIN PICKS THE MAYOR", seed=30)
