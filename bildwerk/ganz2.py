import pickle,cv2,numpy as np,pytesseract,re,os,subprocess,collections,threading;from multiprocessing import Pool
O=pickle.load(open('oi/ganz_wahl.pkl','rb'));T,ids=pickle.load(open('gpu/daten/neu256.pkl','rb'));o=np.load('gpu/daten/neu256.bin.npy');b=np.memmap('gpu/daten/neu256.bin',np.uint8,'r')
OHNE={'dog','cat','horse','cow','sheep','goat','pig','donkey','chicken','rabbit','mouse','hedgehog','raccoon','otter','panda','lion','tiger','leopard','elephant','giraffe','zebra','rhino','hippo','camel','monkey','kangaroo','bear','deer','antelope','squirrel','eagle','owl','hawk','duck','swan','goose','penguin','ostrich','parrot','woodpecker','crow','turkey','bird','turtle','crocodile','lizard','snake','frog','fish','shark','dolphin','whale','seal','jellyfish','starfish','crab','snail','ladybug','butterfly','bee','dragonfly','spider','flower','mushroom'}
import sys;sys.path.insert(0,'gpu');from voc import V
def f(q):
    w,i=q
    if V[w] in OHNE:return []
    os.environ['OMP_THREAD_LIMIT']='1';a=cv2.resize(cv2.imdecode(b[o[i]:o[i+1]],0),(640,640),interpolation=cv2.INTER_CUBIC);r=[];d=pytesseract.image_to_data(a,config='--psm 11',output_type=pytesseract.Output.DICT)
    for t,c in zip(d['text'],d['conf']):
        t=re.sub(r'[^A-Za-z0-9]','',t)
        if len(t)>=3 and float(c)>=55:r.append((t,float(c)))
    return r
if __name__=='__main__':
    os.environ['OMP_THREAD_LIMIT']='1';W={ids[i] for _,i in O};N={}
    for l in open('oi/cls.csv'):m,n=l.rstrip('\n').split(',',1);N[m]=n.strip('"')
    P={'Vehicle registration plate','Human face','Human head','Person','Man','Woman','Boy','Girl'};B=set()
    p=subprocess.Popen(['curl','-s','https://storage.googleapis.com/openimages/v6/oidv6-train-annotations-bbox.csv'],stdout=subprocess.PIPE,bufsize=1<<22,text=True);next(p.stdout)
    with Pool(2) as e:
        R=e.map_async(f,O,chunksize=16)
        for l in p.stdout:
            if l[:16] in W and N.get(l.split(',',3)[2]) in P:B.add(l[:16])
        X=R.get()
    pickle.dump((X,B),open('oi/ganz_text.pkl','wb'));print('Schrift',sum(1 for x in X if x),'Personen/Kennzeichen',len(B),'FERTIG')
