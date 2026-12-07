"""Tiny helper to write short 'In This Town' stories compactly. Usage: see tools/make_stories_2026-12-01.py"""
import json, os
TAGS = ["shorts", "thistown", "story", "roblox", "robloxstory", "storytime"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def beat(say, cam="medium", on="me", az=0, dist=None, h=None, do=None, sfx=None, fx=None, move=None, hold=None):
    shot = {"cam": cam, "on": on, "az": az}
    if dist: shot["dist"] = dist
    if h: shot["h"] = h
    if move: shot["move"] = move
    b = {"say": say, "shot": shot, "do": do or []}
    if sfx: b["sfx"] = sfx
    if fx: b["fx"] = fx
    if hold: b["hold"] = hold
    return b

def face(who, f, at=0.2): return {"who": who, "at": at, "face": f}
def anim(who, a, at=0.3, dur=1.6): return {"who": who, "at": at, "anim": a, "dur": dur}
def show(who, at=0.0): return {"who": who, "at": at, "show": True}
def hide(who, at=0.0): return {"who": who, "at": at, "hide": True}

def write(sid, rule, title, desc, location, time, cast, beats, props=None, weather="clear", mood="upbeat", seed=3, hook=None, tags=None, world_extra=None, ask=None):
    if ask:  # interactive ending: question to the audience + on-screen A/B vote ({"say":..., "a":..., "b":...})
        beats = list(beats) + [dict(beat(ask["say"], "close", "me", 8, do=[face("me", "grin", 0.3), anim("me", "point", 0.6, 1.2)], sfx=[{"name": "ding", "at": 0.3}], hold=0.3),
                                    top="COMMENT A OR B\nA: %s   B: %s" % (ask["a"], ask["b"]))]
        desc = desc + " Comment A (%s) or B (%s)!" % (ask["a"], ask["b"])
    story = {"id": sid, "topic": "town-rule: " + rule, "title": title, "description": desc + " Follow @animatedthistown for a new story from This Town every day!",
             "hashtags": tags or TAGS, "music": {"mood": mood, "seed": seed, "level": 0.23},
             "world": dict({"location": location, "time": time, "weather": weather, "seed": seed + 10}, **(world_extra or {})),
             "hook_text": hook or "IN THIS TOWN...", "thumb_time": 1.0, "cast": cast, "props": props or [], "beats": beats}
    p = os.path.join(ROOT, "stories", sid + ".json")
    json.dump(story, open(p, "w"), indent=1, ensure_ascii=False)
    n = sum(len(b["say"].split()) for b in beats)
    print(sid, len(beats), "beats", n, "words (~%d s)" % (n / 2.5))
    return p
