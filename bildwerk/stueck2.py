import pickle,cv2,numpy as np,pytesseract,re,os;from multiprocessing import Pool
W=pickle.load(open('oi/teile_wahl.pkl','rb'))
def f(i):
    os.environ['OMP_THREAD_LIMIT']='1';k,r=W[i];a=cv2.imdecode(np.frombuffer(r[3],np.uint8),1);m=cv2.imdecode(np.frombuffer(r[4],np.uint8),0);a[cv2.dilate(m,np.ones((7,7),np.uint8))==0]=128;a=cv2.resize(a,(800,800),interpolation=cv2.INTER_CUBIC);o=[]
    d=pytesseract.image_to_data(a,config='--psm 11',output_type=pytesseract.Output.DICT)
    for t,c in zip(d['text'],d['conf']):
        t=re.sub(r'[^A-Za-z0-9]','',t)
        if len(t)>=3 and float(c)>=45:o.append((t,float(c)))
    return o
if __name__=='__main__':
    os.environ['OMP_THREAD_LIMIT']='1'
    with Pool(2) as p:T=p.map(f,range(len(W)),chunksize=8)
    pickle.dump(T,open('oi/teile_text.pkl','wb'));print(sum(1 for t in T if t),'mit Schrift von',len(T))
