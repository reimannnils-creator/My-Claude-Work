import math
ok = bad = 0
def t(label, cond, extra=''):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print('FEHLER:', label, extra)
MAXU, MINU = 14, 4
def split_evenly(cards):
    if len(cards) <= MAXU: return [cards]
    k = math.ceil(len(cards) / 12.0); size = math.ceil(len(cards) / max(1, k)); return [cards[i:i + size] for i in range(0, len(cards), size)]
def shape(inp):
    merged = []; pending = []; pt = ''
    for title, cards in inp:
        cur = [title, list(cards)]
        if pending:
            cur[1] = pending + cur[1]
            if not cur[0]: cur[0] = pt
            pending = []; pt = ''
        if len(cur[1]) < MINU:
            if merged:
                if len(merged[-1][1]) + len(cur[1]) <= MAXU: merged[-1][1] += cur[1]
                else: merged.append(cur)
            else: pending = cur[1]; pt = cur[0]
            continue
        merged.append(cur)
    if pending:
        if not merged: merged.append([pt, pending])
        else: merged[-1][1] += pending
    res = []
    for title, cards in merged:
        parts = split_evenly(cards)
        for i, p in enumerate(parts):
            tt = title
            if len(parts) > 1: tt = '' if not title else f'{title} ({i + 1}/{len(parts)})'
            res.append([tt, p])
    for i, r in enumerate(res):
        if not r[0]: r[0] = f'Einheit {i + 1}'
    return res
c = lambda n: list(range(n))
r = shape([('', c(30))]); t('30 → 3 Einheiten à 10', [len(x[1]) for x in r] == [10, 10, 10] and r[0][0] == 'Einheit 1', r)
r = shape([('', c(15))]); t('15 → 8+7', [len(x[1]) for x in r] == [8, 7], r)
r = shape([('', c(14))]); t('14 → 1', len(r) == 1)
r = shape([('Food', c(26))]); t('26 mit Titel', [x[0] for x in r] == ['Food (1/3)', 'Food (2/3)', 'Food (3/3)'] and [len(x[1]) for x in r] == [9, 9, 8], r)
r = shape([('A', c(10)), ('B', c(2)), ('C', c(8))]); t('B (2) in A', [(x[0], len(x[1])) for x in r] == [('A', 12), ('C', 8)], r)
r = shape([('A', c(2)), ('B', c(9))]); t('A (2) vorn in B', [(x[0], len(x[1])) for x in r] == [('A', 11)] or [(x[0], len(x[1])) for x in r] == [('B', 11)], r)
r = shape([('A', c(13)), ('B', c(3)), ('C', c(8))]); t('B bleibt allein, A zu voll', [(x[0], len(x[1])) for x in r] == [('A', 13), ('B', 3), ('C', 8)], r)
r = shape([('A', c(3))]); t('einzige kleine bleibt', [(x[0], len(x[1])) for x in r] == [('A', 3)], r)
r = shape([]); t('leer', r == [])
print('ok', ok, 'fehler', bad)
