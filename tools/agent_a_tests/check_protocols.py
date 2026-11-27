# Prüft, ob jedes Mitglied der 10 Vertrags-Protokolle in der umsetzenden Klasse vorkommt (Namensabgleich, kein Typcheck).
import re, glob, os, sys
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'BetterVok', 'Sources')
def read(p): return open(p, encoding='utf-8').read()
core = '\n'.join(read(p) for p in glob.glob(ROOT + '/Core/*.swift'))
impl = {
 'AppStoring': 'Domain/AppStore.swift', 'LessonRunning': 'Domain/LessonSession.swift', 'ExerciseAIProviding': 'Services/ExerciseAI.swift',
 'CourseBuilding': 'Services/CourseBuilder.swift', 'SpeechSynthesizing': 'Services/SpeechService.swift', 'Dictating': 'Services/DictationService.swift',
 'VoiceChatting': 'Services/VoiceChatService.swift', 'Feedbacking': 'Services/Feedback.swift', 'Notifying': 'Services/NotificationService.swift',
 'EngineProviding': 'AI/EngineStore.swift'}
bad = 0
for proto, f in impl.items():
    m = re.search(r'protocol ' + proto + r'\b[^{]*\{', core)
    if not m: print('Protokoll fehlt im Core:', proto); bad += 1; continue
    i = m.end(); depth = 1; j = i
    while depth and j < len(core):
        c = core[j]
        if c == '{': depth += 1
        elif c == '}': depth -= 1
        j += 1
    body = core[i:j-1]
    src = read(os.path.join(ROOT, f))
    names = []
    for line in body.split('\n'):
        line = line.split('//')[0].strip()
        mm = re.match(r'(?:@discardableResult\s+)?(?:static\s+)?func\s+(\w+)', line)
        if mm: names.append(('func', mm.group(1), line)); continue
        mm = re.match(r'(?:static\s+)?var\s+(\w+)', line)
        if mm: names.append(('var', mm.group(1), line))
    missing = []
    for kind, n, line in names:
        if kind == 'func':
            ok = re.search(r'func\s+' + n + r'\b', src)
        else:
            ok = re.search(r'(var|let)\s+' + n + r'\b', src)
        if not ok: missing.append(n)
    print('%-22s %3d Mitglieder, fehlend: %s' % (proto, len(names), missing or '-'))
    bad += len(missing)
sys.exit(1 if bad else 0)
