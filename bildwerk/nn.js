/* Eigene Rechen-Laufzeit fuer neuronale Netze auf WebGL2. Jeder Tensor [C,H,W] liegt als Kachel-Atlas in einer RGBA-Textur (4 Kanaele je Texel). */
class NN{
  constructor(canvas,opt={}){
    const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
    if(!gl)throw new Error('kein-webgl2');
    const f=gl.getExtension('EXT_color_buffer_float'),h=gl.getExtension('EXT_color_buffer_half_float');
    if(!f&&!h)throw new Error('keine-gleitkomma-ziele');
    this.maxTex=gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.fmt=(f&&!opt.half)?[gl.RGBA32F,gl.FLOAT]:[gl.RGBA16F,gl.HALF_FLOAT];
    this.progs={};this.pool={};this.fbo=gl.createFramebuffer();this.live=0;
    if(!this.check(this.fmt[0])){this.fmt=[gl.RGBA16F,gl.HALF_FLOAT];if(!this.check(gl.RGBA16F))throw new Error('keine-gleitkomma-ziele');}
    this.big=[gl.RGBA16F,gl.HALF_FLOAT];
    this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);gl.disable(gl.DITHER);gl.disable(gl.BLEND);
  }
  check(i){const gl=this.gl,t=this.tex(4,4,i);gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.deleteTexture(t);return ok;}
  tex(w,h,i){const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,i,w,h);for(const[a,b]of[[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,a,b);return t;}
  /* Tensor holen (wiederverwendet freigegebene Texturen) */
  T(C,H,W,half){const S=Math.ceil(C/4);let tx=Math.max(1,Math.min(S,Math.ceil(Math.sqrt(S*H/W))));while(tx*W>this.maxTex)tx--;const ty=Math.ceil(S/tx),w=tx*W,h=ty*H,f=half?this.big:this.fmt,k=w+'x'+h+'x'+f[0],p=this.pool[k];
    const t=p&&p.length?p.pop():this.tex(w,h,f[0]);this.live++;return{t,C,S,W,H,tx,ty,w,h,k,d:[W,H,tx,S]};}
  free(...a){for(const x of a){(this.pool[x.k]=this.pool[x.k]||[]).push(x.t);this.live--;}}
  drain(){for(const k in this.pool)for(const t of this.pool[k])this.gl.deleteTexture(t);this.pool={};}
  from(data,C,H,W,half){const x=this.T(C,H,W,half),b=new Float32Array(x.w*x.h*4);for(let c=0;c<C;c++){const s=c>>2,ox=(s%x.tx)*W,oy=((s/x.tx)|0)*H;for(let y=0;y<H;y++)for(let i=0;i<W;i++)b[((oy+y)*x.w+ox+i)*4+(c&3)]=data[(c*H+y)*W+i];}
    const gl=this.gl;gl.bindTexture(gl.TEXTURE_2D,x.t);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,x.w,x.h,gl.RGBA,gl.FLOAT,b);return x;}
  read(x){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,x.t,0);const b=new Float32Array(x.w*x.h*4);gl.readPixels(0,0,x.w,x.h,gl.RGBA,gl.FLOAT,b);const o=new Float32Array(x.C*x.H*x.W);
    for(let c=0;c<x.C;c++){const s=c>>2,ox=(s%x.tx)*x.W,oy=((s/x.tx)|0)*x.H;for(let y=0;y<x.H;y++)for(let i=0;i<x.W;i++)o[(c*x.H+y)*x.W+i]=b[((oy+y)*x.w+ox+i)*4+(c&3)];}return o;}
  prog(src,ins){const key=src;if(this.progs[key])return this.progs[key];const gl=this.gl;
    let h='#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;out vec4 o;uniform ivec4 Od;uniform ivec4 Or;\n';
    for(const n of ins)h+=`uniform sampler2D ${n};uniform ivec4 ${n}d;vec4 g${n}(int s,int x,int y){return texelFetch(${n},ivec2((s%${n}d.z)*${n}d.x+x,(s/${n}d.z)*${n}d.y+y),0);}\n`;
    const i=src.indexOf('@@'),head=i<0?'':src.slice(0,i),body=i<0?src:src.slice(i+2);
    const fs=h+head+'void main(){ivec2 p=ivec2(gl_FragCoord.xy);int s=(p.y/Od.y)*Od.z+p.x/Od.x,x=p.x%Od.x,y=p.y%Od.y;'+body+'}';
    const sh=(t,c)=>{const q=gl.createShader(t);gl.shaderSource(q,c);gl.compileShader(q);return q;};
    const P=gl.createProgram();const v=sh(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}'),q=sh(gl.FRAGMENT_SHADER,fs);
    gl.attachShader(P,v);gl.attachShader(P,q);gl.linkProgram(P);if(!gl.getProgramParameter(P,gl.LINK_STATUS))throw new Error('Shader: '+gl.getShaderInfoLog(q)+gl.getProgramInfoLog(P)+fs);
    const L={};return this.progs[key]={P,u:n=>n in L?L[n]:(L[n]=gl.getUniformLocation(P,n))};}
  /* Ein Rechenschritt: Shader src mit Eingaben ins -> Ausgabe out (null = Canvas) */
  run(src,ins,out,uni={},ubo){const gl=this.gl,names=Object.keys(ins),p=this.prog(src,names);gl.useProgram(p.P);
    names.forEach((n,i)=>{const x=ins[n];gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,x.t);gl.uniform1i(p.u(n),i);const l=p.u(n+'d');if(l)gl.uniform4iv(l,x.d||[1,1,1,1]);});
    for(const k in uni){const v=uni[k],l=p.u(k);if(!l)continue;if(v&&v.length)gl['uniform'+v.length+'fv'](l,v);else if(k[0]==='i')gl.uniform1i(l,v);else gl.uniform1f(l,v);}
    if(out){gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out.t,0);}else gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.uniform4iv(p.u('Od'),out?out.d:[gl.drawingBufferWidth,gl.drawingBufferHeight,1,1]);
    if(!ubo){gl.viewport(0,0,out?out.w:gl.drawingBufferWidth,out?out.h:gl.drawingBufferHeight);gl.drawArrays(gl.TRIANGLES,0,3);return out;}
    gl.uniformBlockBinding(p.P,0,0);
    for(let s=0;s<out.S;s++){gl.bindBufferRange(gl.UNIFORM_BUFFER,0,ubo.b,s*ubo.stride,ubo.size);gl.viewport((s%out.tx)*out.W,((s/out.tx)|0)*out.H,out.W,out.H);gl.uniform4iv(p.u('Or'),[(s%out.tx)*out.W,((s/out.tx)|0)*out.H,s,0]);gl.drawArrays(gl.TRIANGLES,0,3);}
    return out;}
  /* Gewichte: w Float32 [O,I,k,k], b Float32[O]|null */
  weight(w,b,O,I,k,ubo){const gl=this.gl,OS=Math.ceil(O/4),IS=Math.ceil(I/4),K=k*k;
    if(ubo){const n=IS*K*4+1,al=gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT),size=1024*16,stride=Math.ceil((n*16)/al)*al,a=new Float32Array((stride*(OS-1)+size)/4);
      if(n>1024)throw new Error('ubo');
      for(let os=0;os<OS;os++){const q=os*stride/4;for(let is=0;is<IS;is++)for(let j=0;j<K;j++)for(let c=0;c<4;c++)for(let r=0;r<4;r++){const oo=os*4+r,ii=is*4+c;if(oo<O&&ii<I)a[q+((is*K+j)*4+c)*4+r]=w[(oo*I+ii)*K+j];}
        for(let r=0;r<4;r++)if(b&&os*4+r<O)a[q+1023*4+r-0]=0;}
      const B=gl.createBuffer();gl.bindBuffer(gl.UNIFORM_BUFFER,B);gl.bufferData(gl.UNIFORM_BUFFER,a,gl.STATIC_DRAW);return{ubo:{b:B,stride,size},O,I,k,IS,OS,bias:this.vec(b||new Float32Array(O))};}
    const W=IS*4,H=OS*K,a=new Float32Array(W*H*4);
    for(let o=0;o<O;o++)for(let i=0;i<I;i++)for(let j=0;j<K;j++)a[(((o>>2)*K+j)*W+i)*4+(o&3)]=w[(o*I+i)*K+j];
    const t=this.tex(W,H,gl.RGBA16F);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.FLOAT,a);return{t,O,I,k,IS,OS,bias:this.vec(b||new Float32Array(O))};}
  vec(v,rows=1){const S=Math.ceil(v.length/rows/4),a=new Float32Array(S*4*rows);const n=v.length/rows;for(let r=0;r<rows;r++)a.set(v.subarray(r*n,r*n+n),r*S*4);const gl=this.gl,t=this.tex(S,rows,gl.RGBA32F);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,S,rows,gl.RGBA,gl.FLOAT,a);return{t,S};}
  /* Faltung; act: 0 keine, 1 SiLU auf Eingang, 2 LeakyReLU auf Eingang */
  conv(x,w,act=0,half=false){const o=this.T(w.O,x.H,x.W,half),r=w.k>>1,A=act===1?'v=v/(1.+exp(-v));':act===2?'v=mix(v*.2,v,step(0.,v));':'';
    if(w.ubo)return this.run(`layout(std140) uniform U{vec4 w[1024];};uniform int iS;@@p-=Or.xy;s=Or.z;x=p.x;y=p.y;vec4 a=texelFetch(B,ivec2(s,0),0);int n=0;
      for(int i=0;i<iS;i++)for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){int X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<Od.x&&Y<Od.y){vec4 v=gA(i,X,Y);${A}a+=mat4(w[n],w[n+1],w[n+2],w[n+3])*v;}n+=4;}o=a;`,{A:x,B:w.bias},o,{iS:w.IS},w.ubo);
    if(w.k===1)return this.run(`uniform int iS;@@if(s>=Od.w){o=vec4(0);return;}vec4 a=texelFetch(B,ivec2(s,0),0);for(int i=0;i<iS;i++){vec4 v=gA(i,x,y);${A}int q=i*4;a+=texelFetch(W,ivec2(q,s),0)*v.x+texelFetch(W,ivec2(q+1,s),0)*v.y+texelFetch(W,ivec2(q+2,s),0)*v.z+texelFetch(W,ivec2(q+3,s),0)*v.w;}o=a;`,{A:x,W:w,B:w.bias},o,{iS:w.IS});
    return this.run(`uniform int iS;@@if(s>=Od.w){o=vec4(0);return;}vec4 a=texelFetch(B,ivec2(s,0),0);for(int i=0;i<iS;i++){int k=s*9;for(int dy=-1;dy<=1;dy++)for(int dx=-1;dx<=1;dx++){int X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<Od.x&&Y<Od.y){vec4 v=gA(i,X,Y);${A}int q=i*4;a+=texelFetch(W,ivec2(q,k),0)*v.x+texelFetch(W,ivec2(q+1,k),0)*v.y+texelFetch(W,ivec2(q+2,k),0)*v.z+texelFetch(W,ivec2(q+3,k),0)*v.w;}k++;}}o=a;`,{A:x,W:w,B:w.bias},o,{iS:w.IS});}
  /* Kanal-Norm: 1/sqrt(mittel(x^2)) */
  rms(x){const o=this.T(4,x.H,x.W);return this.run('@@float a=0.;for(int i=0;i<Ad.w;i++){vec4 v=gA(i,x,y);a+=dot(v,v);}o=vec4(inversesqrt(a/float(Ad.w*4)+1e-4));',{A:x},o);}
  norm(x,g,act=0){const r=this.rms(x),o=this.T(x.C,x.H,x.W);this.run(`@@o=gA(s,x,y)*gR(0,x,y).x${g?'*texelFetch(G,ivec2(s,0),0)':''};${act?'o=o/(1.+exp(-o));':''}`,g?{A:x,R:r,G:g}:{A:x,R:r},o);this.free(r);return o;}
  add(a,b){const o=this.T(a.C,a.H,a.W);return this.run('@@o=gA(s,x,y)+gB(s,x,y);',{A:a,B:b},o);}
  cat(a,b){const o=this.T(a.C+b.C,a.H,a.W);return this.run('@@o=s<Ad.w?gA(s,x,y):gB(s-Ad.w,x,y);',{A:a,B:b},o);}
  shuffle(x,r=2,half=false){const o=this.T(x.C/(r*r),x.H*r,x.W*r,half);return this.run('uniform int iR;@@int R=iR*iR,c=(y%iR)*iR+x%iR,X=x/iR,Y=y/iR;vec4 r=vec4(0);for(int k=0;k<4;k++){int q=(s*4+k)*R+c;if(q/4<Ad.w)r[k]=gA(q/4,X,Y)[q%4];}o=r;',{A:x},o,{iR:r});}
  unshuffle(x){const o=this.T(x.C*4,x.H/2,x.W/2);return this.run('@@vec4 r;for(int k=0;k<4;k++){int q=s*4+k,c=q/4,j=q%4;r[k]=gA(c/4,x*2+j%2,y*2+j/2)[c%4];}o=r;',{A:x},o);}
  fence(){const gl=this.gl,f=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();return new Promise((ok,no)=>{const t=()=>{const r=gl.clientWaitSync(f,0,0);if(r===gl.TIMEOUT_EXPIRED)setTimeout(t,2);else{gl.deleteSync(f);gl.isContextLost()?no(new Error('grafik-verloren')):ok();}};setTimeout(t,0);});}
}
/* Modell-Datei: [u32 Laenge][JSON][int8 ...]; Gewichte je Ausgabekanal skaliert */
class Bild{
  constructor(nn,buf){this.nn=nn;const n=new DataView(buf).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,n)));this.h=h;this.buf=buf;this.base=4+n;this.W={};this.P='d.';this.R={};}
  roh(k){return this.R[k]||(this.R[k]=this.arr(k));}
  arr(k){const a=this.raw(k);if(!this.fox||!a||!k.startsWith('d.'))return a;const f=this.raw('x'+k.slice(1));if(f)return f;const u=this.raw('xu'+k.slice(1)),v=this.raw('xv'+k.slice(1));if(!u)return a;const O=this.h.t[k].s[0],m=a.length/O,r=u.length/O;for(let o=0;o<O;o++)for(let q=0;q<r;q++){const c=u[o*r+q],z=q*m;if(c)for(let j=0;j<m;j++)a[o*m+j]+=c*v[z+j];}return a;}
  setFox(b){if(!!this.fox===b)return;this.drop('d.');for(const k in this.R)if(k.startsWith('d.'))delete this.R[k];this.fox=b;}
  raw(k){const e=this.h.t[k];if(!e)return null;const n=e.s.reduce((a,b)=>a*b,1),o=new Float32Array(n);if(e.d==='f'){return new Float32Array(this.buf.slice(this.base+e.o,this.base+e.o+n*4));}
    const r=e.s[0],m=n/r,sc=new Float32Array(this.buf.slice(this.base+e.o,this.base+e.o+r*4)),q=new Int8Array(this.buf,this.base+e.o+r*4,n);for(let i=0;i<r;i++)for(let j=0;j<m;j++)o[i*m+j]=q[i*m+j]*sc[i];return o;}
  w(k,ubo){return this.W[k]||(this.W[k]=(()=>{const s=this.h.t[k+'.weight'].s;return this.nn.weight(this.arr(k+'.weight'),this.arr(k+'.bias'),s[0],s[1],s[2]||1,ubo&&Math.ceil(s[1]/4)*(s[2]||1)**2*4<1024);})());} /* groessere Schichten passen nicht in einen 16-KB-Block */
  v(k,rows){return this.W[k]||(this.W[k]=this.nn.vec(this.arr(k),rows));}
  drop(p){const gl=this.nn.gl;for(const k in this.W)if(k.startsWith(p)){const w=this.W[k];if(w.t)gl.deleteTexture(w.t);if(w.ubo)gl.deleteBuffer(w.ubo.b);if(w.bias)gl.deleteTexture(w.bias.t);delete this.W[k];}}
  /* Text -> Wort-Tensor, einmal je Bild */
  text(ids){const nn=this.nn,d=this.h.cfg.d,P0=this.P,E=this.roh(P0+'emb.weight'),tp=this.roh(P0+'tp'),ip=this.roh(P0+'ip'),g=new Float32Array(d*80),p=new Float32Array(d);let n=0;
    for(let i=0;i<64;i++)for(let c=0;c<d;c++)g[c*80+i]=ip[i*d+c];
    for(let i=0;i<16;i++){const w=ids[i]||0;for(let c=0;c<d;c++)g[c*80+64+i]=E[w*d+c]+tp[i*d+c];if(w){n++;for(let c=0;c<d;c++)p[c]+=E[w*d+c];}}
    if(n)for(let c=0;c<d;c++)p[c]/=n;const P=nn.from(p,d,1,1),pt=nn.conv(P,this.w(this.P+'pt'));nn.free(P);return{tok:nn.from(g,d,10,8),pt};}
  time(t){const f=new Float32Array(256);for(let i=0;i<128;i++){const a=t*1000*Math.exp(-Math.log(10000)*i/128);f[i]=Math.cos(a);f[i+128]=Math.sin(a);}const nn=this.nn,x=nn.from(f,256,1,1),a=nn.conv(x,this.w(this.P+'te.0')),b=nn.conv(a,this.w(this.P+'te.2'),1);nn.free(x,a);return b;}
  cb(x,k,c){const nn=this.nn,m=nn.conv(c,this.w(k+'.t')),r=nn.rms(x),z=nn.T(x.C,x.H,x.W);nn.run('@@vec4 v=gA(s,x,y)*gR(0,x,y).x*(1.+gM(s,0,0))+gM(s+Ad.w,0,0);o=v/(1.+exp(-v));',{A:x,R:r,M:m},z);
    const a=nn.conv(z,this.w(k+'.a')),b=nn.conv(a,this.w(k+'.b'),1),o=nn.add(x,b);nn.free(m,r,z,a,b);return o;}
  block(x,i,M){const nn=this.nn,k=this.P+'b.'+i,ad=this.v(k+'.ad',6),h=this.h.cfg.h,H=x.S/h;
    const mod=(x,j)=>{const r=nn.rms(x),z=nn.T(x.C,x.H,x.W);nn.run('uniform int iJ;@@#define a(j) (texelFetch(D,ivec2(s,j),0)+gM(s+(j)*Od.w,0,0))\no=gA(s,x,y)*gR(0,x,y).x*(1.+a(iJ+1))+a(iJ);'.replace('@@#define a(j) (texelFetch(D,ivec2(s,j),0)+gM(s+(j)*Od.w,0,0))\n','\n#define a(j) (texelFetch(D,ivec2(s,j),0)+gM(s+(j)*Od.w,0,0))\n@@'),{A:x,R:r,M,D:ad},z,{iJ:j});nn.free(r);return z;};
    const res=(x,y,j)=>{const z=nn.T(x.C,x.H,x.W);nn.run('uniform int iJ;@@o=gA(s,x,y)+gB(s,x,y)*(texelFetch(D,ivec2(s,iJ),0)+gM(s+iJ*Od.w,0,0));',{A:x,B:y,M,D:ad},z,{iJ:j});return z;};
    let z=mod(x,0);const q=nn.conv(z,this.w(k+'.qkv'));nn.free(z);
    const n=nn.T(8*h,x.H,x.W);nn.run('uniform int iH;@@int a=s*iH;float v=0.;for(int i=0;i<iH;i++){vec4 w=gA(a+i,x,y);v+=dot(w,w);}o=vec4(inversesqrt(v+1e-6));',{A:q},n,{iH:H});
    const S=nn.T(4,80*h,80);nn.run('uniform int iH;@@int h=y/80,m=y%80,W=Ad.x;float v=0.;for(int i=0;i<iH;i++)v+=dot(gA(h*iH+i,m%W,m/W),gA(Ad.w/3+h*iH+i,x%W,x/W));o=vec4(exp(10.*v*gN(h,m%W,m/W).x*gN(Nd.w/2+h,x%W,x/W).x));',{A:q,N:n},S,{iH:H});
    const y=nn.T(x.C,x.H,x.W);nn.run('uniform int iH;@@int n=y*Od.x+x,h=s/iH;vec4 a=vec4(0);float b=0.;for(int m=0;m<80;m++){float w=gS(0,m,h*80+n).x;b+=w;a+=w*gA(Ad.w/3*2+s,m%Ad.x,m/Ad.x);}o=a/b;',{A:q,S},y,{iH:H});
    const p=nn.conv(y,this.w(k+'.o'));let r=res(x,p,2);nn.free(q,n,S,y,p);
    z=mod(r,3);const f=nn.conv(z,this.w(k+'.fg')),g=nn.T(f.C/2,x.H,x.W);nn.run('@@vec4 v=gA(s,x,y);o=v/(1.+exp(-v))*gA(s+Od.w,x,y);',{A:f},g);const e=nn.conv(g,this.w(k+'.p')),R=res(r,e,5);nn.free(z,f,g,e,r);return R;}
  /* Ein Netzdurchlauf: Rauschbild x -> Geschwindigkeit v */
  eps(x,te,tx,z){const nn=this.nn,L=(this.P==='d.'||this.P==='n.')?this.h.cfg.L:this.h.cfg.L2,c=nn.T(this.h.cfg.d,1,1);nn.run('@@vec4 v=gA(s,0,0)+gB(s,0,0);o=v/(1.+exp(-v));',{A:te,B:tx.pt},c);const M=nn.conv(c,this.w(this.P+'mod'));
    let a=nn.conv(x,this.w(this.P+'i'));if(z){const q=nn.conv(z,this.w(this.P+'ic')),t=nn.add(a,q);nn.free(a,q);a=t;}const b=this.cb(a,this.P+'e1',c),h=this.cb(b,this.P+'e2',c),u=nn.unshuffle(h),e=nn.conv(u,this.w(this.P+'dn'));nn.free(a,b,u);
    let y=nn.T(e.C,10,8);nn.run('@@o=gB(s,x,y)+(y<8?gA(s,x,y):vec4(0));',{A:e,B:tx.tok},y);nn.free(e);const S=[];
    for(let i=0;i<L;i++){if(i>=L-(L>>1)){const k=S.pop(),c2=nn.cat(y,k),z=nn.conv(c2,this.w(this.P+'sk.'+(i-(L-(L>>1)))));nn.free(y,k,c2);y=z;}if(i!==this.aus){const z=this.block(y,i,M);nn.free(y);y=z;}if(i<(L>>1)){const k=nn.T(y.C,y.H,y.W);nn.run('@@o=gA(s,x,y);',{A:y},k);S.push(k);}}
    const r=nn.rms(y),f=nn.T(y.C,8,8);nn.run('@@o=gA(s,x,y)*gR(0,x,y).x;',{A:y,R:r},f);const g=nn.conv(f,this.w(this.P+'up')),s2=nn.shuffle(g),t=nn.cat(s2,h),q=nn.conv(t,this.w(this.P+'mg')),d1=this.cb(q,this.P+'d1',c),d2=this.cb(d1,this.P+'d2',c),n=nn.norm(d2,this.v(this.P+'no.g'),1),o=nn.conv(n,this.w(this.P+'o'));
    nn.free(y,r,f,g,s2,t,q,d1,d2,n,h,c,M);return o;}
  /* Innere Merkmale nach Block k (Durchlauf bricht dort ab): je Kanal Mittel und Maximum ueber die 64 Bildfelder -> fuer den Pruefer */
  merk(x,te,tx,k){const nn=this.nn,d=this.h.cfg.d,c=nn.T(d,1,1);nn.run('@@vec4 v=gA(s,0,0)+gB(s,0,0);o=v/(1.+exp(-v));',{A:te,B:tx.pt},c);const M=nn.conv(c,this.w(this.P+'mod')),a=nn.conv(x,this.w(this.P+'i')),b=this.cb(a,this.P+'e1',c),h=this.cb(b,this.P+'e2',c),u=nn.unshuffle(h),e=nn.conv(u,this.w(this.P+'dn'));nn.free(a,b,u,h,c);
    const L=this.h.cfg.L,S=[];let y=nn.T(e.C,10,8);nn.run('@@o=gB(s,x,y)+(y<8?gA(s,x,y):vec4(0));',{A:e,B:tx.tok},y);nn.free(e);
    for(let i=0;i<=k;i++){if(i>=L-(L>>1)){const q=S.pop(),c2=nn.cat(y,q),z=nn.conv(c2,this.w(this.P+'sk.'+(i-(L-(L>>1)))));nn.free(y,q,c2);y=z;}const z=this.block(y,i,M);nn.free(y);y=z;if(i<(L>>1)){const q=nn.T(y.C,y.H,y.W);nn.run('@@o=gA(s,x,y);',{A:y},q);S.push(q);}}
    const v=nn.read(y),o=new Float32Array(2*d);nn.free(y,M,...S);for(let j=0;j<d;j++){let s=0,m=-1e9;for(let i=0;i<64;i++){const w=v[j*80+i];s+=w;if(w>m)m=w;}o[j]=s/64;o[d+j]=m;}return o;}
  /* Detail-Netz ueber ein grosses Feld x [8,H,W]: Fenster P=[[y,x],...], weich ueberblendet */
  feld(x,z,te,tx,P){const nn=this.nn,cut=(a,y,q)=>{const o=nn.T(8,16,16);nn.run('uniform int iY;uniform int iX;@@o=gA(s,x+iX,y+iY);',{A:a},o,{iY:y,iX:q});return o;};let acc=null;
    for(const[y,q]of P){const a=cut(x,y,q),c=cut(z,y,q),v=this.eps(a,te,tx,c),o=nn.T(12,x.H,x.W),F='int X=x-iX,Y=y-iY;bool d=X>=0&&Y>=0&&X<16&&Y<16;float w=d?min(5.,min(float(X)+.5,15.5-float(X)))*min(5.,min(float(Y)+.5,15.5-float(Y))):0.;';
      nn.run('uniform int iY;uniform int iX;@@'+F+(acc?'vec4 vo=gC(s,x,y);':'vec4 vo=vec4(0);')+'o=s==2?vo+w:(d?vo+w*gV(s,X,Y):vo);',acc?{V:v,C:acc}:{V:v},o,{iY:y,iX:q});nn.free(a,c,v);if(acc)nn.free(acc);acc=o;}
    const o=nn.T(8,x.H,x.W);nn.run('@@float w=gA(2,x,y).x;o=w>0.?gA(s,x,y)/w:vec4(0);',{A:acc},o);const m=nn.T(4,x.H,x.W);nn.run('@@o=vec4(gA(2,x,y).x>0.?1.:0.);',{A:acc},m);nn.free(acc);return{v:o,m};}
  rb(x,k){const nn=this.nn,n=nn.norm(x,this.v(k+'.n.g'),1),a=nn.conv(n,this.w(k+'.a')),b=nn.conv(a,this.w(k+'.b'),1),o=nn.add(x,b);nn.free(n,a,b,x);return o;}
  up(x,k){const nn=this.nn,a=nn.conv(x,this.w(k)),b=nn.shuffle(a);nn.free(x,a);return b;}
  decode(z){const nn=this.nn;let x=nn.conv(z,this.w('a.dec.0'));for(const i of[1,2,3])x=this.rb(x,'a.dec.'+i);x=this.up(x,'a.dec.4.0');for(const i of[5,6,7])x=this.rb(x,'a.dec.'+i);x=this.up(x,'a.dec.8.0');for(const i of[9,10])x=this.rb(x,'a.dec.'+i);
    const n=nn.norm(x,this.v('a.dec.11.g'),1),a=nn.conv(n,this.w('a.dec.13')),o=nn.shuffle(a);nn.free(x,n,a);return o;}
  /* Bild [3,128,128] -> Kurzform [8,16,16] */
  encode(x){const nn=this.nn,dn=(x,k)=>{const u=nn.unshuffle(x),y=nn.conv(u,this.w(k));nn.free(x,u);return y;};let u=nn.unshuffle(x),y=nn.conv(u,this.w('a.enc.1'));nn.free(u);y=this.rb(y,'a.enc.2');y=dn(y,'a.enc.3.1');y=this.rb(y,'a.enc.4');y=dn(y,'a.enc.5.1');y=this.rb(y,'a.enc.6');y=this.rb(y,'a.enc.7');const n=nn.norm(y,this.v('a.enc.8.g'),1),o=nn.conv(n,this.w('a.enc.10'));nn.free(y,n);return o;}
  /* Licht-Netz: Farbflaechen (t=0) oder gemaltes Bild (t=1) [3,256,256] + Zufall z [1,256,256] -> Foto [3,256,256]. Eigenes U-Netz, k = Vorsilbe der Gewichte */
  licht(x,t,z,k='l.'){const nn=this.nn,g=nn.T(8,x.H,x.W);nn.run('uniform float uT;@@o=s==0?vec4(gA(0,x,y).xyz,uT):vec4(gZ(0,x,y).x,0,0,0);',{A:x,Z:z},g,{uT:t});const q=nn.T(20,x.H/2,x.W/2);nn.run('@@vec4 r;for(int k=0;k<4;k++){int q=s*4+k,c=q/4,j=q%4;r[k]=gA(c/4,x*2+j%2,y*2+j/2)[c%4];}o=r;',{A:g},q);nn.free(g);
    let y=nn.conv(q,this.w(k+'i'));nn.free(q);const S=[],rb=(n,m)=>{for(let j=0;j<m;j++)y=this.rb(y,k+n+'.'+j);},ab=n=>{const u=nn.unshuffle(y);S.push(y);y=nn.conv(u,this.w(k+n));nn.free(u);},auf=(n,m)=>{y=this.up(y,k+n);const a=S.pop(),c=nn.cat(y,a);nn.free(y,a);y=nn.conv(c,this.w(k+m));nn.free(c);};
    rb('e0',2);ab('n1');rb('e1',2);ab('n2');rb('e2',3);ab('n3');rb('m',4);auf('u2','s2');rb('d2',3);auf('u1','s1');rb('d1',3);auf('u0','s0');rb('d0',4);
    const n=nn.norm(y,this.v(k+'no.g'),1),a=nn.conv(n,this.w(k+'o')),b=nn.shuffle(a),o=nn.T(3,x.H,x.W);nn.free(y,n,a);nn.run('@@o=vec4(gA(0,x,y).xyz+gB(0,x,y).xyz,1);',{A:x,B:b},o);nn.free(b);return o;}
  /* Freisteller: Bild [3,256,256] -> Deckkraft (Rohwert) [1,256,256] */
  frei(x){const nn=this.nn,K=5,E=[1,2,2,4,3],S=[],u=nn.unshuffle(x);let y=nn.conv(u,this.w('f.i'));nn.free(u);
    for(let k=0;k<K;k++){for(let j=0;j<E[k];j++)y=this.rb(y,`f.e.${k}.${j}`);if(k<K-1){S.push(y);const u=nn.unshuffle(y);y=nn.conv(u,this.w('f.dn.'+k));nn.free(u);}}
    for(let k=K-2;k>=0;k--){y=this.up(y,'f.up.'+k);const c=nn.cat(y,S[k]);nn.free(y,S[k]);y=nn.conv(c,this.w('f.mg.'+k));nn.free(c);for(let j=0;j<(k<2?1:2);j++)y=this.rb(y,`f.d.${k}.${j}`);}
    const n=nn.norm(y,this.v('f.no.g'),1),a=nn.conv(n,this.w('f.o')),o=nn.shuffle(a);nn.free(y,n,a);return o;}
  /* Restaurier-Netz: x [3,S,S] + Vorlage C [8,S/4,S/4] -> sauberes Bild. sg = Rauschanteil (0.06 = 6 %) */
  restore(x,C,sg,seed,k='r'){const nn=this.nn,H=x.H>>2,W=x.W>>2,N=(()=>{let n=0;while(this.h.t[k+'.b.'+n+'.0.weight'])n++;return n;})();let xt=x;
    if(sg>0){xt=nn.T(3,x.H,x.W);nn.run('uniform float uS;uniform float uZ;uint H(uint v){v=v*747796405u+2891336453u;uint w=((v>>((v>>28u)+4u))^v)*277803737u;return (w>>22u)^w;}@@uint q=H(uint(x)+H(uint(y)+H(uint(uZ))));vec4 a;for(int i=0;i<4;i++){q=H(q);a[i]=float(q>>8u)/16777216.;}q=H(q);float b=float(q>>8u)/16777216.;q=H(q);float d=float(q>>8u)/16777216.;vec2 r=sqrt(-2.*log(vec2(a.x,a.z)+1e-7));vec3 n=vec3(r.x*cos(6.2831853*a.y),r.x*sin(6.2831853*a.y),r.y*cos(6.2831853*a.w));o=vec4(gA(0,x,y).xyz+uS*n,1);',{A:x},xt,{uS:2*sg,uZ:seed%16000000});}
    const g=nn.T(56,H,W,true);nn.run('uniform float uG;@@if(s>=12){o=s<14?gC(s-12,x,y):vec4(0);if(s==12)o.w=uG;return;}vec4 r;for(int k=0;k<4;k++){int c=s*4+k,j=c%16;r[k]=gA(0,x*4+j%4,y*4+j/4)[c/16];}o=r;',{A:xt,C},g,{uG:sg*8});
    let y=nn.conv(g,this.w(k+'.i'),0,true);const y0=y;for(let i=0;i<N;i++){const a=nn.conv(y,this.w(k+'.b.'+i+'.0',true),2,true),b=nn.conv(a,this.w(k+'.b.'+i+'.1',true),2,true),o=nn.T(y.C,y.H,y.W,true);nn.run('@@o=gA(s,x,y)+gB(s,x,y);',{A:y,B:b},o);nn.free(a,b);if(y!==y0)nn.free(y);y=o;}
    const e=nn.T(y.C,y.H,y.W,true);nn.run('@@o=gA(s,x,y)+gB(s,x,y);',{A:y,B:y0},e);const w=nn.conv(e,this.w(k+'.o',true),2,true),o=nn.T(3,x.H,x.W);
    nn.run('@@int c=(y%4)*4+x%4,X=x/4,Y=y/4;vec3 v=gB(0,x,y).xyz;for(int k=0;k<3;k++){int q=k*16+c;v[k]+=gA(q/4,X,Y)[q%4];}o=vec4(v,1);',{A:w,B:xt},o);
    nn.free(g,y0,e,w);if(y!==y0)nn.free(y);if(xt!==x)nn.free(xt);return o;}
  /* bilinear groesser bzw. gemittelt kleiner */
  scale(x,S){const nn=this.nn,o=nn.T(3,S,S);return S>x.W?nn.run('@@vec2 f=(vec2(x,y)+.5)*vec2(Ad.xy)/vec2(Od.xy)-.5;ivec2 a=ivec2(floor(f)),m=Ad.xy-1,b=min(a+1,m);f-=vec2(a);a=max(a,ivec2(0));o=mix(mix(gA(0,a.x,a.y),gA(0,b.x,a.y),f.x),mix(gA(0,a.x,b.y),gA(0,b.x,b.y),f.x),f.y);',{A:x},o):nn.run('@@int r=Ad.x/Od.x;vec4 a=vec4(0);for(int j=0;j<r;j++)for(int i=0;i<r;i++)a+=gA(0,x*r+i,y*r+j);o=a/float(r*r);',{A:x},o);}
  /* Tensor [3,H,W] auf den Canvas zeichnen, Groesse size, bei Verkleinerung gemittelt */
  show(x,size){const gl=this.nn.gl,c=gl.canvas;if(c.width!==size||c.height!==size){c.width=c.height=size;}
    this.nn.run('@@y=Od.y-1-y;vec2 r=vec2(Ad.xy)/vec2(Od.xy);vec3 a=vec3(0);float n=0.;ivec2 p0=ivec2(vec2(x,y)*r),p1=max(p0+1,ivec2(vec2(x+1,y+1)*r));for(int j=p0.y;j<p1.y;j++)for(int i=p0.x;i<p1.x;i++){a+=clamp(gA(0,i,j).xyz,-1.,1.);n+=1.;}o=vec4(a/n*.5+.5,1);',{A:x},null);}
}
if(typeof module!=='undefined')module.exports={NN,Bild};
