import numpy as np,cv2,pickle,re
from voc import *
G=['himmel','wolke','wasser','sand','gras','laub','fels','schnee','fell','feder','sonst']
TX=np.load('/home/claude/own/tex/tex.npy');NM_=pickle.load(open('/home/claude/own/tex/names.pkl','rb'))
def grp(n,t):
    a=n+' '+t
    if re.search(r'fur|coat|mane|wool|hide|fleece|hair|mammal|farm animal|cat|dog and',a) and not re.search('cattail|scatter|catkin|cathedral|catch|facade|house',a):return 8
    if re.search(r'feather|plumage|wing|bird',a) and 'nest' not in a and 'butterfly' not in a:return 9
    if re.search(r'snow|ice|arctic|glacier|frost',t) :return 7
    if 'mountain' in t: return 7 if 'snow' in n or 'glacier' in n else 6
    if re.search(r'cloud|overcast|storm and weather',t):return 1
    if re.search(r'sky|skies|space',t):return 0
    if re.search(r'water|wave|lake|river',t) and not re.search('underwater|wet rock|waterfall',t):return 2
    if re.search(r'waterfall|falls|\bsurf\b|lagoon|sea foam',a):return 2
    if re.search(r'sand|dune|desert ground|dry ground|soils|beach$',t) and not re.search('grass|shrub|shell|weed|plant',n):return 3
    if re.search(r'grass|meadow|green landscapes|farmland|savanna|vegetation from',t):return 4
    if re.search(r'foliage|forest|bush|ivy|trees|leaves|branch|autumn|spring|moss|tropical',t):return 5
    if re.search(r'rock|canyon|cliff|volcano|stone',t):return 6
    return 10
TG=np.array([grp(*x) for x in NM_]);TT=[set(cap(a.lower()+'. '+b.lower())) for a,b in NM_]
def maps(im): # im uint8 RGB -> Merkmalskarten
    f=im.astype(np.float32)/255;L=f@np.array([.3,.59,.11],np.float32);b=[L]+[cv2.GaussianBlur(L,(0,0),s) for s in (1.2,2.5,5.)]
    gx=cv2.Sobel(b[1],cv2.CV_32F,1,0);gy=cv2.Sobel(b[1],cv2.CV_32F,0,1);C=(np.abs(f-cv2.GaussianBlur(f,(0,0),5.)).max(2)-np.abs(b[0]-b[3]))
    return np.dstack([f,np.abs(b[0]-b[1]),np.abs(b[1]-b[2]),np.abs(b[2]-b[3]),np.abs(gx),np.abs(gy),np.abs(C)])
def feat(m): # Mittelwerte (...,9) -> 8 Merkmale
    m=np.asarray(m);e=np.log(m[...,3:6]+2e-3)*.35;o=np.log((m[...,7:8]+4e-3)/(m[...,6:7]+4e-3))*.5;return np.concatenate([m[...,:3]*3.2,e,o,m[...,8:9]*4],-1)
TF=feat(np.stack([maps(t).reshape(-1,9).mean(0) for t in TX])).astype(np.float32);TMEAN=TX.reshape(len(TX),-1,3).mean(1)
def smoothlab(lab,S): # Flaechenkarte weich hochrechnen: je Punkt die Flaeche mit groesstem Gewicht
    H,W=lab.shape;ys=(np.arange(S)+.5)*H/S-.5;y0=np.floor(ys).astype(int);fy=ys-y0;I=lambda a:np.clip(a,0,H-1)
    best=np.full((S,S),-1.,np.float32);out=np.zeros((S,S),lab.dtype);K=[(-1,),(0,),(1,),(2,)]
    # B-Spline-Gewichte, Stimmen je Label ueber 4x4 Nachbarn
    w=np.stack([(1-fy)**3/6,(3*fy**3-6*fy**2+4)/6,(-3*fy**3+3*fy**2+3*fy+1)/6,fy**3/6])
    N=[lab[np.ix_(I(y0+a-1),I(y0+b-1))] for a in range(4) for b in range(4)];Wt=[(w[a][:,None]*w[b][None]).astype(np.float32) for a in range(4) for b in range(4)]
    for i in range(16):
        s=np.zeros((S,S),np.float32)
        for j in range(16): s+=Wt[j]*(N[j]==N[i])
        q=s>best;best[q]=s[q];out[q]=N[i][q]
    return out
if __name__=='__main__':
    for g in range(11): print(G[g],(TG==g).sum(),[NM_[i][0] for i in np.where(TG==g)[0][:400:40]][:7])
