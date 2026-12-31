import subprocess,pickle,collections
R=pickle.load(open('oi/teile_roh.pkl','rb'));ids={r[1] for r in R};N={}
for l in open('oi/cls.csv'):m,n=l.rstrip('\n').split(',',1);N[m]=n.strip('"')
W={'Vehicle registration plate','Human face','Human head','Person','Man','Woman','Boy','Girl'};B=collections.defaultdict(list)
p=subprocess.Popen(['curl','-s','https://storage.googleapis.com/openimages/v6/oidv6-train-annotations-bbox.csv'],stdout=subprocess.PIPE,bufsize=1<<22,text=True);next(p.stdout)
for l in p.stdout:
    if l[:16] in ids:
        f=l.split(',');n=N.get(f[2])
        if n in W:B[f[0]].append((n,*map(float,f[4:8])))
pickle.dump(dict(B),open('oi/schutz2.pkl','wb'));print(len(B),collections.Counter(r[0] for v in B.values() for r in v))
