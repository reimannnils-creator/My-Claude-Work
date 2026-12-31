# Objekte mit von Menschen geprueften Masken (Open Images Segmentation, CC BY 4.0) aus den schon bekannten Fotos heraussuchen
import subprocess,pickle,collections;import numpy as np
from oiwahl import KL
N={}
for l in open('oi/cls.csv'):m,n=l.rstrip('\n').split(',',1);N[m]=n.strip('"')
W=dict(pickle.load(open('oi/wahl.pkl','rb')));W.update(pickle.load(open('oi/wahl2.pkl','rb')));K={}
p=subprocess.Popen(['curl','-s','https://storage.googleapis.com/openimages/v5/train-annotations-object-segmentation.csv'],stdout=subprocess.PIPE,bufsize=1<<22,text=True);h=next(p.stdout);print(h.strip(),flush=True);n=0
for l in p.stdout:
    f=l.rstrip('\n').split(',');n+=1
    if f[1] in W:
        k,B=W[f[1]]
        if N.get(f[2])==k:
            b=next(q for q in B if q[0]==k);x0,x1,y0,y1=map(float,f[4:8])
            if abs(x0-b[1])+abs(x1-b[2])+abs(y0-b[3])+abs(y1-b[4])<.12:K.setdefault(k,[]).append((f[1],f[0],float(f[8] or 0),b[1:5]))
pickle.dump(K,open('oi/masken.pkl','wb'));print(n,sum(map(len,K.values())),sorted(((len(v),k) for k,v in K.items()),reverse=True)[:70])
