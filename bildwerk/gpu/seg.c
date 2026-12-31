// Flaechen-Zerlegung: Graph-Segmentierung (Kanten nach Farbabstand sortiert, Verschmelzen) + Mindestgroesse
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct{int a,b;unsigned short w;}E;
static int find(int*p,int x){while(p[x]!=x){p[x]=p[p[x]];x=p[x];}return x;}
int seg(const unsigned char*im,int W,int H,float k,int minsz,int*lab,unsigned char*flat){
  int n=W*H;float*s=malloc(n*3*4),*t=malloc(n*3*4);
  for(int i=0;i<n;i++){float r=im[i*3],g=im[i*3+1],b=im[i*3+2];s[i*3]=.299f*r+.587f*g+.114f*b;s[i*3+1]=(b-s[i*3])*.7f;s[i*3+2]=(r-s[i*3])*.9f;}
  for(int it=0;it<2;it++){ // kantenschonend glaetten
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){float*c=s+(y*W+x)*3,a[3]={0,0,0},ws=0;for(int dy=-2;dy<=2;dy++)for(int dx=-2;dx<=2;dx++){int X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H)continue;float*q=s+(Y*W+X)*3,d0=q[0]-c[0],d1=q[1]-c[1],d2=q[2]-c[2],d=(d0*d0+d1*d1+d2*d2)/500.f,w=1.f/(1.f+d*d);ws+=w;a[0]+=w*q[0];a[1]+=w*q[1];a[2]+=w*q[2];}float*o=t+(y*W+x)*3;o[0]=a[0]/ws;o[1]=a[1]/ws;o[2]=a[2]/ws;}
    float*z=s;s=t;t=z;}
  E*e=malloc(sizeof(E)*n*4);int m=0;
  #define D(i,j) ({float*p=s+(i)*3,*q=s+(j)*3;float a=p[0]-q[0],b=p[1]-q[1],c=p[2]-q[2];(unsigned short)fminf(1023,8*sqrtf(a*a+b*b+c*c));})
  for(int y=0;y<H;y++)for(int x=0;x<W;x++){int i=y*W+x;if(x+1<W)e[m++]=(E){i,i+1,D(i,i+1)};if(y+1<H)e[m++]=(E){i,i+W,D(i,i+W)};if(x+1<W&&y+1<H)e[m++]=(E){i,i+W+1,D(i,i+W+1)};if(x>0&&y+1<H)e[m++]=(E){i,i+W-1,D(i,i+W-1)};}
  int cnt[1025]={0};for(int i=0;i<m;i++)cnt[e[i].w+1]++;for(int i=0;i<1024;i++)cnt[i+1]+=cnt[i];E*f=malloc(sizeof(E)*m);for(int i=0;i<m;i++)f[cnt[e[i].w]++]=e[i];
  int*p=malloc(n*4),*sz=malloc(n*4);float*in=calloc(n,4);double*c=malloc(n*3*8);for(int i=0;i<n;i++){p[i]=i;sz[i]=1;for(int j=0;j<3;j++)c[i*3+j]=im[i*3+j];}
  #define U(a,b,w) {p[b]=a;sz[a]+=sz[b];in[a]=w;for(int j=0;j<3;j++)c[a*3+j]+=c[b*3+j];}
  for(int i=0;i<m;i++){int a=find(p,f[i].a),b=find(p,f[i].b);if(a==b)continue;float w=f[i].w/8.f,ta=in[a]+k/sz[a],tb=in[b]+k/sz[b];
    float dc=0;for(int j=0;j<3;j++){float d=c[a*3+j]/sz[a]-c[b*3+j]/sz[b];dc+=d*d;} // auch der Farbmittelwert muss passen
    if(w<=ta&&w<=tb&&(dc<26*26||sz[a]<8||sz[b]<8))U(a,b,w);}
  for(int r=0;r<3;r++)for(int i=0;i<m;i++){int a=find(p,f[i].a),b=find(p,f[i].b);if(a!=b){float dc=0;for(int j=0;j<3;j++){float d=c[a*3+j]/sz[a]-c[b*3+j]/sz[b];dc+=d*d;}int q=sz[a]<sz[b]?sz[a]:sz[b];if(q<minsz&&(r==2||q<minsz/3||dc<70*70)||dc<11*11)U(a,b,in[a]);}}
  int L=0;int*id=malloc(n*4);memset(id,-1,n*4);for(int i=0;i<n;i++){int a=find(p,i);if(id[a]<0)id[a]=L++;lab[i]=id[a];for(int j=0;j<3;j++)flat[i*3+j]=(unsigned char)(c[a*3+j]/sz[a]+.5);}
  free(s);free(t);free(e);free(f);free(p);free(sz);free(in);free(c);free(id);return L;}
