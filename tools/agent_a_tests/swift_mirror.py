"""Python-Gegenstück der Swift-Logik aus Domain/ (LeagueEngine, AnswerJudge, LessonBuilder), Zeile für Zeile nach dem Swift-Code.
Wird mit den Ausgaben des HTML-Prototyps (js_reference.js) verglichen: compare_domain.py."""
import math, re, unicodedata
M32 = 0xFFFFFFFF

def utf16(s):
    b = s.encode('utf-16-le'); return [b[i] | (b[i + 1] << 8) for i in range(0, len(b), 2)]

def round_half_up(v):  # Swift: Double.rounded() für positive Werte
    f = math.floor(v); return int(f + (1 if v - f >= 0.5 else 0))

# ---------------- LeagueEngine
def hash_(s):
    h = 2166136261
    for u in utf16(s):
        h ^= u; h = (h * 16777619) & M32
    return h

class Rng:
    def __init__(self, seed): self.a = seed & M32
    def next(self):
        self.a = (self.a + 0x6D2B79F5) & M32
        t = self.a
        t = ((t ^ (t >> 15)) * (t | 1)) & M32
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & M32)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296.0

def shuffled(names, r):
    a = list(names); i = len(a) - 1
    while i > 0:
        j = int(math.floor(r.next() * (i + 1))); a[i], a[j] = a[j], a[i]; i -= 1
    return a

def league_bots(tier, week, bot_names):
    r = Rng(hash_(f"bv|{week}|{tier}")); names = shuffled(bot_names, r); base = float(16 + tier * 8); out = []
    for name in names[:29]:
        pf = 0.3 + r.next() * 1.6; c = int(math.floor(r.next() * 5)); daily = []
        for _ in range(7):
            if r.next() < 0.12: daily.append(0)
            else:
                v = base * pf * (0.5 + r.next()); daily.append(round_half_up(v))
        out.append({'name': name, 'c': c, 'av': hash_(name) % 10, 'daily': daily})
    return out

def bot_xp(b, f):
    s = 0.0
    for i, d in enumerate(b['daily']): s += float(d) * max(0.0, min(1.0, f - float(i)))
    return round_half_up(s)

def collate_key(name):  # Näherung an ICU „de“
    d = unicodedata.normalize('NFD', name); d = ''.join(c for c in d if not unicodedata.combining(c))
    return (d.casefold(), name)

def sort_rows(rows):
    return sorted(rows, key=lambda r: (-r['xp'], 0 if r['me'] else 1, collate_key(r['name'])))

def standings(tier, week, f, my_xp, my_name, bot_names):
    rows = [{'name': b['name'], 'xp': bot_xp(b, f), 'me': False, 'av': b['av']} for b in league_bots(tier, week, bot_names)]
    rows.append({'name': my_name or 'Du', 'xp': my_xp, 'me': True, 'av': 10}); return sort_rows(rows)

def board_rows(kind, my_streak, my_xp, my_name, bot_names):
    serie = (kind == 'serie'); r = Rng(hash_('bv|board|' + ('serie' if serie else 'gesamt'))); names = shuffled(bot_names, r); rows = []
    for name in names[:29]:
        v = r.next()
        xp = 2 + int(math.floor(math.pow(v, 1.8) * 118)) if serie else 150 + int(math.floor(math.pow(v, 1.6) * 6500))
        rows.append({'name': name, 'xp': xp, 'me': False, 'av': hash_(name) % 10})
    rows.append({'name': my_name or 'Du', 'xp': my_streak if serie else my_xp, 'me': True, 'av': 10}); return sort_rows(rows)

def rolled(lg, week_key, tier_count, my_name, bot_names):
    if lg['week'] == week_key: return lg, False
    if lg['week']:
        rows = standings(lg['tier'], lg['week'], 7.0, lg['xp'], my_name, bot_names)
        rank = [i for i, r in enumerate(rows) if r['me']][0] + 1; to = lg['tier']
        if lg['xp'] > 0 and rank <= 10 and to < tier_count - 1: to += 1
        elif (lg['xp'] == 0 or rank >= 26) and to > 0: to -= 1
        return {'tier': to, 'week': week_key, 'xp': 0, 'result': {'from': lg['tier'], 'to': to, 'rank': rank, 'xp': lg['xp']}}, to > lg['tier']
    return {'tier': 0, 'week': week_key, 'xp': 0, 'result': None}, False

# ---------------- AnswerJudge
DROPPED = set('„“”"\'’‘.,!?;:()[]°')
def norm(s):
    low = unicodedata.normalize('NFC', s.lower()); kept = ''.join(c for c in low if c not in DROPPED)
    return ' '.join(kept.split())
def fold(s):
    d = unicodedata.normalize('NFD', s); d = ''.join(c for c in d if not (0x0300 <= ord(c) <= 0x036F)); return d.replace('ß', 'ss')
ARTS = {'to', 'the', 'a', 'an', 'der', 'die', 'das', 'ein', 'eine'}
def strip_art(s):
    for i, c in enumerate(s):
        if c.isspace():
            if s[:i] in ARTS: return s[i:].lstrip()
            return s
    return s
def alts(s):
    parts, cur = [], ''
    for ch in s:
        if ch in '/;': parts.append(cur); cur = ''
        else: cur += ch
    parts.append(cur); return [x for x in (norm(p) for p in parts) if x]
def lev(a, b):
    x, y = utf16(a), utf16(b); m, n = len(x), len(y)
    if m == 0: return n
    if n == 0: return m
    prev = list(range(n + 1))
    for i in range(1, m + 1):
        cur = [i] + [0] * n
        for j in range(1, n + 1): cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (0 if x[i - 1] == y[j - 1] else 1))
        prev = cur
    return prev[n]
def judge(target, inp):
    x = norm(inp)
    if not x: return 'no'
    t = alts(target); sx = strip_art(x)
    if x in t or any(strip_art(v) == sx for v in t): return 'ok'
    fx = fold(sx)
    if any(fold(strip_art(v)) == fx for v in t): return 'typo'
    if any(len(utf16(fold(strip_art(v)))) >= 5 and lev(fold(strip_art(v)), fx) <= 1 for v in t): return 'typo'
    return 'no'

# ---------------- LessonBuilder
class LB:
    def __init__(self, pool_for, can_hear, mic, rng):
        self.pool_for, self.can_hear, self.mic, self.r = pool_for, can_hear, mic, rng
    def rnd(self, n): return int(math.floor(self.r.next() * n)) if n > 1 else 0
    def chance(self): return self.r.next()
    def shuffle(self, a):
        x = list(a); i = len(x) - 1
        while i > 0:
            j = self.rnd(i + 1)
            if j != i: x[i], x[j] = x[j], x[i]
            i -= 1
        return x
    @staticmethod
    def typable(c): return not c.get('nt') and len(utf16(c['a'])) <= 28
    @staticmethod
    def stem_of(a):
        s = a
        for i, ch in enumerate(a):
            if ch.isspace():
                if a[:i].lower() in ('to', 'the', 'a', 'an'): s = a[i:]
                break
        return s.strip()
    @staticmethod
    def sent_tokens(c):
        ex = c.get('ex')
        return ex[0].split() if ex and ex[0] else []
    @staticmethod
    def can_build(c):
        t = LB.sent_tokens(c); return c['k'] == 'vocab' and 3 <= len(t) <= 8
    @staticmethod
    def cloze_of(c):
        ex = c.get('ex')
        if c['k'] != 'vocab' or not ex or not ex[0]: return None
        stem = LB.stem_of(c['a'])
        if not stem: return None
        s = ex[0]; low = s.lower(); sl = stem.lower(); start = 0
        while True:
            i = low.find(sl, start)
            if i < 0: return None
            before_ok = i == 0 or not (s[i - 1].isalpha() or s[i - 1] in "’'")
            end = i + len(sl); after_ok = end >= len(s) or not s[end].isalpha()
            if before_ok and after_ok: return {'pre': s[:i], 'word': s[i:end], 'post': s[end:]}
            start = i + 1
    def mc_opts(self, c, d):
        f = 'b' if d == 'ab' else 'a'; seen = {norm(c[f])}; out = [{'id': c['id'], 'text': c[f]}]
        for x in self.shuffle([x for x in self.pool_for(c) if x['id'] != c['id']]):
            if len(out) >= 4: break
            v = norm(x[f])
            if v not in seen: seen.add(v); out.append({'id': x['id'], 'text': x[f]})
        return self.shuffle(out)
    def cloze_opts(self, c):
        is_verb = lambda x: x['a'].lower().startswith('to '); verb = is_verb(c); stem = LB.stem_of(c['a']); seen = {norm(stem)}
        out = [{'id': c['id'], 'text': stem}]
        pool = self.shuffle([x for x in self.pool_for(c) if x['id'] != c['id']])
        for x in [p for p in pool if is_verb(p) == verb] + [p for p in pool if is_verb(p) != verb]:
            if len(out) >= 4: break
            s = LB.stem_of(x['a']); v = norm(s)
            if v not in seen and len(utf16(s)) <= 24: seen.add(v); out.append({'id': x['id'], 'text': s})
        return self.shuffle(out)
    def mcq(self, c, d):
        o = self.mc_opts(c, d)
        if len(o) >= 2: return {'t': 'mc', 'c': c, 'dir': d, 'opts': o}
        if LB.typable(c): return {'t': 'type', 'c': c, 'dir': 'ab'}
        return {'t': 'intro', 'cards': [c]}
    def hearq(self, c):
        if not (self.can_hear(c) and c.get('tts')): return None
        o = self.mc_opts(c, 'ab'); return {'t': 'mc', 'c': c, 'dir': 'hr', 'opts': o} if len(o) >= 2 else None
    def clozeq(self, c):
        cz = LB.cloze_of(c)
        if not cz: return None
        o = self.cloze_opts(c); return {'t': 'mc', 'c': c, 'dir': 'cz', 'opts': o, 'cz': cz} if len(o) >= 2 else None
    def buildq(self, c): return {'t': 'build', 'c': c, 'dir': 'ab'} if LB.can_build(c) else None
    def typeq(self, c): return {'t': 'type', 'c': c, 'dir': 'ab'}
    def altq(self, c, i): return self.typeq(c) if (LB.typable(c) and i % 2 == 0) else self.mcq(c, 'ba')
    def dictq(self, c): return {'t': 'dictation', 'c': c, 'dir': 'hr'} if (c.get('tts') and self.can_hear(c) and LB.typable(c)) else None
    def speakq(self, c): return {'t': 'speak', 'c': c, 'dir': 'ab'} if (self.mic and c.get('tts') and not c.get('nt') and len(utf16(c['a'])) <= 28) else None
    def matchq(self, cs): return [{'t': 'match', 'cards': self.shuffle(cs)[:4]}] if len(cs) >= 3 else []
    def build(self, cards, mode):
        cs = self.shuffle(cards); q = []
        if mode == 'lesson':
            q.append({'t': 'intro', 'cards': list(cards)})
            for i, c in enumerate(cs):
                h = self.hearq(c) if i % 3 == 1 else None
                q.append(h if h else self.mcq(c, 'ab'))
            q += self.matchq(cs)
            for i, c in enumerate(cs):
                k = i % 3; z = self.clozeq(c) if k == 0 else None
                if z: q.append(z); continue
                b = self.buildq(c) if k == 1 else None
                if b: q.append(b); continue
                q.append(self.altq(c, i))
            d = [x for x in (self.dictq(c) for c in cs) if x]
            if d: q.append(d[0])
            s = [x for x in (self.speakq(c) for c in reversed(cs)) if x]
            if s: q.append(s[0])
        elif mode == 'test':
            t = self.shuffle(cards)[:8]
            for i, c in enumerate(t):
                h = self.hearq(c) if i % 4 == 3 else None
                if h: q.append(h); continue
                z = self.clozeq(c) if i % 4 == 2 else None
                if z: q.append(z); continue
                q.append(self.mcq(c, 'ba' if i % 2 == 1 else 'ab'))
            q += self.matchq(cs)
            for c in [c for c in t if LB.can_build(c)][:2]: q.append(self.buildq(c))
            for c in [c for c in t if LB.typable(c)][:3]: q.append(self.typeq(c))
            s = [x for x in (self.speakq(c) for c in t) if x]
            if s: q.append(s[0])
        else:
            for c in cs: q.append(self.mcq(c, 'ab' if self.chance() < 0.5 else 'ba'))
            q += self.matchq(cs)
            for c in [c for c in cs if LB.typable(c)][:3]: q.append(self.typeq(c))
        return [x for x in q if x]

# ---------------- PairParser (Services/PairParser.swift)
SEPS = [r'\t', r'\s[–—-]\s', r'\s*=\s*', r'\s*→\s*', r'\s*;\s*', r'\s*\|\s*', r':\s+']
def trim_js(s): return s.strip(' \t\n\r\x0b\x0c ﻿')
def pp_split_line(line):
    for sep in SEPS:
        m = re.search(sep, line)
        if m is None or m.start() <= 0: continue
        a = trim_js(line[:m.start()]); b = trim_js(line[m.end():])
        return (a, b) if a and b else None
    return None
def pp_parse(text):
    rows, skipped = [], 0
    for raw in re.split(r'\r\n|\r|\n| | |\x85', text):
        line = trim_js(re.sub(r'^\s*\d+[.)]\s+', '', raw))
        if not line: continue
        r = pp_split_line(line)
        if r: rows.append({'a': r[0], 'b': r[1]})
        else: skipped += 1
    return {'rows': rows, 'skipped': skipped}
