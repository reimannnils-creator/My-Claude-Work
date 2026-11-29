"""chest_v6.py – Waldtruhen v6, flach (keine Umrisse, keine Verläufe): Vorderansicht, Oberseiten heller, Planken mit Fugen,
Eckpfosten, Mittelgurt, Eichel-Schloss. viewBox 120×112, Teile für ChestView: ch-sh, ch-base, ch-lid (Scharnier y≈52),
ch-seam, ch-lock, ch-tw. Seltenheiten: wald (Holz), selten (blau), episch (lila), mega (rot) – Beschläge Holz bzw. Gold.
Aufruf: python3 -I tools/art/chest_v6.py OUTDIR
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo6 import *

PAL = {
    'wald':   dict(top='#E8A33D', base='#CE7C04', groove='#B66D00', low='#B66D00', trim='#EDB786', trimTop='#FED1A8', lock='#FFC800', lockD='#E7A601', hole='#A56644'),
    'selten': dict(top='#6CCBFA', base='#1CB0F6', groove='#1899D6', low='#1899D6', trim='#FFC800', trimTop='#FBE56D', lock='#FBE56D', lockD='#FFC800', hole='#CD7900'),
    'episch': dict(top='#B593EE', base='#9069CD', groove='#6F4EA1', low='#6F4EA1', trim='#FFC800', trimTop='#FBE56D', lock='#FBE56D', lockD='#FFC800', hole='#CD7900'),
    'mega':   dict(top='#FF7878', base='#FF4B4B', groove='#EA2B2B', low='#EA2B2B', trim='#FFC800', trimTop='#FBE56D', lock='#FBE56D', lockD='#FFC800', hole='#CD7900'),
}

def F(d, c):
    return f'<path d="{d}" fill="{c}"/>'

def chest(r):
    c = PAL[r]
    out = []
    out.append('<g class="ch-sh">' + F(rrect(14, 99, 92, 10, 5), '#E5E5E5') + '</g>')
    base = [F(rpoly([(16, 52), (104, 52), (102, 100), (18, 100)], [3, 3, 8, 8]), c['base']),
            F(rpoly([(17, 88), (103, 88), (102, 100), (18, 100)], [0, 0, 8, 8]), c['low']),
            F(rrect(16, 68, 88, 3.5, 1.75), c['groove']),
            F(rrect(54, 52, 12, 48, 3), c['trim']),
            F(rpoly([(10, 52), (28, 52), (28, 100), (24, 104), (8, 104)], [5, 5, 4, 4, 5]), c['trim']), F(rrect(10, 52, 18, 6, 3), c['trimTop']),
            F(rpoly([(92, 52), (110, 52), (112, 104), (96, 104), (92, 100)], [5, 5, 5, 4, 4]), c['trim']), F(rrect(92, 52, 18, 6, 3), c['trimTop'])]
    out.append('<g class="ch-base">' + ''.join(base) + '</g>')
    out.append('<g class="ch-seam">' + F(rrect(16, 51, 88, 5, 2.5), c['groove']) + '</g>')
    lid = [F(rpoly([(16, 44), (20, 22), (36, 10), (84, 10), (100, 22), (104, 44)], [0, 14, 10, 10, 14, 0]), c['top']),
           F(rpoly([(16, 30), (104, 30), (104, 54), (16, 54)], [4, 4, 0, 0]), c['base']),
           F(rrect(16, 41, 88, 3.5, 1.75), c['groove']),
           F(rpoly([(54, 10), (66, 10), (66, 54), (54, 54)], [3, 3, 0, 0]), c['trim']),
           F(rrect(54, 10, 12, 20, 3), c['trimTop']),
           F(rrect(10, 26, 18, 30, 6), c['trim']), F(rrect(10, 26, 18, 7, 3.5), c['trimTop']),
           F(rrect(92, 26, 18, 30, 6), c['trim']), F(rrect(92, 26, 18, 7, 3.5), c['trimTop'])]
    out.append('<g class="ch-lid">' + ''.join(lid) + '</g>')
    # Eichel-Schloss: Hütchen + Nuss, Schlüsselloch
    lock = [F(rpoly([(48, 60), (72, 60), (70, 72), (60, 80), (50, 72)], [8, 8, 9, 5, 9]), c['lock']),
            F(rpoly([(60, 60), (72, 60), (70, 72), (60, 80)], [0, 8, 9, 5]), c['lockD']),
            F(rpoly([(44, 54), (76, 54), (74, 62), (46, 62)], [6, 6, 4, 4]), c['hole']),
            F(rrect(58, 48, 4, 7, 2), c['hole']),
            F(circle(60, 67, 3.2), c['hole']), F(rrect(58.5, 68, 3, 6, 1.5), c['hole'])]
    out.append('<g class="ch-lock">' + ''.join(lock) + '</g>')
    out.append('<g class="ch-tw">' + F(star4(38, 20, 7, 0.34), '#FFFFFF') + '</g>')
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 112" width="120" height="112">' + ''.join(out) + '</svg>'

def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for r in PAL:
        open(os.path.join(out, f'chest-{r}.svg'), 'w').write(chest(r))
    print('ok', len(PAL), 'Truhen')

if __name__ == '__main__':
    main()
