import requests,pickle,time,cv2,numpy as np,re
from concurrent.futures import ThreadPoolExecutor as TP
cv2.setNumThreads(1);s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=16));s.headers['User-Agent']='cc0-training-collector';O=[]
def g(u,red=1):
    for u_ in ([u] if isinstance(u,str) else u):
        try:
            r=s.get(u_,timeout=30)
            if r.ok and len(r.content)>8000:
                im=cv2.imdecode(np.frombuffer(r.content,np.uint8),1 if len(r.content)<700000 else cv2.IMREAD_REDUCED_COLOR_2 if len(r.content)<2500000 else cv2.IMREAD_REDUCED_COLOR_4)
                if im is None or min(im.shape[:2])<200: return None
                k=640/max(im.shape[:2]);im=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA) if k<1 else im;return cv2.imencode('.jpg',im,[1,94])[1].tobytes()
        except Exception: pass
def add(n,U):
    with TP(10) as e:B=[b for b in e.map(g,U) if b]
    O.extend((n,b) for b in B);print(n,len(U),len(B),flush=True);pickle.dump(O,open('inat/foxmehr.pkl','wb'))
add('megalith',[x[0] for x in pickle.load(open('meta/foxcc0.pkl','rb'))])
# GBIF/iNaturalist: nur Medien mit eigener CC0-Angabe, die noch nicht geladen sind
have={i for i,_ in pickle.load(open('inat/fox.pkl','rb'))};U=[]
for off in range(0,4500,300):
    j=s.get('https://api.gbif.org/v1/occurrence/search',params=dict(taxonKey=5219243,mediaType='StillImage',license='CC0_1_0',datasetKey='50c9509d-22c7-4a22-a47d-8c48425ef4a7',limit=300,offset=off),timeout=90).json()
    for r in j['results']:
        for m in r.get('media',[])[:3]:
            q=re.search(r'photos/(\d+)/',m.get('identifier','') or '')
            if q and 'publicdomain/zero' in (m.get('license') or '') and int(q[1]) not in have: have.add(int(q[1]));U.append([m['identifier'].replace('original','medium'),m['identifier'].replace('original','large')])
    if j.get('endOfRecords'):break
add('gbif',U)
U=[];seen=set()
for q in ['red fox','fox wildlife','fox cub','fox kit','vulpes vulpes','fox snow','foxes','young fox']:
    for p in range(1,13):
        try:r=s.get('https://api.openverse.org/v1/images/',params=dict(q=q,license='cc0,pdm',page_size=20,page=p,category='photograph'),timeout=40)
        except Exception as e:break
        if not r.ok: print(q,p,r.status_code,r.text[:80]);break
        j=r.json()
        for x in j['results']:
            if x['id'] in seen or not re.search(r'fox|vulpes',((x.get('title') or '')+' '+' '.join(t['name'] for t in (x.get('tags') or []))).lower()):continue
            seen.add(x['id']);U.append(x['url'])
        if p>=j.get('page_count',1):break
        time.sleep(1.2)
add('openverse',U)
