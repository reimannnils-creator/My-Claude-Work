import sys;from fuehrung import *
from nets_gpu import umskalieren
def L(p):q=torch.load(p,weights_only=False,map_location='cpu');e={k:v.float() for k,v in q['ema'].items()};e=e if q.get('um') else umskalieren(e,8)[0];return e
def N(e):m=Diff(V=200,C=8,c=192,d=384,L=8,h=6,T=16);m.load_state_dict(e);return m.eval()
torch.set_num_threads(2)
P=['mountain lake reflection blue sky','sunset ocean orange cloud','waterfall rock moss green forest','tropical beach palm turquoise water','desert dune sand clear sky','flower meadow mountain','eagle flight blue sky','deer forest']
K=['portrait fuchszwei sheep meadow grass','portrait fuchsdrei squirrel cow forest tree','standing fuchszwei sheep meadow','standing fuchsdrei lion goat desert sand','portrait fuchszwei bear snow','standing fuchsdrei squirrel moose rock']
Lh=[enc(p) for p in P];Lf=[pad([I['fuchszahl']]+[I[q] for q in z.split()]) for z in K];O=[]
hs,hw=L('gpu/stand/haupt.pt'),L('gpu/haupt_start.pt');fs,fw=L('gpu/stand/fuchs.pt'),L('gpu/fuchs_start.pt')
ex=lambda a,b,k:{n:a[n]+k*(a[n]-b[n]) for n in a}
def reihe(mh,mf,**kw):
    k2=dict(kw);k2['g']=max(1.,kw['g']-.8);wh,wf=kw.get('w') or (None,None);kw['w']=wh;k2['w']=wf
    O.append(np.hstack(list(dec(lauf(mh,Lh,[enc('')]*8,seed=5,**kw)))+list(dec(lauf(mf,Lf,[pad([I['fuchszahl']])]*6,seed=6,**k2)))));cv2.imwrite('/tmp/slg.png',np.vstack(O)[...,::-1]);print(len(O),flush=True)
A_,B_=N(hs),N(fs)
