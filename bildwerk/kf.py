import sys;SEED0=int(sys.argv[1]);sys.argv=['x',str(SEED0)];from proben4 import *;from fuchs_kleb import kleben;import pickle
R=np.random.default_rng(SEED0);FV=pickle.load(open('oi/fuchsvorl.pkl','rb'));NT=(set(ANI)|set(OBJ))-{I['animal']};LL=[a for a,q in enumerate(LAY) if not set(q[0])&NT]
def grund(ort):
    s=[I[w] for w in ort if w in I];C=sorted(((sum((2 if q[0][0]==i else 1) for i in s if i in q[0])-.12*len(q[0])-.01*min(40,RG[a]),a) for a in LL for q in [LAY[a]] if q[0]),reverse=True)[:14];a=C[int(R.integers(len(C)))][1];im=np.array(Image.open(io.BytesIO(LAY[a][2])).convert('RGB'));return im[:,::-1] if R.random()<.5 else im
P=[('Orange, Herbstwald','p','f','orange',['autumn','forest']),('Weiß, Schnee, links','p','l','weiss',['snow']),('Rot, Wiese','s','r','rot',['meadow','grass']),('Silbergrau, Fels','p','r','grau',['rock','mountain']),('Orange, Schnee','s','l','orange',['snow']),('Goldblond, Feld','p','f','gold',['field']),('Schwarz, Wald','s','r','schwarz',['forest']),('Braun, See','p','l','braun',['lake'])]
def vf(z,v,c,ort):
    J=[q for q in FV if q[0]==z and (q[1]==v or v in'lr' and q[1] in 'lr')];w=[2. if q[2]==c else 1. for q in J];q=J[int(R.choice(len(J),p=np.array(w)/sum(w)))];g=kleben(q if q[1]==v else q,grund(ort),c,R)
    return g[:,::-1].copy() if v in 'lr' and q[1]!=v else g
f=netz4('gpu/stand/fuchs.pt');dm,rs=netz4('gpu/stand/detail.pt',Detail),rsnetz();ZW=dict(p='portrait',s='standing')
WF=[[NF,I[ZW[z]],I['fuchszwei' if v=='f' else 'fuchsdrei']]+([X_.LINKS] if v=='l' else [X_.RECHTS] if v=='r' else [])+[I[X_.FELL[c]]]+[I[w] for w in o if w in I] for _,z,v,c,o in P];n=len(P);U=[pad([NF])]*n
from urteil2 import mk,punkte
torch.set_grad_enabled(False);Z=[];VV=[]
for k in range(3):
    F2=np.stack([vf(z,v,c,o) for _,z,v,c,o in P]);F1=kl(F2,128);tx=np.stack([texf(q,w,R,.3) for q,w in zip(F1,WF)]);Z.append(male(f,[pad(w) for w in WF],U,k+3,enc(Tn(kl(tx,128))),.22,gw=1.5,aus=4,n=10));VV.append(F2)
PZ=np.stack([punkte(UQ['f'],mk(f,z.numpy(),[NF]),WF,2.) for z in Z]);j=PZ.argmax(0);e=dec(torch.stack([Z[j[i]][i] for i in range(n)]));F2=np.stack([VV[j[i]][i] for i in range(n)])
hoch=lambda x:np.stack([cv2.resize(a,(256,256),interpolation=cv2.INTER_LINEAR) for a in x]).astype(np.float32);E1=hoch(e);HT=np.stack([cv2.resize(texf(q,w,R,.3),(256,256),interpolation=cv2.INTER_AREA) for q,w in zip(e,WF)]).astype(np.float32)-E1
G_=.4*(E1+F2-hoch(kl(F2,128)))+.6*F2+.5*HT;o=fein(dm,rs,np.clip(G_,0,255).astype(np.uint8),[pad([NF])]*n,None,1,.5,gk=1);np.save(f'/tmp/kf{SEED0}.npy',o)
cv2.imwrite(f'/tmp/kf{SEED0}.jpg',np.vstack([np.hstack([cv2.resize(x,(300,300),interpolation=cv2.INTER_CUBIC) for x in F2[:]]),np.hstack([cv2.resize(x,(300,300),interpolation=cv2.INTER_AREA) for x in o[:]])])[...,::-1],[1,90])
