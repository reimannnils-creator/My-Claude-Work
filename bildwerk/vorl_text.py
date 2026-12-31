# Vorlagen mit lesbarer Schrift finden (Marken, Namen): tesseract auf dem scharfen Ausschnitt
import pickle,subprocess,os,cv2,numpy as np,re,sys,time;from concurrent.futures import ThreadPoolExecutor as TP
os.environ['OMP_THREAD_LIMIT']='1';D=pickle.load(open('oi/hoch.pkl','rb'));L=pickle.load(open('oi/vorlagen.pkl','rb'));o=np.load('gpu/daten/alle.bin.npy');b=np.memmap('gpu/daten/alle.bin',np.uint8,'r')
def les(j):
    a=cv2.imdecode(np.frombuffer(D[j],np.uint8),0) if j in D else cv2.imdecode(b[o[j]:o[j+1]],0);a=cv2.resize(a,(640,640),interpolation=cv2.INTER_CUBIC);w=[]
    for q in(a,):
        r=subprocess.run(['tesseract','-','-','-l','eng','--psm','11','tsv'],input=cv2.imencode('.png',q)[1].tobytes(),capture_output=True).stdout.decode('utf8','ignore').split('\n')[1:]
        for z in r:
            z=z.split('\t')
            if len(z)>11 and float(z[10])>=55:
                t=re.sub('[^A-Za-z0-9]','',z[11])
                if len(t)>=3 and (t.isalpha() or len(t)>3):w.append((t,float(z[10]),int(z[9])))
    return j,w
if __name__=='__main__':
    t=time.time();O={}
    with TP(2) as e:
        for n,(j,w) in enumerate(e.map(les,[q[4] for q in L])):
            if w:O[j]=w
            if n%500==0:print(n,len(O),round(time.time()-t),flush=True)
    pickle.dump(O,open('oi/text.pkl','wb'));print('FERTIG',len(O),flush=True)
