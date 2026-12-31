import json,glob,re,requests,cv2,numpy as np,pickle
from concurrent.futures import ThreadPoolExecutor as TP
f=[x for x in glob.glob('/tmp/claude-tool-results/*/toolu_01JJD28VKLp49ygi3hNZ1nmk*')][0]
R=[r for r in json.load(open(f))['records'] if r['prompt'].startswith('Exact 4x4')];print(len(R),sum(r['credits'] for r in R))
s=requests.Session()
def g(r):
    for _ in range(4):
        q=s.get(r['file_url'],timeout=60)
        if q.ok:return cv2.imdecode(np.frombuffer(q.content,np.uint8),1)
with TP(8) as e: I=list(e.map(g,R))
X=[];N=[]
for im,r in zip(I,R):
    th=re.search(r'Theme (.*?):',r['prompt'])[1];L=[x.strip() for x in re.split(r';?\s*\b(?:1[0-6]|[1-9]) (?=[a-zA-Z])',r['prompt'].split(th+':')[1]) if x.strip()]
    assert len(L)==16,(th,len(L),L)
    H,W=im.shape[:2];h,w=H//4,W//4;q=int(min(h,w)*.92)
    for k in range(16):
        y=(k//4)*h+(h-q)//2;x=(k%4)*w+(w-q)//2;X.append(cv2.resize(im[y:y+q,x:x+q],(160,160),interpolation=cv2.INTER_AREA));N.append((L[k].rstrip(';'),th))
np.save('tex/tex.npy',np.array(X)[...,::-1]);pickle.dump(N,open('tex/names.pkl','wb'));print(len(X),N[:3])
rng=np.random.default_rng(2);p=rng.choice(len(X),70,replace=False)
cv2.imwrite('/tmp/t.jpg',np.vstack([np.hstack([cv2.resize(X[i],(110,110)) for i in p[j*14:j*14+14]]) for j in range(5)]))
