"""Baut 'Bildwerk Schritte.html': jeder Schritt der 16 Evara-Bilder mit genauen Zahlen. Eingaben: /tmp/schritte.pkl (Protokoll der Vorlagen), /tmp/schritte2.pkl (mit Texturen), /tmp/b6.npz (gezeigte Bilder)"""
import sys;sys.path.insert(0,'gpu');import pickle,numpy as np,cv2,io,base64,re,requests;from PIL import Image;from segpy import seg;from voc import V;import importlib.util
A=pickle.load(open('/tmp/schritte.pkl','rb'));B=pickle.load(open('/tmp/schritte2.pkl','rb'));Q=np.load('/tmp/b6.npz');W=[2,2,1,1,1,1,0,0,1,2,2,0,0,1,2,1];N=pickle.load(open('oi/vorlagen256.pkl','rb'));FV=pickle.load(open('oi/fuchsvorl.pkl','rb'))
DE={'cream':'cremefarben'}
for d in('gpu/lex.txt','gpu/lex2.txt'):
    for l in open(d):
        p=re.split(r'[\t:|=]',l.strip(),maxsplit=1)
        if len(p)==2:
            w=re.split(r'[ ,;]+',p[1].strip());DE.setdefault(p[0].strip(),w[0])
HO=pickle.load(open('oi/ganz_hoch.pkl','rb'));D=pickle.load(open('oi/hoch.pkl','rb'));ob=np.load('gpu/daten/alle.bin.npy');bb=np.memmap('gpu/daten/alle.bin',np.uint8,'r')
s=open('fuchs_ganz2.py').read();pre=s[s.index("L='''"):s.index("with TP(8) as e")].replace("fl=flaechen(np.ascontiguousarray(k),42.,4)[1];","fl=k;").replace("return (a,v,F[f],[O[c] for c in o],x.getvalue(),y.getvalue(),r[1],int(t))","return (r[1],k,int(t))");G_={};exec("import pickle,cv2,numpy as np,io,requests\nfrom PIL import Image\n"+pre,G_)
def foto(i,k):        # das Ausgangsfoto (256) und die Zerlegungswerte
    if i>=8:
        for q in G_['L']+G_['K']:
            n=int(re.match(r'\d+',q).group())
            if G_['R'][n][1]==FV[k][6]:
                a=G_['eins'](q);Z=np.array(Image.open(io.BytesIO(FV[k][4])).convert('RGB')).astype(int)
                if np.abs(a[1].astype(int)-Z).mean()<14:return a[1],42.,4,a[2]
        raise SystemExit('Fuchs nicht gefunden')
    j=N[k][4]
    if j>=10**7:return cv2.resize(cv2.imdecode(np.frombuffer(HO[j-10**7][0],np.uint8),1),(256,256),interpolation=cv2.INTER_AREA)[...,::-1].copy(),62.,6,512
    if j in D:return cv2.resize(cv2.imdecode(np.frombuffer(D[j],np.uint8),1)[...,::-1],(256,256),interpolation=cv2.INTER_AREA),64.,6,512
    a=cv2.imdecode(bb[ob[j]:ob[j+1]],1)[...,::-1];a=cv2.resize(a,(256,256),interpolation=cv2.INTER_CUBIC);return np.clip(a.astype(np.float32)*1.35-cv2.GaussianBlur(a.astype(np.float32),(0,0),1.6)*.35,0,255).astype(np.uint8),64.,6,160
ADJ=set('red blue green yellow white black gray orange pink purple brown beige golden silver turquoise dark colorful close single tall wide clear small fluffy overcast standing sitting wooden old warm bright steep smooth dense bare rugged blurred shiny round flat transparent running walking sleeping swimming solitary modern aerial spotted striped dramatic softlight'.split())
def gross(t):w=DE.get(t,t);return w if t in ADJ else w[:1].upper()+w[1:]
z=lambda x,n=0:f'{x:,.{n}f}'.replace(',','#').replace('.',',').replace('#','.')
def bild(a,q=84,S=None):
    if S:a=cv2.resize(a,(S,S),interpolation=cv2.INTER_AREA if S<a.shape[0] else cv2.INTER_CUBIC)
    return 'data:image/jpeg;base64,'+base64.b64encode(cv2.imencode('.jpg',np.ascontiguousarray(a)[...,::-1],[1,q])[1]).decode()
OF=['Himmel','Wolke','Wasser','Sand','Gras','Laub','Fels','Schnee','Fell','Federn','Sonstiges','Rinde','Lack','Metall','Kunststoff','Glas','Gerät','Stoff','Papier','Straße','Mauer','Fassade','Studio','Boden','Essen','Blüte','Schuppen','Glatt'];FA=['#d1495b','#2e7d6b','#e0a030','#4067a8','#8a5a9e','#5fa04e','#c8703a','#3b9ab2','#a0405f','#7a7f2f','#6b5bd0','#b5892c','#2f5d50','#cf6f9b'];rgb=lambda h:tuple(int(h[i:i+2],16) for i in(1,3,5))
FL=dict(orange='orange',rot='rot',gold='gold',braun='braun',grau='grau',weiss='weiß',schwarz='schwarz');BL=dict(l='nach links',r='nach rechts',f='von vorn')
def werte(i):
    a=A[i*3+W[i]][3];b=B[i];ab=np.abs(a['b'].astype(int)-b['f2'].astype(int)).mean();im,kk,mn,orig=foto(i,a['k']);n,l,f=seg(im,kk,mn);dr=[x for x in a['log'] if x[0]=='draw'][0];sp=a['log'][0][0]=='spiegel';_,_,ox,oy,w=dr;w0=np.float32([[256/w,0,-ox*256/w],[0,256/w,-oy*256/w]]);L=cv2.warpAffine(l.astype(np.float32),w0,(256,256),flags=cv2.INTER_NEAREST).astype(int)
    if sp:L=L[:,::-1]
    u,c=np.unique(L,return_counts=True);c=np.sort(c)[::-1]*100/65536;return dict(a=a,b=b,ab=ab,n0=n,L=L,c=c,w=w,sp=sp,kk=kk,mn=mn,orig=orig,ext=[x for x in a['log'] if x[0] in('wetter','herbst','farbton','fell') and x[1:]!=['']])
def grenzen(L,im):
    e=np.zeros(L.shape,bool);e[1:]|=L[1:]!=L[:-1];e[:,1:]|=L[:,1:]!=L[:,:-1];o=cv2.resize(im,(512,512),interpolation=cv2.INTER_NEAREST).astype(np.float32);L2=cv2.resize(L.astype(np.float32),(512,512),interpolation=cv2.INTER_NEAREST);e=np.zeros((512,512),bool);e[1:]|=L2[1:]!=L2[:-1];e[:,1:]|=L2[:,1:]!=L2[:,:-1];o=o*.8+40;o[e]=(20,28,26);return o.clip(0,255).astype(np.uint8)
def karte(b):
    lab=np.array(b['lab']).reshape(128,128);tid=np.array(b['tid']);key=[x['t']*20+0 for x in b['liste']];o=np.zeros((512,512,3),np.float32);nr={}
    T=[(x['t'],x['v']) for x in b['liste']];M=np.zeros((128,128),int)-1
    for r,(t,v) in enumerate(T):M[np.isin(lab,np.where((tid//20==t)&((tid%20)//2==v))[0])]=r
    M5=cv2.resize(M.astype(np.float32),(512,512),interpolation=cv2.INTER_NEAREST).astype(int);g=cv2.cvtColor(cv2.resize(b['f2'],(512,512)),cv2.COLOR_RGB2GRAY).astype(np.float32)
    for r in range(len(T)):o[M5==r]=rgb(FA[r%14])
    o=o*(.45+.55*g[...,None]/255);l5=cv2.resize(lab.astype(np.float32),(512,512),interpolation=cv2.INTER_NEAREST);e=np.zeros((512,512),bool);e[1:]|=l5[1:]!=l5[:-1];e[:,1:]|=l5[:,1:]!=l5[:,:-1];o[e]=o[e]*.45;o=o.clip(0,255).astype(np.uint8)
    for r in range(len(T)):
        m=(M5==r).astype(np.uint8);d=cv2.distanceTransform(np.pad(m,1),cv2.DIST_L2,5)[1:-1,1:-1]
        if d.max()<9:continue
        y,x=np.unravel_index(d.argmax(),d.shape);t=str(r+1);(tw,th),_=cv2.getTextSize(t,cv2.FONT_HERSHEY_SIMPLEX,.62,2);cv2.circle(o,(int(x),int(y)),max(tw,th)//2+7,(250,250,248),-1,cv2.LINE_AA);cv2.putText(o,t,(int(x-tw/2),int(y+th/2)),cv2.FONT_HERSHEY_SIMPLEX,.62,(24,34,31),2,cv2.LINE_AA)
    return o
if __name__=='__main__':
    P=[q for q in open('/tmp/pe.txt').read().split('\n') if q];E=[werte(i) for i in range(len(B))];print([round(e['ab'],2) for e in E]);S=[];U=[]
    for i,e in enumerate(E):
        b=e['b'];c=e['c'];q=P[i].replace('F:','');tf=np.bincount(b['lab'],minlength=b['n'])*100/16384;ident=f'b{i+1}';alt=(Q['a'] if i<8 else Q['b'])[i%8];a=e['a'];fu=i>=8
        ex=[]
        for x in e['ext']:
            if x[0]=='herbst':ex.append('Grünes Laub auf Gelb, Orange und Rot umgefärbt.')
            if x[0]=='farbton':ex.append('Motiv umgefärbt.')
            if x[0]=='fell':ex.append(f'Fell umgefärbt auf {FL[x[1]]}.')
            if x[0]=='wetter':ex.append('Licht angepasst: '+dict(sunset='Sonnenuntergang (Rot leicht heller, Grün auf 84 %, Blau auf 62 %)',night='Nacht',overcast='bewölkt',rain='Regen',mist='Nebel').get(x[1],x[1])+'.')
        tw=[FL.get(t,t) for t in a['t']];besch=(f"{'Porträt' if a['t'][0]=='p' else 'ganzer Fuchs'}, Blick {BL[a['t'][1]]}, Fell {FL[a['t'][2]]}, "+', '.join(x[:1].upper()+x[1:] for x in a['t'][3:])) if fu else ', '.join(gross(t) for t in a['t'])
        nah=a['t'][0]=='p' if fu else 'close' in a['t'];tier=fu or any(x in('dog','lion') for x in a['ids']);fak=lambda g:1.15*((1 if nah else .72) if g in(8,9) else (.4 if nah else .8) if tier else 1)
        tab=''.join(f'<tr><td><i style="background:{FA[r%14]}">{r+1}</i></td><td><img src="{bild(b["kach"][x["t"]],78,96)}" alt=""></td><td><b>{OF[x["g"]]}</b><br>Textur {x["t"]+1}<br>{"Farbvariante "+str(x["v"]+1) if x["v"] else "Originalfarbe"}</td><td>{x["n"]}</td><td>{z(x["p"],1)} %</td><td>{z(x["m"],1)} %</td><td>{z(x["s"]*100*fak(x["g"]))} %</td></tr>' for r,x in enumerate(b['liste']))
        gr=[z(v,1)+' %' for v in c[:5]];kl=c[-1]*65536/100
        S.append(f'''<section id="{ident}"><h2>{q}</h2><p class="wer">{'Evara Fuchs' if fu else 'Evara'}, Bild {i+1} von 16</p>
<div class="paar"><figure><img src="{bild(alt,86)}" alt="{q}, Vorschau 5"><figcaption>Vorschau 5, ohne Texturen</figcaption></figure><figure><img src="{bild(b['fertig'],86)}" alt="{q}, mit Texturen"><figcaption>Vorschau 6, mit Texturen</figcaption></figure></div>
<ol class="schritt"><li><h3>Vorlage wählen</h3><p>Vorlage {z(a['k']+1)} von {z(a['n'])}. Beschrieben mit: {besch}. Foto von {a['u'] or 'unbekannt'}, CC BY 2.0. Es war Versuch {W[i]+1} von 3, der Prüfer hat ihn als besten behalten.</p></li>
<li><h3>Ausschnitt</h3><p>{z(e['w']/2.56,1)} % der Breite genommen{', gespiegelt' if e['sp'] else ', nicht gespiegelt'}. {' '.join(ex) or 'Keine Umfärbung nötig.'}</p></li>
<li><h3>In Farbflächen zerlegen</h3><p><strong>{z(len(c))} Farbflächen</strong> auf 256 × 256 Punkten. Jede hat einen eigenen Farbverlauf. Die fünf größten decken {', '.join(gr[:-1])} und {gr[-1]} des Bildes ab. Die mittlere Fläche ist {z(np.median(c)*655.36)} Punkte groß, die kleinste {z(kl)} Punkt{'' if kl<1.5 else 'e'}.</p><div class="paar"><figure><img src="{bild(cv2.resize(b['f2'],(512,512),interpolation=cv2.INTER_NEAREST),80)}" alt="Farbflächen"><figcaption>Farbflächen</figcaption></figure><figure><img src="{bild(grenzen(e['L'],b['f2']),76)}" alt="Grenzen der Farbflächen"><figcaption>Grenzen aller Farbflächen</figcaption></figure></div></li>
<li><h3>Texturen auflegen</h3><p>Ähnliche Farbflächen werden zu <strong>{b['n']} Texturflächen</strong> zusammengefasst, die größte mit {z(tf.max(),1)} %. Darauf kommen <strong>{len(b['liste'])} Texturen</strong>. Übernommen wird nur die feine Struktur, die Form bleibt die der Fläche. Die Stärke sagt, wie kräftig die Struktur aufliegt.</p><div class="paar"><figure><img src="{bild(karte(b),80)}" alt="Karte der Texturflächen"><figcaption>Welche Textur wo liegt</figcaption></figure><figure><img src="{bild(cv2.resize(b['tx'],(512,512),interpolation=cv2.INTER_CUBIC),84)}" alt="Farbflächen mit Texturen"><figcaption>Farbflächen mit Texturen</figcaption></figure></div>
<div class="roll"><table><thead><tr><th>Nr.</th><th>Kachel</th><th>Oberfläche</th><th>Flächen</th><th>Anteil am Bild</th><th>Größte Fläche</th><th>Stärke</th></tr></thead><tbody>{tab}</tbody></table></div></li>
<li><h3>Foto daraus malen</h3><p>Das Licht-Netz (17,3 Mio. Werte) malt in einem Durchgang Licht, Haare, Halme und Kanten, 256 × 256 Punkte.</p></li>
<li><h3>Schärfen</h3><p>Das Schärfungsnetz verdoppelt auf 512 × 512 Punkte.</p><div class="paar"><figure><img src="{bild(cv2.resize(b['licht'],(512,512),interpolation=cv2.INTER_CUBIC),84)}" alt="Nach dem Licht-Netz"><figcaption>Nach dem Licht-Netz</figcaption></figure><figure><img src="{bild(b['fertig'],86)}" alt="Fertiges Bild"><figcaption>Fertig</figcaption></figure></div></li></ol></section>''')
        U.append(f'<tr><td><a href="#{ident}">{q}</a></td><td>{z(len(c))}</td><td>{z(c[0],1)} %</td><td>{b["n"]}</td><td>{len(b["liste"])}</td></tr>')
    css='''*{box-sizing:border-box}html{background:#e6ebe4;color:#1d2b27;font:17px/1.55 "Avenir Next","Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;scroll-behavior:smooth;-webkit-text-size-adjust:100%}body{max-width:980px;margin:0 auto;padding:28px 18px 80px}h1{font-size:34px;line-height:1.15;margin:0 0 14px;letter-spacing:-.01em}h2{font-size:27px;line-height:1.2;margin:0}h3{font-size:19px;margin:0 0 4px}h3 span{font-size:14px;font-weight:600;background:#bf4a13;color:#fbfaf6;padding:2px 8px;border-radius:5px;margin-left:6px}p{margin:0 0 12px;max-width:68ch}section{border-top:2px solid #1d2b27;padding-top:22px;margin-top:52px}.wer{color:#50635b;margin-bottom:16px}.paar{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0 6px}figure{margin:0}figure img{width:100%;display:block;border-radius:5px}figcaption{font-size:15px;color:#50635b;padding-top:5px}.schritt{list-style:none;counter-reset:s;padding:0;margin:26px 0 0}.schritt>li{counter-increment:s;padding-left:46px;position:relative;margin-bottom:26px}.schritt>li:before{content:counter(s);position:absolute;left:0;top:-2px;width:32px;height:32px;border-radius:5px;background:#1d2b27;color:#f4f6f1;font-weight:600;display:grid;place-items:center}.roll{overflow-x:auto;margin-top:14px}table{border-collapse:collapse;width:100%;font-size:16px}th{text-align:left;font-weight:600;color:#50635b;font-size:15px;padding:6px 10px 6px 0;border-bottom:1px solid #a9b8ae;vertical-align:bottom}td{white-space:nowrap;padding:7px 12px 7px 0;border-bottom:1px solid #c9d3ca;vertical-align:middle;font-variant-numeric:tabular-nums}td img{width:60px;height:60px;border-radius:5px;display:block}td i{font-style:normal;font-weight:600;color:#fbfaf6;display:inline-grid;place-items:center;min-width:28px;height:28px;border-radius:5px}a{color:#8f3409}.hin{background:#f4f6f1;border-radius:5px;padding:14px 16px;margin:18px 0 26px}.hin p:last-child{margin:0}td:first-child:has(a){white-space:normal}@media(max-width:620px){table{font-size:15px}th{font-size:14px;padding-right:8px}td{padding-right:9px}td img{width:52px;height:52px}html{font-size:16px}h1{font-size:28px}h2{font-size:23px}.schritt>li{padding-left:0}.schritt>li:before{position:static;margin-bottom:8px}.paar{gap:8px}figcaption{font-size:14px}}'''
    kopf='''<h1>Jeder Schritt, Bild für Bild</h1><p>So entstehen die 16 Bilder von Evara und Evara Fuchs in Vorschau 6: wie groß die Farbflächen sind, welche Textur auf welcher Fläche liegt und was die Netze danach daraus machen.</p><div class="hin"><p><strong>Neu gegenüber Vorschau 5:</strong> Texturen liegen als Hilfe auf den Flächen (Schritt 4). In Vorschau 5 lagen dort keine.</p><p>Seit der ersten Fassung dieser Seite korrigiert: Wellen auf glatten Wänden und nächtlichen Straßen sind weg, Fell und Pflanzen landen nicht mehr auf Tassen, Wänden oder Autos.</p></div>'''
    h=f'<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bildwerk: jeder Schritt</title><style>{css}</style></head><body>{kopf}<div class="roll"><table><thead><tr><th>Bild</th><th>Farbflächen</th><th>Größte Fläche</th><th>Texturflächen</th><th>Texturen</th></tr></thead><tbody>{"".join(U)}</tbody></table></div>{"".join(S)}</body></html>'
    open('out/Bildwerk Schritte.html','w').write(h);print(len(h)/1e6,'MB')
