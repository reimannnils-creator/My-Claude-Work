# Texturbibliothek Fassung 3: 752 neue + geprueft gleichmaessige alte Kacheln, 12 Oberflaechen-Gruppen, 10 Farbvarianten je Kachel, eigener Fuchs-Teil
import numpy as np,cv2,pickle,re
import texlib as A
from texlib import maps,feat,smoothlab,cap
G=A.G+['rinde'];_x=np.load('/home/claude/own/tex2/tex.npy');_n,_u=pickle.load(open('/home/claude/own/tex2/names.pkl','rb'))
R_=lambda p,s:re.search(p,s) is not None
def grp(n,t):
    if t.startswith('animal fur'):return 9 if 'feather' in n else 8
    if 'wood' in t:return 10
    if t.startswith('clouds'):return 1
    if t.startswith('skies'):return 0
    if t.startswith('tree bark'):return 11
    if t.startswith('water'):return 2
    if t.startswith('rock'):return 6
    if t.startswith('grass'):return 4
    if t.startswith(('leaves','autumn')):return 5
    if t.startswith('forest and'):return 7 if 'snowy' in n else 6 if 'slope' in n and 'forest' not in n else 5
    if t.startswith('sand'):return 7 if R_('snow|ice|frost',n) else 3
    if 'ground' in t:return 7 if 'snow' in n else 4 if R_('meadow|dandelion|dry brown',n) else 3 if R_('sandy|soil|path',n) else 5
    if 'fur' in t:return 8
    return -1
_g=np.array([grp(*x) for x in _n]);_fuchs=np.array([t.startswith('fox fur') for _,t in _n]);_teil=np.array([t in('nose skin','iris tissue') for _,t in _n]);_ort=np.array([t.startswith('fox habitats') for _,t in _n])
kl=lambda a:cv2.resize(a,(160,160),interpolation=cv2.INTER_AREA)
_i=np.where((_g>=0)&~_teil&~_ort)[0];ok=np.load('/home/claude/own/tex/ok.npy')&(A.TG!=10)&np.array([not R_(r'\b(ear|ears|paw|paws|tail|snout|muzzle|horn|horns|antler|antlers|hoof|leg|legs|claw|claws|beak|head|foot|feet|tusk|trunk skin|tongue|mouth|nose)\b',a.lower()) for a,_ in A.NM_]);_j=np.where(ok)[0]
TX=np.concatenate([np.stack([kl(_x[i]) for i in _i]),A.TX[_j]]);TG=np.concatenate([_g[_i],A.TG[_j]]);NM=[_n[i] for i in _i]+[A.NM_[j] for j in _j];FU=np.concatenate([_fuchs[_i],np.zeros(len(_j),bool)]);ALT=np.concatenate([np.zeros(len(_i),bool),np.ones(len(_j),bool)])
TT=[set(cap(a.lower()+'. '+b.lower())) for a,b in NM]
TE=np.stack([kl(_x[i]) for i in np.where(_teil)[0]]);TEN=[_n[i] for i in np.where(_teil)[0]];TO=np.stack([kl(_x[i]) for i in np.where(_ort)[0]]);TON=[_n[i] for i in np.where(_ort)[0]]
TF=feat(np.stack([maps(t).reshape(-1,9).mean(0) for t in TX])).astype(np.float32);TMEAN=TX.reshape(len(TX),-1,3).mean(1)
# 10 Farbvarianten im gleichen Farbbereich: Helligkeit mal, Saettigung mal, a plus, b plus (Lab, 8 Bit)
VAR=np.array([[1,1,0,0],[.62,.95,0,0],[.8,1,0,0],[.9,1.05,3,2],[1.12,1,0,0],[1.22,.8,0,0],[1.06,1.05,0,9],[1.18,.6,0,1],[.95,1.25,0,0],[.97,.75,-2,-5]],np.float32)
def faerbe(t,v):
    l=cv2.cvtColor(t,cv2.COLOR_RGB2LAB).astype(np.float32);k,s,a,b=VAR[v];l[...,0]*=k;st=min(1,float(np.hypot(l[...,1]-128,l[...,2]-128).mean())/14+.25);l[...,1]=128+(l[...,1]-128)*s+a*st;l[...,2]=128+(l[...,2]-128)*s+b*st
    if k>1:l[...,0]=np.where(l[...,0]>235,235+(l[...,0]-235)*.3,l[...,0])
    return cv2.cvtColor(np.clip(l,0,255).astype(np.uint8),cv2.COLOR_LAB2RGB)
if __name__=='__main__':
    print(len(TX),'Texturen,',len(TX)*10,'mit Varianten; alt',ALT.sum(),'Fuchs',FU.sum(),'Teile',len(TE),[(G[g],int((TG==g).sum())) for g in range(12)])
    r=np.random.default_rng(3);p=[next(i for i,n in enumerate(NM) if q in n[0]) for q in('oak','birch bark','walnut','oak leaves','clear deep blue','cumulus','granite','lawn','ripples','orange red fox')]
    cv2.imwrite('/tmp/var.jpg',np.vstack([np.hstack([cv2.resize(faerbe(TX[i],v),(120,120)) for v in range(10)]) for i in p])[...,::-1])
