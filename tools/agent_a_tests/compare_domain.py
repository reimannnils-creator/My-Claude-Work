"""Vergleicht das Python-Gegenstück der Swift-Logik (swift_mirror.py) mit dem HTML-Prototyp (ref.json aus js_reference.js).
Aufruf: python3 -I compare_domain.py ref.json ../../BetterVok/Resources/Content/content.json"""
import json, sys
import swift_mirror as M
ref = json.load(open(sys.argv[1])); names = json.load(open(sys.argv[2]))['BOT_NAMES']
bad = 0
def check(label, a, b):
    global bad
    if a != b: bad += 1; print('ABWEICHUNG', label, '\n  js :', str(b)[:300], '\n  py :', str(a)[:300])
    else: print('ok', label)
check('hash', [[n, M.hash_(n)] for n, _ in ref['hash']], ref['hash'])
rng_py = []
for s, _ in ref['rng']:
    r = M.Rng(s); rng_py.append([s, [r.next() for _ in range(12)]])
check('rng (exakte Doubles)', rng_py, ref['rng'])
for b in ref['bots']:
    py = M.league_bots(b['tier'], b['wk'], names); js = [{'name': x['name'], 'c': x['c'], 'av': x['av'], 'daily': x['daily']} for x in b['bots']]
    check(f"leagueBots tier {b['tier']} {b['wk']}", py, js)
for b in ref['botXp']:
    check(f"botXp f={b['f']}", [M.bot_xp(x, b['f']) for x in M.league_bots(2, '2026-11-23', names)], b['xp'])
for s in ref['standings']:
    py = [[r['name'], r['xp'], r['me'], r['av']] for r in M.standings(s['tier'], '2026-11-23', s['f'], s['my'], 'Nils', names)]
    check(f"standings tier {s['tier']} f={s['f']}", py, s['rows'])
for b in ref['board']:
    py = [[r['name'], r['xp'], r['me'], r['av']] for r in M.board_rows(b['k'], 0, 777, 'Nils', names)]
    check(f"boardRows {b['k']}", py, b['rows'])
for e in ref['ensure']:
    lg, promo = M.rolled({'tier': e['tier'], 'week': '2026-11-16', 'xp': e['xp'], 'result': None}, '2026-11-23', 7, 'Nils', names)
    check(f"ensureLeague tier {e['tier']} xp {e['xp']}", [lg, 1 if promo else 0], [e['lg'], e['promos']])
check('judge/norm/fold/lev', [[t, i, M.judge(t, i), M.norm(i), M.fold(M.norm(i)), M.lev(t, i)] for t, i, *_ in ref['judge']], ref['judge'])
def mk(id_, a, b, ex=None): 
    c = {'id': id_, 'a': a, 'b': b, 'k': 'vocab', 'tts': 'en-GB'}
    if ex: c['ex'] = ex
    return c
cards = [mk('c1', 'to arrive', 'ankommen', ['We arrive at six o’clock.', 'Wir kommen um sechs Uhr an.']), mk('c2', 'luggage', 'Gepäck', ['My luggage is very heavy.', 'Mein Gepäck ist sehr schwer.']),
  mk('c3', 'ticket', 'Fahrkarte', ['I have bought a ticket.', 'Ich habe eine Fahrkarte gekauft.']), mk('c4', 'platform', 'Bahnsteig', ['The train leaves from platform four.', 'Der Zug fährt von Bahnsteig vier ab.']),
  mk('c5', 'delay', 'Verspätung'), mk('c6', 'journey', 'Reise', ['The journey takes three hours.', 'Die Reise dauert drei Stunden.']), mk('c7', 'to book', 'buchen'), mk('c8', 'cheap', 'billig'), mk('c9', 'expensive', 'teuer'), mk('c10', 'airport', 'Flughafen')]
for L in ref['lessons']:
    r = M.Rng(L['seed']); lb = M.LB(lambda c: cards, lambda c: True, False, r)
    q = lb.build(cards[:L['sub']], L['mode'])
    py = [{'t': x['t'], 'id': x['c']['id'] if 'c' in x else None, 'dir': x.get('dir') if x['t'] not in ('intro', 'match') else None,
           'opts': [o['id'] for o in x['opts']] if 'opts' in x else None, 'cards': [c['id'] for c in x['cards']] if 'cards' in x else None, 'cz': x.get('cz')} for x in q]
    js = L['q']
    for x in js:
        if x['t'] in ('type', 'build') and x['dir'] is None: x['dir'] = 'ab'   # JS lässt dir bei type/build weg
    pyc = [dict(x) for x in py]
    for x in pyc:
        if x['t'] in ('type', 'build'): x['dir'] = 'ab'
    # Swift hängt am Ende von lesson-Lektionen ein Diktat an (neue Funktion, nicht im Prototyp): abschneiden und Typ prüfen
    extra = [x for x in pyc[len(js):]]
    ok_extra = all(x['t'] == 'dictation' for x in extra) and len(extra) <= 1
    check(f"buildLesson {L['mode']} n={L['sub']} seed={L['seed']} (Prototyp-Teil, {len(js)} Aufgaben)", pyc[:len(js)], js)
    if not ok_extra: bad += 1; print('ABWEICHUNG: unerwartete Zusatzaufgaben', extra)
print('Parser JS parsePairs:', ref['parse']['skipped'], 'übersprungen,', len(ref['parse']['rows']), 'Paare')
print('\nABWEICHUNGEN:', bad); sys.exit(1 if bad else 0)
