# Urheber aller neu verwendeten Open-Images-Fotos (CC BY 2.0) nachtragen
import csv,pickle,subprocess,io
P='quellen/openimages_urheber.csv';alt={r[0] for r in csv.reader(open(P))};neu=set(pickle.load(open('gpu/daten/neu256.pkl','rb'))[1])|{r[1] for p in('oi/teile_roh.pkl','oi/teile_roh2.pkl','oi/fuchs_roh.pkl') for r in pickle.load(open(p,'rb'))};neu-=alt;print(len(alt),len(neu),flush=True);n=0
p=subprocess.Popen(['curl','-s','https://storage.googleapis.com/openimages/2018_04/train/train-images-boxable-with-rotation.csv'],stdout=subprocess.PIPE,bufsize=1<<22,text=True);print(next(p.stdout).strip()[:200]);f=open(P,'a',newline='');w=csv.writer(f)
for l in p.stdout:
    if l[:16] in neu:
        r=next(csv.reader([l]));w.writerow([r[0],r[6],r[7],r[4],r[3]]);n+=1
f.close();print('FERTIG',n)
