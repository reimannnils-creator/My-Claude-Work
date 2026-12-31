import requests,time,os,sys
C=dict(l.strip().split('=',1) for l in open('/root/.colab/env'));H={'X-Colab-Runtime-Proxy-Token':C['T']};S={};f=0
while f<8:
    try:
        r=requests.get(C['U']+'/api/contents/content/bw/stand',headers=H,timeout=30);r.raise_for_status();f=0
        L=[(e['path'],e['name'],e['last_modified']) for e in r.json()['content'] if not e['name'].endswith(('.t','.t.npz'))]+[('content/bw/log.txt','../log.txt','x%f'%time.time())]
        for p,n,m in L:
            if S.get(n)!=m:
                q=requests.get(C['U']+'/files/'+p,headers=H,timeout=200)
                if q.status_code==200 and len(q.content)>0:
                    open('/home/claude/own/tpu/stand/'+n+'.neu','wb').write(q.content);os.replace('/home/claude/own/tpu/stand/'+n+'.neu','/home/claude/own/tpu/stand/'+n);S[n]=m
                    if n.endswith('.npz'):print(time.strftime('%H:%M'),n,len(q.content)//1000000,'MB',flush=True)
    except Exception as e:f+=1;print(time.strftime('%H:%M'),str(e)[:120],flush=True)
    time.sleep(25)
print('Laufzeit weg',time.strftime('%H:%M'),flush=True)
