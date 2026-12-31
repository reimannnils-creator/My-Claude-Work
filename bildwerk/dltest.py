import pickle,time,random,requests,cv2,numpy as np
from concurrent.futures import ThreadPoolExecutor as T
cv2.setNumThreads(1)
R=pickle.load(open('meta/rows.pkl','rb'));random.seed(1);S=random.sample(R,400)
s=requests.Session();s.mount('https://',requests.adapters.HTTPAdapter(pool_maxsize=64))
dl=[0,0.,0]
def g(r):
    try: b=s.get(r[0],timeout=30).content
    except Exception as e: return 0
    t=time.time();m=min(r[2],r[3]);f=8 if m>=8*160 else 4 if m>=640 else 2
    im=cv2.imdecode(np.frombuffer(b,np.uint8),{8:cv2.IMREAD_REDUCED_COLOR_8,4:cv2.IMREAD_REDUCED_COLOR_4,2:cv2.IMREAD_REDUCED_COLOR_2}[f])
    dl[1]+=time.time()-t;dl[2]+=im is not None
    return len(b)
for w in (24,48):
    dl[1:]=[0.,0];t=time.time();z=list(T(w).map(g,S[:200] if w==24 else S[200:]));d=time.time()-t
    print(w,'imgs/s',round(200/d,1),'MB/s',round(sum(z)/d/1e6),'avgMB',round(sum(z)/200/1e6,2),'dec ms',round(dl[1]/200*1000),dl[2])
