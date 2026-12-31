# Mehr CC0-Tierfotos (iNaturalist), diesmal die beliebtesten zuerst; gleich auf 160 und 512 Pixel zugeschnitten
import requests,time,pickle,cv2,numpy as np,sys,glob,os
from concurrent.futures import ThreadPoolExecutor as TP
cv2.setNumThreads(1);s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=24));s.headers['User-Agent']='cc0-training-collector'
alt=set()
for f in glob.glob('inat/*.pkl')+glob.glob('inat3/*.pkl'):
    q=pickle.load(open(f,'rb'));alt|={a[0] for a in q};del q
print('schon vorhanden',len(alt),flush=True)
SP=[('bison','Bos bison',500),('goat','Ovis',500),('goat','Capra',400),('goat','Oreamnos americanus',300),('seal','Otariidae',500),('seal','Phocidae',500),('duck','Anatidae',1800),('lizard','Iguania',600),('lizard','Lacertidae',400),('fox','Vulpes lagopus',400),('fox','Urocyon cinereoargenteus',700),('fox','Vulpes macrotis',200),('fox','Vulpes velox',200),('fox','Vulpes vulpes',900)]
def photo(a):
    for _ in range(2):
        try:
            r=s.get(a[0].replace('square','medium' if a[2]<.3 else 'medium'),timeout=20)
            if r.ok:
                im=cv2.imdecode(np.frombuffer(r.content,np.uint8),1);h,w=im.shape[:2];q=min(h,w)
                if q<300:return None
                y=int((h-q)*(.42 if h>w else .5));x=(w-q)//2;im=im[y:y+q,x:x+q]
                g=cv2.cvtColor(cv2.resize(im,(256,256),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2GRAY)
                if cv2.Laplacian(g,cv2.CV_32F).std()<7 or g.std()<18:return None      # unscharf oder flau
                return cv2.imencode('.jpg',cv2.resize(im,(160,160),interpolation=cv2.INTER_AREA),[1,93])[1].tobytes(),cv2.imencode('.jpg',cv2.resize(im,(512,512),interpolation=cv2.INTER_CUBIC),[1,90])[1].tobytes() if q>=330 and a[1]%3==0 else None
        except Exception:pass
TI={}
for n in dict.fromkeys(n for _,n,_ in SP):
    try:
        r=[t for t in s.get('https://api.inaturalist.org/v1/taxa',params=dict(q=n,per_page=8),timeout=30).json()['results'] if t['name'].lower()==n.lower()];TI[n]=r[0]['id'] if r else None
    except Exception as e:TI[n]=None
    time.sleep(1.05)
print({k:v for k,v in TI.items() if not v},'ohne Nummer',flush=True)
for nr,(k,n,N) in enumerate(SP):
    z=f'inat3b/b{nr:02d}_{k}.pkl'
    if os.path.exists(z):continue
    out=[];t=time.time();L=[];pg=1
    while len(L)<N*1.25 and pg<=40:
        if not TI.get(n):break
        q=dict(taxon_id=TI[n],photo_license='cc0',photos='true',per_page=200,page=pg,order_by='votes',order='desc',quality_grade='any' if k in('horse','camel') else 'research')
        try:J=s.get('https://api.inaturalist.org/v1/observations',params=q,timeout=60).json()['results']
        except Exception as e:print(k,'fehler',str(e)[:80]);time.sleep(8);pg+=1;continue
        for o in J:
            if any(a.get('controlled_value_id') in(19,20,25,26,27,28,29,30,31,32) for a in o.get('annotations',[])):continue
            p=o['photos'][0]
            if p.get('license_code')=='cc0' and p['url'] and 'inaturalist-open-data' in p['url'] and p['id'] not in alt:alt.add(p['id']);L.append((p['url'],p['id'],len(L)/N))
        pg+=1;time.sleep(1.1)
        if len(J)<200:break
    with TP(16) as e:out=[(l[1],*b) for l,b in zip(L,e.map(photo,L)) if b][:N]
    pickle.dump(out,open(z,'wb'));print(k,n,len(out),round(time.time()-t),'s',flush=True)
print('FERTIG',flush=True)
