# Nummernschilder, Gesichter und Menschen in den Vorlagenfotos finden (Rahmen aus Open Images), damit sie unkenntlich werden
import subprocess,pickle,collections,sys;sys.path.insert(0,'gpu');import numpy as np
from oiwahl import KL
T,Q=pickle.load(open('gpu/daten/alle.pkl','rb'));Q=np.array(Q);O0=int(np.where(Q==3)[0][0]);OID=pickle.load(open('oi/benutzt.pkl','rb'));L=pickle.load(open('oi/vorlagen256.pkl','rb'));ids={OID[q[4]-O0]:q[4] for q in L if Q[q[4]]==3};print(len(ids),flush=True)
N={}
for l in open('oi/cls.csv'):m,n=l.rstrip('\n').split(',',1);N[m]=n.strip('"')
W={'Vehicle registration plate','Human face','Human head','Person','Man','Woman','Boy','Girl'};B=collections.defaultdict(list)
p=subprocess.Popen(['curl','-s','https://storage.googleapis.com/openimages/v6/oidv6-train-annotations-bbox.csv'],stdout=subprocess.PIPE,bufsize=1<<22,text=True);next(p.stdout)
for l in p.stdout:
    if l[:16] in ids:
        f=l.split(',')
        if N.get(f[2]) in W:B[ids[l[:16]]].append((N[f[2]],*map(float,f[4:8])))
pickle.dump(dict(B),open('oi/schutz.pkl','wb'));c=collections.Counter(r[0] for v in B.values() for r in v);print(len(B),c)
