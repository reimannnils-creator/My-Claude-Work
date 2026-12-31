# Wechsler: uebernimmt laufende Prozessgruppen; neue Auftraege per Datei auftraege/NAME.sh
import subprocess,os,signal,time,sys,glob
S=float(sys.argv[1]);J=[a.split('=') for a in sys.argv[2:]];J=[(n,int(p)) for n,p in J]
def lebt(p):
    try:os.waitpid(p,os.WNOHANG)
    except ChildProcessError:pass
    try:
        os.killpg(p,0);r=os.popen(f'ps -o stat= -g {p}').read().split();return any(not x.startswith('Z') for x in r)
    except ProcessLookupError:return False
def sig(p,s):
    try:os.killpg(p,s)
    except ProcessLookupError:pass
for _,p in J:sig(p,signal.SIGSTOP)
while 1:
    for f in sorted(glob.glob('auftraege/*.sh')):
        n=os.path.basename(f)[:-3];q=open(f).read();os.remove(f);p=subprocess.Popen(q,shell=True,stdout=open(n+'.log','a'),stderr=subprocess.STDOUT,start_new_session=True);sig(p.pid,signal.SIGSTOP);J.append((n,p.pid));print('neu',n,p.pid,flush=True)
    if not J:time.sleep(1);continue
    for n,p in list(J):
        while os.path.exists('pause'):time.sleep(1)
        sig(p,signal.SIGCONT);t=time.time()
        while time.time()-t<S and lebt(p) and not os.path.exists('pause'):time.sleep(1)
        if lebt(p):sig(p,signal.SIGSTOP)
        else:J.remove((n,p));print(n,'fertig',time.strftime('%H:%M'),flush=True)
