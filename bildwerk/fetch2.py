# Zweiter Durchgang durch die gemeinfreien Flickr-Fotos (megalith-10m): alles ausser Landschaft und ohne Menschen
import subprocess,tarfile,json,re,cv2,numpy as np,pickle,sys,time,os,io
from voc import cap2,V,I,NEU0
cv2.setNumThreads(1);H='https://huggingface.co/datasets/drawthingsai/'
BAD=re.compile(r'\b(man|woman|men|women|boy|girl|people|person|persons|individual|individuals|child|children|he is|she is|his|her|crowd|couple|player|players|soldier|soldiers|baby|hand|hands|finger|fingers|face|worker|workers|passenger|passengers|pedestrians?|rider|driver|poster|screenshot|diagram|drawing|painting|illustration|map|black and white|black-and-white|monochrome|sepia|collage|tattoo|abstract|mural|graffiti|stamp|nude|blood|weapon|gun|rifle|grave|cemetery|logo|website|document|newspaper|x-ray)\b')
def run(i):
    z=f'neu/{i:05d}.pkl'
    if os.path.exists(z):return
    for k in range(5):
        r=subprocess.run(['curl','-sfL','-m','120',f'{H}megalith-10m-sharecap/resolve/main/{i:05d}.tar'],capture_output=True)
        if r.returncode==0:break
        time.sleep(20)
    else:return
    cap={}
    for m in (t:=tarfile.open(fileobj=io.BytesIO(r.stdout))):
        d=json.loads(t.extractfile(m).read());c=(d.get('sharecap_caption') or '').lower().strip()
        if not c or BAD.search('.'.join(c.split('.')[:5])):continue
        w,h=d['width'],d['height']
        if not w or min(w,h)<480 or max(w,h)/min(w,h)>2:continue
        q=cap2(c);n=sum(x>=NEU0 for x in q)
        if n<2 or len(q)<3:continue
        cap[m.name[:-5]]=(q,c[:300])
    p=subprocess.Popen(['curl','-sfL','--speed-time','60','--speed-limit','100000',f'{H}megalith-10m/resolve/main/{i:05d}.tar'],stdout=subprocess.PIPE,bufsize=1<<22);out=[];nh=0
    try:
        for m in (t:=tarfile.open(fileobj=p.stdout,mode='r|',bufsize=1<<21)):
            k=m.name[:-4]
            if not m.name.endswith('.jpg') or k not in cap:continue
            im=cv2.imdecode(np.frombuffer(t.extractfile(m).read(),np.uint8),cv2.IMREAD_REDUCED_COLOR_2)
            if im is None or im.std()<12:continue
            g=im[::4,::4].astype(np.int16)
            if np.abs(g[...,0]-g[...,2]).mean()<3:continue
            h,w=im.shape[:2];s=min(h,w);y=(h-s)//2;x=(w-s)//2;a=im[y:y+s,x:x+s];J=lambda n,q:cv2.imencode('.jpg',cv2.resize(a,(n,n),interpolation=cv2.INTER_AREA if s>=n else cv2.INTER_CUBIC),[1,q])[1].tobytes()
            b=None
            if s>=480 and nh<70 and len(out)%5==0:b=J(512,88);nh+=1
            out.append((k,cap[k][0],J(160,93),b,cap[k][1]))
    except Exception as e:print(i,'err',e,flush=True)
    p.kill();pickle.dump(out,open(z+'.t','wb'));os.replace(z+'.t',z);return len(cap),len(out)
if __name__=='__main__':
    a,b,s=map(int,sys.argv[1:4])
    for i in range(a,b,s):
        t=time.time();r=run(i);print(i,r,round(time.time()-t),'s',flush=True)
