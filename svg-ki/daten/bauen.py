"""Fuehrt alle Quellen zusammen: Dubletten raus, Namen saeubern, Deutsch dazu, Marken/Unpassendes raus.
   bauen.py ROH_ORDNER NPM_ORDNER AUS_ORDNER [WEB_ORDNER [WUNSCHGROESSE]]
   WEB_ORDNER: svgfind/svgrepo (.bin/.jsonl). Mit WUNSCHGROESSE wird bis dahin mit farbigen Varianten aufgefuellt (varianten.txt)."""
import collections, hashlib, json, os, random, re, sys
import numpy as np
ROH, NPM, AUS = sys.argv[1:4]; WEB = sys.argv[4] if len(sys.argv) > 4 else None; WUNSCH = int(sys.argv[5]) if len(sys.argv) > 5 else 0; T = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'text')
J = NPM + '/@iconify/json/json/'; os.makedirs(AUS, exist_ok=True)
lade = lambda n: [l for l in open(f'{T}/{n}').read().splitlines() if l and l[0] != '#']
NOM = {}
for l in lade('nomen.txt'):
    for w in l.split():
        e, d = w.split('='); d, g = d.rsplit('.', 1); NOM.setdefault(e.replace('_', ' '), (d.replace('_', ' '), g))
TAG = {}
for l in lade('tags.txt'):
    for w in l.split(): e, d = w.split('='); TAG[e] = d
for e, d in json.load(open(T + '/skizzen.json')).items(): NOM.setdefault(e, tuple(d))
ZUS = {a: (b, c) for a, b, c in (l.split('|') for l in lade('zusatz.txt'))}
KLA = {w.replace('_', ' '): i + 1 for i, l in enumerate(lade('klassen.txt')) for w in l.split(':')[1].split()}
SYN = {a.replace('_', ' '): r.replace('_', ' ') for l in lade('synonyme.txt') for links, r in [l.split('=')] for a in links.split('|')}
BEGRIFF = {w for l in lade('begriffe.txt') for w in l.split()}
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower().replace('’', '').replace("'", '')).strip('-')
# Emoji: Name -> deutsche Bezeichnung und Stichwoerter
de = {x['hexcode']: x for x in json.load(open(NPM + '/emojibase-data/de/data.json'))}; EMO = {}
for x in json.load(open(NPM + '/emojibase-data/en/data.json')):
    d = de.get(x['hexcode'], {}); EMO[slug(x['label'])] = (x['label'].lower(), d.get('label', ''), x.get('tags', []), d.get('tags', []))
# Stichwoerter anderer Icon-Projekte
TDB = collections.defaultdict(set)
for k, v in json.load(open(NPM + '/lucide-static/tags.json')).items(): TDB[k] |= set(v)
for k, v in json.load(open(NPM + '/@tabler/icons/icons.json')).items(): TDB[k] |= {str(t) for t in v.get('tags', [])}
for x in json.load(open(NPM + '/@mdi/svg/meta.json')): TDB[x['name']] |= {a.replace('-', ' ') for a in x['aliases']}
for k, v in json.load(open(NPM + '/@fortawesome/fontawesome-free/metadata/icon-families.json')).items(): TDB[k] |= {str(t) for t in v['search']['terms']}
# Marken: alles, was wie ein Markenname aus simple-icons heisst und kein normales Wort ist
marken = set(json.load(open(J + 'simple-icons.json'))['icons'])
normal = set(' '.join(NOM).split()) | set(' '.join(TAG).split()) | set(ZUS) | {w for k in EMO for w in k.split('-')} | set('target signal square sketch buffer messenger wallet plus dash stack notion linear shell pulse spring ring slack max dot box go rust swift r c d now zoom hive storybook wire files kit simple meta ghost stripe trove sonar bit element elements monster polygon near metro circle tide figshare subtitle codex matrix core coda craft dash deno express fluent forge front gin gravatar hack helm hyper intel ifood ktor leaflet line lucide mega mix nova nuke octave opera patch pin plex pocket porter prefect proton pure quest razer relay resend revolut roots safari sage sat sega serverless session shadow size steam sway tails task tele tor tower trakt transport unity upwork ubisoft vault version vero vite wave write zap beats chase bolt buzzfeed clubhouse cloudera counter delta ember expo fig frame framework gem graph history immer info ton opel ring same scale sharp sky smart snowflake tag talos toggle twilio union virtual voice wish apple orange amazon fox windows'.split())
marken = {m for m in marken if len(m) > 2 and m not in normal} | {'facebook', 'twitter', 'instagram', 'whatsapp', 'youtube', 'google', 'microsoft', 'tiktok', 'linkedin', 'github', 'gitlab', 'netflix', 'paypal', 'visa', 'mastercard', 'android', 'linux', 'docker', 'adobe', 'chrome', 'firefox', 'reddit', 'discord', 'telegram', 'skype', 'snapchat', 'pinterest', 'spotify', 'ibm', 'nvidia', 'aws', 'openai', 'claude', 'gemini-ai', 'chatgpt', 'playstation', 'xbox', 'nintendo', 'disney', 'nike', 'adidas'}
SPERR = re.compile(r'\b(sex\w*|nude|naked|porn\w*|penis|vagina|boob\w*|breast\w*|tits|erotic\w*|bikini|lingerie|butt|ass|dick|cock|fuck\w*|shit\w*|bitch|strip(per|tease)|nazi\w*|swastika|hitler|kkk|weed|marijuana|cannabis|gore|suicide|hanging|disney|mickey|minnie|goofy|pluto|donald|pokemon|pikachu|mario|luigi|sonic|simpson\w*|homer|bart|spongebob|batman|superman|spiderman|spider-man|marvel|avengers|hulk|ironman|star wars|darth|vader|yoda|garfield|snoopy|hello kitty|barbie|smurf\w*|winnie|pooh|tigger|bugs bunny|looney|shrek|minion\w*|elsa|frozen|naruto|goku|dragonball|zelda|minecraft|lego|coca|cola|pepsi|starbucks|mcdonald\w*|ferrari|bmw|mercedes|audi|harley|logo|brand|trademark|nfl|nba|olympics?|steelers|cowboys|yankees)\b', re.I)
STIL = set('outline outlined bold duotone fill filled linear broken thin regular sharp rounded twotone two-tone solid bulk duocolor duo blueprint engrave gloss glossy minimalistic expressive rtl ltr alt variant color colour colored flat mini micro'.split())
TON = re.compile(r'-?(medium-light|medium-dark|light|medium|dark)-skin-tone|-?skin-tone')

def saeubern(set_, name, suf, pre):
    n = name.lower()
    for s in suf:
        if s and n.endswith('-' + s): n = n[:-len(s) - 1]; break
    for s in pre:
        if s and n.startswith(s + '-'): n = n[len(s) + 1:]; break
    ton = bool(TON.search(n)) or 'skin' in n; n = TON.sub('', n)
    w = [x for x in re.split(r'[-_ ]+', n) if x]
    while len(w) > 1 and (w[-1] in STIL or w[-1] in ('line', 'light', 'round', 'tone', 'two', 'off0') or re.fullmatch(r'\d+(px|p|x)?|v\d', w[-1])): w.pop()
    w = [x for x in w if x not in STIL] or w
    return w, ton

def benenne(w):
    """Wortliste -> (Hauptobjekt, Zusaetze en, Zusaetze de, deutsches Hauptwort, Genus); gleiche Dinge bekommen einen Namen"""
    full = SYN.get(' '.join(w), ' '.join(w)); w = full.split()
    if full in NOM: return full, '', '', *NOM[full]
    if slug(full) in EMO:
        e = EMO[slug(full)]; d = e[1]; return e[0], '', '', d, (NOM.get(e[0]) or ('', '?'))[1]
    w = list(w); en, dt = [], []
    if len(w) > 1 and w[0] in ('circle', 'square', 'hexagon', 'octagon', 'shield') and w[1] not in ZUS and w[1] not in ('half', 'dashed', 'dot', 'dotted'): en.append(ZUS[w[0]][0]); dt.append(ZUS[w[0]][1]); w = w[1:]
    while len(w) > 1 and w[-1] in ZUS and len(en) < 3 and ' '.join(w) not in NOM: a, b = ZUS[w.pop()]; en.insert(0, a); dt.insert(0, b)
    if len(w) > 1 and w[0] == 'arrow' and False: pass
    m = SYN.get(' '.join(w), ' '.join(w)); d, g = NOM.get(m, ('', '?'))
    if not d and slug(m) in EMO: d = EMO[slug(m)][1]
    return m, ' '.join(en), ' '.join(dt), d, g

FARB_DE = None
random.seed(5); ein = []; gesehen_a, gesehen_b = {}, {}; stat = collections.Counter(); bins = []
def rein(q, roh, m):
    """Dublettenpruefung ueber Token-Hash und Rasterbild-Hash."""
    if m['a'] in gesehen_a or m['b'] in gesehen_b:
        stat[q + ' doppelt'] += 1; i = gesehen_a.get(m['a'], gesehen_b.get(m['b'])); return i
    gesehen_a[m['a']] = gesehen_b[m['b']] = len(ein); return None
def lies(n):
    t = np.fromfile(f'{ROH}/{n}.bin', np.uint16); o = 0
    for l in open(f'{ROH}/{n}.jsonl'):
        m = json.loads(l); x = t[o:o + m['n']]; o += m['n']
        # weisser Kasten ueber die ganze Flaeche ist Hintergrund, kein Motiv
        while len(x) > 12 and x[0] == 16 and x[1] == 80 and x[2] == 22 and x[5] > 384 + 200 and x[6] > 384 + 200 and 16 <= x[8] <= 19: x = x[8:]
        yield m, x
def stil(t, k, q):
    """linie/flaeche/duo/farbe aus dem Inhalt ableiten"""
    s = set(t[(t >= 64) & (t < 384)].tolist())
    if s - {64}: return 'farbe'
    if ((t >= 28) & (t < 37)).any(): return 'duo'
    return 'linie' if k['e'] <= 4 else 'flaeche'
SKIZZEN_SETS = {'streamline-freehand', 'doodle-icons', 'streamline-freehand-color'}
meta = {}; wort_sets = collections.defaultdict(set); roh = []
for m, t in lies('icon'):
    q = m['q']
    if q not in meta: d = json.load(open(J + q + '.json')); meta[q] = (sorted([s for s in (d.get('suffixes') or {}) if s], key=len, reverse=True), sorted([s for s in (d.get('prefixes') or {}) if s], key=len, reverse=True), {i for k, v in (d.get('categories') or {}).items() if re.search('brand|logo|social', k, re.I) for i in v})
    suf, pre, bk = meta[q]
    if m['id'] in bk: stat['marke'] += 1; continue
    w, ton = saeubern(q, m['id'], suf, pre); j = ''.join(w)
    if 'logo' in w or 'brand' in w or 'logotype' in w or j in marken or any(x in marken for x in w) or SPERR.search(' '.join(w).replace('butt', '')): stat['marke/gesperrt'] += 1; continue
    i = rein('icon', None, m)
    if i is not None:
        ein[i]['alt'].add(' '.join(w)) if len(ein[i]['alt']) < 4 else None; continue
    main, zen, zde, dn, g = benenne(w); base = '-'.join(w)
    tags = set(TDB.get(base, ())) | set(TDB.get(slug(main), ())); e = EMO.get(base) or EMO.get(slug(main)); dt = []
    if e: tags |= set(e[2]); dt = [x for x in e[3]][:6]
    st = 'skizze' if q in SKIZZEN_SETS or m['id'].endswith('-sketch') else stil(t, m['k'], q)
    if st == 'linie' and m['id'].endswith(('-fill', '-filled', '-solid')): st = 'flaeche'
    if st == 'flaeche' and m['id'].endswith(('-outline', '-line', '-linear', '-thin', '-outlined')): st = 'linie'
    for x in w: wort_sets[x].add(q)
    ein.append({'q': q, 'g': 0, 'st': st, 'm': main, 'z': zen, 'zd': zde, 'de': dn, 'ge': g, 'r': ' '.join(w), 'alt': set(), 't': [x.lower() for x in tags if len(x) < 24][:14], 'td': dt, 'k': m['k'], 'w': .25 if ton else 1.0, 'mono': st != 'farbe' and st != 'skizze' or not ((t >= 65) & (t < 384)).any()})
    bins.append(t)
print('icons', len(ein), dict(stat), flush=True)
vok = set(NOM) | {v[0] for v in EMO.values()} | {w for w, s in wort_sets.items() if len(s) >= 8 and len(w) > 2 and not w.isdigit()}
kat = {x['family'].lower().replace(' ', '-'): x.get('category', '') for x in json.load(open(ROH + '/../gfm/package/data/api-response.json'))}
for m, t in lies('font'):
    if rein('schrift', None, m) is not None: continue
    f, c = m['id'].rsplit(':', 1); fett = m.get('fett'); art = kat.get(f, '')
    n = 'number ' + c if c.isdigit() else 'letter ' + c.upper() if c.isalpha() else {'&': 'ampersand', '?': 'question mark', '!': 'exclamation mark'}[c]
    d = 'Zahl ' + c if c.isdigit() else 'Buchstabe ' + c.upper() if c.isalpha() else {'&': 'Und-Zeichen', '?': 'Fragezeichen', '!': 'Ausrufezeichen'}[c]
    ein.append({'q': 'schrift', 'g': 2, 'st': 'buchstabe', 'm': n, 'z': '', 'zd': '', 'de': d, 'ge': 'f' if c.isdigit() else 'm', 'r': '', 'alt': set(), 'k': m['k'], 'w': 1.0, 'mono': True, 'f': f, 'c': c,
                't': [x for x in (['bold'] if fett else []) + [art.replace('-', ' ')] + (['lowercase'] if c.islower() else []) if x], 'td': (['fett'] if fett else []) + (['klein'] if c.islower() else [])}); bins.append(t)
print('schrift', len(ein), dict(stat), flush=True)
for m, t in lies('clk'):
    tg = m.get('tags') or []; tg = tg if isinstance(tg, list) else re.findall(r"'([^']+)'", str(tg)); ti = re.sub(r'[^a-z ]', ' ', str(m.get('title', '')).lower()); alles = ti + ' ' + ' '.join(map(str, tg)).lower()
    if SPERR.search(alles) or any(x in marken for x in ti.split()): stat['clk gesperrt'] += 1; continue
    wo = ti.split(); cand = [' '.join(wo[i:i + n]) for n in (2, 1) for i in range(len(wo) - n + 1)]; cand += [c[:-1] for c in cand if c.endswith('s')]
    main = next((c for c in cand if c in NOM), None) or next((str(x).lower() for x in tg if str(x).lower() in NOM and str(x).lower().split()[-1] in alles), None)
    if not main: stat['clk ohne Motiv'] += 1; continue
    if rein('clk', None, m) is not None: continue
    st = 'clipart' if ((t >= 65) & (t < 384)).any() else 'clipart'; d, g = NOM[main]
    ein.append({'q': 'clker', 'g': 3, 'st': st, 'm': main, 'z': '', 'zd': '', 'de': d, 'ge': g, 'r': ' '.join(ti.split()[:6]), 'alt': set(), 't': [str(x).lower() for x in tg if len(str(x)) < 24][:8], 'td': [], 'k': m['k'], 'w': .7, 'mono': False}); bins.append(t)
print('clker', len(ein), dict(stat), flush=True)
QDE = json.load(open(T + '/skizzen.json')) if os.path.exists(T + '/skizzen.json') else {}
je_klasse = collections.Counter()
for m, t in lies('skz'):
    if je_klasse[m['w']] >= 300 or rein('skz', None, m) is not None: continue
    je_klasse[m['w']] += 1; w = m['w'].lower(); d, g = NOM.get(w) or (QDE.get(w) or ['', '?'])
    ein.append({'q': 'quickdraw', 'g': 1, 'st': 'skizze', 'm': w, 'z': '', 'zd': '', 'de': d, 'ge': g, 'r': '', 'alt': set(), 't': [], 'td': [], 'k': m['k'], 'w': 1.0, 'mono': True}); bins.append(t)
print('gesamt', len(ein), dict(stat), flush=True)
KUERZEL = {'linie': 4, 'flaeche': 5, 'duo': 6, 'farbe': 7, 'skizze': 8, 'logo': 9, 'buchstabe': 10, 'clipart': 11}
FUELL = re.compile(r'\b(icons?|symbols?|vectors?|signs?|svg|logos?|pictograms?|glyphs?|illustrations?|graphics?|clipart|png|free|download|ui|web)\b')
def web_woerter(titel):
    w = [x for x in re.findall(r'[a-z0-9]+', FUELL.sub(' ', titel.lower().replace('’', '').replace("'", ''))) if not x.isdigit()]
    while len(w) > 1 and (w[-1] in STIL or w[-1] in ('line', 'light', 'round', 'tone', 'two')): w.pop()
    w = [x for x in w if x not in STIL] or w
    while len(w) > 1 and w[0] in ('the', 'a', 'an', 'of', 'for', 'with'): w.pop(0)
    return w[:5]
haeufig = collections.Counter()
if WEB:
    for n in ('svgfind', 'svgrepo'):
        for l in open(f'{WEB}/{n}.jsonl'): haeufig.update(set(web_woerter(json.loads(l)['title'])))
o = 0; n_val = 0; anzahl = 0; n_gut = 0; n_de = 0; n_kl = 0; stile = collections.Counter(); gruppen = collections.Counter()
fb = open(AUS + '/alle.bin', 'wb'); fj = open(AUS + '/alle.jsonl', 'w')
def schreibe(x, t):
    global o, n_val, anzahl, n_gut, n_de, n_kl
    # Pruefmenge: 0,4 % der Einzelstuecke, stabil ueber den Inhalt gewaehlt
    x['v'] = int(hashlib.md5(t.tobytes()).hexdigest()[:6], 16) % 1000 < 4; n_val += x['v']
    x['gut'] = x['g'] == 2 or (x['m'] in vok or all(p in vok or haeufig[p] >= 40 for p in x['m'].split())) and not any(p in BEGRIFF for p in x['m'].split())
    x['kl'] = KLA.get(x['m'], 0); x['st'] = KUERZEL[x['st']]
    a = x.pop('alt'); a.discard(x['r']); x['a'] = sorted(a); x['o'] = o; x['n'] = len(t); o += len(t)
    anzahl += 1; n_gut += x['gut']; n_de += bool(x['de']); n_kl += x['kl'] > 0; stile[x['st']] += 1; gruppen[x['g']] += 1
    fb.write(t.astype('<u2').tobytes()); fj.write(json.dumps(x, ensure_ascii=False, separators=(',', ':')) + '\n')
for x, t in zip(ein, bins): schreibe(x, t)
print('Grundbestand', anzahl, flush=True)
if WEB:
    for n in ('svgfind', 'svgrepo'):
        roh = np.memmap(f'{WEB}/{n}.bin', np.uint16, mode='r'); pos = 0
        for l in open(f'{WEB}/{n}.jsonl'):
            m = json.loads(l); x = np.array(roh[pos:pos + m['n']]); pos += m['n']
            while len(x) > 12 and x[0] == 16 and x[1] == 80 and x[2] == 22 and x[5] > 384 + 200 and x[6] > 384 + 200 and 16 <= x[8] <= 19: x = x[8:]
            w = web_woerter(m['title'])
            tags = [str(s).lower() for s in m.get('tags') or [] if len(str(s)) < 24 and not SPERR.search(str(s))][:6]
            if not w or len(w[0]) < 2 and len(w) == 1: stat[n + ' ohne Name'] += 1; continue
            j = ''.join(w)
            if j in marken or any(y in marken for y in w) or SPERR.search(' '.join(w).replace('butt', '')) or SPERR.search(m['title']) and 'butt' not in m['title'].lower(): stat[n + ' marke/gesperrt'] += 1; continue
            if m['a'] in gesehen_a or m['b'] in gesehen_b: stat[n + ' doppelt'] += 1; continue
            gesehen_a[m['a']] = gesehen_b[m['b']] = 0
            farben = np.unique(x[(x >= 64) & (x < 384)])
            if len(farben) == 1:   # einfarbig: als currentColor fuehren, dann laesst es sich frei faerben
                x[x == farben[0]] = 64; m['k']['c'] = [[0, 100]]
                st = 'duo' if ((x >= 28) & (x < 37)).any() else 'linie' if m['k']['e'] <= 4 else 'flaeche'
            else: st = 'farbe'
            main, zen, zde, dn, g = benenne(w)
            schreibe({'q': n, 'g': 0, 'st': st, 'm': main, 'z': zen, 'zd': zde, 'de': dn, 'ge': g, 'r': ' '.join(w), 'alt': set(), 't': tags, 'td': [], 'k': m['k'], 'w': 1.0, 'mono': st != 'farbe'}, x)
        print(n, anzahl, dict((k, v) for k, v in stat.items() if k.startswith(n)), flush=True)
        del roh
fb.close(); fj.close()
if WUNSCH:
    open(AUS + '/varianten.txt', 'w').write(str(max(0, WUNSCH - anzahl)))
    print('Varianten', max(0, WUNSCH - anzahl), 'bis', WUNSCH)
print('Tokens', o, 'echte Vorlagen', anzahl, 'Pruefmenge', n_val, 'gut', n_gut, 'deutsch', n_de)
print('Stile', stile, 'Gruppen', gruppen, 'szenentauglich', n_kl)
