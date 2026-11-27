import re
ok = bad = 0
def t(label, cond, extra=''):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print('FEHLER:', label, extra)
FORMULA = re.compile(r'^([A-Z][a-z]?\d*[+\-]?)+$|^\d+(st|nd|rd|th|er|e|ème)$|^\d+[a-zA-Z]{1,3}$')
def mixed(token):
    t = token.strip('.,;:!?()[]"\'')
    letters = sum(c.isalpha() for c in t); digits = sum(c.isdigit() for c in t)
    if letters < 2 or digits == 0: return False
    if FORMULA.match(t): return False
    return letters >= digits
def repair_token(tok):
    return ''.join({'0': 'o', '1': 'l', '5': 's', '3': 'e', '4': 'a'}.get(c, c) for c in tok) if mixed(tok) else tok
for tok, exp in [('b00k', True), ('he11o', True), ('cat5', True), ('H2O', False), ('CO2', False), ('20th', False), ('1990s', False), ('3D', False), ('Brot', False), ('B2', False), ('COVID19', False), ('5km', False), ('wasser', False)]:
    t('mixed ' + tok, mixed(tok) == exp)
t('repair b00k', repair_token('b00k') == 'book'); t('repair he11o', repair_token('he11o') == 'hello'); t('repair cat5', repair_token('cat5') == 'cats'); t('repair H2O bleibt', repair_token('H2O') == 'H2O')
print('ok', ok, 'fehler', bad)
