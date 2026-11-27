# Prüft die Muster aus VoiceRules.swift (Raw-Strings) gegen die Original-Regexe aus hub.js (node).
import json, re, subprocess, sys, os

SWIFT = os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Sources', 'Services', 'VoiceRules.swift')
src = open(SWIFT, encoding='utf-8').read()

def swift_pattern(name):
    m = re.search(r'static let ' + name + r' = #"(.*)"#', src)
    assert m, name
    return m.group(1)

# Original-Regexe (hub.js piksReply / vmSend, data.js DE_WORDS)
js = {
  'stopPattern': r"/^(stopp|stop|ende|aufh[öo]ren|abbrechen)\b/",
  'stopInTaskPattern': r"/^(stopp|stop|ende|abbrechen)\b/i",
  'yesPattern': r"/^(ja|jo|klar|gern|weiter|n[äa]chste|noch eine|mehr)\b/",
  'quizPattern': r"/(frag mich|abfrag|quiz|teste mich|test mich|n[äa]chste (frage|aufgabe)|aufgabe)/",
  'englishPattern': r"/(englisch.*(plaud|gespr|sprech|unterhal)|talk english|plaudern|freies gespr)/",
  'planPattern': r"/(plan|heute|was soll ich|vorschlag|empfiehl)/",
  'lookupPattern': r"/(?:was hei(?:ß|ss)t|übersetze?|was bedeutet)\s+(.+?)\s*\??$/",
  'explainPattern': r"/(erkl|was ist|was sind|wie funktioniert)/",
  'helpPattern': r"/(hilfe|was kannst du|help)/",
  'greetingPattern': r"/^(hi|hallo|moin|hey|servus|guten (morgen|tag|abend))/",
  'thanksPattern': r"/(danke|thx|merci)/",
  'germanWordsPattern': r"/\b(ich|und|nicht|habe|bin|ist|das|der|die|mit|aber|weil|auch|heute)\b/i",
  'englishFunctionPattern': r"/\b(the|and|is|are|my|you|it)\b/i",
}
samples = [
  'stopp', 'Stop bitte', 'ende', 'aufhören', 'abbrechen', 'weiter machen', 'ja', 'klar doch', 'nächste aufgabe', 'naechste frage',
  'frag mich ab', 'teste mich', 'quiz', 'ich will englisch plaudern', 'talk english', 'freies gespräch', 'mein plan für heute',
  'was soll ich lernen', 'was heißt bread?', 'was heisst käse', 'übersetze to cook', 'übersetz hungry', 'was bedeutet thirsty ?',
  'erkläre photosynthese', 'was ist ein dreisatz', 'wie funktioniert das', 'hilfe', 'was kannst du', 'hallo piks', 'guten morgen',
  'moin', 'danke dir', 'thx', 'merci', 'ich habe heute nichts gemacht', 'i am going home and you are nice', 'the cat is here',
  'Das ist gut', 'my name is Tim', 'wie spät ist es', 'abbruch', 'Stoppen', 'stopp!', 'mehr bitte', 'noch eine bitte', 'jojo',
]
node_script = 'const R=' + json.dumps({k: v for k, v in js.items()}) + ';const S=' + json.dumps(samples) + ''';
const out={};for(const k in R){const lit=R[k];const i=lit.lastIndexOf('/');const re=new RegExp(lit.slice(1,i),lit.slice(i+1));
out[k]=S.map(s=>{const t=(k==='stopPattern'||k==='stopInTaskPattern'||k==='yesPattern'||k==='quizPattern'||k==='englishPattern'||k==='planPattern'||k==='lookupPattern'||k==='explainPattern'||k==='helpPattern'||k==='greetingPattern'||k==='thanksPattern')?s.toLowerCase().trim():s;const m=t.match(re);return m?[true,m[1]===undefined?null:m[1]]:[false,null];});}
console.log(JSON.stringify(out));'''
res = subprocess.run(['node', '-e', node_script], capture_output=True, text=True)
assert res.returncode == 0, res.stderr
expected = json.loads(res.stdout)

bad = 0
for name in js:
    pat = swift_pattern(name)
    flags = re.I if name in ('stopInTaskPattern', 'germanWordsPattern', 'englishFunctionPattern') else 0
    rx = re.compile(pat, flags)
    for idx, s in enumerate(samples):
        t = s.lower().strip() if name not in ('germanWordsPattern', 'englishFunctionPattern') else s
        m = rx.search(t)
        got = [True, m.group(1) if (m and m.re.groups >= 1) else None] if m else [False, None]
        exp = expected[name][idx]
        if name != 'lookupPattern':
            got[1] = exp[1] = None
        if got != exp:
            bad += 1
            print('ABWEICHUNG', name, repr(s), 'swift', got, 'js', exp)
print('abweichungen:', bad, 'von', len(js) * len(samples))
sys.exit(1 if bad else 0)
