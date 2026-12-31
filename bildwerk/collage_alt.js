/* Collage-Modell: Flaechen zerlegen, Texturen zuordnen und einsetzen, Raender verrauschen, Text gekruemmt setzen */
const Collage=(()=>{
  const find=(p,x)=>{while(p[x]!==x){p[x]=p[p[x]];x=p[x];}return x;};
  function seg(im,W,H,k=220,minsz=20){ // im: Uint8 RGB
    const n=W*H;let s=new Float32Array(n*3),t=new Float32Array(n*3);
    for(let i=0;i<n;i++){const r=im[i*3],g=im[i*3+1],b=im[i*3+2],l=.299*r+.587*g+.114*b;s[i*3]=l;s[i*3+1]=(b-l)*.7;s[i*3+2]=(r-l)*.9;}
    for(let it=0;it<2;it++){for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=(y*W+x)*3,c0=s[c],c1=s[c+1],c2=s[c+2];let a0=0,a1=0,a2=0,ws=0;
      for(let dy=-2;dy<=2;dy++){const Y=y+dy;if(Y<0||Y>=H)continue;for(let dx=-2;dx<=2;dx++){const X=x+dx;if(X<0||X>=W)continue;const q=(Y*W+X)*3,d0=s[q]-c0,d1=s[q+1]-c1,d2=s[q+2]-c2,d=(d0*d0+d1*d1+d2*d2)/500,w=1/(1+d*d);ws+=w;a0+=w*s[q];a1+=w*s[q+1];a2+=w*s[q+2];}}t[c]=a0/ws;t[c+1]=a1/ws;t[c+2]=a2/ws;}[s,t]=[t,s];}
    const ea=[],eb=[],ew=[],D=(i,j)=>{const a=s[i*3]-s[j*3],b=s[i*3+1]-s[j*3+1],c=s[i*3+2]-s[j*3+2];return Math.min(1023,8*Math.sqrt(a*a+b*b+c*c))|0;},E=(i,j)=>{ea.push(i);eb.push(j);ew.push(D(i,j));};
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;if(x+1<W)E(i,i+1);if(y+1<H)E(i,i+W);if(x+1<W&&y+1<H)E(i,i+W+1);if(x>0&&y+1<H)E(i,i+W-1);}
    const m=ea.length,cnt=new Int32Array(1026);for(let i=0;i<m;i++)cnt[ew[i]+1]++;for(let i=0;i<1025;i++)cnt[i+1]+=cnt[i];const O=new Int32Array(m);for(let i=0;i<m;i++)O[cnt[ew[i]]++]=i;
    const p=new Int32Array(n),sz=new Int32Array(n).fill(1),inn=new Float32Array(n),c=new Float64Array(n*3);for(let i=0;i<n;i++)p[i]=i;for(let i=0;i<n*3;i++)c[i]=im[i];
    const U=(a,b,w)=>{p[b]=a;sz[a]+=sz[b];inn[a]=w;for(let j=0;j<3;j++)c[a*3+j]+=c[b*3+j];},DC=(a,b)=>{let d=0;for(let j=0;j<3;j++){const q=c[a*3+j]/sz[a]-c[b*3+j]/sz[b];d+=q*q;}return d;};
    for(let q=0;q<m;q++){const i=O[q],a=find(p,ea[i]),b=find(p,eb[i]);if(a===b)continue;const w=ew[i]/8;if(w<=inn[a]+k/sz[a]&&w<=inn[b]+k/sz[b]&&(sz[a]<8||sz[b]<8||DC(a,b)<676))U(a,b,w);}
    for(let r=0;r<3;r++)for(let q=0;q<m;q++){const i=O[q],a=find(p,ea[i]),b=find(p,eb[i]);if(a===b)continue;const d=DC(a,b),u=Math.min(sz[a],sz[b]);if((u<minsz&&(r===2||u<minsz/3||d<4900))||d<121)U(a,b,inn[a]);}
    const id=new Int32Array(n).fill(-1),lab=new Int32Array(n),flat=new Uint8Array(n*3);let L=0;const col=[];for(let i=0;i<n;i++){const a=find(p,i);if(id[a]<0){id[a]=L++;col.push([c[a*3]/sz[a],c[a*3+1]/sz[a],c[a*3+2]/sz[a]]);}lab[i]=id[a];for(let j=0;j<3;j++)flat[i*3+j]=col[id[a]][j]+.5;}
    return{lab,flat,col,n:L};}
  function smooth(lab,H,S){ // weiche Konturen: groesstes B-Spline-Gewicht gewinnt
    const w=new Float32Array(S*4),y0=new Int32Array(S),o=new Int32Array(S*S);for(let i=0;i<S;i++){const y=(i+.5)*H/S-.5,f0=Math.floor(y),f=y-f0;y0[i]=f0;w.set([(1-f)**3/6,(3*f**3-6*f*f+4)/6,(-3*f**3+3*f*f+3*f+1)/6,f**3/6],i*4);}
    const cl=a=>a<0?0:a>=H?H-1:a,L=new Int32Array(16),G=new Float32Array(16);
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){let u=0;for(let a=0;a<4;a++){const Y=cl(y0[y]+a-1)*H;for(let b=0;b<4;b++){const l=lab[Y+cl(y0[x]+b-1)],g=w[y*4+a]*w[x*4+b];let j=0;while(j<u&&L[j]!==l)j++;if(j===u){L[u]=l;G[u++]=g;}else G[j]+=g;}}
      let m=0;for(let j=1;j<u;j++)if(G[j]>G[m])m=j;o[y*S+x]=L[m];}return o;}
  function regions(sg,H){const{lab,col,n}=sg,A=new Float64Array(n*6),T=new Uint8Array(n*4),nb=new Float64Array(n*4);
    for(let y=0;y<H;y++)for(let x=0;x<H;x++){const l=lab[y*H+x],a=l*6,X=x/H,Y=y/H;A[a]++;A[a+1]+=X;A[a+2]+=Y;A[a+3]+=X*X;A[a+4]+=Y*Y;if(!y)T[l*4]=1;if(y===H-1)T[l*4+1]=1;if(!x)T[l*4+2]=1;if(x===H-1)T[l*4+3]=1;
      for(const j of[x+1<H?y*H+x+1:-1,y+1<H?(y+1)*H+x:-1])if(j>=0){const k=lab[j];if(k!==l)for(const[u,v]of[[l,k],[k,l]]){for(let c=0;c<3;c++)nb[u*4+c]+=col[v][c]/255;nb[u*4+3]++;}}}
    const R=[];for(let l=0;l<n;l++){const a=l*6,c=A[a],mx=A[a+1]/c,my=A[a+2]/c,w=Math.max(1,nb[l*4+3]);R.push([col[l][0]/127.5-1,col[l][1]/127.5-1,col[l][2]/127.5-1,mx*2-1,my*2-1,Math.sqrt(c)/64,4*Math.sqrt(Math.max(0,A[a+3]/c-mx*mx)),4*Math.sqrt(Math.max(0,A[a+4]/c-my*my)),T[l*4],T[l*4+1],T[l*4+2],T[l*4+3],nb[l*4]/w*2-1,nb[l*4+1]/w*2-1,nb[l*4+2]/w*2-1]);}return R;}
  const lin=(W,b,x,O,I)=>{const y=new Float32Array(O);for(let o=0;o<O;o++){let s=b[o];const q=o*I;for(let i=0;i<I;i++)s+=W[q+i]*x[i];y[o]=s;}return y;},silu=x=>x.map(v=>v/(1+Math.exp(-v)));
  /* Texturwahl: Zuordner-Netz sagt Oberflaeche voraus; gleichartige Flaechen teilen sich EINE gleichmaessige Textur */
  function choose(R,M,lib,ids,rnd){const NV=196,out=new Int32Array(R.length),s=new Set(ids),mh=new Float32Array(NV);for(const i of ids)if(i<NV)mh[i]=1;const bon=lib.tok.map(t=>{let c=0;for(const i of t)if(s.has(i))c++;return .25*Math.min(2,c);}),CL=[],ord=R.map((_,i)=>i).sort((a,b)=>R[b][5]-R[a][5]);
    for(const l of ord){const r=R[l],x=new Float32Array(15+NV);x.set(r);x.set(mh,15);const h=silu(lin(M['a.weight'],M['a.bias'],x,192,15+NV)),g=silu(lin(M['b.weight'],M['b.bias'],h,192,192)),y=lin(M['c.weight'],M['c.bias'],g,16,192);let mx=-1e9;for(let i=5;i<16;i++)mx=Math.max(mx,y[i]);let z=0;const P=[];for(let i=0;i<11;i++){P.push(Math.exp(y[5+i]-mx));z+=P[i];}
      let bk=-1,bd=9;CL.forEach((c,k)=>{const d=Math.hypot(r[0]-c.c[0],r[1]-c.c[1],r[2]-c.c[2])*.5+.35*Math.max(0,-Math.log10(P[c.g]/z+.003)-.3);if(d<bd){bd=d;bk=k;}});
      if(bk>=0&&(bd<.3||CL.length>=9)){out[l]=CL[bk].t;continue;}
      const c=[0,1,2].map(i=>(r[i]+1)*1.6);let B=1e9,T=0;for(let t=0;t<lib.n;t++){const f=t*8;let d=0;for(let i=0;i<3;i++)d+=.5*(c[i]-lib.f[f+i])**2;for(let i=0;i<5;i++)d+=(y[i]-lib.f[f+3+i])**2;const v=Math.sqrt(d)-.4*Math.log(P[lib.g[t]]/z+.004)-bon[t]+rnd()*.12;if(v<B){B=v;T=t;}}
      CL.push({c:r.slice(0,3),g:lib.g[T],t:T});out[l]=T;}
    return{tid:out,used:[...new Set(out)]};}
  const mir=a=>{a=((a%320)+320)%320;return a>=160?319-a:a;};
  /* Aus einer Kachel nur die gleichmaessige Struktur holen */
  function struktur(px){const N=160,r=13,L=new Float32Array(N*N);for(let i=0;i<N*N;i++)L[i]=.3*px[i*4]+.59*px[i*4+1]+.11*px[i*4+2];let s=L;for(let p=0;p<4;p++){const o=new Float32Array(N*N);for(let y=0;y<N;y++){let q=0;for(let k=-r;k<=r;k++)q+=s[y*N+mir(k)];for(let x=0;x<N;x++){o[x*N+y]=q/(2*r+1);q+=s[y*N+mir(x+r+1)]-s[y*N+mir(x-r)];}}s=o;}return L.map((v,i)=>Math.max(-70,Math.min(70,v-s[i])));}
  /* Textur-Hilfe auf ein Bild legen; gleiche Textur hat ueberall denselben Versatz, laeuft also ueber Grenzen weiter */
  function hint(im,lab,S,tid,HP,seed,gain){const o=new Float32Array(im.length);for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x,t=tid[lab[i]],h=HP.get(t)[mir(y+(t*37+seed)%320)*160+mir(x+(t*91+seed*7)%320)],l=((im[i*3]+im[i*3+1]+im[i*3+2])*42.5+127.5+40)/165*gain*h/127.5;for(let c=0;c<3;c++)o[i*3+c]=Math.max(-1,Math.min(1,im[i*3+c]+l));}return o;}
  function edges(lab,S,r){const h=r>>1,o=new Float32Array(S*S);for(let y=0;y<S;y++)for(let x=0;x<S;x++){const l=lab[y*S+x];if((x+1<S&&lab[y*S+x+1]!==l)||(y+1<S&&lab[(y+1)*S+x]!==l))for(let a=Math.max(0,y-h);a<=Math.min(S-1,y+h);a++)for(let b=Math.max(0,x-h);b<=Math.min(S-1,x+h);b++)o[a*S+b]=1;}return o;}
  function blur(a,S,r){let s=a;for(let p=0;p<2;p++){const o=new Float32Array(S*S);for(let y=0;y<S;y++){let q=0;for(let x=-r;x<S;x++){if(x+r<S)q+=s[y*S+x+r];if(x-r-1>=0)q-=s[y*S+x-r-1];if(x>=0)o[x*S+y]=q/(2*r+1);}}s=o;}return s;}
  return{seg,smooth,regions,choose,struktur,hint,edges,blur};
})();
/* Traeger fuer Text: Holzschild, Etikett auf Flasche, Stoffbanner, Stein. Text liegt auf der Oberflaeche und folgt ihrer Kruemmung */
const Traeger=(()=>{
  const cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,x)=>{x=cl((x-a)/(b-a),0,1);return x*x*(3-2*x);},mir=a=>{a=((a%320)+320)%320;return a>=160?319-a:a;};
  function flach(str,font,W,H,pad){const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d',{willReadFrequently:true});const W0=str.split(' ');let L=[str];
    const fit=L=>{let z=H*(1-2*pad.y)/L.length/1.12;g.font=`${z}px "${font}"`;const w=Math.max(...L.map(l=>g.measureText(l).width));return Math.min(z,z*W*(1-2*pad.x)/w);};
    if(W0.length>1){let b=fit(L);for(let n=2;n<=Math.min(3,W0.length);n++){const Z=Array.from({length:n},()=>[]);let k=0;const tot=str.length/n;for(const w of W0){if(k<n-1&&Z[k].join(' ').length+w.length/2>tot&&Z[k].length)k++;Z[k].push(w);}const q=Z.filter(z=>z.length).map(z=>z.join(' ')),f=fit(q);if(f>b){b=f;L=q;}}}
    const z=fit(L);g.font=`${z}px "${font}"`;g.fillStyle='#fff';g.textAlign='center';g.textBaseline='alphabetic';L.forEach((l,i)=>{const m=g.measureText(l),h=m.actualBoundingBoxAscent-m.actualBoundingBoxDescent;g.fillText(l,W/2,H/2+(i-(L.length-1)/2)*z*1.12+h/2);});
    const d=g.getImageData(0,0,W,H).data,m=new Float32Array(W*H);for(let i=0;i<W*H;i++)m[i]=d[i*4+3]/255;return(u,v)=>{const x=u*W-.5,y=v*H-.5,a=Math.floor(x),b=Math.floor(y);if(a<0||b<0||a>=W-1||b>=H-1)return 0;const p=x-a,q=y-b,i=b*W+a;return(m[i]*(1-p)+m[i+1]*p)*(1-q)+(m[i+W]*(1-p)+m[i+W+1]*p)*q;};}
  /* tile: RGBA 160x160 der Oberflaeche; liefert eine Funktion, die nur den Text erneut auftraegt */
  function setze(im,S,kind,str,font,tile,rgb,pos,rnd){const cx=S*({links:.3,mitte:.5,rechts:.7}[pos]),tex=(x,y,k)=>{const i=(mir(y|0)*160+mir(x|0))*4;return[tile[i]*k,tile[i+1]*k,tile[i+2]*k];};
    let li=0,n=0;const amb=[0,0,0];for(let y=S*.35|0;y<S*.95;y+=3)for(let x=Math.max(0,cx-S*.25|0);x<Math.min(S,cx+S*.25);x+=3){const i=(y*S+x)*3;for(let c=0;c<3;c++)amb[c]+=(im[i+c]+1)/2;n++;}for(let c=0;c<3;c++){amb[c]/=n;li+=amb[c]/3;}const hell=.62+.62*Math.sqrt(li),ton=amb.map(a=>.8+.2*a/(li+.02));
    const q=S/512,rot=(rnd()-.5)*.09,T=flach(str,font,1024,{holz:430,etikett:560,banner:330,stein:520}[kind],{holz:{x:.07,y:.13},etikett:{x:.09,y:.16},banner:{x:.09,y:.2},stein:{x:.15,y:.24}}[kind]);
    let shade; // (px,py) -> null | [r,g,b,alpha,text]
    const out=(c,l,a,t)=>[c[0]*l*ton[0]*hell,c[1]*l*ton[1]*hell,c[2]*l*ton[2]*hell,a,t];
    if(kind==='holz'){const w=250*q,h=105*q,cy=S*.62,py=S*.985,zack=[0,1,2,3].map(()=>[(rnd()-.5)*9*q,(rnd()-.5)*9*q]);shade=(X,Y)=>{const dx=X-cx,dy=Y-cy,x=dx*Math.cos(rot)+dy*Math.sin(rot),u=x/w+.5,per=1-.07*(u-.5),y=(-dx*Math.sin(rot)+dy*Math.cos(rot)-4*q*Math.sin(Math.PI*u))/per,v=y/h+.5;
        const k=cl(Math.floor(v*3),0,2),e0=zack[k][0]/w,e1=1+zack[k][1]/w;
        if(v>=0&&v<=1&&u>=e0&&u<=e1){const f=v*3-k,fuge=Math.min(f,1-f)*h/3,kante=Math.min((u-e0)*w,(e1-u)*w),l=(.72+.28*ss(0,2.4*q,fuge))*(.8+.2*ss(0,3*q,kante))*(1.08-.2*v)*(.95+.05*Math.cos(k*2.1));let c=tex(x*1.05/q+k*70+60,y*1.05/q+k*47,1);const nd=Math.min(Math.hypot((u-.045)*w,(f-.5)*h/3),Math.hypot((u-.955)*w,(f-.5)*h/3));if(nd<2.6*q)c=[62,58,54];return out(c,l,ss(0,1.2*q,Math.min(v*h,(1-v)*h,kante)),T((u-.0),v));}
        const pw=11*q,ax=Math.abs(X-cx+rot*(Y-cy)*.2);if(Y>cy-h*.62&&Y<py&&ax<pw){const s=(X-cx)/pw;return out(tex(X/q*1.1+20,Y/q*.8,1),(.62+.3*Math.sqrt(1-s*s)-(Y<cy+h*.5+12*q&&Y>cy?.22:0)),ss(0,1.5*q,pw-ax),0);}return null;};}
    else if(kind==='etikett'){const R=62*q,yb=S*.955,yt=S*.30,rad=y=>{const t=(y-yt)/(yb-yt);if(t<0||t>1)return 0;const n=.36,s=t<.24?n:t<.42?n+(1-n)*ss(.24,.42,t):1;return R*s*(t>.97?1-.9*(t-.97)/.03*.12:1);},gl=[[70,96,62],[104,66,34],[58,88,102]][rnd()*3|0],l0=S*.63,l1=S*.88;
      shade=(X,Y)=>{const t=(Y-yt)/(yb-yt),kork=Y>yt-20*q&&Y<yt+6*q&&Math.abs(X-cx)<R*.27;const r=rad(Y);if(!r||Math.abs(X-cx)>r)return kork?out(tex(X/q*2,Y/q*2,.9),.85,1,0):null;const s=(X-cx)/r,c=Math.sqrt(1-s*s),th=Math.asin(s),bow=9*q*(1-c),yy=Y+bow,al=ss(0,1.4*q,r-Math.abs(X-cx));
        if(yy>l0&&yy<l1&&Math.abs(th)<1.35&&r>R*.98){const u=th/2.3+.5,v=(yy-l0)/(l1-l0),kt=Math.min(v,1-v)*(l1-l0);return out(tex(th*R/q*1.1+30,yy/q,1),(.42+.62*Math.cos(th+.35))*(.82+.18*ss(0,2*q,kt)),al,Math.abs(u-.5)<.5?T(u,v):0);}
        const bx=cl(Math.round(cx-(X-cx)*.8),0,S-1),by=cl(Math.round(Y),0,S-1),i=(by*S+bx)*3,g=[0,1,2].map(k=>(im[i+k]+1)*127.5*.42*(gl[k]/90)+gl[k]*.55*c),sp=Math.exp(-(((s+.55)/.09)**2))*120+Math.exp(-(((s-.72)/.05)**2))*55;return[(g[0]*(.45+.6*c)+sp)*hell,(g[1]*(.45+.6*c)+sp)*hell,(g[2]*(.45+.6*c)+sp)*hell,al*.97,0];};}
    else if(kind==='banner'){const w=310*q,h=100*q,cy=S*.5,ph=rnd()*6;const off=u=>13*q*Math.sin(Math.PI*u)+7*q*Math.sin(u*9+ph)*(1-.3*u);shade=(X,Y)=>{const u=(X-cx)/w+.5;for(const e of[-.012,1.012]){const px=cx+(e-.5)*w,a=Math.abs(X-px);if(a<4.2*q&&Y>cy-h*.8&&Y<S*.97){const s=(X-px)/(4.2*q);return out([128,98,70],.55+.5*Math.sqrt(1-s*s),ss(0,1.2*q,4.2*q-a),0);}}
        if(u<0||u>1)return null;const v=(Y-cy-off(u))/h+.5;if(v<0||v>1)return null;const sl=(off(u+.01)-off(u-.01))/(.02*w),kt=Math.min(v,1-v)*h;return out(tex(u*w/q*1.2,v*h/q*1.2,1),(.93-1.1*sl)*(.9+.1*ss(0,3*q,kt)),ss(0,1.2*q,kt),T(u,v));};}
    else{const w=250*q,h=170*q,cy=S*.74,a=[...Array(6)].map((_,i)=>[(rnd()-.5)*.10/(1+i*.5),rnd()*6.28]);shade=(X,Y)=>{const x=(X-cx)/(w/2),y=(Y-cy)/(h/2),an=Math.atan2(y,x);let r=(Math.abs(x)**2.7+Math.abs(y)**2.7)**(1/2.7);let b=1;a.forEach(([m,p],i)=>b+=m*Math.sin((i+2)*an+p));const d=(b-r)*w/2;if(d<0)return null;const nz=ss(0,26*q,d),l=(.5+.5*nz)*(1.06-.3*(y*.5+.5))-(1-nz)*.18*(x-y*.2);const u=x*.5+.5,v=(y*.5+.5);const t=T(u,v),t2=T(u+.0035,v+.007);return[...out(tex((X-cx)/q*.55+470,(Y-cy)/q*.55+395,1),l*(1+.6*Math.max(0,t2-t)),ss(0,1.5*q,d),t).slice(0,4),t];};}
    const bot={holz:S*.985,etikett:S*.955,banner:S*.97,stein:S*.74+82*q}[kind],sw={holz:60,etikett:92,banner:0,stein:165}[kind]*q,ink=kind==='stein'?[30,28,27]:rgb,Tx=new Float32Array(S*S),Tl=new Float32Array(S*S),src=im.slice();
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=(y*S+x)*3;if(sw){const d=((x-cx-sw*.35)/sw)**2+((y-bot)/(sw*.16))**2;if(d<1){const k=1-.55*(1-d);for(let c=0;c<3;c++)im[i+c]=(im[i+c]+1)*k-1;}}
      let r=0,g=0,b=0,a=0,t=0,l=0;for(const[ox,oy]of[[.25,.25],[.75,.25],[.25,.75],[.75,.75]]){const p=shade(x+ox,y+oy);if(!p)continue;r+=p[0]*p[3];g+=p[1]*p[3];b+=p[2]*p[3];a+=p[3];t+=p[4]*p[3];l+=(p[0]+p[1]+p[2])/3*p[3];}
      if(a>0){const A=a/4,c=[r/a,g/a,b/a];for(let k=0;k<3;k++)im[i+k]=im[i+k]*(1-A)+(Math.min(255,c[k])/127.5-1)*A;Tx[y*S+x]=t/4;Tl[y*S+x]=l/a;}}
    let m=0,k=0;for(let i=0;i<S*S;i++)if(Tx[i]>.2){m+=Tl[i];k++;}m=m/(k||1);
    const text=(im,s=1)=>{for(let i=0;i<S*S;i++)if(Tx[i]>.003){const f=cl(Tl[i]/(m+1),.35,1.4)*hell*.95,a=Tx[i]*.93*s;for(let c=0;c<3;c++)im[i*3+c]=im[i*3+c]*(1-a)+(Math.min(255,ink[c]*f*ton[c])/127.5-1)*a;}};text(im);return text;}
  return{setze};
})();
if(typeof module!=='undefined')module.exports=Collage;
