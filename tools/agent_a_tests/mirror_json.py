"""Python-Gegenstück zu Services/CourseJSON.swift (balancedSlice, sanitize, extractJSON, parseCourse) für Tests mit kaputten KI-Antworten."""
import json, re

def think_strip(t):
    return re.sub(r'<think>.*?(</think>\s*|$)', '', t, flags=re.S) if '<think>' in t else t

def inside_fence(s):
    i = s.find('```')
    if i < 0: return s
    rest = s[i + 3:]
    m = re.search(r'[\n\r]', rest)
    if m:
        head = rest[:m.start()].strip(' \t')
        if re.fullmatch(r'[A-Za-z]{0,12}', head): rest = rest[m.start():]
    j = rest.find('```')
    return rest[:j] if j >= 0 else rest

def balanced_slice(s):
    start = next((k for k, c in enumerate(s) if c in '{['), None)
    if start is None: return None
    stack, in_str, esc, last_close = [], False, False, -1
    for i in range(start, len(s)):
        c = s[i]
        if in_str:
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': in_str = False
        else:
            if c == '"': in_str = True
            elif c == '{': stack.append('}')
            elif c == '[': stack.append(']')
            elif c in '}]':
                if stack and stack[-1] == c:
                    stack.pop(); last_close = i + 1
                    if not stack: return s[start:i + 1]
    if last_close <= start: return None
    prefix = s[start:last_close]; open_, st, es = [], False, False
    for c in prefix:
        if st:
            if es: es = False
            elif c == '\\': es = True
            elif c == '"': st = False
            continue
        if c == '"': st = True
        elif c == '{': open_.append('}')
        elif c == '[': open_.append(']')
        elif c in '}]':
            if open_ and open_[-1] == c: open_.pop()
    return prefix + ''.join(reversed(open_))

def sanitize(s):
    out, in_str, esc, i = [], False, False, 0
    def nxt(j):
        while j < len(s):
            if s[j] not in ' \n\r\t': return s[j]
            j += 1
        return None
    while i < len(s):
        c = s[i]
        if in_str:
            if esc: esc = False; out.append(c)
            elif c == '\\': esc = True; out.append(c)
            elif c == '"':
                n = nxt(i + 1)
                if n is None or n in ',}]:': in_str = False; out.append(c)
                else: out.append('\\'); out.append(c)
            elif c == '\n': out.append('\\n')
            elif c == '\r': pass
            elif c == '\t': out.append('\\t')
            elif ord(c) < 0x20: out.append(' ')
            else: out.append(c)
        else:
            if c == '"': in_str = True; out.append(c)
            elif c == ',':
                n = nxt(i + 1)
                if n in ('}', ']'): pass
                else: out.append(c)
            else: out.append(c)
        i += 1
    return ''.join(out)

def extract(text):
    s = inside_fence(think_strip(text))
    sl = balanced_slice(s)
    if sl is not None:
        try: return json.loads(sl)
        except Exception: pass
    sl = balanced_slice(sanitize(s))
    if sl is not None:
        try: return json.loads(sl)
        except Exception: pass
    return None

def clean(s): return ' '.join(s.split())
def sv(v):
    if isinstance(v, str): return clean(v)
    if isinstance(v, (int, float)) and not isinstance(v, bool): return str(v)
    if isinstance(v, list):
        p = [x for x in (sv(i) for i in v) if x]; return ' / '.join(p) if p else None
    return None
def first(d, keys):
    for k in keys:
        if k in d:
            s = sv(d[k])
            if s: return s
    return None
A = ["a","front","term","word","vocab","question","q","begriff","wort","foreign","source","frage"]
B = ["b","back","translation","definition","answer","meaning","erklaerung","erklärung","uebersetzung","übersetzung","target","antwort","bedeutung"]
EX = ["ex","example","beispiel","sentence","example_sentence","beispielsatz"]
EXTR = ["ex_tr","extr","exTr","example_translation","example_de","beispiel_uebersetzung","beispielsatz_uebersetzung","ex_de","translation_of_example"]
MN = ["mnemonic","eselsbruecke","eselsbrücke","merkhilfe","memory_hook","tip"]
CARDS = ["cards","karten","items","pairs","paare","vocab","vokabeln","words","woerter","wörter","entries","eintraege","einträge"]
UNITS = ["units","einheiten","chapters","kapitel","sections","lessons","lektionen"]
def arr(d, keys):
    for k in keys:
        if isinstance(d.get(k), list): return d[k]
    return None
def card(x):
    if isinstance(x, dict):
        a = first(x, A) or ''; b = first(x, B) or ''
        if not a: return None
        c = {'a': a, 'b': b}
        pair = x.get('ex') if isinstance(x.get('ex'), list) else (x.get('example') if isinstance(x.get('example'), list) else None)
        if pair is not None:
            ex = sv(pair[0]) if len(pair) > 0 else None; tr = sv(pair[1]) if len(pair) > 1 else None
        else: ex = first(x, EX); tr = None
        if not tr: tr = first(x, EXTR)
        if ex: c['ex'] = ex
        if tr: c['exTr'] = tr
        m = first(x, MN)
        if m: c['mnemonic'] = m
        return c
    if isinstance(x, list):
        p = [q for q in (sv(i) for i in x) if q is not None]
        if len(p) < 2 or not p[0]: return None
        c = {'a': p[0], 'b': p[1]}
        if len(p) > 2 and p[2]: c['ex'] = p[2]
        if len(p) > 3 and p[3]: c['exTr'] = p[3]
        return c
    return None
def parse_course(text):
    obj = extract(text)
    if obj is None: return None
    res = {'subject': None, 'kind': None, 'title': None, 'units': []}; units = []
    if isinstance(obj, dict):
        s = first(obj, ["subject","subj","fach"]); res['subject'] = s.lower() if s else None
        k = (first(obj, ["kind","type","art"]) or '').lower()
        res['kind'] = 'vocab' if ('vocab' in k or 'vokabel' in k) else ('qa' if (k == 'qa' or 'frage' in k or 'question' in k or 'wissen' in k) else None)
        res['title'] = first(obj, ["title","titel","name"])
        lst = arr(obj, UNITS)
        if lst is not None: units = lst
        else:
            cl = arr(obj, CARDS)
            if cl is not None: units = [{'title': res['title'] or '', 'cards': cl}]
    elif isinstance(obj, list):
        if obj and isinstance(obj[0], dict) and arr(obj[0], CARDS) is not None: units = obj
        else: units = [{'title': '', 'cards': obj}]
    for u in units:
        if isinstance(u, dict): title = first(u, ["title","titel","name"]) or ''; cs = arr(u, CARDS) or []
        elif isinstance(u, list): title = ''; cs = u
        else: continue
        cards = [c for c in (card(x) for x in cs) if c]
        if cards: res['units'].append({'title': clean(title), 'cards': cards})
    return res if res['units'] else None
