# CC0-Tierfotos (iNaturalist) nach Art laden; mehrere Bilder mittlerer Groesse
import requests,time,pickle,cv2,numpy as np,sys
from concurrent.futures import ThreadPoolExecutor as TP
cv2.setNumThreads(1);s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=16));s.headers['User-Agent']='cc0-training-collector'
SP={'bear':('Ursus americanus',600),'bear2':('Ursus arctos',500),'elephant':('Loxodonta africana',700),'rhino':('Ceratotherium simum',250),'kangaroo':('Macropus giganteus',400),'antelope':('Aepyceros melampus',300),'antelope2':('Antilocapra americana',300),'rabbit':('Sylvilagus floridanus',600),'monkey':('Papio ursinus',250),'monkey2':('Macaca',300),'owl':('Bubo virginianus',400),'owl2':('Athene cunicularia',300),'penguin':('Spheniscus demersus',250),'penguin2':('Pygoscelis',250),'parrot':('Ara',300),'parrot2':('Psittacula krameri',250),'turtle':('Trachemys scripta',400),'turtle2':('Chelonia mydas',250),'seal':('Zalophus californianus',300),'seal2':('Phoca vitulina',300),'dolphin':('Tursiops truncatus',250),'hawk':('Buteo jamaicensis',500),'seagull':('Larus',600),'elephant2':('Elephas maximus',200),'deer3':('Cervus',500),'deer4':('Capreolus capreolus',400),'wolf2':('Canis lupus',250),'fox2':('Urocyon cinereoargenteus',0)}
SP.pop('fox2')
def photo(a):
    u=a[0]
    for z in ('medium','small'):
        try:
            r=s.get(u.replace('square',z),timeout=20)
            if r.ok:
                im=cv2.imdecode(np.frombuffer(r.content,np.uint8),1);h,w=im.shape[:2]
                if min(h,w)<200: return None
                return r.content
        except Exception: pass
for k,(n,N) in SP.items():
    out=[];last=None;t=time.time()
    while len(out)<N:
        q=dict(taxon_name=n,photo_license='cc0',photos='true',per_page=200,order_by='id',order='desc',captive='any',quality_grade='any' if k in('horse','camel') else 'research')
        q.pop('captive')
        if last:q['id_below']=last
        try:J=s.get('https://api.inaturalist.org/v1/observations',params=q,timeout=40).json()['results']
        except Exception as e: print(k,'fehler',str(e)[:80]);time.sleep(10);break
        if not J:break
        last=J[-1]['id'];L=[]
        for o in J:
            if any(a.get('controlled_value_id') in(19,20,25,26,27,28,29,30,31,32) for a in o.get('annotations',[])): continue   # tot, Spuren, Losung, Knochen
            for p in o['photos'][:3 if k=='fox' else 1]:
                if p.get('license_code')=='cc0' and p['url'] and 'inaturalist-open-data' in p['url']: L.append((p['url'],p['id'],(o.get('species_guess') or '')))
        with TP(12) as e: B=list(e.map(photo,L))
        out+=[(l[1],b) for l,b in zip(L,B) if b]
        time.sleep(1.1)
        if len(J)<200:break
    pickle.dump(out,open(f'inat/{k.strip()}{"2" if k!=k.strip() else ""}.pkl','wb'));print(k,len(out),round(time.time()-t),'s',flush=True)
