/*
 * How far the blind mailboxes could grow (docs/research/BLIND_MAILBOXES.md): the same reading as lib/blind/dpf.ts and
 * lib/blind/hall.ts, in C, for a hall of 2^n boxes of 256 bytes. Not used by the laboratory.
 *
 *   gcc -O3 -march=native -o /tmp/blind-bench scripts/blind/bench.c && /tmp/blind-bench 16
 *
 * Needs a processor with AES-NI and AVX-512. round_core_s is the time of one core of one server to answer one reading for
 * every box of the hall. The lists are opened breadth first; the hall is mixed eight boxes at a time, with a table of the
 * 256 sums shared by all the readers of a batch (the method of four Russians).
 */
#include <immintrin.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <time.h>
#include <sys/random.h>
typedef __m128i B; enum { ROW = 256, BATCH = 1024 };
static B K0[11], K1[11];
static B ks(B k, B g){ g=_mm_shuffle_epi32(g,0xff); k=_mm_xor_si128(k,_mm_slli_si128(k,4)); k=_mm_xor_si128(k,_mm_slli_si128(k,4)); k=_mm_xor_si128(k,_mm_slli_si128(k,4)); return _mm_xor_si128(k,g); }
#define R(i,c) k[i]=ks(k[i-1],_mm_aeskeygenassist_si128(k[i-1],c))
static void sched(B*k,B u){ k[0]=u; R(1,1);R(2,2);R(3,4);R(4,8);R(5,16);R(6,32);R(7,64);R(8,128);R(9,27);R(10,54); }
static inline B enc(const B*k,B x){ B y=_mm_xor_si128(x,k[0]); for(int i=1;i<10;i++) y=_mm_aesenc_si128(y,k[i]); return _mm_xor_si128(_mm_aesenclast_si128(y,k[10]),x); }
static const uint64_t ONE[2]={1,0};
static inline B lsb0(B x){ return _mm_andnot_si128(_mm_loadu_si128((B*)ONE),x); }
static inline int bit(B x){ return _mm_cvtsi128_si64(x)&1; }
typedef struct { B s, cw[26], fin; uint8_t tl[26], tr[26]; int d, t; } Key;
static double now(){ struct timespec t; clock_gettime(CLOCK_MONOTONIC,&t); return t.tv_sec+t.tv_nsec*1e-9; }
static void gen(int n, uint32_t a, Key*x, Key*y){ // f(a)=1, one bit out, 128 bits per leaf
  int d=n-7; B s[2]; getrandom(s,32,0); s[0]=lsb0(s[0]); s[1]=lsb0(s[1]); int t[2]={0,1}; x->s=s[0]; y->s=s[1]; x->t=0; y->t=1; x->d=y->d=d;
  for(int i=0;i<d;i++){ int b=(a>>(n-1-i))&1; B L[2],Rr[2]; int tl[2],tr[2];
    for(int p=0;p<2;p++){ L[p]=enc(K0,s[p]); Rr[p]=enc(K1,s[p]); tl[p]=bit(L[p]); tr[p]=bit(Rr[p]); L[p]=lsb0(L[p]); Rr[p]=lsb0(Rr[p]); }
    B cw=b?_mm_xor_si128(L[0],L[1]):_mm_xor_si128(Rr[0],Rr[1]); int cl=tl[0]^tl[1]^b^1, cr=tr[0]^tr[1]^b;
    x->cw[i]=y->cw[i]=cw; x->tl[i]=y->tl[i]=cl; x->tr[i]=y->tr[i]=cr;
    for(int p=0;p<2;p++){ B k=b?Rr[p]:L[p]; int tk=b?tr[p]:tl[p]; if(t[p]){ k=_mm_xor_si128(k,cw); tk^=b?cr:cl; } s[p]=k; t[p]=tk; } }
  uint8_t v[16]={0}; v[(a&127)>>3]=1<<(a&7); x->fin=y->fin=_mm_xor_si128(_mm_xor_si128(enc(K0,s[0]),enc(K0,s[1])),_mm_loadu_si128((B*)v)); }
static void eval(const Key*k, B*out, B*tmp){ // the whole domain, breadth first
  B*a=tmp,*b=tmp+(1<<k->d)+2; a[0]=k->t?_mm_or_si128(k->s,_mm_loadu_si128((B*)ONE)):k->s; // t kept in the low bit
  for(int i=0;i<k->d;i++){ B cl=_mm_xor_si128(k->cw[i],_mm_set_epi64x(0,k->tl[i])), cr=_mm_xor_si128(k->cw[i],_mm_set_epi64x(0,k->tr[i]));
    for(long j=0;j<(1L<<i);j++){ B s=lsb0(a[j]); B m=_mm_set1_epi64x(-(long long)bit(a[j])); b[2*j]=_mm_xor_si128(enc(K0,s),_mm_and_si128(m,cl)); b[2*j+1]=_mm_xor_si128(enc(K1,s),_mm_and_si128(m,cr)); }
    B*z=a;a=b;b=z; }
  for(long j=0;j<(1L<<k->d);j++){ B m=_mm_set1_epi64x(-(long long)bit(a[j])); out[j]=_mm_xor_si128(enc(K0,lsb0(a[j])),_mm_and_si128(m,k->fin)); } }
static void scan(const uint8_t*db,long N,uint8_t*bits,int Q,uint8_t*ans){ // bits: Q rows of N bits
  static uint8_t T[256*ROW] __attribute__((aligned(64))); memset(ans,0,(size_t)Q*ROW); long st=N/8;
  for(long g=0;g<st;g++){ const uint8_t*r=db+g*8*ROW; memset(T,0,ROW);
    for(int i=0;i<8;i++){ int w=1<<i; for(int j=0;j<w;j++) for(int z=0;z<ROW;z+=64) _mm512_store_si512(T+(w+j)*ROW+z,_mm512_xor_si512(_mm512_load_si512(T+j*ROW+z),_mm512_load_si512(r+i*ROW+z))); }
    for(int q=0;q<Q;q++){ const uint8_t*t=T+bits[q*st+g]*ROW; uint8_t*o=ans+(size_t)q*ROW; for(int z=0;z<ROW;z+=64) _mm512_store_si512(o+z,_mm512_xor_si512(_mm512_load_si512(o+z),_mm512_load_si512(t+z))); } } }
int main(int c,char**v){ int n=atoi(v[1]); int Q=c>2?atoi(v[2]):BATCH; long N=1L<<n; B u; getrandom(&u,16,0); sched(K0,u); getrandom(&u,16,0); sched(K1,u);
  uint8_t*db=aligned_alloc(64,N*ROW); for(long o=0;o<N*ROW;){ long m=N*ROW-o; if(m>1<<20)m=1<<20; o+=getrandom(db+o,m,0); }
  Key*a=aligned_alloc(64,sizeof(Key)*Q+64),*b=aligned_alloc(64,sizeof(Key)*Q+64); uint32_t*w=malloc(4*Q); getrandom(w,4*Q,0);
  double t0=now(); for(int q=0;q<Q;q++){ w[q]&=N-1; gen(n,w[q],a+q,b+q); } double tg=(now()-t0)/Q;
  uint8_t*bits=aligned_alloc(64,(size_t)Q*(N/8)+64); B*tmp=aligned_alloc(64,16*(4*(N>>7)+16)); uint8_t*A[2]; double te=0,ts=0; double dens=0;
  for(int p=0;p<2;p++){ A[p]=aligned_alloc(64,(size_t)Q*ROW); t0=now(); for(int q=0;q<Q;q++) eval((p?b:a)+q,(B*)(bits+(size_t)q*(N/8)),tmp); te+=now()-t0; if(!p){ long ones=0; for(size_t i=0;i<(size_t)Q*(N/8);i++) ones+=__builtin_popcount(bits[i]); dens=(double)ones/((double)Q*N);} t0=now(); scan(db,N,bits,Q,A[p]); ts+=now()-t0; }
  int ok=0; for(int q=0;q<Q;q++){ int good=1; for(int z=0;z<ROW;z++) if((A[0][(size_t)q*ROW+z]^A[1][(size_t)q*ROW+z])!=db[(size_t)w[q]*ROW+z]) good=0; ok+=good; }
  double per=(te+ts)/2/Q; int kb=16+16+1+(n-7)*16+((n-7)*2+7)/8;
  printf("N=%8ld ok=%d/%d density=%.4f gen=%.1fus eval=%.1fus scan=%.1fus per_query=%.1fus round_core_s=%.3f key=%dB client_round=%dB\n",N,ok,Q,dens,tg*1e6,te/2/Q*1e6,ts/2/Q*1e6,per*1e6,per*N,kb,2*ROW+2*kb+2*ROW); }
