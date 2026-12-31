"""Diffusion Fuchs neu, Schritt 3: 214 ganze Open-Images-Fuchsbilder dazu, Ortswoerter anlernen, alles packen -> gpu/daten/fn.pkl"""
import sys;sys.path[:0]=['gpu','/home/claude/dino'];import pickle,re,cv2,numpy as np,torch,torch.nn.functional as Fn,io,requests,time;from concurrent.futures import ThreadPoolExecutor as TP;from lade import dino
s=open('fuchs_ganz2.py').read();pre=s[s.index("L='''"):s.index("with TP(8) as e")];pre=pre.replace("fl=flaechen(np.ascontiguousarray(k),42.,4)[1];","fl=k;").replace("return (a,v,F[f],[O[c] for c in o],x.getvalue(),y.getvalue(),r[1],int(t))","return (a,v,F[f],[O[c] for c in o],k,m,r[1],int(t))")
from PIL import Image;exec(pre)
with TP(8) as e:N=[q for q in e.map(eins,L+K) if q[7]>=190]
print(len(N),'aus Open Images');A=pickle.load(open('oi/fn_roh.pkl','rb'));Fe=np.load('oi/fn_f.npy').astype(np.float32);n=len(A);U=np.load('oi/fn_urteil.npz');D=dino().eval();M,S=np.float32([.485,.456,.406]),np.float32([.229,.224,.225])
Y=np.stack([cv2.resize(np.ascontiguousarray(q[4]),(168,168),interpolation=cv2.INTER_AREA) for q in N]);Y=np.concatenate([Y,Y[:,:,::-1]]);C=[]
with torch.no_grad(),torch.autocast('cpu',torch.bfloat16):
    for i in range(0,len(Y),32):f=D.forward_features(torch.from_numpy(((Y[i:i+32]/255.-M)/S).astype(np.float32)).permute(0,3,1,2));C.append(f['x_norm_clstoken'].float())
C=torch.cat(C);OR=['wiese','wald','schnee','fels','strasse','herbst','wueste'];T=torch.tensor([[float(o in q[3]) for o in OR] for q in N]*2);W=torch.zeros(385,len(OR),requires_grad=True);x=torch.cat([C*2/C.norm(dim=1,keepdim=True),torch.ones(len(C),1)],1);o=torch.optim.LBFGS([W],max_iter=500,line_search_fn='strong_wolfe')
def f():o.zero_grad();l=Fn.binary_cross_entropy_with_logits(x@W,T,pos_weight=((1-T).sum(0)/T.sum(0)).clamp(max=6))+3e-3*(W[:-1]**2).sum();l.backward();return l
o.step(f);c=torch.from_numpy(Fe[:n,:384]);P=(torch.cat([c*2/c.norm(dim=1,keepdim=True),torch.ones(n,1)],1)@W).detach().sigmoid().numpy()
from foxgpu import art
R=[];Q=[]
for i,(a,m,p,bl,_,_j) in enumerate(A):
    if U['schlecht'][i]>-2 or m is None:continue
    a=np.ascontiguousarray(a);l=cv2.cvtColor(a,cv2.COLOR_RGB2LAB).astype(np.float32);h=cv2.dilate(m.astype(np.uint8),np.ones((5,5),np.uint8))<1;b=l[h] if h.sum()>400 else l.reshape(-1,3);L0,A0,B0=b[:,0].mean()/2.55,b[:,1].mean()-128,b[:,2].mean()-128;ch=np.hypot(b[:,1]-128,b[:,2]-128).mean();T_=[]
    gruen=((b[:,1]<122)&(b[:,2]>133)).mean();w=dict(zip(OR,P[i]))
    if w['schnee']>.5 and L0>45 and ch<16:T_.append('schnee')
    elif gruen>.35:T_.append('wiese')
    if w['wald']>.6 and L0<48 and 'schnee' not in T_:T_.append('wald')
    if w['herbst']>.6 and A0>1:T_.append('herbst')
    if w['strasse']>.6 and ch<13 and 'schnee' not in T_:T_.append('strasse')
    if w['fels']>.6 and gruen<.2 and 'schnee' not in T_:T_.append('fels')
    if w['wueste']>.6 and gruen<.1 and L0>50 and 'schnee' not in T_:T_.append('wueste')
    if L0<14:T_.append('nacht')
    v='lfr'[U['blick'][i].argmax()] if U['blick'][i].max()>.5 else '';v=bl or v;R.append((cv2.imencode('.png',a[...,::-1])[1].tobytes(),np.packbits(m.astype(np.uint8)),p,v,art(a,m.astype(np.uint8)),T_));Q.append((a,p,v,R[-1][4],T_))
for a_,v,fe,orte,k,m,*_ in N:
    a=cv2.resize(np.ascontiguousarray(k),(160,160),interpolation=cv2.INTER_AREA);m=(cv2.resize(m,(160,160))>127).astype(np.uint8);R.append((cv2.imencode('.png',a[...,::-1])[1].tobytes(),np.packbits(m),a_,v,fe,[x for x in orte if x not in('nebel','flocken')]));Q.append((a,a_,v,fe,orte))
pickle.dump(R,open('gpu/daten/fn.pkl','wb'));from collections import Counter;print(len(R),Counter(r[2] for r in R),Counter(r[3] for r in R),Counter(r[4] for r in R),Counter(x for r in R for x in r[5]),Counter(len(r[5]) for r in R));Z=[]
for i in np.random.default_rng(6).permutation(len(Q))[:140]:
    a,p,v,fe,t=Q[i];a=cv2.resize(a[...,::-1],(136,136)).copy();cv2.rectangle(a,(0,0),(136,11),(0,0,0),-1);cv2.putText(a,f'{p}{v} {fe[:5]} {" ".join(x[:5] for x in t)}',(1,9),0,.32,(0,255,255),1);Z.append(a)
cv2.imwrite('/tmp/v.jpg',np.vstack([np.hstack(Z[j:j+14]) for j in range(0,140,14)]),[1,85])
