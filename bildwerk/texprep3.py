# Neue Texturboegen: laden, Rasterlinien exakt suchen, sauber zuschneiden, Gleichmaessigkeit messen
import json,re,requests,cv2,numpy as np,pickle,os
from concurrent.futures import ThreadPoolExecutor as TP
R=[r for r in json.load(open('tex2/alle.json'))['records'] if r['prompt'].startswith(('TX2 ','TX3 '))]
R=[r for r in R if 'Theme iris surface' not in r['prompt'] and 'Theme fox eyes' not in r['prompt'] and 'Theme fox body parts' not in r['prompt']]   # nur Oberflaechen, keine ganzen Koerperteile
R.sort(key=lambda r:r['created_date'])
S=requests.Session()
def g(r):
    p='tex2/'+r['id']+'.png'
    if not os.path.exists(p):
        q=S.get(r['file_url'],timeout=60);q.raise_for_status();open(p,'wb').write(q.content)
    return cv2.imread(p)
with TP(8) as e:I=list(e.map(g,R))
def linien(im,ax):
    a=cv2.GaussianBlur(im,(3,3),0).astype(np.float32);a=a if ax==1 else a.transpose(1,0,2)
    d=np.abs(a[:,2:]-a[:,:-2]).sum(2);m=np.minimum(d,60).mean(0);n=a.shape[1];o=[]
    for k in (1,2,3):
        c=n*k//4;w=m[c-26:c+26];j=int(w.argmax());o.append(c-26+j+1 if w[j]>1.5*np.median(w) else c)
    return [0]+o+[n]
X=[];N=[];U=[];K=0
for im,r in zip(I,R):
    th=re.search(r'Theme (.*?):',r['prompt'])[1]
    L=[x.strip() for x in re.split(r';?\s*\b(?:1[0-6]|[1-9]) (?=[a-zA-Z])',r['prompt'].split(th+':')[1]) if x.strip()];assert len(L)==16,(th,L)
    ys,xs=linien(im,0),linien(im,1);K+=sum(abs(a-256*i)>2 for i,a in enumerate(ys[:4]))+sum(abs(a-256*i)>2 for i,a in enumerate(xs[:4]))
    for k in range(16):
        y0,y1,x0,x1=ys[k//4],ys[k//4+1],xs[k%4],xs[k%4+1];q=min(y1-y0,x1-x0)-14;y=(y0+y1-q)//2;x=(x0+x1-q)//2
        if L[k].rstrip(';') in('fur at the ear base',):continue
        t=cv2.resize(im[y:y+q,x:x+q],(192,192),interpolation=cv2.INTER_AREA)
        b=cv2.resize(cv2.cvtColor(t,cv2.COLOR_BGR2LAB),(4,4),interpolation=cv2.INTER_AREA).astype(np.float32)
        X.append(t);N.append((L[k].rstrip(';'),th));U.append(float(b.std((0,1)).mean()))
X=np.array(X)[...,::-1];np.save('tex2/tex3.npy',X);pickle.dump((N,U),open('tex2/names3.pkl','wb'));print(len(X),'Kacheln, verschobene Linien',K,'Ungleichmaessigkeit',np.percentile(U,[5,50,90,99]))
