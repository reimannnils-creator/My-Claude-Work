# CC0-Tierfotos (iNaturalist) nach Art laden; mehrere Bilder mittlerer Groesse
import requests,time,pickle,cv2,numpy as np,sys
from concurrent.futures import ThreadPoolExecutor as TP
cv2.setNumThreads(1);s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=16));s.headers['User-Agent']='cc0-training-collector'
SP={'fox':('Vulpes vulpes',4000),'deer':('Odocoileus virginianus',1600),'deer ':('Cervidae',900),'moose':('Alces alces',500),'bear':('Ursidae',900),'wolf':('Canis latrans',700),'lion':('Panthera leo',500),'leopard':('Panthera pardus',300),'elephant':('Elephantidae',700),'giraffe':('Giraffa',500),'zebra':('Equus quagga',500),'camel':('Camelus',200),'rhino':('Rhinocerotidae',200),'hippo':('Hippopotamus amphibius',250),'kangaroo':('Macropodidae',500),'bison':('Bison bison',500),'antelope':('Antilopinae',600),'rabbit':('Leporidae',900),'squirrel':('Sciurus',900),'monkey':('Cercopithecidae',500),'goat':('Caprinae',500),'horse':('Equus caballus',300),'eagle':('Haliaeetus leucocephalus',600),'owl':('Strigiformes',700),'heron':('Ardea',800),'swan':('Cygnus',500),'goose':('Branta canadensis',500),'duck':('Anas platyrhynchos',700),'pelican':('Pelecanus',500),'flamingo':('Phoenicopterus',300),'penguin':('Spheniscidae',300),'parrot':('Psittaciformes',500),'turtle':('Testudines',700),'seal':('Pinnipedia',500),'dolphin':('Delphinidae',300),'whale':('Megaptera novaeangliae',250)}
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
