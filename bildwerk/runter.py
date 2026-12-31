# Grosse Datei von der Laufzeit in Teilen parallel holen: python runter.py content/bw/daten/z.npy ziel
import sys,os,time,requests
from concurrent.futures import ThreadPoolExecutor
C=dict(l.strip().split('=',1) for l in open('/root/.colab/env'));H={'X-Colab-Runtime-Proxy-Token':C['T']};S=32<<20
def holen(p,z):
    u=C['U']+'/files/'+p;r=requests.get(u,headers={**H,'Range':'bytes=0-0'},timeout=60);r.raise_for_status();n=int(r.headers['Content-Range'].split('/')[1]);t=time.time();f=os.open(z+'.neu',os.O_CREAT|os.O_WRONLY|os.O_TRUNC);os.ftruncate(f,n)
    def g(o):
        for k in range(6):
            try:
                q=requests.get(u,headers={**H,'Range':f'bytes={o}-{min(n,o+S)-1}'},timeout=300)
                if q.status_code==206 and len(q.content)==min(n,o+S)-o:os.pwrite(f,q.content,o);return
            except Exception:pass
            time.sleep(1+2*k)
        raise SystemExit('Teil fehlt')
    with ThreadPoolExecutor(6) as e:list(e.map(g,range(0,n,S)))
    os.close(f);os.replace(z+'.neu',z);print(p,n/1e6,'MB',round(n/1e6/(time.time()-t),1),'MB/s',flush=True)
if __name__=='__main__':holen(sys.argv[1],sys.argv[2])
