# Schnell hochladen: grosse Dateien in Teilen parallel; zuerst alles, was der Trainer zum Start braucht
import sys,base64,time,os,requests
from concurrent.futures import ThreadPoolExecutor
C=dict(l.strip().split('=',1) for l in open('/root/.colab/env'));H={'X-Colab-Runtime-Proxy-Token':C['T']};S=30<<20;T0=time.time();G='/home/claude/own/gpu/'
def put(path,**b):
    for k in range(6):
        try:
            r=requests.put(C['U']+'/api/contents/'+path,headers=H,json=b,timeout=300)
            if r.status_code in(200,201):return
        except Exception:pass
        time.sleep(2+3*k)
    raise SystemExit(f'{path} fehlgeschlagen')
def teil(a):
    q,z,o,n=a;k=max(1,-(-n//S))
    with open(q,'rb') as f:
        f.seek(o)
        for i in range(k):
            b=dict(type='file',format='base64',content=base64.b64encode(f.read(min(S,n-i*S))).decode())
            if k>1:b['chunk']=-1 if i==k-1 else i+1
            put(z,**b)
def plan(L,gross=400<<20):
    A=[];J=[]
    for q,z in L:
        n=os.path.getsize(q)
        if n>gross:
            m=-(-n//gross);A+=[(q,f'{z}.t{i:02d}',i*gross,min(gross,n-i*gross)) for i in range(m)];J.append((z,m))
        else:A.append((q,z,0,n))
    return A,J
if __name__=='__main__':      # python3 hoch3.py TEILNR  (Dateiliste je Teil aus tpu/teile.json: lokal -> fern)
    import json
    for d in('content/bw','content/bw/daten','content/bw/stand'):put(d,type='directory')
    for n in sys.argv[1:]:
        L=[(a,b) for a,b in json.load(open('/home/claude/own/tpu/teile.json'))[n] if os.path.exists(a)];A,J=plan(L,200<<20)
        with ThreadPoolExecutor(8) as e:list(e.map(teil,sorted(A,key=lambda a:-a[3])))
        put(f'content/bw/fertig{n}.txt',type='file',format='text',content='\n'.join(f'{z} {m}' for z,m in J)+'\n');print('Teil',n,'oben nach',round(time.time()-T0),'s',round(sum(a[3] for a in A)/1e6),'MB',flush=True)
