# Einstellungen fuer Evara messen: erkennt der Pruefer das Motiv, wie nah liegt das Bild an echten Fotos (ohne das Vorlagenfoto)
import sys;TEIL=sys.argv[1];sys.argv=[sys.argv[0]];sys.path.insert(0,'/home/claude/dino')
from evara_py import *;from lade import dino
kl=lambda t,s:np.stack([cv2.resize(a,(s,s),interpolation=cv2.INTER_AREA) for a in t])
def netz4(p,K=Diff):
    q=torch.load(p,map_location='cpu',weights_only=False);m=K(**q['cfg']);m.load_state_dict({k:v.float() for k,v in q['ema'].items()});m.eval();return m
D=dino();mu=torch.tensor([.485,.456,.406])[None,:,None,None];sd=torch.tensor([.229,.224,.225])[None,:,None,None]
def merk(x):
    X=torch.from_numpy(kl(x,112)).permute(0,3,1,2).float()/255
    with torch.autocast('cpu',torch.bfloat16):h=D.forward_features((X-mu)/sd)['x_norm_clstoken']
    return F.normalize(h.float(),dim=-1).numpy()
q=torch.load('oi/pruefer.pt',weights_only=False);C=q['C'];LW,LB,gr=q['L']['weight'].numpy(),q['L']['bias'].numpy(),q['gr'].numpy();T,Q=pickle.load(open('gpu/daten/alle.pkl','rb'))
ixr=np.load('oi/ix_le.npy');KR=np.load('oi/cls_le.npy').astype(np.float32)
P='car red road;dog brown grass;cat gray;horse brown meadow;airplane white blue sky;cup white coffee table;teddy brown;bottle green;phone black;laptop desk;watch silver;shoe red;elephant savanna;lion;owl;bicycle street;motorcycle black;truck road;bus red city;train station;guitar;camera black;chair wooden;boat lake blue;house garden;castle hill;church blue sky;flower pink close;bird branch;cow meadow green;tiger;bear forest;deer forest;rabbit grass;sofa livingroom;clock wall;cake;pizza;apple red;burger plate'.split(';')
W=[[I[w] for w in p.split() if w in I] for p in P];H=[w[0] for w in W]
def werte(x):
    K=merk(x);S=K@LW.T*19.6+LB;a=[];b=[];r=[]
    for k,h in enumerate(H):
        j=np.array([h in T[i] for i in ixr]);s=np.sort(KR[j]@K[k])[::-1] if j.any() else [np.nan]*9;b.append(np.mean(s[1:9]))
        if h in C:c=C.index(h);a.append(S[k,c]>gr[c]);r.append((S[k]>S[k,c]).sum())
    return np.mean(a),np.mean(np.array(r)<3),np.nanmean(b)
if __name__=='__main__':
    m=netz4('gpu/stand/haupt.pt');R=np.random.default_rng(3);n=len(W);PW=[pad(w) for w in W];V0=np.stack([vorlage(w,R) for w in W])
    def lauf(x0,Wx,Ux,s,n_,cfg=4.,gw=1.,seed=5):
        o=[]
        for i in range(0,n,10):o.append(dec(male(m,Wx[i:i+10],Ux[i:i+10],seed+i,None if x0 is None else enc(Tn(x0[i:i+10])),s,g=cfg,n=n_,gw=gw)))
        return np.concatenate(o)
    def zeig(name,x):print(f'{name:28s} erkannt %.3f  top3 %.3f  naehe %.4f'%werte(x),flush=True);B.append(x)
    B=[];U=[pad([])]*n;zeig('Vorlage',V0);zeig('Diffusion',lauf(None,PW,U,1.,22))
    exec(open(TEIL).read())
    cv2.imwrite('/tmp/mess.jpg',np.vstack([np.hstack(list(kl(b,128)[:16])) for b in B])[...,::-1],[1,88]);np.save('/tmp/mess.npy',np.stack([kl(b,128) for b in B]))
