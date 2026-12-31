import subprocess,os,signal,time,sys
J=[(n,subprocess.Popen(c,shell=True,stdout=open(n+'.log','a'),stderr=subprocess.STDOUT,start_new_session=True)) for n,c in [a.split('=',1) for a in sys.argv[2:]]];S=float(sys.argv[1])
def sig(p,s):
    try:os.killpg(p.pid,s)
    except ProcessLookupError:pass
for _,p in J:sig(p,signal.SIGSTOP)
while J:
    for n,p in list(J):
        while os.path.exists('pause'):time.sleep(1)
        sig(p,signal.SIGCONT);t=time.time()
        while time.time()-t<S and p.poll() is None and not os.path.exists('pause'):time.sleep(.5)
        if p.poll() is None:sig(p,signal.SIGSTOP)
        else:J.remove((n,p));print(n,'fertig',p.returncode,flush=True)
