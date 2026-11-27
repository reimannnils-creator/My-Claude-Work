# EN_FIX-Muster aus VoiceRules.swift gegen data.js (node): gleicher erster Treffer je Beispielsatz.
import json, re, subprocess, os, sys
SWIFT = os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Sources', 'Services', 'VoiceRules.swift')
src = open(SWIFT, encoding='utf-8').read()
block = src[src.index('private static let enFixes'):src.index('/// Erster passender Hinweis')]
items = re.findall(r'EnFix\(regex: rx\(#"(.*?)"#(, \[\.caseInsensitive\])?\)', block)
assert len(items) == 7, len(items)
samples = ['i like it', 'I like it', 'he have a dog', 'She goes home', 'it want food', 'i am go home', 'He is play football', 'we are study',
           'I goed home', 'I buyed a book', 'dont do that', 'Im happy', 'ive got it', 'more good', 'He is gooder', 'I have 14 years', 'I am 14 years old',
           'Yesterday i played, and i won!', 'We are learn English', 'they are work']
script = 'const S=%s;const R=%s;const out=S.map(s=>{for(let i=0;i<R.length;i++){const m=s.match(new RegExp(R[i][0],R[i][1]));if(m)return i;}return -1;});console.log(JSON.stringify(out));' % (
    json.dumps(samples),
    json.dumps([[
        r"(^|[\s,.!?])i(?=[\s,.!?']|$)", ''], [r"\b(he|she|it) (have|go|do|like|play|want|eat|live|watch|read)\b", 'i'],
        [r"\b(i am|he is|she is|we are|they are|you are) (go|play|eat|do|watch|read|learn|study|work)\b", 'i'], [r"\b(goed|buyed|seed|eated|runned)\b", 'i'],
        [r"\b(dont|doesnt|cant|isnt|wont|im|ive)\b", 'i'], [r"\b(more good|more bad|gooder)\b", 'i'], [r"\bi have \d+ years\b", 'i']]))
exp = json.loads(subprocess.run(['node', '-e', script], capture_output=True, text=True).stdout)
rxs = [re.compile(p, re.I if f else 0) for p, f in items]
got = []
for s in samples:
    idx = -1
    for i, r in enumerate(rxs):
        if r.search(s): idx = i; break
    got.append(idx)
bad = [(s, g, e) for s, g, e in zip(samples, got, exp) if g != e]
print('abweichungen:', len(bad), bad)
sys.exit(1 if bad else 0)
