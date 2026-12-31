# Jede Farbvorlage einmal neu malen lassen und bewerten: bleibt das Motiv erkennbar, liegt das Ergebnis nah an echten Fotos? -> oi/sieb.npz
import sys;sys.argv=['x','1'];from mess import *;import time,os
m=netz4('gpu/stand/haupt.pt');N=len(LAY);t0=time.time();BS=16;IDS=np.array([e[4] for e in LAY]);kr=[set(T[i]) for i in ixr];JW={}
def nah(k,w,j):
    if w not in JW:JW[w]=np.array([a for a,s in enumerate(kr) if w in s][:4000],int)
    J=JW[w]
    if len(J)<20:return np.nan
    s=KR[J]@k;s[ixr[J]==j]=-1;return float(np.sort(s)[::-1][:8].mean())
E_=np.full((N,5),np.nan,np.float32);MI=np.zeros((N,64,64,3),np.uint8);O=np.random.default_rng(0).permutation(N)
for i in range(0,N,BS):
    ii=O[i:i+BS];V=np.stack([np.array(Image.open(io.BytesIO(LAY[a][2])).convert('RGB').resize((128,128),Image.BICUBIC)) for a in ii]);W_=[pad(LAY[a][0][:6]) for a in ii]
    x=dec(male(m,W_,[pad([])]*len(ii),int(i),enc(Tn(V)),.3,g=7.,n=9));KX=merk(x);KV=merk(V)
    for b,a in enumerate(ii):
        w=next((c for c in LAY[a][0] if c in C),0) if LAY[a][0] and LAY[a][0][0] in C else 0;MI[a]=cv2.resize(x[b],(64,64),interpolation=cv2.INTER_AREA)
        if w:
            c=C.index(w);s=KX[b]@LW.T*19.6+LB;v=KV[b]@LW.T*19.6+LB;E_[a,:3]=s[c]-gr[c],(s-gr>s[c]-gr[c]).sum(),v[c]-gr[c]
        h=LAY[a][0][0] if LAY[a][0] else 0;E_[a,3]=nah(KX[b],h,LAY[a][4]);E_[a,4]=nah(KV[b],h,LAY[a][4])
    if i%320==0:print(i,N,round(time.time()-t0),flush=True);np.savez('oi/sieb.npz',e=E_,ids=IDS,mi=MI)
np.savez('oi/sieb.npz',e=E_,ids=IDS,mi=MI);print('FERTIG',flush=True)
