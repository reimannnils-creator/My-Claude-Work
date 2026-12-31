# Bilder fuer den eigenen Pruefer malen: eigene Ergebnisse (falsch) gegen echte Fotos mit denselben Worten (echt)
import sys,time,multiprocessing as mp;sys.argv=['x','1'];from evara_py import *;import foxgpu as X_
from multiprocessing import shared_memory as sm
OUT='/home/claude/own/oi/ur_'
def mal(m,W,U,BS,n,g,gw,aus,seed0):
    o=[];t=time.time()
    for i in range(0,len(W),BS):
        o.append(male(m,W[i:i+BS],U[i:i+BS],seed0+i,g=g,gw=gw,aus=aus,n=n).half().numpy())
        if i%(BS*20)==0:print(i,len(W),round(time.time()-t),flush=True)
    return np.concatenate(o)
if __name__=='__main__':
    R=np.random.default_rng(11);T=pickle.load(open('gpu/daten/worte.pkl','rb'));T0,Q=pickle.load(open('gpu/daten/alle.pkl','rb'));m=netz4('gpu/stand/haupt.pt');NT=(set(ANI)|set(OBJ))-{I['animal']}
    ix=np.load('oi/ix_le.npy');mot=R.permutation(ix)[:1500];rest=R.permutation([i for i in R.integers(0,len(T),6000) if len(T[i])>1 and not set(T[i])&NT])[:900];J=R.permutation(np.concatenate([mot,rest]).astype(np.int64));W=[list(T0[i] if i in set(mot) else T[i])[:int(R.integers(2,8))] for i in J]
    for k in range(4):   # erst Portionen, damit frueh etwas da ist
        s=slice(k*600,(k+1)*600);np.savez(OUT+f'h{k}.npz',z=mal(m,[pad(w) for w in W[s]],[pad([])]*600,20,16,float((5,7,7,9)[k]),1.3,3,1000*k+1),j=J[s],w=np.array([pad(w) for w in W[s]]))
    P='car red road;dog brown grass;cat gray;horse brown meadow;airplane white blue sky;cup white coffee table;teddy brown;bottle green;phone black;laptop desk;watch silver;shoe red;elephant savanna;lion;owl;bicycle street;motorcycle black;truck road;bus red city;train station;guitar;camera black;chair wooden;boat lake blue;cow meadow green;tiger;bear forest;deer forest;rabbit grass;sofa livingroom;clock wall;cake;pizza;apple red;burger plate;bird branch;castle hill;lake mountain;skyline city night;house garden'.split(';')
    WV=[[I[w] for w in p.split() if w in I] for p in P for _ in range(6)];np.savez(OUT+'hv.npz',z=mal(m,[pad(w) for w in WV],[pad([])]*len(WV),20,22,7.,1.3,3,777),w=np.array([pad(w) for w in WV]));del m
    f=netz4('gpu/stand/fuchs.pt');NF=I['fuchszahl'];ORT=[['snow'],['forest'],['autumn','forest'],['meadow','grass'],['field'],['rock'],['mountain'],['beach'],['desert'],['night'],['city','street'],['garden'],['mist','forest'],['sunset','field'],[]]
    def wort():
        v=R.choice(list('flr'),p=[.45,.275,.275]);return [NF,I['portrait' if R.random()<.75 else 'standing'],I['fuchszwei' if v=='f' else 'fuchsdrei']]+([X_.LINKS] if v=='l' else [X_.RECHTS] if v=='r' else [])+[I[X_.FELL[R.choice(list(X_.FELL))]]]+[I[w] for w in ORT[int(R.integers(len(ORT)))] if w in I]
    WF=[wort() for _ in range(1600)]
    for k in range(2):np.savez(OUT+f'f{k}.npz',z=mal(f,[pad(w) for w in WF[k*800:k*800+800]],[pad([NF])]*800,20,16,4.,1.5,4,5000*k+3),w=np.array([pad(w) for w in WF[k*800:k*800+800]]))
    WV=[w for w in WF[:30] for _ in range(6)];np.savez(OUT+'fv.npz',z=mal(f,[pad(w) for w in WV],[pad([NF])]*180,20,22,4.,1.5,4,99),w=np.array([pad(w) for w in WV]));del f
    NQ=3200;ho=sm.SharedMemory(create=True,size=NQ*(128*128*3+128));B=np.ndarray((NQ,128,128,3),np.uint8,ho.buf);BW=np.ndarray((NQ,16),np.int64,ho.buf,NQ*128*128*3);z=mp.Value('l',0);p=mp.Process(target=X_.werker,args=(ho.name,NQ,4242,z,(0,1)),daemon=True);p.start()
    while z.value<NQ:time.sleep(2)
    p.terminate();Z=np.concatenate([enc(Tn(B[i:i+64])).half().numpy() for i in range(0,NQ,64)]);np.savez(OUT+'fe.npz',z=Z,w=BW.copy());cv2.imwrite('/tmp/fe.jpg',np.vstack([np.hstack(list(B[i:i+12])) for i in range(0,48,12)])[...,::-1]);ho.close();ho.unlink();print('FERTIG',flush=True)
