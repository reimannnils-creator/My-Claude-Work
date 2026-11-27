"""Python-Gegenstück zu Services/OCRLayout.swift (analyze, Spalten, Überschriften) für Tests mit künstlichen Boxen."""
import re, math
from swift_mirror import pp_split_line, trim_js

HEADER_WORDS = {"englisch","deutsch","english","german","französisch","franzoesisch","français","francais","french","spanisch","spanish","español","espanol","latein","latin","lateinisch","italienisch","italiano","italian","vokabel","vokabeln","vocabulary","vocab","wort","wörter","woerter","bedeutung","übersetzung","uebersetzung","translation","begriff","erklärung","erklaerung","definition","beispiel","beispielsatz","example","meaning","frage","antwort","question","answer","singular","plural","infinitiv","lösung","loesung"}
NUM_RE = re.compile(r'^\s*(\d{1,3})\s*[.)]\s+(.+)$')
BUL_RE = re.compile(r'^\s*[•·▪‣◦*–—-]\s+(.+)$')
NUMHEAD_RE = re.compile(r'^(unit|lektion|kapitel|lesson|chapter|teil|part|section|abschnitt|topic|seite|page)\s+(\d+|[ivx]{1,4})\b', re.I)
WORDHEAD_RE = re.compile(r'^(vocabulary|vokabeln|wortschatz|thema|wörter|words)\b', re.I)

def median(v):
    if not v: return 0
    s = sorted(v); m = len(s) // 2
    return s[m] if len(s) % 2 else (s[m - 1] + s[m]) / 2

class Box:
    def __init__(s, x0, y0, x1, y1): s.x0, s.y0, s.x1, s.y1 = x0, y0, x1, y1
    @property
    def h(s): return s.y1 - s.y0
    @property
    def midx(s): return (s.x0 + s.x1) / 2
    @property
    def midy(s): return (s.y0 + s.y1) / 2

class Obs:
    def __init__(s, text, box, conf=0.95, words=None, slope=None): s.text, s.box, s.conf, s.words, s.slope = text, box, conf, words or [], slope

def split_pieces(o):
    words = sorted([w for w in o.words if trim_js(w[0])], key=lambda w: w[1].x0)
    if len(words) < 2: return [[trim_js(o.text), o.box, o.conf]]
    h = max(0.004, median([w[1].h for w in words])); out = []; cur_t, cur_b = words[0][0], words[0][1]
    for t, b in words[1:]:
        if b.x0 - cur_b.x1 > 1.3 * h:
            out.append([trim_js(cur_t), cur_b, o.conf]); cur_t, cur_b = t, b
        else:
            cur_t += ' ' + t; cur_b = Box(min(cur_b.x0, b.x0), min(cur_b.y0, b.y0), max(cur_b.x1, b.x1), max(cur_b.y1, b.y1))
    out.append([trim_js(cur_t), cur_b, o.conf]); return out

def row_mid(r): return sum(p[1].midy for p in r) / max(1, len(r))
def cluster(pieces):
    rows = []
    for p in sorted(pieces, key=lambda p: p[1].midy):
        if rows:
            last = rows[-1]; mean = row_mid(last); rh = median([q[1].h for q in last])
            if abs(p[1].midy - mean) <= 0.55 * min(p[1].h, rh): last.append(p); continue
        rows.append([p])
    return [sorted(r, key=lambda p: p[1].x0) for r in rows]
def anchors_of(rows, tol):
    edges = sorted(p[1].x0 for r in rows for p in r); clusters = []
    for e in edges:
        if clusters and e - clusters[-1][-1] <= tol: clusters[-1].append(e)
        else: clusters.append([e])
    need = max(2, math.ceil(0.3 * len(rows))); kept = [c for c in clusters if len(c) >= need]
    if len(kept) > 6: kept = sorted(kept, key=lambda c: -len(c))[:6]
    return sorted(sum(c) / len(c) for c in kept)
def col_index(x0, anchors, tol):
    idx = 0
    for j, a in enumerate(anchors):
        if a <= x0 + tol: idx = j
    return idx

def looks_like_heading(text, height, median_h, contextual=False):
    words = text.split()
    if not words or len(words) > 8 or len(text) > 60: return False
    last = text[-1] if text else ' '
    if last in '.!?,;': return False
    if NUMHEAD_RE.search(text): return True
    if pp_split_line(text) is not None: return False
    if WORDHEAD_RE.search(text): return True
    if contextual: return len(words) <= 6
    if height >= 1.25 * median_h: return True
    if last == ':' and len(words) <= 6: return True
    letters = [c for c in text if c.isalpha()]
    return len(letters) >= 3 and all(c.isupper() for c in letters)

def single_line(p, median_h, conf, gap):
    text = trim_js(p[0])
    if not text: return None
    m = NUM_RE.match(text)
    if m: return {'kind': 'numbered', 'cells': [trim_js(m.group(2))], 'number': int(m.group(1)), 'conf': conf, 'gap': gap}
    m = BUL_RE.match(text)
    if m: return {'kind': 'bullet', 'cells': [trim_js(m.group(1))], 'conf': conf, 'gap': gap}
    if looks_like_heading(text, p[1].h, median_h):
        t = text
        while t.endswith(':'): t = t[:-1]
        return {'kind': 'heading', 'cells': [trim_js(t)], 'conf': conf, 'gap': gap}
    return {'kind': 'text', 'cells': [text], 'conf': conf, 'gap': gap}

def is_header(cells):
    filled = [trim_js(c).lower().strip(': ') for c in cells]; filled = [c for c in filled if c]
    return len(filled) >= 2 and all(c in HEADER_WORDS for c in filled)

def analyze(observations):
    layout = {'lines': [], 'columns': 1, 'avg': 1, 'low': [], 'header': None}
    usable = [o for o in observations if trim_js(o.text)]
    if not usable: return layout
    wsum = sum(o.conf * max(1, len(o.text)) for o in usable); wt = sum(max(1, len(o.text)) for o in usable)
    layout['avg'] = wsum / wt if wt else 1
    pieces = [p for o in usable for p in split_pieces(o)]
    slopes = [o.slope for o in usable if o.slope is not None]
    slope = median(slopes) if len(slopes) >= 3 else 0
    if abs(slope) > 0.004:
        for p in pieces:
            dy = slope * p[1].midx; p[1] = Box(p[1].x0, p[1].y0 - dy, p[1].x1, p[1].y1 - dy)
    mh = max(0.004, median([p[1].h for p in pieces]))
    rows = cluster(pieces)
    multi = [r for r in rows if len(r) >= 2]; anchors = []
    if len(multi) >= 2 and len(multi) >= 0.35 * len(rows): anchors = anchors_of(multi, mh)
    layout['columns'] = len(anchors) if len(anchors) >= 2 else 1
    lines = []; prev = None
    pitches = [row_mid(rows[i]) - row_mid(rows[i - 1]) for i in range(1, len(rows))]
    pitch = max(mh, median([x for x in pitches if x > 0]))
    for row in rows:
        mid = row_mid(row); gap = prev is not None and (mid - prev) > 1.8 * pitch; prev = mid
        conf = sum(p[2] for p in row) / max(1, len(row))
        for p in row:
            if p[2] < 0.5:
                for w in p[0].split():
                    w = w.lower().strip('.,;:!?()"\'')
                    if len(w) >= 3: layout['low'].append(w)
        if layout['columns'] >= 2:
            if len(row) >= 2:
                cells = [''] * len(anchors)
                for p in row:
                    j = col_index(p[1].x0, anchors, mh); cells[j] = p[0] if not cells[j] else cells[j] + ' ' + p[0]
                lines.append({'kind': 'table', 'cells': cells, 'conf': conf, 'gap': gap}); continue
            line = single_line(row[0], mh, conf, gap)
            if line:
                if line['kind'] == 'text':
                    j = col_index(row[0][1].x0, anchors, mh)
                    if abs(row[0][1].x0 - anchors[j]) <= mh:
                        cells = [''] * len(anchors); cells[j] = row[0][0]
                        lines.append({'kind': 'table', 'cells': cells, 'conf': conf, 'gap': gap}); continue
                lines.append(line)
            continue
        if len(row) >= 2:
            lines.append({'kind': 'text', 'cells': ['\t'.join(p[0] for p in row)], 'conf': conf, 'gap': gap})
        else:
            line = single_line(row[0], mh, conf, gap)
            if line: lines.append(line)
    ft = next((i for i, l in enumerate(lines) if l['kind'] != 'heading'), None)
    if layout['columns'] >= 2 and ft is not None and lines[ft]['kind'] == 'table' and is_header(lines[ft]['cells']):
        layout['header'] = lines[ft]['cells']; lines.pop(ft)
    layout['lines'] = lines; return layout
