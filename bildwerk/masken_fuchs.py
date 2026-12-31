import subprocess,pickle
M='/m/0306r';K=[]
p=subprocess.Popen(['curl','-s','https://storage.googleapis.com/openimages/v5/train-annotations-object-segmentation.csv'],stdout=subprocess.PIPE,bufsize=1<<22,text=True);next(p.stdout)
for l in p.stdout:
    if ','+M+',' in l:
        f=l.rstrip('\n').split(',')
        if f[2]==M:K.append((f[1],f[0],float(f[8] or 0),tuple(map(float,f[4:8]))))
pickle.dump({'Fox':K},open('oi/masken_fuchs.pkl','wb'));print(len(K),len({k[0] for k in K}))
