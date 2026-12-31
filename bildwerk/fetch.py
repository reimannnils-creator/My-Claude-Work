import subprocess,tarfile,json,re,cv2,numpy as np,pickle,sys,time,os,io,urllib.request
cv2.setNumThreads(1)
exec(open('sel0.py').read().split('rows=[]')[0])
rb2=re.compile(BAD.replace('group of|','').replace('text|','').replace('sign)','sign|signs|medal|coin|plaque|pumpkin|sculpture|costume|dragon|boat race|skier|snowboarder|skateboard|surfer|hiker|cyclist|abstract|artwork|mural|stamp|book|flag|bride|cake|mask|stuffed|bronze|wooden structure|graffiti|fence post|aerial view of a city)'))
H='https://huggingface.co/datasets/drawthingsai/'
def run(i):
    if os.path.exists(f'data/{i:05d}.pkl'): return
    for k in range(6):
        r=subprocess.run(['curl','-sfL','-m','120',f'{H}megalith-10m-sharecap/resolve/main/{i:05d}.tar'],capture_output=True)
        if r.returncode==0: break
        time.sleep(30)
    else: return
    cap={}
    for m in (t:=tarfile.open(fileobj=io.BytesIO(r.stdout))):
        d=json.loads(t.extractfile(m).read()); c=(d.get('sharecap_caption') or '').lower().strip()
        if not c: continue
        p3='.'.join(c.split('.')[:3]); p2='.'.join(c.split('.')[:2])
        if rb2.search(p3): continue
        s=len(set(rs.findall(p3)));an=set(ra.findall(p2)); w,h=d['width'],d['height']
        if not(s>=3 or an) or not w or min(w,h)<480 or max(w,h)/min(w,h)>2: continue
        cap[m.name[:-5]]=c
    p=subprocess.Popen(['curl','-sfL','--speed-time','60','--speed-limit','100000',f'{H}megalith-10m/resolve/main/{i:05d}.tar'],stdout=subprocess.PIPE,bufsize=1<<22)
    out=[];hi=open(f'data/{i:05d}.hi','wb');nh=0
    try:
        for m in (t:=tarfile.open(fileobj=p.stdout,mode='r|',bufsize=1<<21)):
            if not m.name.endswith('.jpg') or m.name[:-4] not in cap: continue
            b=t.extractfile(m).read(); k=m.name[:-4]
            im=cv2.imdecode(np.frombuffer(b,np.uint8),cv2.IMREAD_REDUCED_COLOR_2)
            if im is None or im.std()<12: continue
            g=im.astype(np.int16)
            if (np.abs(g[...,0]-g[...,2]).mean()<3): continue
            h,w=im.shape[:2]; s=min(h,w); y=(h-s)//2;x=(w-s)//2
            a=cv2.resize(im[y:y+s,x:x+s],(160,160),interpolation=cv2.INTER_AREA)
            j=cv2.imencode('.jpg',a,[1,94])[1].tobytes(); off=-1
            if nh<90 and min(m.size,1e9)>170000: off=hi.tell(); hi.write(b); nh+=1
            out.append((k,cap[k],j,off,len(b)))
    except Exception as e: print(i,'err',e,flush=True)
    p.kill();hi.close(); pickle.dump(out,open(f'data/{i:05d}.pkl.t','wb')); os.rename(f'data/{i:05d}.pkl.t',f'data/{i:05d}.pkl')
    return len(cap),len(out)
if __name__=='__main__':
    a,b,s=map(int,sys.argv[1:4])
    for i in range(a,b,s):
        t=time.time(); r=run(i); print(i,r,round(time.time()-t),'s',flush=True)
