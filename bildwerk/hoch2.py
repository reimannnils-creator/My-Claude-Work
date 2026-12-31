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
if __name__=='__main__':
    for d in('content/bw','content/bw/daten','content/bw/stand'):put(d,type='directory')
    c='nets.py voc.py words.py lex.txt lex2.txt foxgpu.py foxlat_tk.py training4.py segpy.py seg.c ae.pt haupt_start.pt fuchs_start.pt detail_start.pt rs_start.pt'.split();L1=[(G+f,'content/bw/'+f) for f in c]+[(G+'stand/'+f,'content/bw/stand/'+f) for f in os.listdir(G+'stand') if f.endswith('.pt')]+[(G+'daten/'+f,'content/bw/daten/'+f) for f in 'lstat.npy alle.pkl worte.pkl alle.bin.npy flach_i.npy gross.bin.npy fuchsgross.bin.npy grosstok.pkl fx.bin.npy fx.pkl fx.bin frei.bin.npy frei.pkl flach.npy fuchsgross.bin alle.bin z.npy me.npy'.split() if os.path.exists(G+'daten/'+f)];L2=[(G+'daten/'+f,'content/bw/daten/'+f) for f in('frei.bin','gross.bin')]
    for n,L in((1,L1),(2,L2)):
        A,J=plan(L)
        with ThreadPoolExecutor(8) as e:list(e.map(teil,sorted(A,key=lambda a:-a[3])))
        put(f'content/bw/fertig{n}.txt',type='file',format='text',content='\n'.join(f'{z} {m}' for z,m in J));print('Teil',n,'oben nach',round(time.time()-T0),'s',flush=True)
