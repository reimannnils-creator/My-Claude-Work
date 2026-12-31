import sys,base64,json,time,os,requests
from concurrent.futures import ThreadPoolExecutor
C=dict(l.strip().split('=',1) for l in open('/root/.colab/env'));H={'X-Colab-Runtime-Proxy-Token':C['T']};S=30<<20
def put(path,**b):
    for k in range(5):
        r=requests.put(C['U']+'/api/contents/'+path,headers=H,json=b,timeout=300)
        if r.status_code in(200,201):return
        time.sleep(2+3*k)
    raise SystemExit(f'{path} {r.status_code} {r.text[:200]}')
def datei(a):
    q,z=a;n=os.path.getsize(q);k=max(1,-(-n//S));t=time.time()
    with open(q,'rb') as f:
        for i in range(k):
            b=dict(type='file',format='base64',content=base64.b64encode(f.read(S)).decode())
            if k>1:b['chunk']=-1 if i==k-1 else i+1
            put(z,**b)
    print(z,round(n/1e6),'MB',round(n/1e6/(time.time()-t),1),'MB/s',flush=True)
if __name__=='__main__':
    for d in('content/bw','content/bw/daten','content/bw/stand'):put(d,type='directory')
    P=[a.split('=',1) for a in sys.argv[1:]]
    with ThreadPoolExecutor(3) as e:list(e.map(datei,P))
