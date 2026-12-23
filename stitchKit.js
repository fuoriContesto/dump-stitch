

(function stitchKitEngine(root){
"use strict";
const MIN_PATCH_MM2=5;
function quantize(rgba,w,h,k,pxmm){
const auto=!(k>0);if(auto)k=10;
const px=[];
const step=Math.max(1,Math.floor(Math.sqrt((w*h) / 40000)));
for(let y=0;y<h;y+=step)
for(let x=0;x<w;x+=step){
const i=(y*w+x)*4;
if(rgba[i+3]>=128)px.push([rgba[i],rgba[i+1],rgba[i+2]]);
}
if(!px.length)return{labels:new Int16Array(w*h).fill(-1),palette:[]};
const d2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
const bins=new Map();
for(const p of px){const key=(p[0]>>4)<<8|(p[1]>>4)<<4|(p[2]>>4);const b=bins.get(key);if(b){b[0]+=p[0];b[1]+=p[1];b[2]+=p[2];b[3]++;}else bins.set(key,[p[0],p[1],p[2],1]);}
const ranked=[...bins.values()].sort((a,b)=>b[3]-a[3]).map(b=>[b[0] / b[3],b[1] / b[3],b[2] / b[3],b[3]]);
let centers=[];
for(const r of ranked){
if(centers.length>=k)break;
if(r[3]<px.length*(centers.length<6?0.004:0.01))break;
if(centers.every(c=>d2(c,r)>45*45))centers.push(r.slice(0,3));
}
if(!centers.length)centers.push(px[0].slice());
if(auto)k=Math.max(6,centers.length);
while(centers.length<k){
let best=null,bd=-1;
for(let i=0;i<px.length;i+=3){
let m=Infinity;
for(const c of centers)m=Math.min(m,d2(px[i],c));
if(m>bd){bd=m;best=px[i];}
}
if(bd<=12*12)break;
centers.push(best.slice());
}
for(let it=0;it<12;it++){
const sum=centers.map(()=>[0,0,0,0]);
for(const p of px){
let bi=0,bd=Infinity;
for(let c=0;c<centers.length;c++){const d=d2(p,centers[c]);if(d<bd){bd=d;bi=c;}}
const s=sum[bi];s[0]+=p[0];s[1]+=p[1];s[2]+=p[2];s[3]++;
}
centers=centers.map((c,i)=>sum[i][3]?[sum[i][0] / sum[i][3],sum[i][1] / sum[i][3],sum[i][2] / sum[i][3]]:c);
}
{
const cnt=centers.map(()=>0);
for(const p of px){let bi=0,bd=Infinity;for(let c=0;c<centers.length;c++){const d=d2(p,centers[c]);if(d<bd){bd=d;bi=c;}}cnt[bi]++;}
const keep=centers.filter((c,i)=>cnt[i]>=px.length*0.003);
if(keep.length)centers=keep;
}
if(pxmm>0&&auto){
const minPx=Math.max(12,MIN_PATCH_MM2 / (pxmm*pxmm)),near=(i,j)=>Math.abs(rgba[i]-rgba[j])+Math.abs(rgba[i+1]-rgba[j+1])+Math.abs(rgba[i+2]-rgba[j+2])<36;
const far=[];
for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
const i=(y*w+x)*4;if(rgba[i+3]<128)continue;
if(!(near(i,i-8)&&near(i,i+8)&&near(i,i-8*w)&&near(i,i+8*w)&&near(i,i-4*w-4)&&near(i,i+4*w+4)))continue;
const p=[rgba[i],rgba[i+1],rgba[i+2]];
if(centers.every(c=>d2(c,p)>48*48))far.push(p);
}
for(let added=0;added<4&&far.length>=minPx&&centers.length<12;added++){
const hb=new Map();let top=null;
for(const p of far){const key=(p[0]>>4)<<8|(p[1]>>4)<<4|(p[2]>>4);const b=hb.get(key)||[0,0,0,0];b[0]+=p[0];b[1]+=p[1];b[2]+=p[2];b[3]++;hb.set(key,b);if(!top||b[3]>top[3])top=b;}
const c=[top[0] / top[3],top[1] / top[3],top[2] / top[3]],mine=far.filter(p=>d2(p,c)<40*40);
if(mine.length<minPx)break;
const m=[0,1,2].map(j=>mine.reduce((s,p)=>s+p[j],0) / mine.length);
centers.push(m);
for(let i=far.length-1;i>=0;i--)if(d2(far[i],m)<48*48)far.splice(i,1);
}
}
let labels=new Int16Array(w*h);
const nc=centers.length,cf=new Float64Array(nc*3);
for(let c=0;c<nc;c++){cf[c*3]=centers[c][0];cf[c*3+1]=centers[c][1];cf[c*3+2]=centers[c][2];}
for(let i=0,n=w*h;i<n;i++){
if(rgba[i*4+3]<128){labels[i]=-1;continue;}
const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2];
let bi=0,bd=Infinity;
for(let c=0;c<nc;c++){const d=(r-cf[c*3])**2+(g-cf[c*3+1])**2+(b-cf[c*3+2])**2;if(d<bd){bd=d;bi=c;}}
labels[i]=bi;
}
labels=smooth(labels,w,h,centers.length);
labels=smooth(labels,w,h,centers.length);
return{labels,palette:centers.map(c=>c.map(Math.round))};
}
function labOf(c){
const l=c.map(v=>{v /=255;return v>0.04045?((v+0.055) / 1.055)**2.4:v / 12.92;});
const X=(l[0]*0.4124+l[1]*0.3576+l[2]*0.1805) / 0.95047,Y=l[0]*0.2126+l[1]*0.7152+l[2]*0.0722,Z=(l[0]*0.0193+l[1]*0.1192+l[2]*0.9505) / 1.08883;
const f=t=>t>0.008856?Math.cbrt(t):7.787*t+16 / 116;
return[116*f(Y)-16,500*(f(X)-f(Y)),200*(f(Y)-f(Z))];
}
const dLab=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function cleanArt(rgba,w,h,opts={}){
const bg=opts.bg||[255,0,255],threads=(opts.threads||[]).filter(t=>t&&t.length===3);
const core=[],near=(i,j)=>Math.abs(rgba[i]-rgba[j])+Math.abs(rgba[i+1]-rgba[j+1])+Math.abs(rgba[i+2]-rgba[j+2])<24;
for(let y=3;y<h-3;y+=2)for(let x=3;x<w-3;x+=2){
const i=(y*w+x)*4;if(rgba[i+3]<128)continue;
if(near(i,i-12)&&near(i,i+12)&&near(i,i-12*w)&&near(i,i+12*w))core.push([rgba[i],rgba[i+1],rgba[i+2]]);
}
const palette=[],minN=Math.max(20,core.length*0.002),R2=20*20,sq=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
let left=core;
while(left.length>=minN&&palette.length<16){
const bins=new Map();let top=-1,topN=0;
for(const p of left){const k=(p[0]>>3)<<10|(p[1]>>3)<<5|p[2]>>3,n=(bins.get(k)||0)+1;bins.set(k,n);if(n>topN){topN=n;top=k;}}
const seed=[((top>>10)&31)*8+4,((top>>5)&31)*8+4,(top&31)*8+4];
const mine=left.filter(p=>sq(p,seed)<R2);if(mine.length<minN)break;
const c=[0,1,2].map(k=>mine.reduce((s,p)=>s+p[k],0) / mine.length);
palette.push(c);left=left.filter(p=>sq(p,c)>=R2);
}
if(!palette.length)palette.push([128,128,128]);
const labels=new Int32Array(w*h),cache=new Map();
for(let i=0;i<w*h;i++){
if(rgba[i*4+3]<128){labels[i]=-1;continue;}
const key=rgba[i*4]<<16|rgba[i*4+1]<<8|rgba[i*4+2];let l=cache.get(key);
if(l===undefined){const p=[rgba[i*4],rgba[i*4+1],rgba[i*4+2]];let bd=Infinity;l=0;palette.forEach((c,k)=>{const d=sq(p,c);if(d<bd){bd=d;l=k;}});cache.set(key,l);}
labels[i]=l;
}
const area=palette.map(()=>0);for(const l of labels)if(l>=0)area[l]++;
const bgLab=labOf(bg),isBg=palette.map(c=>dLab(labOf(c),bgLab)<30);
const tl=threads.map(labOf),pick=palette.map(()=>-1),used=new Map(),order=palette.map((c,i)=>i).sort((a,b)=>area[b]-area[a]);
for(const i of order){
if(isBg[i]||!area[i]||!tl.length)continue;
const L=labOf(palette[i]),r=tl.map((t,k)=>({k,d:dLab(L,t)})).sort((a,b)=>a.d-b.d);
let k=r[0].k;const p=used.get(k);
if(p!=null&&dLab(L,labOf(palette[p]))>12){const up=L[0]>labOf(palette[p])[0],alt=r.find(x=>!used.has(x.k)&&x.d<r[0].d+30&&dLab(tl[x.k],tl[k])>12&&(up?tl[x.k][0]-tl[k][0]:tl[k][0]-tl[x.k][0])>5);if(alt)k=alt.k;}
pick[i]=k;if(!used.has(k))used.set(k,i);
}
const out=new Uint8ClampedArray(w*h*4);
for(let i=0;i<w*h;i++){
const l=labels[i];
if(l<0||isBg[l]){out[i*4]=out[i*4+1]=out[i*4+2]=255;out[i*4+3]=0;continue;}
const c=pick[l]>=0?threads[pick[l]]:palette[l];
out[i*4]=c[0];out[i*4+1]=c[1];out[i*4+2]=c[2];out[i*4+3]=255;
}
return{rgba:out,colors:palette.map((c,i)=>({from:c,thread:pick[i],bg:isBg[i],area:area[i]})).filter(c=>c.area)};
}
function artCheck(rgba,w,h,opts={}){
const mm=Math.max(20,opts.mm||90),out=new Uint8ClampedArray(rgba),N=w*h,L=new Int32Array(N),cols=[];
let x0=w,x1=-1;
for(let i=0;i<N;i++){
if(out[i*4+3]<128){L[i]=-1;continue;}
const key=out[i*4]<<16|out[i*4+1]<<8|out[i*4+2];let k=cols.indexOf(key);if(k<0){k=cols.length;cols.push(key);}
L[i]=k;const x=i%w;if(x<x0)x0=x;if(x>x1)x1=x;
}
if(x1<x0)return{rgba:out,ok:false,reasons:["empty"],pieces:0,small:0,thinPct:0,fixed:0,maxPieces:0,maxSmall:0};
const pxmm=(x1-x0+1) / mm,area=d=>Math.PI*(d*pxmm / 2)**2;
const minPx=Math.max(4,area(1.3)),keepPx=Math.max(3,area(0.8)),smallPx=area(2.5);
const comp=new Int32Array(N),st=new Int32Array(N);
const regions=()=>{
comp.fill(-1);const size=[],lab=[];
for(let s=0;s<N;s++){
if(comp[s]>=0)continue;const id=size.length,l=L[s];let n=0,top=0;comp[s]=id;st[top++]=s;
while(top){const i=st[--top],x=i%w;n++;
if(x>0&&comp[i-1]<0&&L[i-1]===l){comp[i-1]=id;st[top++]=i-1;}
if(x<w-1&&comp[i+1]<0&&L[i+1]===l){comp[i+1]=id;st[top++]=i+1;}
if(i>=w&&comp[i-w]<0&&L[i-w]===l){comp[i-w]=id;st[top++]=i-w;}
if(i<N-w&&comp[i+w]<0&&L[i+w]===l){comp[i+w]=id;st[top++]=i+w;}}
size.push(n);lab.push(l);
}
return{size,lab};
};
let fixed=0;
const UNK=-2;
for(let k=0;k<cols.length;k++){
const m=new Uint8Array(N);let any=0;for(let i=0;i<N;i++)if(L[i]===k){m[i]=1;any=1;}
if(!any)continue;
const d1=distanceMap(m,w,h),nc=new Uint8Array(N);for(let i=0;i<N;i++)nc[i]=d1[i]>1.5?0:1;
const d2=distanceMap(nc,w,h);for(let i=0;i<N;i++)if(m[i]&&nc[i]&&d2[i]>2.5){L[i]=UNK;fixed++;}
}
for(let pass=0,left=fixed;left&&pass<20;pass++){
const set=[];
for(let i=0;i<N;i++){
if(L[i]!==UNK)continue;const x=i%w;let best=UNK,bn=0;const c=new Map();
for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,i-w,i<N-w?i+w:-1]){
if(j<0||L[j]===UNK)continue;const n=(c.get(L[j])||0)+1;c.set(L[j],n);if(n>bn){bn=n;best=L[j];}}
if(best!==UNK)set.push(i,best);
}
for(let q=0;q<set.length;q+=2)L[set[q]]=set[q+1];
left-=set.length / 2;if(!set.length)break;
}
for(let i=0;i<N;i++)if(L[i]===UNK)L[i]=-1;
for(let pass=0;pass<2;pass++){
const{size,lab}=regions(),nb=new Map(),edge=new Uint8Array(size.length);let changed=0;
for(let i=0;i<N;i++){
const c=comp[i];if(size[c]>=minPx)continue;const x=i%w;
if(!x||x===w-1||i<w||i>=N-w)edge[c]=1;
for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,i-w,i<N-w?i+w:-1]){
if(j<0||comp[j]===c)continue;let m=nb.get(c);if(!m)nb.set(c,m=new Map());m.set(L[j],(m.get(L[j])||0)+1);}
}
const to=new Map();
for(const[c,m]of nb){
if(lab[c]>=0&&!edge[c]&&m.size===1&&!m.has(-1)&&size[c]>=keepPx)continue;
to.set(c,[...m].sort((a,b)=>b[1]-a[1])[0][0]);
}
if(!to.size)break;
for(let i=0;i<N;i++){const t=to.get(comp[i]);if(t!==undefined){L[i]=t;changed++;}}
fixed+=changed;
}
const hw=w>>1,hh=h>>1,hL=new Int32Array(hw*hh),rt=0.15*pxmm;let thinPx=0,opaque=0;
for(let y=0;y<hh;y++)for(let x=0;x<hw;x++)hL[y*hw+x]=L[(2*y)*w+2*x];
if(rt>=0.7)for(let k=0;k<cols.length;k++){
const m=new Uint8Array(hw*hh);let any=0;for(let i=0;i<m.length;i++)if(hL[i]===k){m[i]=1;any++;}
if(!any)continue;opaque+=any;
const d1=distanceMap(m,hw,hh),notCore=new Uint8Array(m.length);for(let i=0;i<m.length;i++)notCore[i]=d1[i]>rt?0:1;
const d2=distanceMap(notCore,hw,hh);for(let i=0;i<m.length;i++)if(m[i]&&notCore[i]&&d2[i]>rt+0.5)thinPx++;
}
const{size,lab}=regions();let pieces=0,small=0;
for(let c=0;c<size.length;c++)if(lab[c]>=0){pieces++;if(size[c]<smallPx)small++;}
const maxPieces=Math.round(Math.max(25,mm / 2)),maxSmall=Math.round(Math.max(6,mm / 10)),thinPct=opaque?100*thinPx / opaque:0,reasons=[];
if(pieces>maxPieces)reasons.push("pieces");
if(small>maxSmall)reasons.push("small");
if(thinPct>4)reasons.push("thin");
for(let i=0;i<N;i++){
const k=L[i];if(k<0){out[i*4]=out[i*4+1]=out[i*4+2]=255;out[i*4+3]=0;continue;}
out[i*4]=cols[k]>>16&255;out[i*4+1]=cols[k]>>8&255;out[i*4+2]=cols[k]&255;out[i*4+3]=255;
}
return{rgba:out,ok:!reasons.length,reasons,pieces,small,thinPct:+thinPct.toFixed(1),fixed,maxPieces,maxSmall};
}
function stripRuledLines(nrm,w,h,outside){
if(w<64||h<32)return 0;
const isOut=outside?i=>outside[i]:()=>0;
const lumOf=i=>0.299*nrm[i*3]+0.587*nrm[i*3+1]+0.114*nrm[i*3+2];
const match=(kind,r,g,b,Y)=>{
if(kind==="blue")return Y>=0.36&&Y<=0.96&&(b-r)>=0.024&&b>=g-0.025;
if(kind==="pink")return Y>=0.44&&Y<=0.97&&(r-g)>=0.024&&(r-b)>=0.010;
return Y>=0.55&&Y<=0.93&&(Math.max(r,g,b)-Math.min(r,g,b))<0.048;
};
const stripAxis=(horiz,kind)=>{
const L=horiz?w:h,T=horiz?h:w;
if(L<64||T<24)return 0;
const idx=(u,v)=>horiz?v*w+u:u*w+v;
const sx=Math.max(1,Math.floor(L / 320)),nU=Math.ceil(L / sx);
const ptsU=[],ptsV=[];
for(let v=0;v<T;v++)for(let u=0;u<L;u+=sx){
const i=idx(u,v);if(isOut(i))continue;
const r=nrm[i*3],g=nrm[i*3+1],b=nrm[i*3+2],Y=0.299*r+0.587*g+0.114*b;
if(match(kind,r,g,b,Y)){ptsU.push(u);ptsV.push(v);}
}
if(ptsU.length<Math.max(12,nU*0.22))return 0;
const padR=Math.ceil(L*0.12)+4,R=T+2*padR,cnt=new Int32Array(R),halfL=L / 2;
const minRun=Math.max(8,Math.round(nU*0.18));
const scoreSlope=m=>{
cnt.fill(0);
for(let k=0;k<ptsU.length;k++){
const r=Math.round(ptsV[k]-m*(ptsU[k]-halfL))+padR;
if(r>=0&&r<R)cnt[r]++;
}
let sc=0;
for(let r=0;r<R;r++)if(cnt[r]>=minRun)sc+=cnt[r]*cnt[r];
return sc;
};
let bestM=0,bestS=scoreSlope(0);
for(let m=-0.10;m<=0.1001;m+=0.008){
const s=scoreSlope(m);
if(s>bestS*1.005){bestS=s;bestM=m;}
}
if(bestS<=0)return 0;
const m0=bestM;
for(let m=m0-0.008;m<=m0+0.0081;m+=0.0015){
const s=scoreSlope(m);
if(s>bestS){bestS=s;bestM=m;}
}
const sh=new Int32Array(R),ca=new Int32Array(R),dk=new Int32Array(R);
const uMin=new Int32Array(R).fill(L),uMax=new Int32Array(R).fill(-1);
for(let v=0;v<T;v++)for(let u=0;u<L;u+=sx){
const i=idx(u,v);if(isOut(i))continue;
const row=Math.round(v-bestM*(u-halfL))+padR;if(row<0||row>=R)continue;
const r=nrm[i*3],g=nrm[i*3+1],b=nrm[i*3+2],Y=0.299*r+0.587*g+0.114*b;
sh[row]++;
if(Y<0.38)dk[row]++;
else if(match(kind,r,g,b,Y)){ca[row]++;if(u<uMin[row])uMin[row]=u;if(u>uMax[row])uMax[row]=u;}
}
const active=new Uint8Array(R);
for(let r=0;r<R;r++){
if(sh[r]<Math.max(12,nU*0.22))continue;
const avail=Math.max(1,sh[r]-dk[r]);
if(ca[r]>=avail*0.20&&ca[r]>=sh[r]*0.12)active[r]=1;
}
const maxBand=Math.min(Math.max(4,Math.floor(T*0.14)),Math.max(8,Math.round(L*0.025)));
const peakNeed=kind==="grey"?0.42:0.28;
let bands=[];
for(let r=0;r<R;){
if(!active[r]){r++;continue;}
let r1=r;while(r1+1<R&&active[r1+1])r1++;
const bh=r1-r+1;
let pk=0,loU=L,hiU=-1,shMax=0;
for(let k=r;k<=r1;k++){
const frac=ca[k] / Math.max(1,sh[k]-dk[k]);
if(frac>pk)pk=frac;
if(uMin[k]<loU)loU=uMin[k];
if(uMax[k]>hiU)hiU=uMax[k];
if(sh[k]>shMax)shMax=sh[k];
}
const sheetW=shMax*sx;
const span=hiU>=loU?(hiU-loU):0;
const margin=(a,b)=>{let s=0,c=0;for(let k=a;k<=b;k++)if(k>=0&&k<R&&sh[k]>=shMax*0.5){s+=sh[k];c+=ca[k];}return s?c / s:-1;};
const pad=Math.max(2,Math.ceil(bh / 2));
const above=margin(r-pad-3,r-pad),below=margin(r1+pad,r1+pad+3);
const cleanSide=(above<0||above<0.12)&&(below<0||below<0.12)&&(above>=0||below>=0);
if(bh<=maxBand&&pk>=peakNeed&&span>=Math.max(40,bh*14,sheetW*0.45)&&cleanSide){
bands.push({r0:r-padR,r1:r1-padR,c:(r+r1) / 2-padR,bh});
}
r=r1+1;
}
if(kind==="grey"){
if(bands.length<3)return 0;
const gaps=[];for(let k=1;k<bands.length;k++)gaps.push(bands[k].c-bands[k-1].c);
const sg=gaps.slice().sort((a,b)=>a-b),med=sg[sg.length>>1];
if(med<10)return 0;
const good=gaps.filter(g=>{const mult=Math.max(1,Math.round(g / med));return mult<=3&&Math.abs(g / mult-med)<=med*0.14;}).length;
if(good<Math.max(2,Math.floor(gaps.length*0.6)))return 0;
}
if(!bands.length)return 0;
const stepU=Math.max(1,Math.floor(L / 800));
const chunkW=Math.max(48,Math.round(L / 10)),nC=Math.max(1,Math.ceil(L / chunkW));
for(const b of bands){
const H=Math.ceil(b.bh / 2)+Math.max(2,Math.ceil(b.bh*0.4));
const off=new Float32Array(nC);
for(let ci=0;ci<nC;ci++){
const ua=ci*chunkW,ub=Math.min(L,ua+chunkW);
let bestD=0,bestSc=-1;
for(let d=-5;d<=5;d++){
let sc=0;
for(let u=ua;u<ub;u+=sx){
const vc=Math.round(b.c+bestM*(u-halfL)+d);
for(let dy=-1;dy<=1;dy++){
const v=vc+dy;if(v<0||v>=T)continue;
const i=idx(u,v);if(isOut(i))continue;
const r=nrm[i*3],g=nrm[i*3+1],bl=nrm[i*3+2],Y=0.299*r+0.587*g+0.114*bl;
if(match(kind,r,g,bl,Y))sc+=(1-Y)*(dy===0?1.5:0.7);
}
}
if(sc>bestSc){bestSc=sc;bestD=d;}
}
off[ci]=bestSc>0?bestD:0;
}
if(nC>2){
const sm=off.slice();
for(let ci=1;ci<nC-1;ci++)sm[ci]=0.25*off[ci-1]+0.5*off[ci]+0.25*off[ci+1];
off.set(sm);
}
const ycAt=u=>{
const t=(u+0.5) / chunkW-0.5,c0=Math.max(0,Math.min(nC-1,Math.floor(t))),c1=Math.min(nC-1,c0+1),f=Math.max(0,Math.min(1,t-c0));
return b.c+bestM*(u-halfL)+off[c0]*(1-f)+off[c1]*f;
};
const prof=[];
for(let dy=-H;dy<=H;dy++){
const rs=[],gs=[],bs=[];
for(let u=0;u<L;u+=stepU){
const v=Math.round(ycAt(u))+dy;if(v<0||v>=T)continue;
const i=idx(u,v);if(isOut(i))continue;
const Y=lumOf(i);if(Y<0.40)continue;
rs.push(nrm[i*3]);gs.push(nrm[i*3+1]);bs.push(nrm[i*3+2]);
}
if(rs.length<8){prof.push([1,1,1]);continue;}
rs.sort((a,q)=>a-q);gs.sort((a,q)=>a-q);bs.sort((a,q)=>a-q);
const mid=rs.length>>1;
prof.push([Math.max(0.45,Math.min(1,rs[mid])),Math.max(0.45,Math.min(1,gs[mid])),Math.max(0.45,Math.min(1,bs[mid]))]);
}
for(let u=0;u<L;u++){
const yc=ycAt(u),v0=Math.max(0,Math.floor(yc-H)),v1=Math.min(T-1,Math.ceil(yc+H));
for(let v=v0;v<=v1;v++){
const i=idx(u,v);if(isOut(i))continue;
const d=v-yc+H,d0=Math.max(0,Math.min(2*H,Math.floor(d))),d1=Math.min(2*H,d0+1),f=Math.max(0,Math.min(1,d-d0));
for(let ch=0;ch<3;ch++){
const p=prof[d0][ch]*(1-f)+prof[d1][ch]*f;
if(p<0.995)nrm[i*3+ch]=Math.min(1,nrm[i*3+ch] / p);
}
if(kind!=="grey"){
const r=nrm[i*3],g=nrm[i*3+1],bl=nrm[i*3+2],Y=0.299*r+0.587*g+0.114*bl;
const tint=kind==="blue"?(bl-r>=0.018&&bl>=g-0.02):(r-g>=0.018&&r-bl>=0.008);
if((Y>=0.52&&tint)||(Y>=0.68&&match(kind,r,g,bl,Y)))nrm[i*3]=nrm[i*3+1]=nrm[i*3+2]=1;
}
}
}
}
return bands.length;
};
let n=0;
n+=stripAxis(true,"blue");
n+=stripAxis(false,"pink");
n+=stripAxis(true,"pink");
n+=stripAxis(false,"blue");
if(!n)n+=stripAxis(true,"grey");
return n;
}
function stripRuledRgba(rgba,w,h,hi){
const N=w*h;if(N<64*32)return null;
const nrm=new Float32Array(N*3);
for(let i=0;i<N;i++){
if(rgba[i*4+3]<128){nrm[i*3]=nrm[i*3+1]=nrm[i*3+2]=1;continue;}
nrm[i*3]=rgba[i*4] / 255;nrm[i*3+1]=rgba[i*4+1] / 255;nrm[i*3+2]=rgba[i*4+2] / 255;
}
if(!stripRuledLines(nrm,w,h,null))return null;
const out=new Uint8ClampedArray(rgba.length);
for(let i=0;i<N;i++){
out[i*4+3]=rgba[i*4+3];
if(rgba[i*4+3]<128){out[i*4]=rgba[i*4];out[i*4+1]=rgba[i*4+1];out[i*4+2]=rgba[i*4+2];continue;}
out[i*4]=Math.round(nrm[i*3]*255);out[i*4+1]=Math.round(nrm[i*3+1]*255);out[i*4+2]=Math.round(nrm[i*3+2]*255);
}
let hiOut=hi;
const f=hi&&hi.rgba&&hi.w===w*(hi.f||1)&&hi.h===h*(hi.f||1)?hi.f||1:1;
if(f>1){
const HN=hi.w*hi.h,hn=new Float32Array(HN*3);
for(let i=0;i<HN;i++){hn[i*3]=hi.rgba[i*4] / 255;hn[i*3+1]=hi.rgba[i*4+1] / 255;hn[i*3+2]=hi.rgba[i*4+2] / 255;}
if(stripRuledLines(hn,hi.w,hi.h,null)){
const ho=new Uint8ClampedArray(hi.rgba.length);
for(let i=0;i<HN;i++){ho[i*4]=Math.round(hn[i*3]*255);ho[i*4+1]=Math.round(hn[i*3+1]*255);ho[i*4+2]=Math.round(hn[i*3+2]*255);ho[i*4+3]=hi.rgba[i*4+3];}
hiOut={...hi,rgba:ho};
}
}
return{rgba:out,hi:hiOut};
}
function paperClean(rgba,w,h,o={}){
const N=w*h;if(N<64*64)return null;
for(let i=3;i<rgba.length;i+=4*13)if(rgba[i]<250)return null;
{const seen=new Map();let n=0,top=0;
for(let i=0;i<rgba.length;i+=4*7){const k=rgba[i]<<16|rgba[i+1]<<8|rgba[i+2],c=(seen.get(k)||0)+1;seen.set(k,c);if(c>top)top=c;n++;}
if(top>n*0.08)return null;}
const lum=new Float32Array(N);
for(let i=0;i<N;i++)lum[i]=0.299*rgba[i*4]+0.587*rgba[i*4+1]+0.114*rgba[i*4+2];
const cs=Math.max(8,Math.round(Math.max(w,h) / 40)),gw=Math.ceil(w / cs),gh=Math.ceil(h / cs),G=gw*gh;
const cell=new Float32Array(G*3),cLum=new Float32Array(G),paperish=new Uint8Array(G),hist=new Uint32Array(64);
for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
const x0=gx*cs,y0=gy*cs,x1=Math.min(w,x0+cs),y1=Math.min(h,y0+cs);
hist.fill(0);let n=0;
for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){hist[Math.min(63,lum[y*w+x]>>2)]++;n++;}
let cut=63,acc=0;while(cut>0&&(acc+=hist[cut])<n*0.15)cut--;
let r=0,g=0,b=0,m=0;
for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=y*w+x;if(lum[i]>>2>=cut){r+=rgba[i*4];g+=rgba[i*4+1];b+=rgba[i*4+2];m++;}}
const k=gy*gw+gx;cell[k*3]=r / m;cell[k*3+1]=g / m;cell[k*3+2]=b / m;
const mx=Math.max(r,g,b) / m,mn=Math.min(r,g,b) / m;cLum[k]=(0.299*r+0.587*g+0.114*b) / m;
paperish[k]=mx>0&&(mx-mn) / mx<0.2?1:0;
}
const pl=[];for(let k=0;k<G;k++)if(paperish[k])pl.push(cLum[k]);
if(pl.length<G*0.3)return null;
pl.sort((a,b)=>a-b);const top=pl[Math.floor(pl.length*0.9)];
if(top<90)return null;
for(let k=0;k<G;k++)if(paperish[k]&&cLum[k]<top*0.42)paperish[k]=0;
const comp=new Int32Array(G).fill(-1),stack=[];let best=-1,bestN=0,nc=0;
for(let s=0;s<G;s++){
if(!paperish[s]||comp[s]>=0)continue;
let cnt=0;comp[s]=nc;stack.push(s);
while(stack.length){const k=stack.pop();cnt++;const x=k%gw,y=(k / gw)|0;
for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=gw||Y>=gh)continue;const q=Y*gw+X;if(paperish[q]&&comp[q]<0){comp[q]=nc;stack.push(q);}}}
if(cnt>bestN){bestN=cnt;best=nc;}nc++;
}
if(bestN<G*0.3)return null;
const sheet=new Uint8Array(G);for(let k=0;k<G;k++)sheet[k]=comp[k]===best?1:0;
{const step=Math.max(2,Math.round(cs / 8)),samp=cs>=24?2:1,ds=step>2?[2,step]:[2];
let texN=0,evalN=0;
for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
const k=gy*gw+gx;if(!sheet[k])continue;
const x0=gx*cs,y0=gy*cs,x1=Math.min(w,x0+cs),y1=Math.min(h,y0+cs);
const L=cLum[k],denom=Math.max(40,L),bCut=L*0.72,fTol=denom*0.09;
let bright=0,flat=0,gSum=0,gCnt=0;
for(let y=y0;y<y1;y+=samp){
const y1p=y+1<h?y+1:y,rw=y*w,rw1=y1p*w;
for(let x=x0;x<x1;x+=samp){
const i=rw+x,l0=lum[i];if(l0<bCut)continue;
const p=i*4,r=rgba[p],g=rgba[p+1],b=rgba[p+2];
const mx=r>g?(r>b?r:b):(g>b?g:b),mn=r<g?(r<b?r:b):(g<b?g:b);
if(mx<=0||(mx-mn)>=mx*0.25)continue;
const x1p=x+1<w?x+1:x;
const s0=0.25*(l0+lum[rw+x1p]+lum[rw1+x]+lum[rw1+x1p]);
if(s0<bCut)continue;
bright++;
if(Math.abs(l0-L)<=fTol||Math.abs(s0-L)<=fTol)flat++;
for(const d of ds){
if(x+d<x1){
const j=rw+x+d;
if(lum[j]>=bCut){
const q=j*4,qr=rgba[q],qg=rgba[q+1],qb=rgba[q+2];
const qx=qr>qg?(qr>qb?qr:qb):(qg>qb?qg:qb),qn=qr<qg?(qr<qb?qr:qb):(qg<qb?qg:qb);
if(qx>0&&(qx-qn)<qx*0.25){
const x2p=x+d+1<w?x+d+1:x+d;
const s1=0.25*(lum[j]+lum[rw+x2p]+lum[rw1+x+d]+lum[rw1+x2p]);
if(s1>=bCut){gSum+=Math.abs(s1-s0);gCnt++;}
}
}
}
if(y+d<y1){
const rwd=(y+d)*w,j=rwd+x;
if(lum[j]>=bCut){
const q=j*4,qr=rgba[q],qg=rgba[q+1],qb=rgba[q+2];
const qx=qr>qg?(qr>qb?qr:qb):(qg>qb?qg:qb),qn=qr<qg?(qr<qb?qr:qb):(qg<qb?qg:qb);
if(qx>0&&(qx-qn)<qx*0.25){
const y2p=y+d+1<h?y+d+1:y+d,rwd1=y2p*w;
const s1=0.25*(lum[j]+lum[rwd+x1p]+lum[rwd1+x]+lum[rwd1+x1p]);
if(s1>=bCut){gSum+=Math.abs(s1-s0);gCnt++;}
}
}
}
}
}
}
if(bright>=8){
evalN++;
const f=flat / bright,gd=gCnt>=4?(gSum / gCnt) / denom:0;
if((f<0.76&&gd>0.018)||f<0.55)texN++;
}
}
if(evalN>0&&texN>evalN*0.28)return null;}
const out=new Uint8Array(G);
for(let k=0;k<G;k++){const x=k%gw,y=(k / gw)|0;if((x===0||y===0||x===gw-1||y===gh-1)&&!sheet[k]&&!out[k]){out[k]=1;stack.push(k);}}
while(stack.length){const k=stack.pop(),x=k%gw,y=(k / gw)|0;
for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=gw||Y>=gh)continue;const q=Y*gw+X;if(!sheet[q]&&!out[q]){out[q]=1;stack.push(q);}}}
let table=false;
for(let k=0;k<G;k++)if(out[k]){const mx=Math.max(cell[k*3],cell[k*3+1],cell[k*3+2]),mn=Math.min(cell[k*3],cell[k*3+1],cell[k*3+2]);if(cLum[k]<top*0.6||(mx-mn) / Math.max(1,mx)>0.25)table=true;}
let outN=0;for(let k=0;k<G;k++)if(out[k])outN++;
if(!table||outN<G*0.04)out.fill(0),table=false;
const light=new Float32Array(G*3),known=new Uint8Array(G);
for(let k=0;k<G;k++)if(sheet[k]){known[k]=1;light[k*3]=cell[k*3];light[k*3+1]=cell[k*3+1];light[k*3+2]=cell[k*3+2];}
for(let pass=0,left=true;left&&pass<gw+gh;pass++){
left=false;const add=[];
for(let k=0;k<G;k++){if(known[k])continue;const x=k%gw,y=(k / gw)|0;let r=0,g=0,b=0,m=0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=gw||Y>=gh)continue;const q=Y*gw+X;if(known[q]===1){r+=light[q*3];g+=light[q*3+1];b+=light[q*3+2];m++;}}
if(m)add.push([k,r / m,g / m,b / m]);else left=true;}
for(const[k,r,g,b]of add){known[k]=1;light[k*3]=r;light[k*3+1]=g;light[k*3+2]=b;}
}
for(let pass=0;pass<2;pass++){const t=light.slice();
for(let k=0;k<G;k++){const x=k%gw,y=(k / gw)|0;for(let c=0;c<3;c++){let s=0,m=0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=gw||Y>=gh||out[Y*gw+X])continue;s+=t[(Y*gw+X)*3+c];m++;}
if(m)light[k*3+c]=s / m;}}}
let lo=255,hi=0;for(let k=0;k<G;k++)if(sheet[k]){lo=Math.min(lo,cLum[k]);hi=Math.max(hi,cLum[k]);}
if(!table&&lo>247)return null;
const nrm=new Float32Array(N*3),strength=new Float32Array(N),outside=new Uint8Array(N);
for(let y=0;y<h;y++){
const fy=Math.min(gh-1,Math.max(0,(y+0.5) / cs-0.5)),y0=Math.floor(fy),y1=Math.min(gh-1,y0+1),ty=fy-y0;
for(let x=0;x<w;x++){
const i=y*w+x;if(out[((y / cs)|0)*gw+((x / cs)|0)]){outside[i]=1;continue;}
const fx=Math.min(gw-1,Math.max(0,(x+0.5) / cs-0.5)),x0=Math.floor(fx),x1=Math.min(gw-1,x0+1),tx=fx-x0;
const a=(y0*gw+x0)*3,b=(y0*gw+x1)*3,c=(y1*gw+x0)*3,d=(y1*gw+x1)*3;
let mx=0,mn=1,Y=0;
for(let ch=0;ch<3;ch++){
const L=(light[a+ch]*(1-tx)+light[b+ch]*tx)*(1-ty)+(light[c+ch]*(1-tx)+light[d+ch]*tx)*ty;
const v=Math.min(1,rgba[i*4+ch] / Math.max(8,L));nrm[i*3+ch]=v;if(v>mx)mx=v;if(v<mn)mn=v;
Y+=v*(ch===0?0.299:ch===1?0.587:0.114);
}
strength[i]=Math.max(1-Y,mx>0.05?(mx-mn) / mx*0.9:0);
}
}
const ruled=stripRuledLines(nrm,w,h,outside);
if(ruled){
for(let i=0;i<N;i++){
if(outside[i])continue;
const r=nrm[i*3],g=nrm[i*3+1],b=nrm[i*3+2];
const mx=Math.max(r,g,b),mn=Math.min(r,g,b),Y=0.299*r+0.587*g+0.114*b;
strength[i]=Math.max(1-Y,mx>0.05?(mx-mn) / mx*0.9:0);
}
}
const H64=new Float64Array(101);let tot=0;
for(let i=0;i<N;i++)if(!outside[i]){H64[Math.min(100,Math.round(strength[i]*100))]++;tot++;}
let sum=0;for(let t=0;t<=100;t++)sum+=t*H64[t];
let wB=0,sB=0,bestT=30,bestV=-1;
for(let t=0;t<100;t++){wB+=H64[t];if(!wB)continue;const wF=tot-wB;if(!wF)break;sB+=t*H64[t];const mB=sB / wB,mF=(sum-sB) / wF,v=wB*wF*(mB-mF)**2;if(v>bestV){bestV=v;bestT=t;}}
const T=Math.min(0.45,Math.max(0.25,bestT / 100));
const mask=new Uint8Array(N);
for(let i=0;i<N;i++)if(!outside[i]&&strength[i]>=T)mask[i]=2;
if(table){
const q0=[];for(let i=0;i<N;i++)if(outside[i]){const x=i%w,y=(i / w)|0;
for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(j>=0&&mask[j]&&!outside[j]){outside[j]=1;mask[j]=0;q0.push(j);}}
let tr=0,tg=0,tb=0,tn=0;
for(let i=0;i<N;i+=7)if(outside[i]){tr+=rgba[i*4];tg+=rgba[i*4+1];tb+=rgba[i*4+2];tn++;}
if(tn){tr /=tn;tg /=tn;tb /=tn;
const edgeSeed=i=>{if(!mask[i]||outside[i])return;if(Math.hypot(rgba[i*4]-tr,rgba[i*4+1]-tg,rgba[i*4+2]-tb)<75){outside[i]=1;mask[i]=0;q0.push(i);}};
for(let x=0;x<w;x++){edgeSeed(x);edgeSeed((h-1)*w+x);}
for(let y=1;y<h-1;y++){edgeSeed(y*w);edgeSeed(y*w+w-1);}
}
while(q0.length){const i=q0.pop(),x=i%w,y=(i / w)|0;
for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(j>=0&&mask[j]&&!outside[j]){outside[j]=1;mask[j]=0;q0.push(j);}}
}
let inkN=0;for(let i=0;i<N;i++)if(mask[i])inkN++;
if(inkN<N*0.0004)return null;
const minA=Math.max(12,Math.round((Math.max(w,h) / 350)**2*2));
const seen=new Uint8Array(N),q=new Int32Array(N);
const blobs=(want,act)=>{seen.fill(0);
for(let s=0;s<N;s++){if(seen[s]||(mask[s]>0)!==want||(!want&&outside[s]))continue;
let qh=0,qt=0,edge=false;q[qt++]=s;seen[s]=1;
while(qh<qt){const i=q[qh++],x=i%w,y=(i / w)|0;if(x===0||y===0||x===w-1||y===h-1||(!want&&outside[i]))edge=true;
for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(j>=0&&!seen[j]&&(mask[j]>0)===want&&(want||!outside[j])){seen[j]=1;q[qt++]=j;}}
if(qt<minA)act(qt,edge);}};
blobs(true,(n)=>{for(let k=0;k<n;k++)mask[q[k]]=0;});
blobs(false,(n,edge)=>{if(!edge)for(let k=0;k<n;k++)mask[q[k]]=1;});
const mins=[];for(let i=0;i<N;i+=3)if(mask[i]===2)mins.push(Math.min(nrm[i*3],nrm[i*3+1],nrm[i*3+2]));
mins.sort((a,b)=>a-b);const blk=Math.min(0.4,mins.length?mins[Math.floor(mins.length*0.03)]:0),span=Math.max(0.3,0.92-blk);
const res=new Uint8ClampedArray(N*4);
for(let i=0;i<N;i++){if(!mask[i]){res[i*4]=res[i*4+1]=res[i*4+2]=255;continue;}
const x=i%w,y=(i / w)|0;let s=i,sv=mask[i]===2?strength[i]:-1;
for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;const j=Y*w+X;if(mask[j]===2&&strength[j]>sv){sv=strength[j];s=j;}}
if(s!==i&&mask[i]===2&&sv<strength[i]+0.08)s=i;
for(let ch=0;ch<3;ch++)res[i*4+ch]=Math.round(Math.max(0,Math.min(1,(nrm[s*3+ch]-blk) / span))*255);
res[i*4+3]=255;}
const samp=[],step=Math.max(1,Math.floor(inkN / 40000));
for(let i=0,c=0;i<N;i++)if(mask[i]===2&&(c++%step)===0)samp.push([res[i*4],res[i*4+1],res[i*4+2]]);
const labs=samp.map(labOf),groups=[],minN=Math.max(8,samp.length*0.004);
let left=labs.map((L,k)=>k);
while(left.length>=minN&&groups.length<12){
const bins=new Map();let topK=-1,topN=0;
for(const k of left){const L=labs[k],key=Math.round(L[0] / 6)*10000+Math.round(L[1] / 6+50)*100+Math.round(L[2] / 6+50),n=(bins.get(key)||0)+1;bins.set(key,n);if(n>topN){topN=n;topK=k;}}
const seed=labs[topK],mine=left.filter(k=>dLab(labs[k],seed)<22);if(mine.length<minN)break;
const L=[0,1,2].map(c=>mine.reduce((s,k)=>s+labs[k][c],0) / mine.length),rgb=[0,1,2].map(c=>Math.round(mine.reduce((s,k)=>s+samp[k][c],0) / mine.length));
groups.push({L,rgb,share:mine.length / Math.max(1,samp.length)});left=left.filter(k=>dLab(labs[k],L)>=22);
}
if(groups.length){const cache=new Map();
for(let i=0;i<N;i++){if(!res[i*4+3])continue;const key=res[i*4]<<16|res[i*4+1]<<8|res[i*4+2];let g=cache.get(key);
if(g===undefined){const L=labOf([res[i*4],res[i*4+1],res[i*4+2]]);let bd=Infinity;g=0;groups.forEach((G,k)=>{const d=dLab(L,G.L);if(d<bd){bd=d;g=k;}});cache.set(key,g);}
const c=groups[g].rgb;res[i*4]=c[0];res[i*4+1]=c[1];res[i*4+2]=c[2];}}
let paperN=0;for(let i=0;i<N;i++)if(!outside[i])paperN++;
const hueOf=c=>{const r=c[0],g=c[1],b=c[2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;if(d<1)return-1;let h=mx===r?((g-b) / d)%6:mx===g?(b-r) / d+2:(r-g) / d+4;return(h*60+360)%360;};
const hueDist=(a,b)=>{const d=Math.abs(a-b)%360;return d>180?360-d:d;};
const lumG=G=>0.299*G.rgb[0]+0.587*G.rgb[1]+0.114*G.rgb[2];
const chG=G=>Math.max(...G.rgb)-Math.min(...G.rgb);
const mainGroups=table&&groups.length>1?groups.filter(G=>G.share>=0.03):groups;
const gUse=mainGroups.length?mainGroups:groups;
const greyMono=gUse.length>0&&gUse.every(G=>chG(G)<=40)&&gUse.some(G=>Math.max(...G.rgb)<140);
let colMono=false;
if(!greyMono&&gUse.length>0&&gUse.some(G=>lumG(G)<165)){
const chrom=gUse.filter(G=>chG(G)>40);
if(chrom.length){
const ref=chrom[0],rh=hueOf(ref.rgb);
const sameHue=chrom.every(G=>hueDist(hueOf(G.rgb),rh)<=38);
const greysOk=gUse.every(G=>chG(G)>40||(dLab(G.L,ref.L)<42&&(chG(G)<=18||hueDist(hueOf(G.rgb),rh)<=48)));
colMono=sameHue&&greysOk;
}
}
const mono=greyMono||colMono;
let even=null;
if(mono){
let outE=outside;
if(table){
outE=outside.slice();
for(let pass=0;pass<2;pass++){
const prev=outE.slice();
for(let i=0;i<N;i++)if(!prev[i]){
const x=i%w;
if((x>0&&prev[i-1])||(x<w-1&&prev[i+1])||(i>=w&&prev[i-w])||(i+w<N&&prev[i+w]))outE[i]=1;
}
}
}
even=new Uint8ClampedArray(N*4);let bx0=w,bx1=-1;
for(let i=0;i<N;i++){even[i*4+3]=255;if(outE[i]){even[i*4]=even[i*4+1]=even[i*4+2]=255;continue;}
for(let ch=0;ch<3;ch++)even[i*4+ch]=Math.round(nrm[i*3+ch]*255);
if(mask[i]){const x=i%w;if(x<bx0)bx0=x;if(x>bx1)bx1=x;}}
if(bx1<=bx0||!lineArtProbe(even,w,h,(o.mm||90) / (bx1-bx0+1)))even=null;
}
return{rgba:res,ink:inkN / Math.max(1,paperN),table,...(ruled?{ruled}:{}),...(even?{even}:{})};
}
function smooth(labels,w,h,k){
const out=new Int16Array(labels.length);
const cnt=new Int32Array(k+1);
for(let y=0;y<h;y++)
for(let x=0;x<w;x++){
cnt.fill(0);
for(let dy=-1;dy<=1;dy++)
for(let dx=-1;dx<=1;dx++){
const xx=Math.min(w-1,Math.max(0,x+dx)),yy=Math.min(h-1,Math.max(0,y+dy));
cnt[labels[yy*w+xx]+1]++;
}
let bi=labels[y*w+x]+1,bc=cnt[bi];
for(let c=0;c<=k;c++)if(cnt[c]>bc){bc=cnt[c];bi=c;}
out[y*w+x]=bi-1;
}
return out;
}
function guessBackground(labels,w,h,clear){
const cnt={};let trans=0;
const add=clear?i=>{const l=labels[i];if(l===-1)trans++;const k=l===-3?-1:l;cnt[k]=(cnt[k]||0)+1;}:i=>{const l=labels[i];if(l>=0)cnt[l]=(cnt[l]||0)+1;};
for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}
for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
let best=-1,bc=0,total=0;
for(const l in cnt){total+=cnt[l];if(cnt[l]>bc){bc=cnt[l];best=+l;}}
if(clear&&total&&trans / total>0.02)return-1;
return best>=0&&total&&bc / total>0.6?best:-1;
}
function maskFor(labels,label){
const m=new Uint8Array(labels.length);
for(let i=0;i<labels.length;i++)m[i]=labels[i]===label?1:0;
return m;
}
function erode(m,w,h,r){
let cur=m;
for(let k=0;k<r;k++){
const out=new Uint8Array(cur.length);
for(let y=1;y<h-1;y++)
for(let x=1;x<w-1;x++){
const i=y*w+x;
out[i]=cur[i]&&cur[i-1]&&cur[i+1]&&cur[i-w]&&cur[i+w]?1:0;
}
cur=out;
}
return cur;
}
const CHAMFER=[[-1,0,1],[-1,-1,1.4],[0,-1,1],[1,-1,1.4],[-2,-1,2.2],[-1,-2,2.2],[1,-2,2.2],[2,-1,2.2]];
function distTo(m,w,h){
const d=new Float32Array(w*h),INF=1e9;
for(let i=0;i<d.length;i++)d[i]=m[i]?0:INF;
const near=(x,y,sg)=>{
const i=y*w+x;let v=d[i];if(!v)return;
for(let k=0;k<8;k++){
const o=CHAMFER[k],X=x+o[0]*sg,Y=y+o[1]*sg;
if(X<0||Y<0||X>=w||Y>=h)continue;
const t=d[Y*w+X]+o[2];if(t<v)v=t;
}
d[i]=v;
};
const pass=sg=>{
const A=-sg,B=(-w-1)*sg,C=-w*sg,D=(1-w)*sg,E=(-w-2)*sg,F=(-2*w-1)*sg,G=(1-2*w)*sg,H=(2-w)*sg;
for(let yy=0;yy<h;yy++){
const y=sg>0?yy:h-1-yy;
if(yy<2||w<5){for(let xx=0;xx<w;xx++)near(sg>0?xx:w-1-xx,y,sg);continue;}
const row=y*w,x0=sg>0?0:w-1;
near(x0,y,sg);near(x0+sg,y,sg);
let i=row+x0+2*sg;
for(let n=w-4;n>0;n--,i+=sg){
let v=d[i];if(v===0)continue;
let t=d[i+A]+1;if(t<v)v=t;
t=d[i+C]+1;if(t<v)v=t;
t=d[i+B]+1.4;if(t<v)v=t;
t=d[i+D]+1.4;if(t<v)v=t;
t=d[i+E]+2.2;if(t<v)v=t;
t=d[i+F]+2.2;if(t<v)v=t;
t=d[i+G]+2.2;if(t<v)v=t;
t=d[i+H]+2.2;if(t<v)v=t;
d[i]=v;
}
near(x0+(w-2)*sg,y,sg);near(x0+(w-1)*sg,y,sg);
}
};
pass(1);pass(-1);
return d;
}
function dilate(m,w,h,r){const d=distTo(m,w,h),o=new Uint8Array(m.length);for(let i=0;i<o.length;i++)o[i]=d[i]<=r?1:0;return o;}
function erodeRound(m,w,h,r){
const inv=new Uint8Array(m.length);for(let i=0;i<inv.length;i++)inv[i]=m[i]?0:1;
const d=distTo(inv,w,h),o=new Uint8Array(m.length);for(let i=0;i<o.length;i++)o[i]=m[i]&&d[i]>r?1:0;return o;
}
const closeMask=(m,w,h,r)=>erodeRound(dilate(m,w,h,r),w,h,r);
const PINHOLE={maxArea:1.2,maxDiam:1.0,maxSpan:2.5};
const SEW_UNDER={maxDiam:2.6,smallDiam:3.0,smallArea:32,minCover:0.85,minComp:20};
function closeFillPinholes(m,w,h,pxmm,opts){
const N=w*h;
if(!m||!N||!pxmm)return m;
const maxArea=(opts&&opts.maxArea)||PINHOLE.maxArea;
const maxDiam=(opts&&opts.maxDiam)||PINHOLE.maxDiam;
const maxSpan=(opts&&opts.maxSpan)||PINHOLE.maxSpan;
const minCompPx=opts&&opts.minComp?Math.ceil(opts.minComp / (pxmm*pxmm)):0;
const guard=opts&&opts.guard;
const later=opts&&opts.later;
const suCompPx=later?Math.ceil(((opts&&opts.sewUnderMinComp)||SEW_UNDER.minComp) / (pxmm*pxmm)):0;
const maxPx=Math.floor(maxArea / (pxmm*pxmm));
if(maxPx<1&&!later)return m;
const ext=new Uint8Array(N),q=[];
const push0=i=>{if(!m[i]&&!ext[i]){ext[i]=1;q.push(i);}};
for(let x=0;x<w;x++){push0(x);push0((h-1)*w+x);}
for(let y=1;y<h-1;y++){push0(y*w);push0(y*w+w-1);}
for(let head=0;head<q.length;head++){
const i=q[head],x=i%w;
if(x>0&&!m[i-1]&&!ext[i-1]){ext[i-1]=1;q.push(i-1);}
if(x<w-1&&!m[i+1]&&!ext[i+1]){ext[i+1]=1;q.push(i+1);}
if(i>=w&&!m[i-w]&&!ext[i-w]){ext[i-w]=1;q.push(i-w);}
if(i+w<N&&!m[i+w]&&!ext[i+w]){ext[i+w]=1;q.push(i+w);}
}
let out=null,compSize=null;
const stack=[];
for(let s=0;s<N;s++){
if(m[s]||ext[s])continue;
const idx=[];
let x0=w,y0=h,x1=0,y1=0;
ext[s]=1;stack.push(s);
while(stack.length){
const i=stack.pop();idx.push(i);
const x=i%w,y=(i / w)|0;
if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
if(x>0&&!m[i-1]&&!ext[i-1]){ext[i-1]=1;stack.push(i-1);}
if(x<w-1&&!m[i+1]&&!ext[i+1]){ext[i+1]=1;stack.push(i+1);}
if(i>=w&&!m[i-w]&&!ext[i-w]){ext[i-w]=1;stack.push(i-w);}
if(i+w<N&&!m[i+w]&&!ext[i+w]){ext[i+w]=1;stack.push(i+w);}
}
const bw=x1-x0+1,bh=y1-y0+1;
const areaMm2=idx.length*pxmm*pxmm;
const minSideMm=Math.min(bw,bh)*pxmm;
let diam=-1;
const holeDiam=()=>{
if(diam>=0)return diam;
const cw=bw+2,ch=bh+2,inv=new Uint8Array(cw*ch).fill(1);
for(const i of idx)inv[((i / w|0)-y0+1)*cw+(i%w)-x0+1]=0;
const d=distTo(inv,cw,ch);
let dmax=0;
for(let k=0;k<inv.length;k++)if(!inv[k]&&d[k]>dmax)dmax=d[k];
return(diam=2*dmax*pxmm);
};
let isPin=idx.length<=maxPx&&Math.max(bw,bh)*pxmm<=maxSpan&&(minSideMm<=maxDiam||holeDiam()<=maxDiam);
let isSewUnder=false;
if(!isPin&&later){
const dCap=areaMm2<=SEW_UNDER.smallArea?SEW_UNDER.smallDiam:SEW_UNDER.maxDiam;
if(minSideMm<=dCap||holeDiam()<=dCap)isSewUnder=true;
}
if(!isPin&&!isSewUnder)continue;
const needCompPx=isPin?minCompPx:Math.max(minCompPx,suCompPx);
if(needCompPx>0){
if(!compSize){
compSize=new Int32Array(N);
for(const c of components8(m,w,h))for(const i of c.idx)compSize[i]=c.idx.length;
}
const i0=idx[0],sx=i0%w,sy=(i0 / w)|0;
const nb=sx>0&&m[i0-1]?i0-1:sx<w-1&&m[i0+1]?i0+1:sy>0&&m[i0-w]?i0-w:i0+w;
if(compSize[nb]<needCompPx)continue;
}
const g=!isPin&&isSewUnder&&opts&&opts.sewGuard?opts.sewGuard:guard;
if(g){
let blocked=false;
for(const i of idx)if(g(i)){blocked=true;break;}
if(blocked)continue;
}
if(!isPin&&isSewUnder){
let cov=0;
const lm=later.m,ls=later.seen;
for(const i of idx){if(ls)ls[i]=1;if(lm[i])cov++;}
if(cov<idx.length*SEW_UNDER.minCover)continue;
}
if(!out)out=m.slice();
for(const i of idx)out[i]=1;
}
return out||m;
}
function despeckle(m,w,h,minPx,keep=null){
const seen=new Uint8Array(m.length),out=new Uint8Array(m.length);
const stack=[];
for(let s=0;s<m.length;s++){
if(!m[s]||seen[s])continue;
const comp=[];stack.push(s);seen[s]=1;
while(stack.length){
const i=stack.pop();comp.push(i);
const x=i%w,y=(i / w)|0;
if(x>0&&m[i-1]&&!seen[i-1]){seen[i-1]=1;stack.push(i-1);}
if(x<w-1&&m[i+1]&&!seen[i+1]){seen[i+1]=1;stack.push(i+1);}
if(y>0&&m[i-w]&&!seen[i-w]){seen[i-w]=1;stack.push(i-w);}
if(y<h-1&&m[i+w]&&!seen[i+w]){seen[i+w]=1;stack.push(i+w);}
}
let ok=comp.length>=minPx;
if(!ok&&keep&&comp.length>=keep.minPx){
let other=null;ok=true;
for(const i of comp){
const x=i%w,y=(i / w)|0;
if(x===0||y===0||x===w-1||y===h-1){ok=false;break;}
for(const j of[i-1,i+1,i-w,i+w]){
if(m[j])continue;
const l=keep.labels[j];
if(l<0||(other!==null&&l!==other)){ok=false;break;}
other=l;
}
if(!ok)break;
}
}
if(ok)for(const i of comp)out[i]=1;
}
return out;
}
function scanRows(m,w,h,pxmm,angleDeg,spacing,minRun=0.5,offX=0,offY=0,phase=null,cells=false){
const t=angleDeg*Math.PI / 180,c=Math.cos(t),s=Math.sin(t);
let umin=Infinity,umax=-Infinity,vmin=Infinity,vmax=-Infinity,any=false;
const corner=(cx,cy)=>{
const X=cx*pxmm,Y=cy*pxmm,u=X*c+Y*s,v=-X*s+Y*c;
if(u<umin)umin=u;if(u>umax)umax=u;if(v<vmin)vmin=v;if(v>vmax)vmax=v;
};
for(let y=0;y<h;y++){
let x0=-1,x1=-1;
for(let x=0,r=y*w;x<w;x++)if(m[r+x]){if(x0<0)x0=x;x1=x;}
if(x0<0)continue;any=true;
const gy=y+offY;
for(const x of x0===x1?[x0]:[x0,x1]){const gx=x+offX;corner(gx,gy);corner(gx+1,gy);corner(gx,gy+1);corner(gx+1,gy+1);}
}
if(!any)return[];
const du=pxmm*0.35,rows=[];
const v0=phase==null?vmin+spacing / 2:phase+Math.ceil((vmin-phase) / spacing)*spacing;
const k0=phase==null?0:Math.round((v0-phase) / spacing);
for(let k=k0,v=v0;v<vmax;k++,v+=spacing){
const runs=[];let start=null;
for(let u=umin;u<=umax+du;u+=du){
const X=u*c-v*s,Y=u*s+v*c;
const ix=Math.floor(X / pxmm)-offX,iy=Math.floor(Y / pxmm)-offY;
const inside=ix>=0&&iy>=0&&ix<w&&iy<h&&m[iy*w+ix];
if(inside&&start===null)start=u;
if(!inside&&start!==null){if(u-start>=minRun)runs.push({k,v,a:start,b:u-du});start=null;}
}
rows.push(runs);
}
const chains=[],open=[];
if(cells){
const links=[],ov=(x,r)=>Math.min(x.b,r.b)-Math.max(x.a,r.a)>0.05;let opn=[];
for(const runs of rows){
const O=runs.map(r=>opn.filter(q=>ov(q[q.length-1],r))),cnt=new Map();
for(const l of O)for(const q of l)cnt.set(q,(cnt.get(q)||0)+1);
opn=runs.map((r,i)=>{
if(O[i].length===1&&cnt.get(O[i][0])===1){O[i][0].push(r);return O[i][0];}
const ch=[r];ch.id=chains.length;chains.push(ch);for(const q of O[i])links.push({up:q.id,down:ch.id});return ch;
});
}
return{chains,c,s,links};
}
for(const runs of rows){
const nextOpen=[];
const claimed=new Set();
for(const r of runs){
let ch=null;
for(const o of open){
if(claimed.has(o))continue;
const last=o[o.length-1];
if(Math.min(last.b,r.b)-Math.max(last.a,r.a)>0.3){ch=o;break;}
}
if(ch){claimed.add(ch);ch.push(r);}else{ch=[r];chains.push(ch);}
nextOpen.push(ch);
}
open.length=0;open.push(...nextOpen);
}
return{chains,c,s};
}
function pullAt(o,x,y,ux,uy){
const c=o.cut,p=!c?o.pull:(()=>{
for(let d=0;d<=o.pull+0.45;d+=c.pxmm*0.7){
const xx=Math.floor((x+ux*d) / c.pxmm),yy=Math.floor((y+uy*d) / c.pxmm);
if(xx<0||yy<0||xx>=c.w||yy>=c.h)return o.pull;
if(c.m[yy*c.w+xx])return 0;
}
return o.pull;
})();
return o.seam?Math.max(p,seamRun(o.seam,x,y,ux,uy,o.pull+0.45)):p;
}
function seamEnds(rows,o,toXY,vx,vy){
const st=Math.abs(rows[1].v-rows[0].v)||o.spacing / 2,out=rows.slice();
for(const[end,dir]of[[0,-1],[rows.length-1,1]]){
const r=rows[end],dv=Math.sign(rows[rows.length-1].v-rows[0].v)*dir||dir,m=toXY((r.a+r.b) / 2,r.v);
let run=0;for(const f of[0.5,0.1,0.9]){const q=toXY(r.a+(r.b-r.a)*f,r.v);run=Math.max(run,seamRun(o.seam,q.x,q.y,vx*dv,vy*dv,st+0.45+0.8*(r.b-r.a)));}
run=Math.min(run,st+0.5+0.8*(r.b-r.a));
if(!run||!isFinite(m.x))continue;
const add=[];for(let k=1;k*st<=run+1e-6;k++)add.push({...r,v:r.v+dv*k*st,seam:true});
if(end===0)out.unshift(...add.reverse());else out.push(...add);
}
return out;
}
const onSeam=(sm,p)=>{const x=Math.floor(p.x / sm.pxmm),y=Math.floor(p.y / sm.pxmm);return x>=0&&y>=0&&x<sm.w&&y<sm.h&&sm.m[y*sm.w+x]===1;};
function seamFill(mm,w,h,pxmm,fo){
const sm=fo.seam;if(!sm)return fillStitches(mm,w,h,pxmm,fo);
const rest=mm.slice(),out=[];
for(const comp of components(mm,w,h)){
let g=null;
for(const i of comp.idx){const x=i%w,y=(i / w)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&sm.m[Y*w+X])(g||(g=new Uint8Array(w*h)))[Y*w+X]=1;}}
if(!g)continue;
for(const i of comp.idx){g[i]=1;rest[i]=0;}
out.push(...fillStitches(g,w,h,pxmm,fo));
}
return fillStitches(rest,w,h,pxmm,fo).concat(out);
}
function seamRun(sm,x,y,ux,uy,reach){
for(let d=0;d<=reach;d+=sm.pxmm*0.35){
const xx=Math.floor((x+ux*d) / sm.pxmm),yy=Math.floor((y+uy*d) / sm.pxmm);
if(xx<0||yy<0||xx>=sm.w||yy>=sm.h)return 0;
if(sm.m[yy*sm.w+xx])return d+2*sm.pxmm+0.25;
}
return 0;
}
const FILL={staggers:4,ulMult:3,ulMin:0.6,ulLen:3,ulInset:0.4,minSpacing:0.18};
const FILL_LEVELS=[[0.34,0.21],[0.37,0.23],[0.4,0.25],[0.43,0.28],[0.48,0.32]];
function fillSpacing(v){
v=+v;if(!isFinite(v)||v<=0)return 0.25;
const L=FILL_LEVELS;if(v<=L[0][0])return L[0][1]*v / L[0][0];if(v>=L[L.length-1][0])return L[L.length-1][1]*v / L[L.length-1][0];
for(let i=1;i<L.length;i++)if(v<=L[i][0]){const t=(v-L[i-1][0]) / (L[i][0]-L[i-1][0]);return Math.round((L[i-1][1]+t*(L[i][1]-L[i-1][1]))*1000) / 1000;}
return 0.25;
}
const UL_LEVELS={
1:{mult:4,min:0.8,len:3.5,inset:0.5,walk:3.5,ws:1.6,wl:2.4,e:2.5,z:4.5,zz:1.4,zzPic:1.2,blob:2.0,capE:2.2,capZ:3.0,capZZ:Infinity},
2:{mult:FILL.ulMult,min:FILL.ulMin,len:FILL.ulLen,inset:FILL.ulInset,walk:2.5,ws:1.2,wl:1.8,e:2.0,z:3.5,zz:1.0,zzPic:0.85,blob:1.5,capE:1.8,capZ:2.5,capZZ:4.0},
3:{mult:2,min:0.5,len:2.5,inset:0.4,walk:1.8,ws:1.2,wl:1.8,e:1.6,z:2.8,zz:0.75,zzPic:0.65,blob:1.1,capE:1.6,capZ:2.2,capZZ:3.2},
};
function ulLevelFor(st){
const lv=+(st&&st.ulLevel)||2,L=UL_LEVELS[lv]||UL_LEVELS[2];
if(lv===3&&st.cap){const N=UL_LEVELS[2];return{...N,mult:L.mult,min:L.min,len:L.len,blob:L.blob};}
return L;
}
let ULK=UL_LEVELS[2];
function withUnderlay(settings,fn){const was=ULK;ULK=ulLevelFor(settings);try{return fn();}finally{ULK=was;}}
const ulSpacing=sp=>Math.max(ULK.min,sp*ULK.mult);
const ulErode=(m,w,h,pxmm)=>erode(m,w,h,Math.max(1,Math.round(ULK.inset / pxmm)));
function fillStitches(m,w,h,pxmm,o){
const res=scanRows(m,w,h,pxmm,o.angle,o.spacing,o.minRun,o.offX||0,o.offY||0,o.phase??null,!!o.tree);
if(!res.chains)return[];
const{chains,c,s}=res,ox=o.ox||0,oy=o.oy||0;
const toXY=(u,v)=>({x:u*c-v*s+ox,y:u*s+v*c+oy});
const L=o.stitchLen,stag=o.staggers||FILL.staggers;
const later=o.later,ext=o.underlap||0;
const into=(u,v)=>{if(!later)return false;const p=toXY(u,v),x=Math.floor(p.x / later.pxmm),y=Math.floor(p.y / later.pxmm);if(x<0||y<0||x>=later.w||y>=later.h)return false;if(later.seen)later.seen[y*later.w+x]=1;return later.m[y*later.w+x]===1;};
const self=o.self,holeMax=1.5;
const seam=o.seam;
const narrow=(u,v,dir)=>{
if(!self)return 0;
if(seam)for(let d=seam.pxmm*0.35;d<=holeMax;d+=seam.pxmm*0.35){
const p=toXY(u+dir*d,v),x=Math.floor(p.x / seam.pxmm),y=Math.floor(p.y / seam.pxmm);
if(x<0||y<0||x>=seam.w||y>=seam.h)break;
if(seam.m[y*seam.w+x])return 0;
if(d>=self.pxmm&&self.m[y*self.w+x])break;
}
for(let d=self.pxmm;d<=holeMax;d+=self.pxmm*0.7){
const p=toXY(u+dir*d,v),x=Math.floor(p.x / self.pxmm),y=Math.floor(p.y / self.pxmm);
if(x<0||y<0||x>=self.w||y>=self.h)return 0;
if(self.m[y*self.w+x])return into(u+dir*d / 2,v)?2:1;
}
return 0;
};
const rowPts=(r,forward,split)=>{
const na=split&&split.noPullA?1:narrow(r.a,r.v,-1),nb=split&&split.noPullB?1:narrow(r.b,r.v,1);
const pa=na===1?0:o.cut||o.seam?(q=>pullAt(o,q.x,q.y,-c,-s))(toXY(r.a,r.v)):o.pull,pb=nb===1?0:o.cut||o.seam?(q=>pullAt(o,q.x,q.y,c,s))(toXY(r.b,r.v)):o.pull;
const a=r.a-pa-(ext&&!na&&into(r.a-ext,r.v)?ext:0),b=r.b+pb+(ext&&!nb&&into(r.b+ext,r.v)?ext:0);
const off0=((((r.k%stag)+stag)%stag)*L) / stag;
const off=split&&split.shift?(off0+L / 2)%L:off0;
const minGap=split&&split.shift?0.75:0.6;
const us=[a];
let g=Math.ceil((a-off) / L)*L+off;
for(;g<b;g+=L)if(g-a>minGap&&b-g>minGap)us.push(g);
us.push(b);
if(!forward)us.reverse();
const pts=us.map(u=>toXY(u,r.v));
pts[0].edge=true;pts[pts.length-1].edge=true;
return pts;
};
if(o.raw)return{chains,links:res.links,rowPts,toXY,c,s,ox,oy,spacing:o.spacing};
const runs=chains.map(ch=>{
const variant=startLeft=>{
const pts=[],rows=[];
ch.forEach((r,i)=>{rows.push(pts.length);pts.push(...rowPts(r,(i%2===0)===startLeft));});
pts.rows=rows;
return pts;
};
return[variant(true),variant(false)];
});
return runs;
}
const TREE={inset:0.45,walkLen:2.5,roots:4,overMax:1.0,tailOv:0.2,seamOv:0.48};
function fillTree(T,U){
const{chains,links,rowPts,toXY}=T,n=chains.length,adj=chains.map(()=>[]),sp=T.spacing;
for(const L of links){
const a=chains[L.up][chains[L.up].length-1],b=chains[L.down][0];
const w=Math.max(0,Math.min(a.b,b.b)-Math.max(a.a,b.a));
adj[L.up].push({to:L.down,side:1,w});adj[L.down].push({to:L.up,side:0,w});
}
const toUV=p=>{const x=p.x-T.ox,y=p.y-T.oy;return{u:x*T.c+y*T.s,v:-x*T.s+y*T.c};};
const endIx=(i,sd)=>sd?chains[i].length-1:0,endRow=(i,sd)=>chains[i][endIx(i,sd)];
const cross=(i,sd,j)=>{const a=endRow(i,sd),b=endRow(j,1-sd);return(Math.max(a.a,b.a)+Math.min(a.b,b.b)) / 2;};
const ins=TREE.inset,clampU=(r,u)=>{const lo=r.a+ins,hi=r.b-ins;return lo>hi?(r.a+r.b) / 2:Math.max(lo,Math.min(hi,u));};
const plainOf=(R,ch)=>[true,false].map(startLeft=>{const pts=[],rows=[];ch.forEach((r,i)=>{rows.push(pts.length);pts.push(...R(r,(i%2===0)===startLeft));});pts.rows=rows;return pts;});
const comp=new Int32Array(n).fill(-1),comps=[];
for(let i0=0;i0<n;i0++){
if(comp[i0]>=0)continue;
const cc=[i0];comp[i0]=comps.length;
for(let q=0;q<cc.length;q++)for(const e of adj[cc[q]])if(comp[e.to]<0){comp[e.to]=comps.length;cc.push(e.to);}
comps.push(cc);
}
const cellAt=(p,cc)=>{const{u,v}=toUV(p);let best=null,bd=Infinity;
for(const i of cc||chains.keys()){const ch=chains[i],k=Math.round((v-ch[0].v) / sp);
for(const kk of[k,Math.max(0,Math.min(ch.length-1,k))]){if(kk<0||kk>=ch.length)continue;const r=ch[kk];
const d=Math.hypot(u<r.a?r.a-u:u>r.b?u-r.b:0,v-r.v);if(d<bd){bd=d;best={i,k:kk,u};}}}
return best;};
const ulOf=comps.map(()=>[]);
if(U)for(const ch of U.chains){const vs=plainOf(U.rowPts,ch);const m=vs[0][vs[0].length>>1],c=cellAt(m);if(c)ulOf[comp[c.i]].push(vs);}
const out=[];
for(let ci=0;ci<comps.length;ci++){
const cc=comps[ci],uls=ulOf[ci];
if(cc.length===1&&!uls.length){out.push(plainOf(rowPts,chains[cc[0]]));continue;}
let cand=cc.filter(i=>adj[i].length===1);if(!cand.length)cand=cc.slice();
const mid=i=>{const r=chains[i][chains[i].length>>1];return toXY((r.a+r.b) / 2,r.v);};
const ext=[];for(const f of[p=>p.x,p=>-p.x,p=>p.y,p=>-p.y]){let b=null,bv=Infinity;for(const i of cand){const v=f(mid(i));if(v<bv){bv=v;b=i;}}if(!ext.includes(b))ext.push(b);}
const pairs=[];if(cc.length===1)for(const sd of[0,1])pairs.push([cc[0],null,false,sd],[cc[0],null,true,sd]);
else{const ends=ext.slice();if(ends.length<3)for(const f of[p=>p.x,p=>-p.x,p=>p.y,p=>-p.y]){let b=null,bv=Infinity;for(const i of cc){const v=f(mid(i));if(v<bv){bv=v;b=i;}}if(!ends.includes(b))ends.push(b);}
for(const r of ext.slice(0,TREE.roots))for(const e of[null,...ends])if(e!==r)pairs.push([r,e,false],[r,e,true]);}
const bySE=new Map();
for(const[r,e,flip,sd]of pairs){
const v=treeWay(cc,r,flip,uls,e,sd);if(!v||!v.segs.length)continue;
const f=v.segs[0][0],l=v.segs[v.segs.length-1],en=l[l.length-1];
const key=[f.x,f.y,en.x,en.y].map(q=>Math.round(q / 1.5)).join();
const prev=bySE.get(key);
if(!prev||v.wlen<prev.wlen-1e-6)bySE.set(key,v);
}
const variants=[...bySE.values()].map(({segs})=>({segs}));
if(!variants.length){for(const i of cc)out.push(plainOf(rowPts,chains[i]));continue;}
const u=[variants[0].segs[0]];u.unit=true;u.variants=variants;out.push(u);
}
return out;
function treeWay(cc,root,flip,uls,endAt,sd1){
const kids=new Map(cc.map(i=>[i,[]])),hgt=new Map(),seen=new Set([root]),order=[root];
const frontier=[];
for(const e of adj[root])frontier.push({from:root,e});
while(frontier.length){
let bi=-1,bw=-1;
for(let q=0;q<frontier.length;q++){
const f=frontier[q];
if(seen.has(f.e.to)){frontier.splice(q--,1);continue;}
if(f.e.w>bw){bw=f.e.w;bi=q;}
}
if(bi<0)break;
const{from:p,e}=frontier.splice(bi,1)[0];
seen.add(e.to);kids.get(p).push(e);order.push(e.to);
for(const ne of adj[e.to])if(!seen.has(ne.to))frontier.push({from:e.to,e:ne});
}
for(let q=order.length-1;q>=0;q--){const i=order[q];let b=0;for(const e of kids.get(i))b=Math.max(b,hgt.get(e.to));hgt.set(i,chains[i].length+b);}
const up=new Map();for(const[i,ks]of kids)for(const e of ks)up.set(e.to,i);
const onWay=new Set();if(endAt!=null)for(let x=endAt;x!=null;x=up.get(x))onWay.add(x);
const spineOf=i=>{let b=null;for(const e of kids.get(i)){if(onWay.has(e.to))return e;if(!b||hgt.get(e.to)>hgt.get(b.to))b=e;}return b;};
const sp0=spineOf(root),sd0=sp0?1-sp0.side:sd1||0;
const seqIdx=new Map(),fromSide=new Map(),exitSide=new Map(),cellDir=new Map(),directNext=new Map();
let seqN=0;
const planOrder=(i,sd,ret)=>{
const spine=ret?null:spineOf(i);
const others=kids.get(i).filter(e=>e!==spine).sort((x,y)=>(x.side===sd?0:1)-(y.side===sd?0:1));
for(const e of others)planOrder(e.to,1-e.side,true);
const exit=ret?sd:spine?spine.side:1-sd,from=1-exit;
seqIdx.set(i,seqN++);fromSide.set(i,from);exitSide.set(i,exit);
cellDir.set(i,chains[i].length>1?(from?-1:1):0);
if(spine){
const spNext=spineOf(spine.to);
if(kids.get(spine.to).every(e=>e===spNext))directNext.set(i,spine.to);
planOrder(spine.to,1-spine.side,false);
}
};
planOrder(root,sd0,false);
const seamOv=new Map();
const sideDeg=(i,sd)=>{let d=0;for(const e of adj[i])if(e.side===sd)d++;return d;};
const exitTarget=new Map();
for(const[i,ks]of kids){
const spI=spineOf(i);
if(spI&&exitSide.get(i)===spI.side)exitTarget.set(i,spI.to);
for(const e of ks)if(e!==spI&&exitSide.get(e.to)===1-e.side)exitTarget.set(e.to,i);
}
for(const L of links){
const A=L.up,B=L.down;
if(!seqIdx.has(A)||!seqIdx.has(B))continue;
const seamless=(directNext.get(A)===B&&exitSide.get(A)===1&&fromSide.get(B)===0)
||(directNext.get(B)===A&&exitSide.get(B)===0&&fromSide.get(A)===1);
if(seamless)continue;
const dA=cellDir.get(A),dB=cellDir.get(B),opposing=dA!==0&&dB!==0&&dA!==dB;
const want=opposing?Math.max(1,Math.min(2,Math.round(TREE.seamOv / sp))):1;
const degA=sideDeg(A,1),degB=sideDeg(B,0);
const rA=endRow(A,1),rB=endRow(B,0);
const prefA=degA===1&&degB>1?true:degB===1&&degA>1?false:(rA.b-rA.a)<=(rB.b-rB.a);
const opts=prefA?[[A,1,B],[B,0,A]]:[[B,0,A],[A,1,B]];
let pick=null;
for(const cand of opts){
const[c,s,tgt]=cand;
if(seamOv.has(c+":"+s))continue;
if(seqIdx.get(c)<seqIdx.get(tgt)&&chains[tgt].length<3)continue;
if(exitSide.get(c)===s&&exitTarget.has(c)&&exitTarget.get(c)!==tgt)continue;
const eR=endRow(c,s),t0=endRow(tgt,1-s);
if(t0.a-eR.a>1.5&&eR.b-t0.b>1.5)continue;
pick=cand;break;
}
if(!pick)continue;
const[extC,extS,tgtC]=pick,tCh=chains[tgtC],tSide=1-extS;
const depth=tCh.length<=3?Math.min(1,tCh.length):Math.min(want,tCh.length);
const edgeR=endRow(extC,extS),ovRows=[];
let pLo=edgeR.a,pHi=edgeR.b;
for(let step=0;step<depth;step++){
const tRow=tCh[tSide===0?step:tCh.length-1-step];
const lo=Math.max(pLo,tRow.a),hi=Math.min(pHi,tRow.b);
if(hi-lo<0.5)break;
ovRows.push({...tRow,a:lo,b:hi,noPullA:lo>tRow.a+0.1,noPullB:hi<tRow.b-0.1});
pLo=lo;pHi=hi;
}
if(ovRows.length)seamOv.set(extC+":"+extS,ovRows);
}
const ovPts=(r,fwd)=>rowPts(r,fwd,{shift:true,noPullA:r.noPullA,noPullB:r.noPullB});
const segs=[],sewn=new Uint8Array(n);let walk=[],cur=null,wlen=0;
const tr=WALL.treeLog?[]:null;
const P=(u,r)=>{if(tr)tr.push({u,v:r.v});return toXY(u,r.v);};
const flush=q=>{const wk=[cur,...walk,q].filter((p,i,a)=>!i||Math.hypot(p.x-a[i-1].x,p.y-a[i-1].y)>0.05);walk=[];
if(wk.length>1){for(let i=1;i<wk.length;i++)wlen+=Math.hypot(wk[i].x-wk[i-1].x,wk[i].y-wk[i-1].y);wk.under=true;wk.travel=true;wk.maxLen=TREE.walkLen;segs.push(wk);}};
const walkRows=(rowsArr,k,u,k1,u1,bowed)=>{
if(!bowed&&k===k1&&rowsArr.length>=3&&Math.abs(u1-u)>1.0&&(k===0||k===rowsArr.length-1)){
const d=Math.min(rowsArr.length-1,Math.max(2,Math.ceil(0.8 / sp))),km=k===0?d:rowsArr.length-1-d;
const uA=u+(u1-u)*0.15,uB=u+(u1-u)*0.85;
walkRows(rowsArr,k,u,km,uA,true);
walkRows(rowsArr,km,clampU(rowsArr[km],uA),km,uB,true);
return walkRows(rowsArr,km,clampU(rowsArr[km],uB),k1,u1,true);
}
const st=k1>=k?1:-1,N=Math.abs(k1-k),Q=[];
for(let t=0;t<=N;t++){const r=rowsArr[k+st*t];Q.push({u:clampU(r,N?u+(u1-u)*t / N:u1),r});}
const fits=(a,b)=>{for(let m=a+1;m<b;m++){const x=Q[a].u+(Q[b].u-Q[a].u)*(m-a) / (b-a),r=Q[m].r;if(x<r.a+0.1||x>r.b-0.1)return false;}return true;};
let a=0;walk.push(P(Q[0].u,Q[0].r));
while(a<Q.length-1){let b=a+1;while(b+1<Q.length&&fits(a,b+1))b++;walk.push(P(Q[b].u,Q[b].r));a=b;}
return Q[Q.length-1].u;
};
const unsewnBow=(i,k,u,u1)=>{
const lo0=Math.min(u,u1),hi0=Math.max(u,u1);
let best=null,bestSpan=1.0;
for(const e of adj[i]){
if(sewn[e.to])continue;
const jch=chains[e.to];if(jch.length<2)continue;
const jk=endIx(e.to,1-e.side),jr=jch[jk];
const lo=Math.max(lo0,jr.a+ins),hi=Math.min(hi0,jr.b-ins);
if(hi-lo>bestSpan){bestSpan=hi-lo;best={jch,jk,lo,hi};}
}
if(!best)return null;
const{jch,jk,lo,hi}=best,r=chains[i][k],dir=u1>=u?1:-1;
const eA=dir>0?lo:hi,eB=dir>0?hi:lo;
const d=Math.min(jch.length-1,Math.max(2,Math.ceil(0.8 / sp))),jm=jk===0?d:jch.length-1-d;
const uA=eA+(eB-eA)*0.15,uB=eA+(eB-eA)*0.85;
if(Math.abs(eA-u)>0.1)walk.push(P(clampU(r,u),r));
walkRows(jch,jk,eA,jm,uA,true);
walkRows(jch,jm,clampU(jch[jm],uA),jm,uB,true);
walkRows(jch,jm,clampU(jch[jm],uB),jk,eB,true);
const end=clampU(r,u1);
walk.push(P(end,r));
return{u:end,covered:Math.abs(eA-u)<=1.0&&Math.abs(u1-eB)<=1.0};
};
const walkIn=(i,k,u,k1,u1)=>{
if(k===k1&&chains[i].length<3&&Math.abs(u1-u)>1.0){
const b=unsewnBow(i,k,u,u1);
if(b)return b.u;
}
return walkRows(chains[i],k,u,k1,u1);
};
const sewRow1=(r,startU,endU)=>{
const sU=startU!=null?Math.max(r.a,Math.min(r.b,startU)):null;
const eU=Math.max(r.a,Math.min(r.b,endU));
const ord1=sU==null?(r.b-eU<=eU-r.a):(sU-r.a)+(r.b-eU)<=(r.b-sU)+(eU-r.a);
const pts=[];
const add=arr=>{
if(!arr.length)return;
if(pts.length&&Math.hypot(pts[pts.length-1].x-arr[0].x,pts[pts.length-1].y-arr[0].y)<0.05)arr=arr.slice(1);
pts.push(...arr);
};
let ue;
if(ord1){
if(sU!=null&&sU-r.a>0.6){add(rowPts({...r,b:sU},false,{noPullB:true,shift:true}));wlen+=sU-r.a;}
add(rowPts(r,true));
if(r.b-eU>0.6){add(rowPts({...r,a:eU},false,{noPullA:true,shift:true}));wlen+=r.b-eU;ue=eU;}
else ue=r.b;
}else{
if(sU!=null&&r.b-sU>0.6){add(rowPts({...r,a:sU},true,{noPullA:true,shift:true}));wlen+=r.b-sU;}
add(rowPts(r,false));
if(eU-r.a>0.6){add(rowPts({...r,b:eU},true,{noPullB:true,shift:true}));wlen+=eU-r.a;ue=eU;}
else ue=r.a;
}
pts.rows=[0];
return{pts,ue};
};
const routeTo=q=>{
const a=cellAt(cur,cc),b=cellAt(q,cc);if(!a||!b)return;
const from=new Map([[a.i,null]]),qu=[a.i];
for(let h=0;h<qu.length&&!from.has(b.i);h++)for(const e of adj[qu[h]])if(!from.has(e.to)){from.set(e.to,{i:qu[h],e});qu.push(e.to);}
const path=[];for(let x=b.i;from.get(x);x=from.get(x).i)path.unshift(from.get(x));
let i=a.i,k=a.k,u=a.u;
for(const{e}of path){const cu=cross(i,e.side,e.to);walkIn(i,k,u,endIx(i,e.side),cu);const cr=endRow(e.to,1-e.side);u=clampU(cr,cu);walk.push(P(u,cr));i=e.to;k=endIx(i,1-e.side);}
walkIn(i,k,u,b.k,b.u);
};
const visit=(i,sd,u,ret,tu,parentRow)=>{
const ch=chains[i],spine=ret?null:spineOf(i);
let k=endIx(i,sd);
const others=kids.get(i).filter(e=>e!==spine).sort((x,y)=>(x.side===sd?0:1)-(y.side===sd?0:1)||Math.abs(cross(i,x.side,x.to)-u)-Math.abs(cross(i,y.side,y.to)-u));
for(const e of others){
const cu=cross(i,e.side,e.to),k1=endIx(i,e.side);
if(ch.length===1&&Math.abs(cu-u)>1.0){
const w0=walk.length,b=unsewnBow(i,0,u,cu);
if(!b||!b.covered){
walk.length=w0;
const r=ch[0],u0=Math.max(r.a,Math.min(r.b,u)),u1=Math.max(r.a,Math.min(r.b,cu));
const run=rowPts({...r,a:Math.min(u0,u1),b:Math.max(u0,u1)},u1>=u0,{noPullA:true,noPullB:true,shift:true});
run.rows=[0];
if(cur)flush(run[0]);
segs.push(run);cur=run[run.length-1];wlen+=Math.abs(u1-u0);
}
}else walkIn(i,k,u,k1,cu);
const cr=endRow(e.to,1-e.side),cuIn=clampU(cr,cu);
walk.push(P(cuIn,cr));
const ue=visit(e.to,1-e.side,cuIn,true,cu,ch[k1]);
k=k1;u=clampU(ch[k],ue);
}
const exit=ret?sd:spine?spine.side:1-sd,from=1-exit;
const adjRow=ret?parentRow:spine?endRow(spine.to,1-spine.side):null;
const target=ret?tu:spine?cross(i,spine.side,spine.to):null;
const idx=[];for(let t=0;t<ch.length;t++)idx.push(from?ch.length-1-t:t);
const N=idx.length,first=ch[idx[0]],last=ch[idx[N-1]];
const lo=adjRow?Math.max(last.a,adjRow.a):null,hi=adjRow?Math.min(last.b,adjRow.b):null;
const overL=adjRow&&lo<hi?lo-last.a:0,overR=adjRow&&lo<hi?last.b-hi:0;
let splitB=0,cu=null;
if(adjRow&&lo<hi&&overL>TREE.overMax&&overR>TREE.overMax&&N>=2){
cu=Math.max(lo,Math.min(hi,target));
let B=Math.max(4,Math.ceil(1.2 / sp));
if(B%2===0)B++;
B=Math.min(N,B);
while(B>2){const r=ch[idx[N-B]];if(cu-r.a>0.6&&r.b-cu>0.6)break;B--;}
if(N>B&&B%2===0&&B>3)B--;
const ok=B>=2&&idx.slice(N-B).every(ri=>ch[ri].a<cu-0.4&&ch[ri].b>cu+0.4);
if(ok)splitB=B;
}
const preOv=(seamOv.get(i+":"+from)||[]).slice().reverse();
const postOv=seamOv.get(i+":"+exit)||[];
const emitPre=(pts,rows,firstFwd,allowWalk=true)=>{
if(!preOv.length)return false;
const m=preOv.length,ovFwd0=(m%2===0)?firstFwd:!firstFwd;
const ovStartU=ovFwd0?preOv[0].a:preOv[0].b;
const handU=firstFwd?preOv[m-1].a:preOv[m-1].b,firstU=firstFwd?first.a:first.b;
if(Math.abs(handU-firstU)>3.0)return false;
if(cur&&!allowWalk&&Math.abs(u-ovStartU)>TREE.overMax)return false;
if(cur){
const eu=clampU(first,ovStartU),ep=toXY(eu,first.v);
walkIn(i,k,u,idx[0],eu);flush(ep);
pts.push(ep);
}
preOv.forEach((r,t)=>{rows.push(pts.length);pts.push(...ovPts(r,(t%2===0)===ovFwd0));});
if(tr)tr.push(...preOv.map(r=>({row:r})));
return true;
};
const canPost=(lastFwd,lastR)=>{
if(!postOv.length)return false;
const postStartU=!lastFwd?postOv[0].a:postOv[0].b,lastEndU=lastFwd?lastR.b:lastR.a;
return Math.abs(postStartU-lastEndU)<=3.0;
};
let ue;
if(splitB){
const body=idx.slice(0,N-splitB),tail=idx.slice(N-splitB),ov=TREE.tailOv;
const tailL=tail.map(ri=>({...ch[ri],b:Math.min(ch[ri].b,cu+ov)}));
const tailR=tail.map(ri=>({...ch[ri],a:Math.max(ch[ri].a,cu-ov)}));
const fwdL=((splitB-1)%2===0),fwdR=((splitB-1)%2!==0);
const pts1=[],rows1=[];
if(body.length){
const bodyEndB=!fwdL&&Math.abs(ch[body[body.length-1]].b-cu)<Math.abs(ch[body[body.length-1]].a-cu);
const fwdB=bodyEndB===((body.length-1)%2===0);
const didPre=emitPre(pts1,rows1,fwdB);
body.forEach((ri,t)=>{rows1.push(pts1.length);pts1.push(...rowPts(ch[ri],(t%2===0)===fwdB));});
if(!didPre&&cur){walkIn(i,k,u,body[0],fwdB?first.a:first.b);flush(pts1[0]);}
if(tr)tr.push(...body.map(ri=>({row:ch[ri]})));
if(fwdL){
tailL.forEach((r,t)=>{rows1.push(pts1.length);pts1.push(...rowPts(r,(t%2===0)===fwdL,{noPullB:true}));});
pts1.rows=rows1;segs.push(pts1);cur=pts1[pts1.length-1];
if(tr)tr.push(...tailL.map(r=>({row:r})));
}else{
pts1.rows=rows1;segs.push(pts1);cur=pts1[pts1.length-1];
const ptsL=[],rowsL=[];
tailL.forEach((r,t)=>{rowsL.push(ptsL.length);ptsL.push(...rowPts(r,(t%2===0)===fwdL,{noPullB:true}));});
ptsL.rows=rowsL;
walkRows(tailL,0,bodyEndB?ch[body[body.length-1]].b:ch[body[body.length-1]].a,0,cu);
flush(ptsL[0]);segs.push(ptsL);cur=ptsL[ptsL.length-1];
if(tr)tr.push(...tailL.map(r=>({row:r})));
}
}else{
tailL.forEach((r,t)=>{rows1.push(pts1.length);pts1.push(...rowPts(r,(t%2===0)===fwdL,{noPullB:true}));});
pts1.rows=rows1;
if(cur){walkIn(i,k,u,tail[0],fwdL?tailL[0].a:tailL[0].b);flush(pts1[0]);}
if(tr)tr.push(...tailL.map(r=>({row:r})));
segs.push(pts1);cur=pts1[pts1.length-1];
}
const ptsR=[],rowsR=[];
tailR.forEach((r,t)=>{rowsR.push(ptsR.length);ptsR.push(...rowPts(r,(t%2===0)===fwdR,{noPullA:true}));});
ptsR.rows=rowsR;
walkRows(tailR,splitB-1,cu,0,fwdR?tailR[0].a:tailR[0].b);
flush(ptsR[0]);
if(tr)tr.push(...tailR.map(r=>({row:r})));
segs.push(ptsR);cur=ptsR[ptsR.length-1];
ue=cu;
}else if(N===1){
const r=ch[0],dblOver=!!(adjRow&&lo<hi&&overL>TREE.overMax&&overR>TREE.overMax);
const endB=adjRow&&lo<hi?overR<=overL:target==null?null:Math.abs(r.b-target)<=Math.abs(r.a-target);
let fwd0=endB==null?Math.abs(r.a-u)<=Math.abs(r.b-u):endB;
if(flip&&!ret&&!spine)fwd0=!fwd0;
const startEnd=fwd0?r.a:r.b;
let handled=false;
if(!dblOver&&cur&&Math.abs(u-startEnd)>TREE.overMax){
const w0=walk.length,b=unsewnBow(i,0,u,startEnd);
if(b&&b.covered){
const pts=rowPts(r,fwd0);pts.rows=[0];
flush(pts[0]);if(tr)tr.push({row:r});
segs.push(pts);cur=pts[pts.length-1];ue=fwd0?r.b:r.a;handled=true;
}else walk.length=w0;
}
if(!handled){
if(dblOver||(cur&&Math.abs(u-startEnd)>TREE.overMax)){
const endU=dblOver?Math.max(lo,Math.min(hi,target)):(fwd0?r.b:r.a);
const sw=sewRow1(r,cur?u:null,endU);
if(cur)flush(sw.pts[0]);
if(tr)tr.push({row:r});
segs.push(sw.pts);cur=sw.pts[sw.pts.length-1];ue=sw.ue;
}else{
let f1=fwd0,usePost=postOv.length>0;
if(usePost&&endB!=null&&postOv.length%2===1){
const alt=!fwd0,altStart=alt?r.a:r.b;
if(!cur||Math.abs(u-altStart)<=TREE.overMax)f1=alt;else usePost=false;
}
if(usePost&&!canPost(f1,r))usePost=false;
const pts=[],rows=[];
const didPre=emitPre(pts,rows,f1,false);
rows.push(pts.length);pts.push(...rowPts(r,f1));
let lastFwd=f1,lastR=r;
if(usePost)postOv.forEach((or,t)=>{lastFwd=(t%2===0)?!f1:f1;rows.push(pts.length);pts.push(...ovPts(or,lastFwd));lastR=or;});
pts.rows=rows;
if(!didPre&&cur){walkIn(i,k,u,0,f1?r.a:r.b);flush(pts[0]);}
if(tr){tr.push({row:r});if(usePost)tr.push(...postOv.map(or=>({row:or})));}
segs.push(pts);cur=pts[pts.length-1];ue=lastFwd?lastR.b:lastR.a;
}
}
}else{
const dblOver=!!(adjRow&&lo<hi&&overL>TREE.overMax&&overR>TREE.overMax);
const endB=adjRow&&lo<hi?overR<=overL:target==null?null:Math.abs(last.b-target)<=Math.abs(last.a-target);
const totN=dblOver?N:N+postOv.length;
let fwd0=endB==null?(r=>Math.abs(r.a-u)<=Math.abs(r.b-u))(first):endB===((totN-1)%2===0);
if(flip&&!ret&&!spine)fwd0=!fwd0;
if(dblOver){
const body=idx.slice(0,N-1),pts=[],rows=[];
const didPre=emitPre(pts,rows,fwd0);
body.forEach((ri,t)=>{rows.push(pts.length);pts.push(...rowPts(ch[ri],(t%2===0)===fwd0));});
pts.rows=rows;
if(!didPre&&cur){walkIn(i,k,u,body[0],fwd0?first.a:first.b);flush(pts[0]);}
if(tr)tr.push(...body.map(ri=>({row:ch[ri]})));
segs.push(pts);cur=pts[pts.length-1];
const prevFwd=((body.length-1)%2===0)===fwd0,prevR=ch[body[body.length-1]];
const sw=sewRow1(last,prevFwd?prevR.b:prevR.a,Math.max(lo,Math.min(hi,target)));
flush(sw.pts[0]);if(tr)tr.push({row:last});
segs.push(sw.pts);cur=sw.pts[sw.pts.length-1];ue=sw.ue;
}else{
const pts=[],rows=[];
const baseLastFwd=((N-1)%2===0)===fwd0;
const usePost=canPost(baseLastFwd,last);
const f0=!usePost&&postOv.length%2===1&&endB!=null?!fwd0:fwd0;
const didPre=emitPre(pts,rows,f0);
idx.forEach((ri,t)=>{rows.push(pts.length);pts.push(...rowPts(ch[ri],(t%2===0)===f0));});
let lastFwd=((N-1)%2===0)===f0,lastR=last;
if(usePost)postOv.forEach((or,t)=>{lastFwd=!lastFwd;rows.push(pts.length);pts.push(...ovPts(or,lastFwd));lastR=or;});
pts.rows=rows;
if(!didPre&&cur){walkIn(i,k,u,idx[0],f0?first.a:first.b);flush(pts[0]);}
if(tr){tr.push(...idx.map(ri=>({row:ch[ri]})));if(usePost)tr.push(...postOv.map(or=>({row:or})));}
segs.push(pts);cur=pts[pts.length-1];
ue=lastFwd?lastR.b:lastR.a;
}
}
sewn[i]=1;
if(spine){const cr=endRow(spine.to,1-spine.side),cuIn=clampU(cr,ue);return visit(spine.to,1-spine.side,cuIn,false,null,null);}
return ue;
};
const sd=sd0,r0=endRow(root,sd),m0=(r0.a+r0.b) / 2,start=toXY(m0,r0.v);
if(uls.length){
const left=uls.slice(),seq=[];let at=start;
while(left.length){let b=null,bd=Infinity;
left.forEach((vs,li)=>{for(const v of vs)for(const rv of[false,true]){const e=rv?v[0]:v[v.length-1],d=Math.hypot(e.x-at.x,e.y-at.y);if(d<bd){bd=d;b={li,v,rv};}}});
left.splice(b.li,1);const pts=b.rv?b.v.slice().reverse():b.v;seq.unshift(pts);at=pts[0];}
for(const pts of seq){if(cur){routeTo(pts[0]);flush(pts[0]);}const ul=pts.slice();ul.under=true;ul.maxLen=pts.maxLen;segs.push(ul);cur=ul[ul.length-1];}
routeTo(start);walk.push(P(m0,r0));
}
else if(kids.get(root).some(e=>e!==sp0))cur=start;
visit(root,sd,m0,false,null,null);
if(tr)WALL.treeLog.push(tr);
return{segs,wlen};
}
}
function treeFill(m,w,h,pxmm,o){
const out=[];
for(const comp of components(m,w,h)){
const cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3,cm=new Uint8Array(cw*ch);
for(const i of comp.idx)cm[((i / w|0)-comp.y0+1)*cw+(i%w)-comp.x0+1]=1;
const ox=(comp.x0-1)*pxmm,oy=(comp.y0-1)*pxmm;
let cg=null;
if(o.seam){const S=o.seam.m;for(const i of comp.idx){const x=i%w,y=(i / w)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h||!S[Y*w+X])continue;(cg||(cg=cm.slice()))[(Y-comp.y0+1)*cw+X-comp.x0+1]=1;}}}
const um=o.underlay?ulErode(cm,cw,ch,pxmm):null;
const T=fillStitches(cg||cm,cw,ch,pxmm,{...o,ox,oy,raw:true,tree:true});
const U=um?fillStitches(um,cw,ch,pxmm,{angle:(o.angle+90)%180,spacing:ulSpacing(o.spacing),stitchLen:ULK.len,pull:0,ox,oy,raw:true}):null;
if(T.chains)out.push(...fillTree(T,U&&U.chains?U:null));
}
return out;
}
const BF_KEPT=new Map();
function bestFill(m,w,h,pxmm,o){
const top=[],under=[],chosen=[],comps=[];
for(const comp of components(m,w,h)){
const cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3,cm=new Uint8Array(cw*ch);
for(const i of comp.idx)cm[((i / w|0)-comp.y0+1)*cw+(i%w)-comp.x0+1]=1;
const ox=(comp.x0-1)*pxmm,oy=(comp.y0-1)*pxmm;
const probe=Math.max(o.spacing,0.8);
const um=o.underlay?ulErode(cm,cw,ch,pxmm):null;
const sections={},usections={};
let cg=null;if(o.seam){const S=o.seam.m;for(const i of comp.idx){const x=i%w,y=(i / w)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h||!S[Y*w+X])continue;(cg||(cg=cm.slice()))[(Y-comp.y0+1)*cw+X-comp.x0+1]=1;}}}
const fk=typeof fpOf==="function"?fpOf(["bf",cm,cw,ch,pxmm,probe,o.minRun,!!um,um?ulSpacing(o.spacing):0]):null;
let sc=fk!=null?BF_KEPT.get(fk):null;const made=!sc;
if(sc){BF_KEPT.delete(fk);BF_KEPT.set(fk,sc);}
else{
for(let a=0;a<180;a+=15){
const r=scanRows(cm,cw,ch,pxmm,a,probe,o.minRun);sections[a]=r.chains?r.chains.length:Infinity;
if(um){const u=scanRows(um,cw,ch,pxmm,a,ulSpacing(o.spacing),o.minRun);usections[a]=u.chains?u.chains.length:0;}
}
const ulFor=a=>{const bu=(a+90)%180,bs=usections[bu];return{bu,bs:bs==null||bs===Infinity?0:bs};};
sc={};
for(let a=0;a<180;a+=15){if(sections[a]===Infinity)continue;const u=um?ulFor(a):{bu:0,bs:0};sc[a]={n:sections[a]+u.bs,ua:u.bu};}
if(fk!=null){BF_KEPT.set(fk,sc);while(BF_KEPT.size>400)BF_KEPT.delete(BF_KEPT.keys().next().value);}
}
if(fk!=null&&BF_KEPT.rec)BF_KEPT.rec.push(fk,sc,made);
if(!Object.keys(sc).length)continue;
comps.push({cm,cg,cw,ch,ox,oy,um,sc,area:comp.idx.length});
}
const off=a=>Math.abs(((a-o.prefer+270)%180)-90) / 1000;
let ga=null,gs=Infinity;
for(let a=0;a<180;a+=15){
let t=0;for(const c of comps)t+=c.sc[a]?c.sc[a].n:1e6;
if(t+off(a)<gs){gs=t+off(a);ga=a;}
}
for(const c of comps){
let own=null;for(const a in c.sc)if(!own||c.sc[a].n+off(+a)<c.sc[own].n+off(+own))own=a;
const a=ga!=null&&c.sc[ga]&&c.sc[ga].n-c.sc[own].n<3?ga:+own,ua=c.sc[a].ua;
if(o.tree){
const T=fillStitches(c.cg||c.cm,c.cw,c.ch,pxmm,{...o,angle:a,ox:c.ox,oy:c.oy,raw:true});
const U=c.um?fillStitches(c.um,c.cw,c.ch,pxmm,{angle:ua,spacing:ulSpacing(o.spacing),stitchLen:ULK.len,pull:0,ox:c.ox,oy:c.oy,raw:true}):null;
if(T.chains){top.push(...fillTree(T,U&&U.chains?U:null));chosen.push(a);continue;}
}
top.push(...fillStitches(c.cg||c.cm,c.cw,c.ch,pxmm,{...o,angle:a,ox:c.ox,oy:c.oy}));
if(c.um)under.push(...fillStitches(c.um,c.cw,c.ch,pxmm,{angle:ua,spacing:ulSpacing(o.spacing),stitchLen:ULK.len,pull:0,ox:c.ox,oy:c.oy}));
chosen.push(a);
}
return{top,under,chosen};
}
function components(m,w,h){
const seen=new Uint8Array(m.length),out=[],stack=[];
for(let s=0;s<m.length;s++){
if(!m[s]||seen[s])continue;
const idx=[];stack.push(s);seen[s]=1;
let x0=w,y0=h,x1=0,y1=0;
while(stack.length){
const i=stack.pop();idx.push(i);
const x=i%w,y=(i / w)|0;
if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
if(x>0&&m[i-1]&&!seen[i-1]){seen[i-1]=1;stack.push(i-1);}
if(x<w-1&&m[i+1]&&!seen[i+1]){seen[i+1]=1;stack.push(i+1);}
if(y>0&&m[i-w]&&!seen[i-w]){seen[i-w]=1;stack.push(i-w);}
if(y<h-1&&m[i+w]&&!seen[i+w]){seen[i+w]=1;stack.push(i+w);}
}
out.push({idx,x0,y0,x1,y1});
}
return out;
}
function longAxis(comp,w,offX=0,offY=0){
let mx=0,my=0;
for(const i of comp.idx){mx+=i%w+offX;my+=((i / w)|0)+offY;}
mx /=comp.idx.length;my /=comp.idx.length;
let sxx=0,syy=0,sxy=0;
for(const i of comp.idx){const dx=i%w+offX-mx,dy=((i / w)|0)+offY-my;sxx+=dx*dx;syy+=dy*dy;sxy+=dx*dy;}
return 0.5*Math.atan2(2*sxy,sxx-syy)*180 / Math.PI;
}
function satinStitches(m,w,h,pxmm,o){
const out=[],offX=o.offX||0,offY=o.offY||0;
const limit=Math.max(1.6*o.width,o.width+2);
const work=components(m,w,h).map(c=>[c,0]);
while(work.length){
const[comp,depth]=work.pop();
const cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3;
const cm=new Uint8Array(cw*ch);
for(const i of comp.idx)cm[((i / w|0)-comp.y0+1)*cw+(i%w)-comp.x0+1]=1;
const ox=(comp.x0+offX-1)*pxmm,oy=(comp.y0+offY-1)*pxmm;
const axis=longAxis(comp,w,offX,offY);
const ang=o.angle==="auto"?axis+90:o.angle;
const res=scanRows(cm,cw,ch,pxmm,ang,o.spacing / 2);
if(!res.chains)continue;
const{chains,c,s}=res;
if(o.angle==="auto"&&depth<6&&comp.idx.length>40){
const lens=chains.flat().map(r=>r.b-r.a).sort((a,b)=>a-b);
if(lens.length&&lens[Math.floor(lens.length*0.9)]>limit){
const t=axis*Math.PI / 180,ca=Math.cos(t),sa=Math.sin(t);
const proj=comp.idx.map(i=>(i%w+offX)*ca+(((i / w)|0)+offY)*sa);
const med=proj.slice().sort((a,b)=>a-b)[proj.length>>1];
for(const side of[0,1]){
const half=new Uint8Array(w*h);
comp.idx.forEach((i,j)=>{if((proj[j]<med)===!side)half[i]=1;});
for(const sub of components(half,w,h))work.push([sub,depth+1]);
}
continue;
}
}
const toXY=(u,v)=>({x:u*c-v*s+ox,y:u*s+v*c+oy});
for(const chain0 of chains){
if(chain0.length<2)continue;
const chain=o.seam?seamEnds(chain0,o,toXY,-s,c):chain0;
const variant=rows=>{
const pts=[];
if(o.underlay&&rows.length>(o.pic?1:3)){
const every=Math.max(1,Math.round(ULK.walk / (o.spacing / 2)));
for(let i=0;i<rows.length;i+=every)pts.push(toXY((rows[i].a+rows[i].b) / 2,rows[i].v));
const l=rows[rows.length-1];pts.push(toXY((l.a+l.b) / 2,l.v));
}
const back=rows.slice().reverse();
back.forEach((r,i)=>{
const p=i%2?toXY(r.b+(o.cut||o.seam?(q=>pullAt(o,q.x,q.y,c,s))(toXY(r.b,r.v)):o.pull),r.v):toXY(r.a-(o.cut||o.seam?(q=>pullAt(o,q.x,q.y,-c,-s))(toXY(r.a,r.v)):o.pull),r.v);
if(pts.length){
const q=pts[pts.length-1],d=dist(p,q);
const n=Math.ceil(d / o.maxSatin);
const off=i%2?0.5:0;
if(n>1)for(let j=1;j<n+(off?1:0);j++){const f=(j-off) / n;pts.push({x:q.x+(p.x-q.x)*f,y:q.y+(p.y-q.y)*f});}
}
pts.push(p);
});
pts.maxLen=o.maxSatin+0.5;pts.noReverse=true;
return pts;
};
out.push([variant(chain),variant(chain.slice().reverse())]);
}
}
return out;
}
function typicalWidth(labels,w,h,label,pxmm,key){
if(key)return cached("tw|"+key+"|"+label+"|"+pxmm,()=>typicalWidth(labels,w,h,label,pxmm));
const d=new Float32Array(w*h),INF=1e9;
for(let i=0;i<d.length;i++)d[i]=labels[i]===label?INF:0;
const at=(x,y)=>(x<0||y<0||x>=w||y>=h)?0:d[y*w+x];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(d[i])d[i]=Math.min(d[i],at(x-1,y)+1,at(x,y-1)+1,at(x-1,y-1)+1.41,at(x+1,y-1)+1.41);}
for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const i=y*w+x;if(d[i])d[i]=Math.min(d[i],at(x+1,y)+1,at(x,y+1)+1,at(x+1,y+1)+1.41,at(x-1,y+1)+1.41);}
const vals=[];for(let i=0;i<d.length;i++)if(d[i])vals.push(d[i]);
if(!vals.length)return 0;
vals.sort((a,b)=>a-b);
return 2*vals[Math.floor(vals.length*0.97)]*pxmm;
}
function solidity(comp,w){
const rows=new Map();
for(const i of comp.idx){const x=i%w,y=(i / w)|0,r=rows.get(y);if(!r)rows.set(y,[x,x]);else{if(x<r[0])r[0]=x;if(x>r[1])r[1]=x;}}
const pts=[];
for(const[y,[a,b]]of rows)pts.push([a,y],[b+1,y],[a,y+1],[b+1,y+1]);
pts.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
const lo=[],hi=[];
for(const p of pts){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
for(let k=pts.length-1;k>=0;k--){const p=pts[k];while(hi.length>=2&&cr(hi[hi.length-2],hi[hi.length-1],p)<=0)hi.pop();hi.push(p);}
const hull=lo.slice(0,-1).concat(hi.slice(0,-1));
let A=0;for(let k=0;k<hull.length;k++){const p=hull[k],q=hull[(k+1)%hull.length];A+=p[0]*q[1]-q[0]*p[1];}
return A?comp.idx.length / Math.abs(A / 2):1;
}
function components8(m,w,h){
const seen=new Uint8Array(m.length),out=[],stack=[];
for(let s=0;s<m.length;s++){
if(!m[s]||seen[s])continue;
const idx=[];stack.push(s);seen[s]=1;
let x0=w,y0=h,x1=0,y1=0;
while(stack.length){
const i=stack.pop();idx.push(i);
const x=i%w,y=(i / w)|0;
if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
const X=x+dx,Y=y+dy;if((!dx&&!dy)||X<0||Y<0||X>=w||Y>=h)continue;
const j=Y*w+X;if(m[j]&&!seen[j]){seen[j]=1;stack.push(j);}
}
}
idx.sort((a,b)=>a-b);
out.push({idx,x0,y0,x1,y1});
}
return out;
}
function shapeKinds(m,w,h,pxmm,o){
const comps=components8(m,w,h);
if(!comps.length)return[];
const r=o.wide / 2 / pxmm;
const mc=closeFillPinholes(m,w,h,pxmm,{minComp:25});
const open=dilate(erodeRound(mc,w,h,r),w,h,r+0.75);
const Dm=distanceMap(mc,w,h);
let Db=null;const nearB=2 / pxmm;
const even=comp=>{
const cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3,cm=new Uint8Array(cw*ch);
for(const i of comp.idx)cm[((i / w|0)-comp.y0+1)*cw+(i%w)-comp.x0+1]=1;
const sk=thin(cm,cw,ch),ws=[];
for(let j=0;j<sk.length;j++)if(sk[j]){const i=(((j / cw)|0)+comp.y0-1)*w+(j%cw)+comp.x0-1;if(!Db||Db[i]>nearB)ws.push(Dm[i]);}
if(ws.length<4)return false;
ws.sort((a,b)=>a-b);
const med=ws[ws.length>>1];
return ws[ws.length-1]<=1.7*med&&ws[Math.floor(ws.length*0.15)]>=0.6*med;
};
const span=comp=>{
const cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3,cm=new Uint8Array(cw*ch);
for(const i of comp.idx)cm[((i / w|0)-comp.y0+1)*cw+(i%w)-comp.x0+1]=1;
const res=scanRows(cm,cw,ch,pxmm,longAxis(comp,w)+90,0.4);
let mx=0;if(res.chains)for(const ch2 of res.chains)for(const rr of ch2)mx=Math.max(mx,rr.b-rr.a);
return mx;
};
const out=comps.map(comp=>{
let dmax=0,sd=0,nw=0,pt=comp.idx[0];
for(const i of comp.idx){const d=Dm[i];if(d>dmax){dmax=d;pt=i;}sd+=d;if(open[i])nw++;}
const n=comp.idx.length,mw=Math.max(pxmm,4*(sd / n)*pxmm),W=2*dmax*pxmm;
return{comp,n,W,mw,len:n*pxmm*pxmm / mw,wideFrac:nw / n,pt,kind:null};
});
if(out.some(s=>s.wideFrac>0)){const ob=new Uint8Array(w*h);for(let i=0;i<ob.length;i++)if(open[i]&&m[i])ob[i]=1;Db=distTo(ob,w,h);}
const blobs=[];
for(const s of out){
s.compact=s.len<3*s.mw;
if(s.wideFrac<=o.wideFrac&&s.W<=o.strokeUpTo){
s.thin=true;
const scriptNet=WALL.splitMixed&&s.len>=6&&s.len>=4.5*s.mw;
s.kind=o.satinLayer||scriptNet||(s.len>=3&&s.len>=1.5*s.mw&&even(s.comp))?"stroke":"fill";
}else if(!s.compact)s.kind=s.W<=o.bandUpTo?"stroke":"fill";
else blobs.push(s);
}
blobs.sort((a,b)=>a.W-b.W||a.comp.idx[0]-b.comp.idx[0]);
for(let a=0;a<blobs.length;){
let b=a+1;while(b<blobs.length&&blobs[b].W<=blobs[b-1].W*1.15)b++;
const toSat=blobs[b-1].W<=o.satinUpTo;
for(let k=a;k<b;k++){const s=blobs[k];s.kind=toSat&&solidity(s.comp,w)>=0.85&&span(s.comp)<=o.spanUpTo?"sat":"fill";}
a=b;
}
if(WALL.splitMixed&&!o.base&&!o.satinLayer){
const splitOut=[];
for(const s of out){
if(s.kind!=="fill"||s.wideFrac<=0||s.wideFrac>=0.92){splitOut.push(s);continue;}
const comp=s.comp,cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3;
const coreM=new Uint8Array(cw*ch),remM=new Uint8Array(cw*ch);
let remN=0;
for(const i of comp.idx){
const lx=(i%w)-comp.x0+1,ly=((i / w)|0)-comp.y0+1,li=ly*cw+lx;
if(open[i])coreM[li]=1;else{remM[li]=1;remN++;}
}
if(remN*pxmm*pxmm<35){splitOut.push(s);continue;}
const peeled=[];
for(const sub of components8(remM,cw,ch)){
const area=sub.idx.length*pxmm*pxmm;
if(area<35)continue;
const bw=(sub.x1-sub.x0+1)*pxmm,bh=(sub.y1-sub.y0+1)*pxmm,ext=Math.max(bw,bh);
if(ext<12)continue;
let sdmax=0;
const contactM=new Uint8Array(cw*ch);let cN=0;
for(const li of sub.idx){
const lx=li%cw,ly=(li / cw)|0,gi=(ly+comp.y0-1)*w+(lx+comp.x0-1);
if(Dm[gi]>sdmax)sdmax=Dm[gi];
let hit=false;
for(let dy=-1;dy<=1&&!hit;dy++)for(let dx=-1;dx<=1&&!hit;dx++){
if(!dx&&!dy)continue;
const nx=lx+dx,ny=ly+dy;
if(nx>=0&&ny>=0&&nx<cw&&ny<ch&&coreM[ny*cw+nx])hit=true;
}
if(hit){contactM[li]=1;cN++;}
}
if(2*sdmax*pxmm>o.strokeUpTo||!cN)continue;
const cComps=components8(contactM,cw,ch);
if(cComps.length!==1)continue;
const cc=cComps[0],contactMM=Math.hypot(cc.x1-cc.x0+1,cc.y1-cc.y0+1)*pxmm;
if(contactMM>4.8||contactMM>0.18*ext)continue;
const gIdx=[];let x0=w,y0=h,x1=0,y1=0,dmax=0,sd=0,pt=0;
for(const li of sub.idx){
const gx=(li%cw)+comp.x0-1,gy=((li / cw)|0)+comp.y0-1,gi=gy*w+gx;
gIdx.push(gi);
if(gx<x0)x0=gx;if(gx>x1)x1=gx;if(gy<y0)y0=gy;if(gy>y1)y1=gy;
const d=Dm[gi];if(d>dmax){dmax=d;pt=gi;}sd+=d;
}
const tuckR=Math.max(1,Math.round(0.45 / pxmm)),tuck=[];
const seenT=new Uint8Array(cw*ch),qT=[];
for(const li of cc.idx){seenT[li]=1;qT.push([li,0]);}
for(let qi=0;qi<qT.length;qi++){
const[li,dp]=qT[qi];if(dp>=tuckR)continue;
const lx=li%cw,ly=(li / cw)|0;
for(const[dx,dy]of[[-1,0],[1,0],[0,-1],[0,1]]){
const nx=lx+dx,ny=ly+dy,ni=ny*cw+nx;
if(nx<0||ny<0||nx>=cw||ny>=ch||seenT[ni]||!coreM[ni])continue;
seenT[ni]=1;qT.push([ni,dp+1]);
tuck.push((ny+comp.y0-1)*w+(nx+comp.x0-1));
}
}
gIdx.sort((a,b)=>a-b);
const n=gIdx.length,mw=Math.max(pxmm,4*(sd / n)*pxmm),W=2*dmax*pxmm;
peeled.push({comp:{idx:gIdx,x0,y0,x1,y1},tuck,n,W,mw,len:n*pxmm*pxmm / mw,wideFrac:0,pt,kind:"stroke",thin:true,compact:false});
}
if(!peeled.length){splitOut.push(s);continue;}
const gone=new Set();for(const p of peeled)for(const gi of p.comp.idx)gone.add(gi);
const keepIdx=comp.idx.filter(gi=>!gone.has(gi));
if(keepIdx.length){
let x0=w,y0=h,x1=0,y1=0,dmax=0,sd=0,nw=0,pt=keepIdx[0];
for(const gi of keepIdx){
const gx=gi%w,gy=(gi / w)|0;
if(gx<x0)x0=gx;if(gx>x1)x1=gx;if(gy<y0)y0=gy;if(gy>y1)y1=gy;
const d=Dm[gi];if(d>dmax){dmax=d;pt=gi;}sd+=d;if(open[gi])nw++;
}
const n=keepIdx.length,mw=Math.max(pxmm,4*(sd / n)*pxmm),W=2*dmax*pxmm;
splitOut.push({comp:{idx:keepIdx,x0,y0,x1,y1},n,W,mw,len:n*pxmm*pxmm / mw,wideFrac:nw / n,pt,kind:"fill",compact:s.compact});
}
splitOut.push(...peeled);
}
return splitOut;
}
return out;
}
const forcedKind=(s,type,angled)=>type==="fill"?"fill":angled?"angled":s.compact&&!s.thin?"sat":"stroke";
function splitPieces(m,w,h,pxmm,o){
const shapes=shapeKinds(m,w,h,pxmm,o);
const at=new Map();for(const f of o.force||[])at.set(f.i,f.type);
const mk={stroke:null,sat:null,fill:null,angled:null};
for(const s of shapes){
if(o.base)s.kind=o.base;
s.auto=s.kind;
let t=null;if(at.size)for(const i of s.comp.idx)if(at.has(i)){t=at.get(i);break;}
if(t)s.kind=forcedKind(s,t,o.base==="angled"&&t==="satin");
s.forced=!!t;
const k=s.kind;if(!mk[k])mk[k]=new Uint8Array(w*h);
for(const i of s.comp.idx)mk[k][i]=1;
if(k==="stroke"&&s.tuck)for(const i of s.tuck)mk[k][i]=1;
}
return{...mk,shapes};
}
function lineSplit(m,w,h,pxmm,upTo){
const r=Math.max(1,Math.round(upTo / 2 / pxmm));
const er=erodeRound(m,w,h,r);for(let i=0;i<er.length;i++)if(er[i]){const x=i%w,y=(i / w)|0;if(Math.min(x+1,y+1,w-x,h-y)<=r)er[i]=0;}
const core=dilate(er,w,h,r+0.75),rest=new Uint8Array(w*h);
let any=false;for(let i=0;i<rest.length;i++){if(core[i]&&!m[i])core[i]=0;if(m[i]&&!core[i]){rest[i]=1;any=true;}}
if(!any)return[];
const measure=c=>{
const cw=c.x1-c.x0+5,ch=c.y1-c.y0+5,cm=new Uint8Array(cw*ch),px=[];
for(const i of c.idx)cm[((i / w|0)-c.y0+2)*cw+(i%w)-c.x0+2]=1;
const sk=thin(cm,cw,ch);for(let j=0;j<sk.length;j++)if(sk[j])px.push(j);
if(!px.length)return null;
const D=distanceMap(cm,cw,ch),ws=px.map(j=>{const d=D[j];let even=0;for(const n of[j-1,j+1,j-cw,j+cw])if(cm[n]&&!sk[n]&&Math.abs(D[n]-d)<0.05)even=1;return 2*d-1+even;}).sort((a,b)=>a-b);
return{W:Math.max(1,ws[ws.length>>1])*pxmm,len:skelLength(px,cw)*pxmm};
};
const touching=(c,id)=>{const got=new Set();for(const i of c.idx){const x=i%w,y=(i / w)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&id[Y*w+X]>=0)got.add(id[Y*w+X]);}}return got;};
const coreId=new Int32Array(w*h).fill(-1),cores=components8(core,w,h);
cores.forEach((c,k)=>{for(const i of c.idx)coreId[i]=k;});
const rc=components8(rest,w,h),lineId=new Int32Array(w*h).fill(-1),isLine=rc.map(()=>false),touch=rc.map(()=>false),Wof=rc.map(()=>0),hair=[];
rc.forEach((c,k)=>{
const q=measure(c);if(!q)return;
if(q.W>upTo||q.len<Math.max(LINE.minLen,4*q.W))return;
if(q.len<LINE.stubLen&&touching(c,coreId).size)return;
{const cw=c.x1-c.x0+1,ch=c.y1-c.y0+1,tm=new Uint8Array(cw*ch);let any=false;
for(const i of c.idx){const x=i%w,y=(i / w)|0;let t=false;for(let dy=-1;dy<=1&&!t;dy++)for(let dx=-1;dx<=1&&!t;dx++){const X=x+dx,Y=y+dy;t=X>=0&&Y>=0&&X<w&&Y<h&&coreId[Y*w+X]>=0;}if(t){tm[(y-c.y0)*cw+x-c.x0]=1;any=true;}}
if(any){let far=0;for(const t of components8(tm,cw,ch))far=Math.max(far,Math.hypot(t.x1-t.x0+1,t.y1-t.y0+1)*pxmm);
if(far>Math.max(2.5*q.W,0.5*q.len))return;touch[k]=true;}}
if(q.W<2.6*pxmm){hair.push([k,c,q.W]);return;}
isLine[k]=true;Wof[k]=q.W;for(const i of c.idx)lineId[i]=k;
});
{let lineN=0,all=0;rc.forEach((c,k)=>{if(isLine[k])lineN+=c.idx.length;});for(const c of hair)lineN+=c[1].idx.length;for(let i=0;i<m.length;i++)if(m[i])all++;
if(lineN<0.1*all){rc.forEach((c,k)=>{if(isLine[k]&&touch[k]){isLine[k]=false;for(const i of c.idx)lineId[i]=-1;}});for(let j=hair.length-1;j>=0;j--)if(touch[hair[j][0]])hair.splice(j,1);}}
if(hair.length){
let lineN=0,all=0;rc.forEach((c,k)=>{if(isLine[k])lineN+=c.idx.length;});for(const c of hair)lineN+=c[1].idx.length;for(let i=0;i<m.length;i++)if(m[i])all++;
if(lineN>=0.3*all)for(const[k,c,W]of hair){isLine[k]=true;Wof[k]=W;for(const i of c.idx)lineId[i]=k;}
}
if(!isLine.some(Boolean))return[];
{
const smallCore=cores.map((c,k)=>{
const t=touching(c,lineId);if(!t.size)return false;
const area=c.idx.length*pxmm*pxmm,q=measure(c);
return!!((q&&q.W<=1.3*upTo)||(t.size>=2&&area<=3*upTo*upTo));
});
const par=cores.map((_,k)=>k);
const find=x=>{while(par[x]!==x)x=par[x]=par[par[x]];return x;};
const unite=(a,b)=>{a=find(a);b=find(b);if(a!==b)par[a]=b;};
rc.forEach((c,k)=>{
if(isLine[k])return;
const fc=[...touching(c,coreId)].filter(ci=>!smallCore[ci]);
for(let j=1;j<fc.length;j++)unite(fc[0],fc[j]);
});
rc.forEach((c,k)=>{
if(!isLine[k])return;
const fc=[...touching(c,coreId)].filter(ci=>!smallCore[ci]);
if(fc.length<2)return;
const roots=new Set(fc.map(find));
if(roots.size>=2){
isLine[k]=false;
for(const i of c.idx)lineId[i]=-1;
for(let j=1;j<fc.length;j++)unite(fc[0],fc[j]);
}
});
if(!isLine.some(Boolean))return[];
}
const U=new Uint8Array(w*h),took=cores.map(()=>false);
rc.forEach((c,k)=>{if(isLine[k])for(const i of c.idx)U[i]=1;});
cores.forEach((c,k)=>{
const t=touching(c,lineId);if(!t.size)return;
const area=c.idx.length*pxmm*pxmm,q=measure(c);
if(!((q&&q.W<=1.3*upTo)||(t.size>=2&&area<=3*upTo*upTo)))return;
took[k]=true;for(const i of c.idx)U[i]=1;
});
if(took.some(Boolean)){
const tk=new Int32Array(w*h).fill(-1);cores.forEach((c,k)=>{if(took[k])for(const i of c.idx)tk[i]=k;});
rc.forEach((c,k)=>{if(!isLine[k]&&touching(c,tk).size)for(const i of c.idx)U[i]=1;});
}
return components8(U,w,h).map(c=>{
let W=0;for(const i of c.idx)if(lineId[i]>=0)W=Math.max(W,Wof[lineId[i]]);
const q=measure(c);
return{idx:c.idx,W,len:q?q.len:0,x0:c.x0,y0:c.y0,x1:c.x1,y1:c.y1};
});
}
function lineSpecks(raw,m,w,h,pxmm){
const gone=new Uint8Array(w*h);let any=false;
for(let i=0;i<gone.length;i++)if(raw[i]&&!m[i]){gone[i]=1;any=true;}
if(!any)return m;
const minPx=Math.max(4,Math.round(LINE.minPx2 / (pxmm*pxmm)));
for(const c of components(gone,w,h)){
if(c.idx.length<minPx)continue;
const len=Math.hypot(c.x1-c.x0+1,c.y1-c.y0+1)*pxmm,W=c.idx.length*pxmm*pxmm / len;
if(len>=LINE.minLen&&W<=LINE.upTo&&len>=3*W)for(const i of c.idx)m[i]=1;
}
return m;
}
function distanceMap(m,w,h){
const d=new Float32Array(w*h),INF=1e9;
for(let i=0;i<d.length;i++)d[i]=m[i]?INF:0;
const at=(x,y)=>(x<0||y<0||x>=w||y>=h)?0:d[y*w+x];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(d[i])d[i]=Math.min(d[i],at(x-1,y)+1,at(x,y-1)+1,at(x-1,y-1)+1.414,at(x+1,y-1)+1.414);}
for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const i=y*w+x;if(d[i])d[i]=Math.min(d[i],at(x+1,y)+1,at(x,y+1)+1,at(x+1,y+1)+1.414,at(x-1,y+1)+1.414);}
return d;
}
function thin(m,w,h){
const s=new Uint8Array(m.length);
let pts=[];
for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(m[i]){s[i]=1;pts.push(i);}}
const nb=i=>[s[i-w],s[i-w+1],s[i+1],s[i+w+1],s[i+w],s[i+w-1],s[i-1],s[i-w-1]];
let changed=true;
while(changed){
changed=false;
for(const step of[0,1]){
const del=[];
for(const i of pts){
if(!s[i])continue;
const[p2,p3,p4,p5,p6,p7,p8,p9]=nb(i);
const B=p2+p3+p4+p5+p6+p7+p8+p9;if(B<2||B>6)continue;
const seq=[p2,p3,p4,p5,p6,p7,p8,p9,p2];let A=0;
for(let k=0;k<8;k++)if(!seq[k]&&seq[k+1])A++;
if(A!==1)continue;
if(step===0?(p2&&p4&&p6)||(p4&&p6&&p8):(p2&&p4&&p8)||(p2&&p6&&p8))continue;
del.push(i);
}
for(const i of del)s[i]=0;
if(del.length)changed=true;
}
pts=pts.filter(i=>s[i]);
}
const offs=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
const simple=i=>{
const on=offs.map(([dx,dy])=>s[i+dy*w+dx]);
const idx=offs.map((o,k)=>k).filter(k=>on[k]);
if(idx.length<2)return false;
const seen=new Set([idx[0]]),st=[idx[0]];
while(st.length){const a=st.pop();for(const b of idx)if(!seen.has(b)&&Math.abs(offs[a][0]-offs[b][0])<=1&&Math.abs(offs[a][1]-offs[b][1])<=1){seen.add(b);st.push(b);}}
return seen.size===idx.length;
};
let again=true;
while(again){
again=false;
for(const i of pts){
if(!s[i])continue;
const N=s[i-w],E=s[i+1],S=s[i+w],W=s[i-1];
if(((N&&E)||(E&&S)||(S&&W)||(W&&N))&&simple(i)){s[i]=0;again=true;}
}
pts=pts.filter(i=>s[i]);
}
return s;
}
function edgeLine(g,k,D,w,pxmm){
let nx=-g.d.y,ny=g.d.x;if(nx*k.d.x+ny*k.d.y>0){nx=-nx;ny=-ny;}
const ins=(x,y)=>D[Math.floor(y / pxmm)*w+Math.floor(x / pxmm)]>0,E=[],a=-0.8*g.dj,st=Math.max(pxmm*0.5,(g.L-a) / 60);
for(let s=a;s<=g.L;s+=st){
const x=g.p.x+g.d.x*s,y=g.p.y+g.d.y*s;let t=0;while(t<3*g.hw+0.3&&ins(x+nx*t,y+ny*t))t+=pxmm*0.25;
if(t>0&&t<3*g.hw+0.3)E.push([s,t]);
}
if(E.length<6)return null;
let f=0,sm=0,tm=0;const n0=E.length,ok=0.06*g.hw+0.4*pxmm;
for(;;){
sm=tm=0;for(const e of E){sm+=e[0] / E.length;tm+=e[1] / E.length;}
let v=0,c=0;for(const e of E){v+=(e[0]-sm)**2;c+=(e[0]-sm)*(e[1]-tm);}
f=c / v;const r=e=>Math.abs(e[1]-tm-f*(e[0]-sm));if(E.every(e=>r(e)<2*ok))break;
if(r(E[0])>r(E[E.length-1]))E.shift();else E.pop();
if(E.length<0.5*n0||E.length<6)return null;
}
if(Math.abs(f)>0.6)return null;
const l=Math.hypot(1,f),d={x:(g.d.x+nx*f) / l,y:(g.d.y+ny*f) / l},t0=tm-f*sm-g.hw*l;
return{...g,d,p:{x:g.p.x+nx*t0,y:g.p.y+ny*t0}};
}
function pointOf(g,k,D,w,pxmm){
g=edgeLine(g,k,D,w,pxmm);k=g&&edgeLine(k,g,D,w,pxmm);if(!k)return null;
const cr=g.d.x*k.d.y-g.d.y*k.d.x,dot=g.d.x*k.d.x+g.d.y*k.d.y;if(Math.abs(cr)<0.2||dot<-0.36)return null;
const t=((k.p.x-g.p.x)*k.d.y-(k.p.y-g.p.y)*k.d.x) / cr,V={x:g.p.x+g.d.x*t,y:g.p.y+g.d.y*t};
const s=q=>q.d.x*(q.p.x-V.x)+q.d.y*(q.p.y-V.y),sg=s(g),sk=s(k);
if(dist(V,g.at0)>4*g.dj||dist(V,k.at0)>4*k.dj||sg<0.2||sk<0.2||Math.max(g.hw,k.hw)>1.6*Math.min(g.hw,k.hw))return null;
const mx=g.d.x-k.d.x,my=g.d.y-k.d.y,ml=Math.hypot(mx,my),ext=Math.max(g.hw,k.hw) / Math.max(0.2,Math.tan(Math.acos(Math.max(-1,Math.min(1,dot))) / 2))+0.4;
return[{V,d:g.d,m:{x:mx / ml,y:my / ml},s0:sg,ext},{V,d:k.d,m:{x:-mx / ml,y:-my / ml},s0:sk,ext}];
}
function skeletonBranches(sk,w,h,D,pxmm,points){
const N8=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
const neigh=i=>N8.map(o=>i+o).filter(j=>sk[j]);
const deg=new Uint8Array(sk.length),all=[];
for(let i=0;i<sk.length;i++)if(sk[i]){deg[i]=neigh(i).length;all.push(i);}
const clus=new Int32Array(sk.length).fill(-1);let nc=0;
for(const i of all)if(deg[i]!==2&&clus[i]<0){
const st=[i];clus[i]=nc;
while(st.length){const a=st.pop();for(const b of neigh(a))if(deg[b]!==2&&clus[b]<0){clus[b]=nc;st.push(b);}}
nc++;
}
const isEnd=new Uint8Array(nc);
for(const i of all)if(deg[i]<=1)isEnd[clus[i]]=1;
const visited=new Uint8Array(sk.length),br=[];
for(const p of all){
if(deg[p]===2)continue;
for(const n0 of neigh(p)){
if(deg[n0]!==2||visited[n0])continue;
const path=[p,n0];visited[n0]=1;let prev=p,cur=n0;
while(deg[cur]===2){
const nx=neigh(cur).find(j=>j!==prev&&(deg[j]!==2||!visited[j])&&j!==path[path.length-3]);
if(nx===undefined)break;
path.push(nx);if(deg[nx]===2)visited[nx]=1;prev=cur;cur=nx;
}
br.push({px:path,a:clus[p],b:deg[cur]!==2?clus[cur]:-1});
}
if(deg[p]===0)br.push({px:[p],a:clus[p],b:clus[p]});
}
for(const s of all)if(deg[s]===2&&!visited[s]){
const path=[s];visited[s]=1;let prev=-1,cur=s;
for(;;){const nx=neigh(cur).find(j=>j!==prev&&!visited[j]);if(nx===undefined)break;path.push(nx);visited[nx]=1;prev=cur;cur=nx;}
path.push(s);br.push({px:path,a:-1,b:-1,closed:true});
}
const len=b=>b.px.length;
const cornerClus=new Set();
let live=br.filter(b=>{
const ea=b.a>=0&&isEnd[b.a],eb=b.b>=0&&isEnd[b.b];
if(ea===eb)return true;
const jpx=ea?b.px[b.px.length-1]:b.px[0];
let keep=len(b)>Math.max(0.6 / pxmm,1.6*D[jpx]+0.3 / pxmm);
if(!keep&&len(b)>=Math.max(4,0.9*D[jpx])){
const n=len(b),at=f=>D[b.px[ea?n-1-Math.round(f*(n-1)):Math.round(f*(n-1))]];
keep=Math.min(at(0.25),at(0.5),at(0.75),at(1))>=0.75*D[jpx];
}
if(!keep)cornerClus.add(ea?b.b:b.a);
return keep;
});
const endDir=(b,atA)=>{
const px=b.px,n=px.length,k=Math.min(n-1,Math.max(2,Math.round(1.2 / pxmm)));
const e=atA?px[0]:px[n-1],q=atA?px[k]:px[n-1-k];
const dx=(e%w)-(q%w),dy=((e / w)|0)-((q / w)|0),L=Math.hypot(dx,dy)||1;
return[dx / L,dy / L];
};
const atPoint=new Set();
if(points){
const ends=new Map();live.forEach(b=>{if(b.closed||b.a===b.b)return;for(const atA of[true,false]){const c=atA?b.a:b.b;if(c>=0&&!isEnd[c]){if(!ends.has(c))ends.set(c,[]);ends.get(c).push({b,atA});}}});
for(const[c,es]of ends){
if(es.length<2||es.length>4)continue;
const free=e=>{const o=e.atA?e.b.b:e.b.a;return o>=0&&(isEnd[o]||ends.has(o)&&ends.get(o).length===1);};
const spur=e=>{const px=e.atA?e.b.px:e.b.px.slice().reverse(),n=px.length,d=D[px[0]];return free(e)&&(n<1.8*d||n<6*d&&D[px[Math.round(0.75*(n-1))]]<0.75*d);};
const S=es.filter(spur),arms=es.filter(e=>!S.includes(e));if(arms.length!==2)continue;
const[A,B]=arms;if(A.b===B.b)continue;
const geo=e=>{const px=e.atA?e.b.px:e.b.px.slice().reverse(),dj=D[px[0]],i0=Math.round(1.6*dj),far=e.atA?e.b.b:e.b.a,i1=Math.min(px.length-1-(far>=0&&isEnd[far]?0:Math.round(1.6*dj)),Math.round(4*dj));if(i1-i0<Math.max(4,0.7*dj))return null;
const at=i=>({x:(px[i]%w+0.5)*pxmm,y:(((px[i] / w)|0)+0.5)*pxmm}),p=at(i0),q=at(i1),l=Math.hypot(q.x-p.x,q.y-p.y)||1;return{p,L:l,d:{x:(q.x-p.x) / l,y:(q.y-p.y) / l},at0:at(0),dj:dj*pxmm,hw:D[px[(i0+i1)>>1]]*pxmm};};
const g=geo(A),k=geo(B);if(!g||!k)continue;
const M=pointOf(g,k,D,w,pxmm);if(!M)continue;
if(S.sort((a,b)=>b.b.px.length-a.b.px.length).slice(0,1).some(e=>{const v=endDir(e.b,e.atA);return v[0]*(g.d.x+k.d.x)+v[1]*(g.d.y+k.d.y)<0;}))continue;
A.b[A.atA?"mA":"mB"]=M[0];B.b[B.atA?"mA":"mB"]=M[1];atPoint.add(c);S.forEach(e=>e.b.gone=true);
}
live=live.filter(b=>!b.gone);
}
for(let guard=0;guard<2000;guard++){
const ends=new Map();
live.forEach((b,k)=>{
if(b.closed||b.a===b.b)return;
for(const atA of[true,false]){const c=atA?b.a:b.b;if(c>=0&&!isEnd[c]&&!atPoint.has(c)){if(!ends.has(c))ends.set(c,[]);ends.get(c).push({k,atA});}}
});
let pick=null;
for(const[c,es]of ends){
if(es.length===2&&es[0].k!==es[1].k){
const u=endDir(live[es[0].k],es[0].atA),v=endDir(live[es[1].k],es[1].atA);
if(u[0]*v[0]+u[1]*v[1]<-0.45){pick=[es[0],es[1]];break;}
continue;
}
let best=-0.6;
for(let i=0;i<es.length;i++)for(let j=i+1;j<es.length;j++){
if(es[i].k===es[j].k)continue;
const u=endDir(live[es[i].k],es[i].atA),v=endDir(live[es[j].k],es[j].atA),dot=u[0]*v[0]+u[1]*v[1];
if(-dot>-best&&dot<best){best=dot;pick=[es[i],es[j]];}
}
if(pick)break;
}
if(!pick)break;
const[E1,E2]=pick,A=live[E1.k],B=live[E2.k];
const ap=E1.atA?A.px.slice().reverse():A.px,aOther=E1.atA?A.b:A.a;
const bp=E2.atA?B.px:B.px.slice().reverse(),bOther=E2.atA?B.b:B.a;
const merged={px:ap.concat(bp),a:aOther,b:bOther,mA:E1.atA?A.mB:A.mA,mB:E2.atA?B.mB:B.mA};
live=live.filter((x,k)=>k!==E1.k&&k!==E2.k);live.push(merged);
}
const left=new Map();
live.forEach(b=>{
if(b.closed)return;
for(const atA of[true,false]){const c=atA?b.a:b.b;if(c>=0&&!isEnd[c]){if(!left.has(c))left.set(c,[]);left.get(c).push({b,atA});}}
});
const kJ=Math.max(2,Math.round(1.0 / pxmm));
const joinVia=(br,c)=>{
const ix=[];br.px.forEach((q,i)=>{if(clus[q]===c)ix.push(i);});
if(!ix.length)return null;
const i=ix[ix.length>>1],a=br.px[Math.max(0,i-kJ)],z=br.px[Math.min(br.px.length-1,i+kJ)];
const dx=(z%w)-(a%w),dy=((z / w)|0)-((a / w)|0),L=Math.hypot(dx,dy);if(L<1)return null;
const q=br.px[i];
const v=[];for(let j=Math.max(0,i-6*kJ);j<=Math.min(br.px.length-1,i+6*kJ);j++)if(clus[br.px[j]]<0&&Math.abs(j-i)>kJ)v.push(D[br.px[j]]);
v.sort((p1,p2)=>p1-p2);
const hwT=v.length?Math.min(D[q],v[v.length>>1]):D[q];
return{tx:dx / L,ty:dy / L,base:{x:(q%w+0.5)*pxmm,y:(((q / w)|0)+0.5)*pxmm},hw:D[q]*pxmm,hwT:hwT*pxmm};
};
const endJoin=(br,atA)=>{
const n=br.px.length,k=Math.min(n-1,kJ),e=atA?br.px[0]:br.px[n-1],q=atA?br.px[k]:br.px[n-1-k];
const dx=(e%w)-(q%w),dy=((e / w)|0)-((q / w)|0),L=Math.hypot(dx,dy);if(L<1)return null;
const v=[];for(let j=kJ;j<Math.min(n,7*kJ);j++)v.push(D[br.px[atA?j:n-1-j]]);
v.sort((p1,p2)=>p1-p2);
const hwT=v.length?Math.min(D[e],v[v.length>>1]):D[e];
return{tx:dx / L,ty:dy / L,base:{x:(e%w+0.5)*pxmm,y:(((e / w)|0)+0.5)*pxmm},hw:D[e]*pxmm,hwT:hwT*pxmm};
};
for(const[c,es]of left){
if(es.length===1){
const e=es[0],thru=live.find(br=>br!==e.b&&!br.closed&&br.a!==c&&br.b!==c&&br.px.some(q=>clus[q]===c));
const J=thru&&joinVia(thru,c);
if(J){e.b[e.atA?"kA":"kB"]="butt";e.b[e.atA?"jA":"jB"]=J;}
continue;
}
es.sort((x,y)=>y.b.px.length-x.b.px.length);
const J=endJoin(es[0].b,es[0].atA);
es.forEach((e,i)=>{e.b[e.atA?"kA":"kB"]=i===0?"tip":"butt";if(i&&J)e.b[e.atA?"jA":"jB"]=J;});
}
return{branches:live,isEnd,cornerClus,clus};
}
const SATIN_LAP=0.4;
function railStep(rails,ix,mm){
let i=ix,d=0;const s=mm<0?-1:1;
while(d<Math.abs(mm)&&i+s>=0&&i+s<rails.length){d+=dist(rails[i].p,rails[i+s].p);i+=s;}
return i;
}
function columnUnit(rails,v1,v2,o){
const avgW=rails.reduce((sum,r)=>sum+r.tl+r.tr,0) / rails.length;
const mk=(s,under)=>{s.under=under;return s;};
const run=list=>{const outp=[list[0]];for(const q of list)if(dist(q,outp[outp.length-1])>=2)outp.push(q);const l=list[list.length-1];if(dist(l,outp[outp.length-1])>0.2)outp.push(l);outp.maxLen=2.5;outp.under=true;return outp;};
const satinPass=v1.col&&v1.col.satinPass;
const splitAt=(ix,ulA,ulB,ulThruA,ulThruB,endPt)=>{
const cA=rails.slice(0,ix+1).reverse().map(r=>r.p),cB=rails.slice(ix).map(r=>r.p);
const lo=railStep(rails,ix,-SATIN_LAP / 2),hi=railStep(rails,ix,SATIN_LAP / 2);
const passTo=rs=>{const s=satinPass(rs);return endPt&&s.length>=2&&dist(s[s.length-2],endPt)+0.3<dist(s[s.length-1],endPt)?satinPass(rs,1):s;};
const sBi=passTo(rails.slice(lo).reverse()),sAi=passTo(rails.slice(0,hi+1));
const pre=(ul,sat)=>ul?[ul(sat)]:[];
return[
{segs:[...pre(ulA,sBi),sBi,run(cA),sAi]},
{segs:[...pre(ulB,sAi),sAi,run(cB),sBi]},
{segs:[run(cA),...pre(ulThruA,v1),v1]},
{segs:[run(cB),...pre(ulThruB,v2),v2]},
];
};
if(!o.underlay||rails.length<2)return{unit:true,variants:[{segs:[v1]},{segs:[v2]}],rails,split:satinPass&&rails.length>8?(ix,endPt)=>splitAt(ix,null,null,null,null,endPt):null};
if(o.pic)return columnUnitPic(rails,v1,v2,o,run,splitAt,satinPass);
const step=avgW<2.5?ULK.ws:ULK.wl;
const decimate=list=>{const outp=[list[0]];for(const p of list)if(dist(p,outp[outp.length-1])>=step)outp.push(p);const l=list[list.length-1];if(dist(l,outp[outp.length-1])>0.3)outp.push(l);return outp;};
const inset=r=>Math.min(0.45,Math.max(0.25,0.3*Math.min(r.tl,r.tr)));
const C=decimate(rails.map(r=>r.p));
const Lf=decimate(rails.map(r=>({x:r.p.x+r.nx*Math.max(0,r.tl-inset(r)),y:r.p.y+r.ny*Math.max(0,r.tl-inset(r))})));
const Rf=decimate(rails.map(r=>({x:r.p.x-r.nx*Math.max(0,r.tr-inset(r)),y:r.p.y-r.ny*Math.max(0,r.tr-inset(r))})));
let Z=null;
if(avgW>=ULK.z){
const zz=[];let along=Infinity,side=1;
for(let i=0;i<rails.length;i++){
if(i)along+=dist(rails[i].p,rails[i-1].p);
if(along<ULK.zz&&i<rails.length-1)continue;
along=0;
const r=rails[i],t=Math.max(0,(side>0?r.tl:r.tr)-Math.max(0.6,0.15*(r.tl+r.tr)));
zz.push({x:r.p.x+side*r.nx*t,y:r.p.y+side*r.ny*t});side=-side;
}
if(zz.length>=3)Z=zz;
}
const rv=a=>a.slice().reverse();
const back=avgW<ULK.e?[C]:Z?[Lf,rv(Rf),Z]:[Lf,rv(Rf),C];
const thru=avgW<ULK.e?[C,rv(C)]:Z?[Lf,rv(Rf),Z,rv(C)]:[Lf,rv(Rf)];
const join=(passes,sat)=>{const u=[];for(const p of passes)for(const q of p)if(!u.length||dist(q,u[u.length-1])>0.05)u.push(q);u.push(sat[0]);u.maxLen=3;return mk(u,true);};
const flip=passes=>passes.map(rv);
return{unit:true,rails,split:satinPass&&rails.length>8?(ix,endPt)=>splitAt(ix,sat=>join(back,sat),sat=>join(flip(back),sat),sat=>join(thru,sat),sat=>join(flip(thru),sat),endPt):null,variants:[
{segs:[join(back,v2),v2]},
{segs:[join(flip(back),v1),v1]},
{segs:[join(thru,v1),v1]},
{segs:[join(flip(thru),v2),v2]},
]};
}
const ulProfile=cap=>cap?{e:ULK.capE,z:ULK.capZ,zz:ULK.capZZ}:{e:ULK.e,z:ULK.z,zz:Infinity};
function columnUnitPic(rails0,v1,v2,o,run,splitAt,satinPass){
const P=ulProfile(o.cap);
const cl=[0];for(let i=1;i<rails0.length;i++)cl.push(cl[i-1]+dist(rails0[i].p,rails0[i-1].p));
const tot=cl[cl.length-1],tip=tot>1.6?0.5:tot*0.2;
let lo=0,hi=rails0.length-1;
while(lo<hi-1&&cl[lo]<tip)lo++;
while(hi>lo+1&&tot-cl[hi]<tip)hi--;
const rails=rails0.slice(lo,hi+1);
const wd=r=>r.tl+r.tr;
const longest=th=>{let best=0,run0=0;for(let i=0;i<rails.length;i++){if(wd(rails[i])>=th){if(i)run0+=dist(rails[i].p,rails[i-1].p);best=Math.max(best,run0);}else run0=0;}return best;};
const hasE=longest(P.e)>=1,hasZ=hasE&&longest(P.z)>=1,hasZZ=hasZ&&longest(P.zz)>=1;
const ramp=(x,th)=>Math.max(0,Math.min(1,(x-th+0.3) / 0.6));
const avgW=rails.reduce((sum,r)=>sum+wd(r),0) / rails.length;
const step=avgW<2.5?ULK.ws:ULK.wl;
const decimate=list=>{const outp=[list[0]];for(const p of list)if(dist(p,outp[outp.length-1])>=step)outp.push(p);const l=list[list.length-1];if(dist(l,outp[outp.length-1])>0.3)outp.push(l);return outp;};
const inset=r=>Math.min(0.45,Math.max(0.25,0.3*Math.min(r.tl,r.tr)));
const C=decimate(rails.map(r=>r.p));
const edge=sg=>decimate(rails.map(r=>{const t=sg>0?r.tl:r.tr,k=Math.max(0,t-inset(r))*ramp(wd(r),P.e);return{x:r.p.x+sg*r.nx*k,y:r.p.y+sg*r.ny*k};}));
const Lf=hasE?edge(1):null,Rf=hasE?edge(-1):null;
const zig=(side,phase,pitch)=>{
const zz=[];let along=pitch*phase;
for(let i=0;i<rails.length;i++){
if(i)along+=dist(rails[i].p,rails[i-1].p);
if(along<pitch&&i<rails.length-1&&i>0)continue;
along=0;
const r=rails[i],t=Math.max(0,(side>0?r.tl:r.tr)-Math.max(0.5,0.15*wd(r)))*ramp(wd(r),P.z);
zz.push({x:r.p.x+side*r.nx*t,y:r.p.y+side*r.ny*t});side=-side;
}
return zz.length>=3?zz:null;
};
const Z=hasZ?zig(1,0,hasZZ?ULK.zzPic:ULK.zz):null,Z2=hasZZ?zig(-1,0.5,ULK.zzPic):null;
const rv=a=>a.slice().reverse();
const back=!Lf?[C]:!Z?[Lf,rv(Rf),C]:!Z2?[Lf,rv(Rf),Z]:[Lf,rv(Rf),Z,rv(Z2),C];
const thru=!Lf?[C,rv(C)]:!Z?[Lf,rv(Rf)]:!Z2?[Lf,rv(Rf),Z,rv(C)]:[Lf,rv(Rf),Z,rv(Z2)];
const join=(passes,sat)=>{const u=[];for(const p of passes)for(const q of p)if(!u.length||dist(q,u[u.length-1])>0.05)u.push(q);u.push(sat[0]);u.maxLen=5;u.under=true;return u;};
const flip=passes=>passes.map(rv);
return{unit:true,rails:rails0,split:satinPass&&rails0.length>8?(ix,endPt)=>splitAt(ix,sat=>join(back,sat),sat=>join(flip(back),sat),sat=>join(thru,sat),sat=>join(flip(thru),sat),endPt):null,variants:[
{segs:[join(back,v2),v2]},
{segs:[join(flip(back),v1),v1]},
{segs:[join(thru,v1),v1]},
{segs:[join(flip(thru),v2),v2]},
]};
}
function picPull(W,cap,pull){
const k=pull==null?1:Math.max(0,pull) / (cap?0.40:0.25);
return Math.min(0.6,Math.max(0.15,Math.min(0.40,(cap?0.15:0.12)*W))*k);
}
const EDIT_MIN=0.6;
function railLens(rails){const cl=[0];for(let i=1;i<rails.length;i++)cl.push(cl[i-1]+dist(rails[i].p,rails[i-1].p));return cl;}
function railAt(rails,cl,s){
let i=1;while(i<rails.length-1&&cl[i]<s)i++;
const a=rails[i-1].p,b=rails[i].p,d=cl[i]-cl[i-1],t=d>0?Math.max(0,Math.min(1,(s-cl[i-1]) / d)):0;
return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
}
const railW=(r,tl,tr,nx=r.nx,ny=r.ny,p=r.p)=>({...r,p,nx,ny,tl,tr,L:{x:p.x+nx*tl,y:p.y+ny*tl},R:{x:p.x-nx*tr,y:p.y-ny*tr}});
function extendRails(rails,atStart,mm,ss){
const rs=atStart?rails.slice().reverse():rails.slice(),n=rs.length,cl=railLens(rs),tot=cl[n-1];
const e=rs[n-1],back=railAt(rs,cl,Math.max(0,tot-Math.min(1.2,tot / 2)));
const L=dist(back,e.p)||1,ux=(e.p.x-back.x) / L,uy=(e.p.y-back.y) / L;
const near=rs.filter((r,i)=>tot-cl[i]<=2),wl=near.map(r=>r.tl).sort((a,b)=>a-b),wr=near.map(r=>r.tr).sort((a,b)=>a-b);
const tl=Math.max(e.tl,wl[wl.length>>1]),tr=Math.max(e.tr,wr[wr.length>>1]);
const sg=-uy*e.nx+ux*e.ny>=0?1:-1,nx=-uy*sg,ny=ux*sg;
for(let i=0;i<n;i++)if(tot-cl[i]<=1)rs[i]=railW(rs[i],Math.max(rs[i].tl,tl),Math.max(rs[i].tr,tr));
const step=Math.max(0.1,ss),tg=e.t!=null&&n>1&&rs[n-2].t!=null?(e.t>=rs[n-2].t?1:-1):0,tl0=rails.tlen||tot;
const sgn=e.s!=null&&n>1&&rs[n-2].s!=null?(e.s>=rs[n-2].s?1:-1):0;
for(let t=step;t<=mm+1e-6;t+=step){const r=railW(e,tl,tr,nx,ny,{x:e.p.x+ux*t,y:e.p.y+uy*t});if(tg)r.t=e.t+tg*t / tl0;if(sgn)r.s=e.s+sgn*t / tl0;rs.push(r);}
return atStart?rs.reverse():rs;
}
const JOIN_TUCK=0.4,JOIN_TURN=1.05,JOIN_MAX=40;
function curveJoin(E,u,T,step,tuckW){
const cx=T.x-E.x,cy=T.y-E.y,ch=Math.hypot(cx,cy);if(ch<1e-3||ch>JOIN_MAX*1.5)return[];
const ul=Math.hypot(u.x,u.y)||1,ux=u.x / ul,uy=u.y / ul;
const th0=Math.atan2(ux*cy-uy*cx,ux*cx+uy*cy),th=Math.max(-JOIN_TURN,Math.min(JOIN_TURN,th0)),a=Math.abs(th);
const vx=ux*Math.cos(2*th)-uy*Math.sin(2*th),vy=ux*Math.sin(2*th)+uy*Math.cos(2*th);
const hl=a<1e-3?ch / 3:(4 / 3)*Math.tan(a / 2)*ch / (2*Math.sin(a));
const P1={x:E.x+ux*hl,y:E.y+uy*hl},P2={x:T.x-vx*hl,y:T.y-vy*hl};
const bz=t=>{const s=1-t;return{x:s*s*s*E.x+3*s*s*t*P1.x+3*s*t*t*P2.x+t*t*t*T.x,y:s*s*s*E.y+3*s*s*t*P1.y+3*s*t*t*P2.y+t*t*t*T.y};};
const N=Math.max(8,Math.ceil(ch*2 / 0.02)),fine=[E];for(let i=1;i<=N;i++)fine.push(bz(i / N));
const cl=[0];for(let i=1;i<fine.length;i++)cl.push(cl[i-1]+dist(fine[i],fine[i-1]));
const tot=cl[cl.length-1],end=Math.min(JOIN_MAX,Math.max(0,tot-(tuckW>0?(0.5-JOIN_TUCK)*tuckW:0)));
const out=[];let j=1;
const along=s=>{while(j<fine.length-1&&cl[j]<s)j++;const A=fine[j-1],B=fine[j],d=cl[j]-cl[j-1],f=d>0?(s-cl[j-1]) / d:0,L=d||1;return{x:A.x+(B.x-A.x)*f,y:A.y+(B.y-A.y)*f,ux:(B.x-A.x) / L,uy:(B.y-A.y) / L};};
for(let s=step;s<end-1e-6;s+=step)out.push(along(s));
if(end>1e-3)out.push(along(end));
return out;
}
function curveRails(rails,atStart,to,ss){
const rs=atStart?rails.slice().reverse():rails.slice(),n=rs.length,cl=railLens(rs),tot=cl[n-1];
const e=rs[n-1],back=railAt(rs,cl,Math.max(0,tot-Math.min(1.2,tot / 2)));
const L=dist(back,e.p)||1,ux=(e.p.x-back.x) / L,uy=(e.p.y-back.y) / L;
const near=rs.filter((r,i)=>tot-cl[i]<=2),wl=near.map(r=>r.tl).sort((a,b)=>a-b),wr=near.map(r=>r.tr).sort((a,b)=>a-b);
const tl=Math.max(e.tl,wl[wl.length>>1]),tr=Math.max(e.tr,wr[wr.length>>1]);
const sg=-uy*e.nx+ux*e.ny>=0?1:-1;
for(let i=0;i<n;i++)if(tot-cl[i]<=1)rs[i]=railW(rs[i],Math.max(rs[i].tl,tl),Math.max(rs[i].tr,tr));
const path=curveJoin(e.p,{x:ux,y:uy},to,0.05,+to.w||0);
const tg=e.t!=null&&n>1&&rs[n-2].t!=null?(e.t>=rs[n-2].t?1:-1):0,tl0=rails.tlen||tot;
const sgn=e.s!=null&&n>1&&rs[n-2].s!=null?(e.s>=rs[n-2].s?1:-1):0;
let last=rs[n-1],s=0,prev=e.p;
path.forEach((q,i)=>{
s+=dist(q,prev);prev=q;
const r=railW(e,tl,tr,-q.uy*sg,q.ux*sg,{x:q.x,y:q.y});if(tg)r.t=e.t+tg*s / tl0;if(sgn)r.s=e.s+sgn*s / tl0;
if(i===path.length-1||Math.max(dist(r.L,last.L),dist(r.R,last.R))>=ss){rs.push(r);last=r;}
});
return atStart?rs.reverse():rs;
}
const edTo=(e,k)=>{const q=e&&e.to&&e.to[k];return q&&isFinite(+q.x)&&isFinite(+q.y)?{x:+q.x,y:+q.y,w:Math.max(0,Math.min(20,+q.w||0))}:null;};
function bendRails(rails,K,tlen,ss){
const n=rails.length;if(n<2||!K.length)return rails;
const cl=railLens(rails);
let j0=0,j1=0;
const bent=rails.map((r,i)=>{
while(j0<i&&cl[i]-cl[j0]>0.5)j0++;
while(j1<n-1&&cl[j1]-cl[i]<0.5)j1++;
const tx=rails[j1].p.x-rails[j0].p.x,ty=rails[j1].p.y-rails[j0].p.y,tl=Math.hypot(tx,ty)||1,ux=tx / tl,uy=ty / tl;
const D=knotDisp(K,r.t),vx=ux+D.dx / tlen,vy=uy+D.dy / tlen;
const th=Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy),c=Math.cos(th),s=Math.sin(th);
const q=railW(r,r.tl,r.tr,r.nx*c-r.ny*s,r.nx*s+r.ny*c,{x:r.p.x+D.x,y:r.p.y+D.y});q.t=r.t;return q;
});
const out=[bent[0]];
for(let i=1;i<n;i++){
const A=bent[i-1],B=bent[i],gap=Math.max(dist(A.L,B.L),dist(A.R,B.R)),was=Math.max(dist(rails[i-1].L,rails[i].L),dist(rails[i-1].R,rails[i].R));
const k=gap>Math.max(1.3*ss,1.3*was)?Math.min(20,Math.ceil(gap / Math.max(ss,was))-1):0;
for(let j=1;j<=k;j++){
const f=j / (k+1),nx=A.nx+(B.nx-A.nx)*f,ny=A.ny+(B.ny-A.ny)*f,nl=Math.hypot(nx,ny)||1;
const q=railW(A,A.tl+(B.tl-A.tl)*f,A.tr+(B.tr-A.tr)*f,nx / nl,ny / nl,{x:A.p.x+(B.p.x-A.p.x)*f,y:A.p.y+(B.p.y-A.p.y)*f});
q.t=A.t+(B.t-A.t)*f;if(A.s!=null&&B.s!=null)q.s=A.s+(B.s-A.s)*f;out.push(q);
}
out.push(B);
}
return out;
}
function fitKnots(S,K){
if(!K.length||bendWorst(S,K,0.85,1.3)<=0)return{K,kf:1};
let lo=0,hi=1;for(let it=0;it<8;it++){const m=(lo+hi) / 2;if(bendWorst(S,knotsTimes(K,m),0.85,1.3)>0)hi=m;else lo=m;}
return{K:knotsTimes(K,lo),kf:lo};
}
function nodeList(nodes){
const N=(Array.isArray(nodes)?nodes:[]).filter(q=>Array.isArray(q)&&q.length>=3&&isFinite(q[0])&&isFinite(q[1])&&isFinite(q[2]))
.map(q=>[+q[0],+q[1],+q[2],q[3]?1:0]).sort((a,b)=>a[0]-b[0]),out=[];
for(const q of N){const l=out[out.length-1];if(l&&q[0]-l[0]<1e-4)continue;out.push(q);}
return out.length>=2?out:[];
}
function nodeCurve(nodes,loop){
let N=nodeList(nodes);
if(loop){N=N.filter(q=>q[0]>=0&&q[0]<1);if(N.length<2)return null;N.push([N[0][0]+1,N[0][1],N[0][2],N[0][3]]);}
const n=N.length;if(!n)return null;
const P=N.map(q=>({x:q[1],y:q[2]}));
const T=N.map((q,i)=>{
if(q[3])return null;
if(!i||i===n-1){if(!loop||n<3)return null;const a=P[n-2],b=P[1],l=dist(a,P[0])+dist(P[0],b);return l>1e-9?{x:(b.x-a.x) / l,y:(b.y-a.y) / l}:null;}
const a=P[i-1],b=P[i+1],l=dist(a,P[i])+dist(P[i],b);
return l>1e-9?{x:(b.x-a.x) / l,y:(b.y-a.y) / l}:null;
});
const segs=[];
for(let i=0;i+1<n;i++){
const A=P[i],B=P[i+1],L=dist(A,B),ta=T[i],tb=T[i+1],k=Math.max(2,Math.min(1500,Math.ceil(L / 0.04)));
let ma=ta?{x:ta.x*L,y:ta.y*L}:null,mb=tb?{x:tb.x*L,y:tb.y*L}:null;
if(!ma&&!mb)ma=mb={x:B.x-A.x,y:B.y-A.y};
else if(!ma)ma={x:2*(B.x-A.x)-mb.x,y:2*(B.y-A.y)-mb.y};
else if(!mb)mb={x:2*(B.x-A.x)-ma.x,y:2*(B.y-A.y)-ma.y};
const pts=[],cl=[0];
for(let j=0;j<=k;j++){
const u=j / k,u2=u*u,u3=u2*u,h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
pts.push({x:h00*A.x+h10*ma.x+h01*B.x+h11*mb.x,y:h00*A.y+h10*ma.y+h01*B.y+h11*mb.y});
if(j)cl.push(cl[j-1]+dist(pts[j],pts[j-1]));
}
segs.push({t0:N[i][0],t1:N[i+1][0],pts,cl,len:cl[k]});
}
const t0=N[0][0],t1=N[n-1][0];
const at=(t,side)=>{
if(loop){while(t<t0)t+=1;while(t>t1+1e-9)t-=1;}
const tt=Math.max(t0,Math.min(t1,t));
let i=0;while(i<segs.length-1&&(side<0?tt>segs[i].t1:tt>=segs[i].t1))i++;
const g=segs[i],f=g.t1>g.t0?(tt-g.t0) / (g.t1-g.t0):0,s=Math.max(0,Math.min(g.len,f*g.len));
let j=1;while(j<g.pts.length-1&&g.cl[j]<s)j++;
const a=g.pts[j-1],b=g.pts[j],d=g.cl[j]-g.cl[j-1],u=d>0?(s-g.cl[j-1]) / d:0;
let dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);
if(l<1e-9){const q=g.pts[Math.min(g.pts.length-1,j+1)],r=g.pts[Math.max(0,j-2)];dx=q.x-r.x;dy=q.y-r.y;l=Math.hypot(dx,dy)||1;}
return{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,ux:dx / l,uy:dy / l};
};
return{N,at,t0,t1,segs,loop:!!loop,corners:N.filter((q,i)=>q[3]&&i>0&&i<n-1).map(q=>q[0]),pts:()=>segs.flatMap((g,i)=>(i?g.pts.slice(1):g.pts).map((p,j)=>({x:p.x,y:p.y,t:g.t0+(g.t1-g.t0)*(g.len?g.cl[i?j+1:j] / g.len:0)})))};
}
function nodeWarp(E,nodes,o={}){
const C=nodeCurve(nodes),n=E.length;if(!C||n<2)return E;
const step=o.step||0.2,cl=[0];for(let i=1;i<n;i++)cl.push(cl[i-1]+Math.hypot(E[i].x-E[i-1].x,E[i].y-E[i-1].y));
const tot=cl[n-1];
const Oat=t=>{
if(o.base)return o.base(t);
let bi=0,bd=Infinity;for(let i=0;i<n;i++){const d=Math.abs(E[i].t-t);if(d<bd){bd=d;bi=i;}}
const j=bi+1<n&&(E[bi+1].t-E[bi].t)*(t-E[bi].t)>0?bi+1:bi>0&&(E[bi-1].t-E[bi].t)*(t-E[bi].t)>0?bi-1:bi;
const d=E[j].t-E[bi].t,f=j!==bi&&Math.abs(d)>1e-9?Math.max(0,Math.min(1,(t-E[bi].t) / d)):0;
return{x:E[bi].x+(E[j].x-E[bi].x)*f,y:E[bi].y+(E[j].y-E[bi].y)*f};
};
let tLo=Infinity,tHi=-Infinity;for(const e of E){tLo=Math.min(tLo,e.t);tHi=Math.max(tHi,e.t);}
const CE=2e-5,side=t=>{for(const c of C.corners)if(Math.abs(t-c)<CE){if(tLo>c-CE)return[c,1];if(tHi<c+CE)return[c,-1];}return[t,0];};
const inC=o.frame==="fit"?[]:C.corners.filter(c=>c>tLo+CE&&c<tHi-CE);
const F=o.frame==="fit"||inC.length?nodeCurve(C.N.map(q=>{const p=Oat(q[0]);return[q[0],p.x,p.y,q[3]];})):null;
const cI=inC.map(tc=>{let b=0,bd=Infinity;for(let i=0;i<n;i++){const d=Math.abs(E[i].t-tc);if(d<bd){bd=d;b=i;}}return b;});
const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
const la=E.map(e=>Math.hypot(e.ax-e.x,e.ay-e.y)),lb=E.map(e=>Math.hypot(e.bx-e.x,e.by-e.y));
const sm=arr=>arr.map((v,i)=>{
const r=Math.min(0.5,cl[i],tot-cl[i]);let a=0,k=0;
for(let j=i;j>=0&&cl[i]-cl[j]<=r+1e-9;j--){a+=arr[j];k++;}
for(let j=i+1;j<n&&cl[j]-cl[i]<=r+1e-9;j++){a+=arr[j];k++;}
return k?a / k:v;
});
const sla=sm(la),slb=sm(lb);
let j0=0,j1=0;const rev=E[n-1].t<E[0].t;
const out=E.map((e,i)=>{
while(j0<i&&cl[i]-cl[j0]>0.5)j0++;
while(j1<n-1&&cl[j1]-cl[i]<0.5)j1++;
const inR=e.t>=C.t0-1e-9&&e.t<=C.t1+1e-9,[tc0,sd]=side(e.t),tc=Math.max(C.t0,Math.min(C.t1,tc0));
const q=C.at(tc,sd);
let from;
if(o.frame==="fit"){const f=F.at(tc,sd);from=Math.atan2(f.uy,f.ux);}
else{
const tx=E[j1].x-E[j0].x,ty=E[j1].y-E[j0].y;from=Math.atan2(ty,tx)+(rev?Math.PI:0);
if(cI.length){
const hw=Math.max(0.2,(la[i]+lb[i]) / 2);let dc=Infinity;for(const k of cI)dc=Math.min(dc,Math.abs(cl[i]-cl[k]));
const wl=Math.max(0,Math.min(1,(dc-hw) / (2*hw)));
if(wl<1){const f=F.at(tc,sd);const ff=Math.atan2(f.uy,f.ux);from=ff+wl*wrap(from-ff);}
}
}
const th=wrap(Math.atan2(q.uy,q.ux)-from),c=Math.cos(th),s=Math.sin(th);
const rot=(dx,dy)=>({x:dx*c-dy*s,y:dx*s+dy*c});
const B0=inR&&!o.base?{x:e.x,y:e.y}:Oat(inR?e.t:tc),off=rot(e.x-B0.x,e.y-B0.y);
const keepOff=!inR||Math.hypot(off.x,off.y)>0.3*Math.max(0.2,(la[i]+lb[i]) / 2);
const cx=q.x+(keepOff?off.x:0),cy=q.y+(keepOff?off.y:0);
const ua=la[i]>1e-6?rot((e.ax-e.x) / la[i],(e.ay-e.y) / la[i]):null,ub=lb[i]>1e-6?rot((e.bx-e.x) / lb[i],(e.by-e.y) / lb[i]):null;
const da=ua||(ub?{x:-ub.x,y:-ub.y}:rot(0,1)),db=ub||{x:-da.x,y:-da.y};
const LA=inR?sla[i]:la[i],LB=inR?slb[i]:lb[i];
return{x:cx,y:cy,ax:cx+da.x*LA,ay:cy+da.y*LA,bx:cx+db.x*LB,by:cy+db.y*LB,t:e.t,th,src:i};
});
const res=[out[0]];
for(let i=1;i<n;i++){
const A=out[i-1],B=out[i],gap=Math.max(Math.hypot(A.ax-B.ax,A.ay-B.ay),Math.hypot(A.bx-B.bx,A.by-B.by));
if(gap>1.5*step){
const k=Math.min(80,Math.ceil(gap / step)-1),ang=(x,y)=>Math.atan2(y,x);
const aA=ang(A.ax-A.x,A.ay-A.y),aB=ang(B.ax-B.x,B.ay-B.y),bA=ang(A.bx-A.x,A.by-A.y),bB=ang(B.bx-B.x,B.by-B.y);
const lA=Math.hypot(A.ax-A.x,A.ay-A.y),lB=Math.hypot(B.ax-B.x,B.ay-B.y),mA=Math.hypot(A.bx-A.x,A.by-A.y),mB=Math.hypot(B.bx-B.x,B.by-B.y);
const dA=wrap(aB-aA),dB=wrap(bB-bA);
for(let j=1;j<=k;j++){
const f=j / (k+1),x=A.x+(B.x-A.x)*f,y=A.y+(B.y-A.y)*f,a1=aA+dA*f,b1=bA+dB*f,l1=lA+(lB-lA)*f,m1=mA+(mB-mA)*f;
res.push({x,y,ax:x+Math.cos(a1)*l1,ay:y+Math.sin(a1)*l1,bx:x+Math.cos(b1)*m1,by:y+Math.sin(b1)*m1,t:A.t+(B.t-A.t)*f,th:A.th+wrap(B.th-A.th)*f,src:f<0.5?A.src:B.src,fan:true});
}
}else if(o.thin&&gap<0.4*step&&i<n-1&&res.length>1)continue;
res.push(B);
}
let wide=0;for(const r of res)wide=Math.max(wide,Math.hypot(r.ax-r.x,r.ay-r.y),Math.hypot(r.bx-r.x,r.by-r.y));
const m=res.length,rcl=[0];for(let i=1;i<m;i++)rcl.push(rcl[i-1]+Math.hypot(res[i].x-res[i-1].x,res[i].y-res[i-1].y));
const reach=4*wide+1;
const cross=(p1,p2,p3,p4)=>{
const d1x=p2.x-p1.x,d1y=p2.y-p1.y,d2x=p4.x-p3.x,d2y=p4.y-p3.y,den=d1x*d2y-d1y*d2x;
if(Math.abs(den)<1e-12)return null;
const u=((p3.x-p1.x)*d2y-(p3.y-p1.y)*d2x) / den,v=((p3.x-p1.x)*d1y-(p3.y-p1.y)*d1x) / den;
return u>1e-9&&u<1-1e-9&&v>1e-9&&v<1-1e-9?{x:p1.x+d1x*u,y:p1.y+d1y*u}:null;
};
for(const k of["a","b"]){
const X=res.map(r=>({x:r[k+"x"],y:r[k+"y"]}));
for(let i=0;i+1<m;i++){
let hit=null,hj=-1;
for(let j=m-2;j>=i+2;j--){if(rcl[j]-rcl[i]>reach)continue;const q=cross(X[i],X[i+1],X[j],X[j+1]);if(q){hit=q;hj=j;break;}}
if(!hit)continue;
for(let j=i+1;j<=hj;j++){X[j]={x:hit.x,y:hit.y};res[j]={...res[j],[k+"x"]:hit.x,[k+"y"]:hit.y,cut:true};}
i=hj;
}
}
return res;
}
function relNodes(e,at,len){
const A=e&&e.rel&&Array.isArray(e.nodes)?e.bat||e.at:null,L0=e&&(e.bat?e.blen:e.len);
if(!A||!isFinite(+A.x)||!isFinite(+A.y)||!(L0>0)||!(len>0))return e?e.nodes:null;
const k=len / L0;return e.nodes.map(q=>Array.isArray(q)?[q[0],at.x+(q[1]-A.x)*k,at.y+(q[2]-A.y)*k,q[3]?1:0]:q);
}
function nodeRails(rails,nodes,ss){
const E=rails.map(r=>({x:r.p.x,y:r.p.y,ax:r.L.x,ay:r.L.y,bx:r.R.x,by:r.R.y,t:r.s!=null?r.s:r.t}));
const W=nodeWarp(E,nodes,{frame:"line",step:ss,thin:true});
if(W===E)return rails;
return W.map(q=>{
const r=rails[q.src],ax=q.ax,ay=q.ay,bx=q.bx,by=q.by;
let p={x:q.x,y:q.y},tl=Math.hypot(ax-p.x,ay-p.y),tr=Math.hypot(bx-p.x,by-p.y);
const off=q.cut||Math.abs((ax-p.x)*(by-p.y)-(ay-p.y)*(bx-p.x))>0.02*(tl+tr+1e-6)*Math.max(tl,tr,1e-6);
if(off){p={x:(ax+bx) / 2,y:(ay+by) / 2};tl=tr=Math.hypot(ax-bx,ay-by) / 2;}
const l=Math.hypot(ax-bx,ay-by)||1,nx=(ax-bx) / l,ny=(ay-by) / l;
const out=railW(r,tl,tr,nx,ny,p);out.s=q.t;if(off)out.c={x:q.x,y:q.y};
return out;
});
}
function editColumn(rails,closed,o,cover,tag){
const C=o.cols;if(!C||rails.length<2)return rails;
const cl=railLens(rails),len=cl[cl.length-1];if(len<0.3)return rails;
const at=railAt(rails,cl,len / 2),avgW=rails.reduce((s,r)=>s+r.tl+r.tr,0) / rails.length;
const bt=!!(tag&&tag.tOf);
rails=rails.map((r,i)=>{const q={...r};q.t=bt?tag.tOf(r.p):r.t0!=null?r.t0:cl[i] / len;return q;});
if(rails[0].t0!=null)rails.forEach(r=>{r.s=r.t;});
else{
let ta=rails[0].t,tb=rails[rails.length-1].t;
let lo=Infinity,hi=-Infinity;for(const r of rails){lo=Math.min(lo,r.t);hi=Math.max(hi,r.t);}
if(hi-lo>1e-6&&Math.abs(tb-ta)<0.6*(hi-lo)){const q1=rails[Math.floor(rails.length / 4)].t,q3=rails[Math.floor(rails.length*3 / 4)].t;if(q3>=q1){ta=lo;tb=hi;}else{ta=hi;tb=lo;}}
const ev=Math.abs(tb-ta)>1e-6;rails.forEach((r,i)=>{r.s=ev?ta+(tb-ta)*cl[i] / len:r.t;});
}
const tlen=bt?tag.blen:len;
let e=tag&&tag.ed?tag.ed:null,ei=e?tag.ei:-1,bd=Infinity,K=e?tag.K||[]:[],kf=e?tag.kf||1:1;
if(!e)(C.edits||[]).forEach((ed,k)=>{
if(!ed||!ed.at||C.used.has(k)||(ed.label!=null&&ed.label!==C.label))return;
const d=dist(ed.at,at);
if(d<bd&&d<Math.max(0.8,0.4*avgW)&&(!ed.len||Math.abs(ed.len-len)<0.35*ed.len+1)){bd=d;e=ed;ei=k;}
});
let out=rails,gone=false,tips=[],joins=[];
if(e){
C.used.add(ei);
const ws=Math.max(0.3,Math.min(3,+e.w||1));
if(ws!==1)out=out.map(r=>{const q=railW(r,r.tl*ws,r.tr*ws);q.t=r.t;return q;});
const NL=closed?[]:nodeList(tag&&tag.ed?e.nodes:relNodes(e,at,len));
if(NL.length){K=[];kf=1;}
else if(!(tag&&tag.ed)&&knotList(e.knots).length){const f=fitKnots(rails.map(r=>({x:r.p.x,y:r.p.y,t:r.t,hw:(r.tl+r.tr) / 2*ws})),knotList(e.knots));K=f.K;kf=f.kf;}
const bent=(K.length>0||NL.length>0)&&!closed;
if(bent){
gone=true;
out=NL.length?nodeRails(out,NL,(o.spacing||0.4) / 2):bendRails(out,K,tlen,(o.spacing||0.4) / 2);
if(cover)rails.forEach((r,i)=>{const q=rails[i+1];cover(r.L,r.R);if(q)cover({x:(r.L.x+q.L.x) / 2,y:(r.L.y+q.L.y) / 2},{x:(r.R.x+q.R.x) / 2,y:(r.R.y+q.R.y) / 2});});
}
out.tlen=tlen;
if(!closed){
const cb=bent?railLens(out):cl,lb=cb[cb.length-1];
const a=+e.a||0,b=+e.b||0;
let s0=a<0?-a:0,s1=b<0?lb+b:lb;
if(s1-s0<EDIT_MIN){const mid=Math.max(EDIT_MIN / 2,Math.min(lb-EDIT_MIN / 2,(s0+s1) / 2));s0=Math.max(0,mid-EDIT_MIN / 2);s1=Math.min(lb,mid+EDIT_MIN / 2);}
if(s0>0||s1<lb){
gone=true;
const keep=out.filter((r,i)=>cb[i]>=s0-1e-6&&cb[i]<=s1+1e-6);
const tA=keep.length?Math.min(keep[0].t,keep[keep.length-1].t):0,tB=keep.length?Math.max(keep[0].t,keep[keep.length-1].t):1;
const kept=i=>bent?rails[i].t>=tA-1e-6&&rails[i].t<=tB+1e-6:cl[i]>=s0-1e-6&&cl[i]<=s1+1e-6;
if(cover)rails.forEach((r,i)=>{
if(kept(i))return;
const q=rails[i+1];cover(r.L,r.R);
if(q)cover({x:(r.L.x+q.L.x) / 2,y:(r.L.y+q.L.y) / 2},{x:(r.R.x+q.R.x) / 2,y:(r.R.y+q.R.y) / 2});
});
if(keep.length>=2){out=keep;out.tlen=tlen;}
let firstK=-1,lastK=-1;for(let i=0;i<rails.length;i++)if(kept(i)){if(firstK<0)firstK=i;lastK=i;}
if(cover)for(const[cut,from,to]of[[s0>0,0,firstK],[s1<lb,rails.length-1,lastK<0?-1:Math.min(rails.length-1,lastK+1)]]){
if(!cut||to<0)continue;
const idx=[];for(let i=Math.min(from,to);i<=Math.max(from,to);i++)idx.push(i);
const r=rails[from],u=rails[from===0?Math.min(rails.length-1,3):Math.max(0,rails.length-4)],dl=dist(r.p,u.p)||1;
const ex=(r.p.x-u.p.x) / dl*(avgW+0.5),ey=(r.p.y-u.p.y) / dl*(avgW+0.5);
const side=(q,k)=>({x:q.p.x+k*q.nx*((k>0?q.tl:q.tr)+0.5),y:q.p.y+k*q.ny*((k>0?q.tl:q.tr)+0.5)});
const Ls=idx.map(i=>side(rails[i],1)),Rs=idx.map(i=>side(rails[i],-1));
const tipL=from===0?Ls[0]:Ls[Ls.length-1],tipR=from===0?Rs[0]:Rs[Rs.length-1];
const poly=Ls.concat(Rs.slice().reverse());
if(from===0)poly.unshift({x:tipR.x+ex,y:tipR.y+ey},{x:tipL.x+ex,y:tipL.y+ey});
else poly.splice(Ls.length,0,{x:tipL.x+ex,y:tipL.y+ey},{x:tipR.x+ex,y:tipR.y+ey});
(C.cuts||(C.cuts=[])).push(poly);
}
if(cover)for(const[cut,i0,i1]of[[s0>0,0,Math.min(rails.length-1,3)],[s1<lb,rails.length-1,Math.max(0,rails.length-4)]]){
if(!cut)continue;
const r=rails[i0],u=rails[i1],dl=dist(r.p,u.p)||1,dx=(r.p.x-u.p.x) / dl,dy=(r.p.y-u.p.y) / dl;
const reach=Math.max(r.tl,r.tr,avgW / 2)*1.2+0.3;
for(let t=0;t<=reach;t+=0.05)cover({x:r.L.x+dx*t,y:r.L.y+dy*t},{x:r.R.x+dx*t,y:r.R.y+dy*t});
tips.push([r.L,r.R,{x:r.R.x+dx*reach,y:r.R.y+dy*reach},{x:r.L.x+dx*reach,y:r.L.y+dy*reach}]);
}
}
const ss=(o.spacing||0.4) / 2,toA=edTo(e,"a"),toB=edTo(e,"b");
if(toA){out=curveRails(out,true,toA,ss);out.tlen=tlen;}else if(a>0){out=extendRails(out,true,Math.min(a,30),ss);out.tlen=tlen;}
if(toB)out=curveRails(out,false,toB,ss);else if(b>0)out=extendRails(out,false,Math.min(b,30),ss);
for(const[k,q]of[["a",toA],["b",toB]])if(q&&q.w>0)joins.push({id:ei*2+(k==="b"?1:0),end:k,T:{x:q.x,y:q.y},w:q.w});
}
const dn=Math.max(0.5,Math.min(2,+e.d||1));
if(Math.abs(dn-1)>1e-3&&out.length>=2){
const n=out.length,res=[];
for(let f=0;f<=n-1+1e-6;f+=1 / dn){
const i=Math.min(n-2,Math.floor(f)),t=f-i,A=out[i],B=out[i+1];
const nx=A.nx+(B.nx-A.nx)*t,ny=A.ny+(B.ny-A.ny)*t,nl=Math.hypot(nx,ny)||1;
const q=railW(A,A.tl+(B.tl-A.tl)*t,A.tr+(B.tr-A.tr)*t,nx / nl,ny / nl,{x:A.p.x+(B.p.x-A.p.x)*t,y:A.p.y+(B.p.y-A.p.y)*t});
if(A.t!=null&&B.t!=null)q.t=A.t+(B.t-A.t)*t;if(A.s!=null&&B.s!=null)q.s=A.s+(B.s-A.s)*t;res.push(q);
}
if(res.length>=2){const l=res[res.length-1];if(dist(l.p,out[n-1].p)>1e-3)res.push(out[n-1]);out=res;}
}
if(e.p!=null&&isFinite(+e.p)){const pv=Math.max(0,Math.min(1,+e.p));out=out.map(r=>({...r,pull:pv}));}
}
const pts=[],ts=[],ns=[];let lastP=null;
out.forEach((r,i)=>{const c=r.c||r.p;if(!lastP||dist(c,lastP)>=0.4||i===out.length-1){pts.push([c.x,c.y,r.L.x,r.L.y,r.R.x,r.R.y].map(v=>Math.round(v*1000) / 1000));ts.push(Math.round((r.t!=null?r.t:0)*1e4) / 1e4);ns.push(Math.round((r.s!=null?r.s:r.t!=null?r.t:0)*1e5) / 1e5);lastP=c;}});
const rep={label:C.label,at:{x:at.x,y:at.y},len,w:avgW,closed:!!closed,edit:ei,pts,ts,ns};
if(tag){rep.br=tag.br;rep.seg=tag.seg;rep.ka=tag.ka;rep.kb=tag.kb;rep.bat=tag.bat;rep.blen=tag.blen;}
if(kf<1)rep.kf=Math.round(kf*1000) / 1000;
if(tag&&tag.loop)rep.loop=tag.loop;
C.out.push(rep);
if(gone&&C.moved)C.moved.push({label:C.label,was:rails.map(r=>[r.L,r.R,r.p,r.t,(r.tl+r.tr) / 2]),tips,now:out.map(r=>[r.L,r.R,r.p,r.t])});
if(joins.length)out.jn=joins;
return out;
}
function drawnOver({pxmm,w,h,fpAll}){
const fpAt=q=>{const x=Math.floor(q.x / pxmm),y=Math.floor(q.y / pxmm);return x>=0&&y>=0&&x<w&&y<h&&!!fpAll[y*w+x];};
const underDrawn=pts=>{if(!fpAll||!pts.length)return false;let k=0;for(const q of pts)if(fpAt(q))k++;return k>=0.7*pts.length;};
const outside=pts=>{
const n=pts.length,cl=cumLen(pts),out=[];
for(let i=0;i<n;){
if(fpAt(pts[i])){i++;continue;}
let j=i;while(j+1<n&&!fpAt(pts[j+1]))j++;
if(cl[j]-cl[i]>=1.5){let a=i,b=j;while(a>0&&cl[i]-cl[a-1]<=2)a--;while(b<n-1&&cl[b+1]-cl[j]<=2)b++;out.push([a,b]);}
i=j+1;
}
return out;
};
return{underDrawn,outside};
}
function drawnClipper(C){
const{pxmm,w,h,fpAll}=C;
const clipDrawn=rails=>{
const ins=r=>{const x=Math.floor(r.p.x / pxmm),y=Math.floor(r.p.y / pxmm);return x>=0&&y>=0&&x<w&&y<h&&!!fpAll[y*w+x];};
const cut=R=>{
let s0=0,out=0;while(s0<R.length&&!ins(R[s0])){if(s0)out+=dist(R[s0].p,R[s0-1].p);if(out>2.5)return R;s0++;}
if(s0>=R.length)return R;
let i=s0;while(i<R.length&&ins(R[i]))i++;if(i>=R.length)return[];
let j=i,acc=0;while(j>s0&&acc<0.8){acc+=dist(R[j].p,R[j-1].p);j--;}return R.slice(j);
};
const a=cut(rails);return a.length<2?a:cut(a.slice().reverse()).reverse();
}
return clipDrawn;
}
function drawnSewer(C,{emitRails}){
const{top,w,h,m,pxmm,underlays}=C;
const drawnSew=DS=>{
const own=top.slice(),cid=new Int32Array(w*h).fill(-1);
components(m,w,h).forEach((c,ci)=>{for(const i of c.idx)cid[i]=ci;});
const compAt=q=>{const x=Math.floor(q.x / pxmm),y=Math.floor(q.y / pxmm);for(let r=0;r<=3;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h&&cid[yy*w+xx]>=0)return cid[yy*w+xx];}return-1;};
for(const d of DS){
const t0=top.length,u0=underlays.length;emitRails(d.rails,false);if(top.length===t0)continue;
const mine=top.slice(t0),mineU=underlays.slice(u0),dAt=d.rails[d.rails.length>>1].p;
for(const x of mine.concat(mineU)){x.drawn=true;x.dAt=dAt;}
const S=[];let last=null;for(const r of d.rails)if(!last||dist(r.p,last)>=0.3){S.push(r.p);last=r.p;}
const votes=new Map();for(const q of S){const c=compAt(q);if(c>=0)votes.set(c,(votes.get(c)||0)+1);}
let home=-1,hv=0;for(const[c,v]of votes)if(v>hv){hv=v;home=c;}
const J=[],after=[],inD=q=>{const x=Math.floor(q.x / pxmm),y=Math.floor(q.y / pxmm);return x>=0&&y>=0&&x<w&&y<h&&!!d.fp[y*w+x];};
const wAt=q=>{let b=null,bd=Infinity;for(const r of d.rails){const e=dist(r.p,q);if(e<bd){bd=e;b=r;}}return b?b.tl+b.tr:1;};
const tag=(x,q)=>{x.jo=(x.jo||[]).concat(q.id);x.jE=(x.jE||[]).concat([q]);if(!x.jT){x.jT=q.T;x.jW=q.w;}};
own.forEach((set,k)=>{
const R=set.rails||(set[0]&&set[0].col&&set[0].col.rails);if(!R||set.drawn)return;
let best=null;
for(const q of S)for(const r of R){const hw=Math.max(r.tl,r.tr),e=dist(r.p,q)-hw;if(e<-0.1&&(!best||e<best.e))best={e,T:q,w:2*hw};}
if(!best||(d.cap&&compAt(best.T)!==home))return;
const id="d"+d.ei+"."+k,xs=[set,...(set.unit?[]:set)];
const endIn=[R[0],R[R.length-1]].find(r=>inD(r.p));
if(endIn){after.push(id);const q={id,end:"x",T:endIn.p,w:wAt(endIn.p),ok:true,x:true,tuck:true};for(const x of xs.concat(...(set.ul||[]).map(u=>[u,...u])))tag(x,q);return;}
J.push({id,end:"x",T:best.T,w:best.w,ok:true,x:true});
for(const x of xs)x.tg=(x.tg||[]).concat(id);
});
for(const set of mine.concat(mineU))for(const x of[set,...(set.unit?[]:set)]){
for(const q of J)tag(x,q);
if(after.length)x.tg=(x.tg||[]).concat(after);
}
}
};
return drawnSew;
}
function compactPieces({o,m,w,h,pxmm,D,underDrawn}){
const compact=[];
if(o.pic&&o.units){
const ss0=o.spacing / 2,m2=m.slice();
for(const comp of components(m,w,h)){
if(comp.idx.length*pxmm*pxmm<2)continue;
let dmax=0;for(const i of comp.idx)if(D[i]>dmax)dmax=D[i];
const W=2*dmax*pxmm;
const offX=comp.x0-1,offY=comp.y0-1,cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3;
const cm=new Uint8Array(cw*ch);for(const i of comp.idx)cm[((i / w|0)-offY)*cw+(i%w)-offX]=1;
const ang=longAxis(comp,w)+90;
const res=scanRows(cm,cw,ch,pxmm,ang,ss0,0.2,offX,offY);
if(!res.chains||!res.chains.length)continue;
const area=ch2=>ch2.reduce((t,r)=>t+(r.b-r.a),0);
const chs=res.chains.slice().sort((p,q)=>area(q)-area(p));let rows=chs[0];
if(rows.length<4||area(rows)<0.88*chs.reduce((t,ch2)=>t+area(ch2),0))continue;
const{c,s}=res;
let span=0;for(const r of rows)span=Math.max(span,r.b-r.a);
const len=rows.length*ss0;
if(span>1.2*W+2.5*pxmm||span>1.6*(o.shapeMax||o.maxSatin)||len>6*Math.max(W,0.5))continue;
if(o.seam)rows=seamEnds(rows,o,(u,v)=>({x:u*c-v*s,y:u*s+v*c}),-s,c);
const sm=(k,key)=>{let t=0,n=0;for(let j=Math.max(0,k-1);j<=Math.min(rows.length-1,k+1);j++){t+=rows[j][key];n++;}return t / n;};
const rails=rows.map((r,k)=>{
const a=sm(k,"a"),b=sm(k,"b"),mid=(a+b) / 2,hw=Math.max(0.05,(b-a) / 2);
const p={x:mid*c-r.v*s,y:mid*s+r.v*c};
return{p,nx:c,ny:s,tl:hw,tr:hw,L:{x:p.x+c*hw,y:p.y+s*hw},R:{x:p.x-c*hw,y:p.y-s*hw}};
});
if(underDrawn(rails.map(r=>r.p)))continue;
compact.push(rails);
const byK=new Map(rows.map(r=>[r.k,r])),v0=rows[0].v-rows[0].k*ss0;
for(const i of comp.idx){
const X=(i%w+0.5)*pxmm,Y=(((i / w)|0)+0.5)*pxmm,u=X*c+Y*s,v=-X*s+Y*c;
const r=byK.get(Math.round((v-v0) / ss0));
if(r&&u>=r.a-pxmm&&u<=r.b+pxmm)m2[i]=0;
}
}
if(compact.length)m=m2;
}
return{compact,m};
}
function coverer(C){
const{pxmm,w,h,covered}=C;
const cover=(p,q)=>{
const n=Math.max(1,Math.ceil(dist(p,q) / (pxmm*0.7))),r=Math.max(1,Math.round(0.12 / pxmm));
for(let k=0;k<=n;k++){
const x=Math.floor((p.x+(q.x-p.x)*k / n) / pxmm),y=Math.floor((p.y+(q.y-p.y)*k / n) / pxmm);
for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h)covered[yy*w+xx]=1;}
}
};
return cover;
}
function satinPasser(C){
const{o,ss}=C;
const satinPass=(rs,flip)=>{
const out=[],fanL=[],fanR=[];
rs.forEach((r,i)=>{
const side=(i+(flip?1:0))%2?-1:1;
const te=side>0?r.tl:r.tr;
let pl=o.cut?pullAt(o,r.p.x+side*r.nx*te,r.p.y+side*r.ny*te,side*r.nx,side*r.ny):o.pull;
const sr=o.seam&&r.pull==null&&!onSeam(o.seam,r.p)?seamRun(o.seam,r.p.x+side*r.nx*te,r.p.y+side*r.ny*te,side*r.nx,side*r.ny,o.pull+0.45):0;
if(r.pull!=null)pl=r.pull;
else if(o.pic&&o.units&&o.cut)pl=Math.min(pl,0.25*(r.tl+r.tr),o.cap?Math.max(0.05,(5.35-r.tl-r.tr) / 2):Infinity);
else if(o.pic&&o.units){
const W=r.tl+r.tr;
pl=picPull(W,o.cap,o.pull);
if(o.later&&o.underlap){const L=o.later,d=te+o.underlap,x=Math.floor((r.p.x+side*r.nx*d) / L.pxmm),y=Math.floor((r.p.y+side*r.ny*d) / L.pxmm);if(x>=0&&y>=0&&x<L.w&&y<L.h){if(L.seen)L.seen[y*L.w+x]=1;if(L.m[y*L.w+x])pl+=o.underlap;}}
if(o.cap)pl=Math.min(pl,Math.max(0.15,(o.maxSatin-0.1-W) / 2));
}
if(sr)pl=Math.max(pl,sr);
let t=te+pl;
const p2=rs[i-2];
if(r.fan){
const F=side>0?fanL:fanR,inc=Math.min(1.2,Math.max(0.4,0.15*(r.tl+r.tr))),at=u=>({x:r.p.x+side*r.nx*u,y:r.p.y+side*r.ny*u});
let u=t;for(let k=1;k<=3&&F.some(s=>dist(s,at(u))<ss*1.2);k++)u=Math.max(t*0.4,t-k*inc);
t=u;F.push(at(t));if(F.length>2)F.shift();
}else if(p2&&dist(side>0?r.L:r.R,side>0?p2.L:p2.R)<ss*0.7)t*=0.75;
const q={x:r.p.x+side*r.nx*t,y:r.p.y+side*r.ny*t};
if(out.length){
const pr=out[out.length-1],d=dist(pr,q);
if(o.pic&&d>o.maxSatin){
const n=Math.ceil(d / (o.maxSatin*0.9)),base=d / n,slack=o.maxSatin-base;
const jit=(((r.p.x*7.31+r.p.y*3.17)%1+1)%1-0.5)*0.6;
const off=Math.max(-slack,Math.min(slack,((i%3)-1)*base / 3+jit));
for(let j=1;j<n;j++){const f=(base*j+off) / d;out.push({x:pr.x+(q.x-pr.x)*f,y:pr.y+(q.y-pr.y)*f});}
}else{
const parts=Math.ceil(d / o.maxSatin);
for(let j=1;j<parts;j++)out.push({x:pr.x+(q.x-pr.x)*j / parts,y:pr.y+(q.y-pr.y)*j / parts});
}
}
out.push(q);
});
out.maxLen=o.maxSatin+0.5;
out.rs=rs;out.satinPass=satinPass;
return out;
};
return satinPass;
}
function railEmitter(C,{satinPass,cover}){
const{top,underlays,o}=C;
const emitRails=(rails,closed)=>{const t0=top.length,u0=underlays.length;emitRails0(rails,closed);const U=underlays.slice(u0);if(U.length)for(const s of top.slice(t0))s.ul=U;}
const emitRails0=(rails,closed)=>{
if(rails.length<2)return;
const J=rails.jn||null;
if(closed&&rails.length>12){
const lap=rs=>{const out=rs.slice();let along=0;for(let i=1;i<rs.length&&along<1.5;i++){along+=dist(rs[i].p,rs[i-1].p);out.push(rs[i]);}return out;};
if(o.units&&!o.cap){
const n=rails.length,us=[0,1,2,3].map(q=>{
const k=Math.round(q*n / 4)%n,rs=lap(rails.slice(k).concat(rails.slice(0,k)));
const a1=satinPass(rs),a2=satinPass(rs.slice().reverse());a1.col=a2.col={rails:rs,satinPass};
return columnUnit(rs,a1,a2,o);
});
const v0=us[0].variants[0].segs[us[0].variants[0].segs.length-1];for(let i=1;i<v0.length;i++)cover(v0[i-1],v0[i]);
us[0].variants=us.flatMap(u=>u.variants);top.push(us[0]);
us[0].loopAt=k=>{const rs=lap(rails.slice(k).concat(rails.slice(0,k))),a1=satinPass(rs),a2=satinPass(rs.slice().reverse());a1.col=a2.col={rails:rs,satinPass};return columnUnit(rs,a1,a2,o);};
us[0].loopRails=rails;
return;
}
rails=lap(rails);
}
if(o.units&&o.capCx!=null&&rails.length>12&&!closed&&!rails.loop&&!rails.drawn){
const cl=[0];for(let i=1;i<rails.length;i++)cl.push(cl[i-1]+dist(rails[i].p,rails[i-1].p));
const tot=cl[cl.length-1],cuts=[];
for(let i=1;i<rails.length;i++)if((rails[i-1].p.x-o.capCx)*(rails[i].p.x-o.capCx)<=0)cuts.push(i);
const ok=i=>tot>=15&&cl[i]>=5&&tot-cl[i]>=5;
let ks=cuts.filter(ok);
const ends=[0,...ks,rails.length-1],more=[];
for(let j=1;j<ends.length;j++){const L=cl[ends[j]]-cl[ends[j-1]],n=Math.ceil(L / 30);for(let q=1;q<n;q++){const at=cl[ends[j-1]]+L*q / n;let i=ends[j-1];while(i<ends[j]&&cl[i]<at)i++;more.push(i);}}
ks=[...new Set(ks.concat(more))].sort((a,b)=>a-b).filter((k,j,arr)=>!j||cl[k]-cl[arr[j-1]]>=3);
if(ks.length){
const bounds=[0,...ks,rails.length-1];
for(let j=1;j<bounds.length;j++){
const s0=j>1?railStep(rails,bounds[j-1],-SATIN_LAP / 2):0,e0=j<bounds.length-1?railStep(rails,bounds[j],SATIN_LAP / 2):bounds[j];
const piece=rails.slice(s0,e0+1);if(piece.length<2)continue;
const a1=satinPass(piece),a2=satinPass(piece.slice().reverse());
a1.col=a2.col={rails:piece,satinPass};
for(let i=1;i<a1.length;i++)cover(a1[i-1],a1[i]);
top.push(joinTag(columnUnit(piece,a1,a2,o),J&&J.filter(q=>q.end==="a"?j===1:j===bounds.length-1)));
}
return;
}
}
const v1=satinPass(rails),v2=satinPass(rails.slice().reverse());
v1.col=v2.col={rails,satinPass};
for(let i=1;i<v1.length;i++)cover(v1[i-1],v1[i]);
if(o.units){
const u=columnUnit(rails,v1,v2,o);if(rails.loop)u.split=null;
const base=rails.loop?rails.filter(r=>!(r.t0>=1)):null;
if(base&&base.length>6){u.loopRails=base;u.loopAt=k=>{
const rot=base.slice(k).concat(base.slice(0,k)),rs=rot.concat([rot[0]]);for(let i=1,al=0;i<rot.length&&al<1.5;i++){al+=dist(rot[i].p,rot[i-1].p);rs.push(rot[i]);}
const a1=satinPass(rs),a2=satinPass(rs.slice().reverse());a1.col=a2.col={rails:rs,satinPass};return columnUnit(rs,a1,a2,o);};}
top.push(joinTag(u,J));
return;
}
top.push(joinTag([joinTag(v1,J),joinTag(v2,J)],J));
if(o.underlay&&rails.length>(o.pic?1:2)){
const PR=o.pic?ulProfile(o.cap):{e:ULK.e,z:ULK.z};
if(o.pic&&(o.cap||o.units)&&rails.length>4){let a=0,b=rails.length-1,da=0,db=0;while(a<b-2&&da<0.5){da+=dist(rails[a].p,rails[a+1].p);a++;}while(b>a+2&&db<0.5){db+=dist(rails[b].p,rails[b-1].p);b--;}rails=rails.slice(a,b+1);}
const avgW=rails.reduce((sum,r)=>sum+r.tl+r.tr,0) / rails.length;
const step=avgW<2.5?ULK.ws:ULK.wl;
const decimate=list=>{const outp=[list[0]];for(const p of list)if(dist(p,outp[outp.length-1])>=step)outp.push(p);const l=list[list.length-1];if(dist(l,outp[outp.length-1])>0.3)outp.push(l);return outp;};
let walk;
if(avgW<PR.e)walk=decimate(rails.map(r=>r.p));
else{
const inset=r=>Math.min(0.45,Math.max(0.25,0.3*Math.min(r.tl,r.tr)));
const left=rails.map(r=>({x:r.p.x+r.nx*Math.max(0,r.tl-inset(r)),y:r.p.y+r.ny*Math.max(0,r.tl-inset(r))}));
const right=rails.map(r=>({x:r.p.x-r.nx*Math.max(0,r.tr-inset(r)),y:r.p.y-r.ny*Math.max(0,r.tr-inset(r))})).reverse();
walk=decimate(left.concat(right));
}
if(walk.length>=2){walk.walk={loop:avgW>=PR.e};underlays.push(joinTag([joinTag(walk,J)],J));}
if(avgW>=PR.z){
const zz=[];let along=Infinity,side=1;
for(let i=0;i<rails.length;i++){
if(i)along+=dist(rails[i].p,rails[i-1].p);
if(along<ULK.zz&&i<rails.length-1)continue;
along=0;
const r=rails[i],t=Math.max(0,(side>0?r.tl:r.tr)-Math.max(0.6,0.15*(r.tl+r.tr)));
zz.push({x:r.p.x+side*r.nx*t,y:r.p.y+side*r.ny*t});side=-side;
}
if(zz.length>=3){zz.maxLen=1e6;underlays.push(joinTag([joinTag(zz,J)],J));}
}
}
}
return emitRails;
}
function outlineCorners(C){
const{pxmm,h,w,m}=C;
const cornersPx=[];
{
const r=Math.max(6,Math.round(0.8 / pxmm)),r2=r*r;
for(let y=r;y<h-r;y++)for(let x=r;x<w-r;x++){
const i=y*w+x;
if(!m[i]||(m[i-1]&&m[i+1]&&m[i-w]&&m[i+w]))continue;
let tot=0,on=0;
for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){if(dx*dx+dy*dy>r2)continue;tot++;on+=m[i+dy*w+dx];}
if(on / tot<0.4)cornersPx.push({x:(x+0.5)*pxmm,y:(y+0.5)*pxmm});
}
}
return cornersPx;
}
function pathSewer(C,{dAt,inside,clipDrawn,emitRails,cover,now}){
const{ss,o,pxmm,w,h,covered,fpAll}=C;
const processPath=(pts,startKind,endKind,closed,join,joinE,mA,mB)=>{
if(closed&&pts.length>8){
let k0=0;for(let i=1;i<pts.length;i++)if(pts[i].y>pts[k0].y)k0=i;
pts=pts.slice(k0).concat(pts.slice(0,k0));pts.push(pts[0]);
}
const fine=ss / 4;
let res=[pts[0]];let carry=0;
for(let i=1;i<pts.length;i++){
const p=pts[i-1],q=pts[i],L=dist(p,q);let t=fine-carry;
while(t<=L){res.push({x:p.x+(q.x-p.x)*t / L,y:p.y+(q.y-p.y)*t / L});t+=fine;}
carry=L-(t-fine);
}
if(res.length<2)return;
let extA=0,extB=0;
const extend=(atStart,kind)=>{
const a=atStart?res[Math.min(12,res.length-1)]:res[Math.max(0,res.length-13)],e=atStart?res[0]:res[res.length-1];
const L=dist(a,e)||1,ux=(e.x-a.x) / L,uy=(e.y-a.y) / L;
const de=dAt(e.x,e.y),maxExt=kind==="tip"?3*de+0.5:kind==="corner"?1.8*de+0.3:0.7*de;
const add=[];
let t=fine;for(;t<=maxExt;t+=fine){const p={x:e.x+ux*t,y:e.y+uy*t};if(!inside(p.x,p.y))break;add.push(p);}
if(o.seam&&kind==="tip"){
const l=add.length?add[add.length-1]:e,reach=2*de+2*fine+2*pxmm;
let run=0;for(const f of[0,-0.85,0.85]){const r=seamRun(o.seam,l.x-uy*f*de,l.y+ux*f*de,ux,uy,reach);if(r>run)run=r;}
run=Math.min(run,2*de+0.5);
for(let u=fine;u<=run+1e-6;u+=fine)add.push({x:l.x+ux*u,y:l.y+uy*u});
}
if(atStart){res.unshift(...add.reverse());extA=add.length;}else{res.push(...add);extB=add.length;}
};
const straighten=atStart=>{
const n=res.length,e=atStart?res[0]:res[n-1];
const j=Math.min(n-2,Math.round((1.3*dAt(e.x,e.y)+0.3) / fine));if(j<2)return;
const jj=Math.min(n-1,j+8);
if(atStart){
const base=res[j],ref=res[jj],L=dist(base,ref)||1,tx=(ref.x-base.x) / L,ty=(ref.y-base.y) / L;
for(let i=0;i<j;i++)res[i]={x:base.x-tx*(j-i)*fine,y:base.y-ty*(j-i)*fine};
}else{
const base=res[n-1-j],ref=res[n-1-jj],L=dist(base,ref)||1,tx=(base.x-ref.x) / L,ty=(base.y-ref.y) / L;
for(let i=n-j;i<n;i++)res[i]={x:base.x+tx*(i-(n-1-j))*fine,y:base.y+ty*(i-(n-1-j))*fine};
}
};
if(!mA&&(startKind==="butt"||startKind==="corner"))straighten(true);
if(!mB&&endKind==="corner")straighten(false);
const pic=o.pic&&o.units&&!o.cap,BUTT_OVL=SATIN_LAP;
let shortA=false,shortB=false;
const isSewn=q=>{const x=Math.floor(q.x / pxmm),y=Math.floor(q.y / pxmm);return x>=0&&y>=0&&x<w&&y<h&&covered[y*w+x]===1;};
const sewnStem=J=>{
if(!isSewn(J.base))return()=>true;
const k=Math.max(1,Math.round(SATIN_LAP / fine));
return(r,atStart)=>isSewn(atStart?r[Math.min(k,r.length-1)]:r[Math.max(0,r.length-1-k)]);
};
const lapIn=hwJ=>hwJ-Math.min(SATIN_LAP,0.5*hwJ);
const hwCol=!pic?0:(()=>{const v=[];for(let i=0;i<res.length;i+=4)v.push(dAt(res[i].x,res[i].y));v.sort((a,b)=>a-b);return v.length?v[v.length>>2]:0;})();
const farCorner=(J,atStart,across)=>{
const n1=res.length-1,a=atStart?res[0]:res[n1],b=atStart?res[Math.min(n1,8)]:res[Math.max(0,n1-8)];
const L=dist(a,b)||1,nJ=Math.abs(((b.y-a.y) / L)*J.ty+((b.x-a.x) / L)*J.tx);
return across(a)+hwCol*nJ;
};
if(startKind==="butt"&&join){
const across=q=>Math.abs((q.x-join.base.x)*join.ty-(q.y-join.base.y)*join.tx);
if(pic){const lim=(join.hwT||join.hw)-BUTT_OVL;while(res.length>2&&farCorner(join,true,across)<lim)res.shift();}
else{const lim=lapIn(join.hw),held=sewnStem(join);while(res.length>2&&across(res[0])<lim){if(!held(res,true)){shortA=true;break;}res.shift();}}
}else if(startKind==="butt"){
const c0=res[0],d0=dAt(c0.x,c0.y),back=Math.max(0.35*d0,Math.min(0.95*d0,d0-SATIN_LAP));
while(res.length>2&&dist(res[0],c0)<back)res.shift();
}
if(endKind==="butt"&&joinE){
const across=q=>Math.abs((q.x-joinE.base.x)*joinE.ty-(q.y-joinE.base.y)*joinE.tx);
if(pic){const lim=(joinE.hwT||joinE.hw)-BUTT_OVL;while(res.length>2&&farCorner(joinE,false,across)<lim)res.pop();}
else{const lim=lapIn(joinE.hw),held=sewnStem(joinE);while(res.length>2&&across(res[res.length-1])<lim){if(!held(res,false)){shortB=true;break;}res.pop();}}
}else if(endKind==="butt"){
const c1=res[res.length-1],d1=dAt(c1.x,c1.y),back=Math.max(0.35*d1,Math.min(0.8*d1,d1-SATIN_LAP));
while(res.length>2&&dist(res[res.length-1],c1)<back)res.pop();
}
const sAt=(M,q)=>(q.x-M.V.x)*M.d.x+(q.y-M.V.y)*M.d.y;
const toPoint=(M,atStart)=>{
const R=atStart?res:res.slice().reverse();let k=0;while(k<R.length-2&&sAt(M,R[k])<M.s0)k++;
const p=R[k],add=[];for(let t=fine;t<sAt(M,p)+M.ext;t+=fine)add.push({x:p.x-M.d.x*t,y:p.y-M.d.y*t});
res=add.reverse().concat(R.slice(k));if(!atStart)res.reverse();return add.length;
};
if(!closed){if(mA)extA=toPoint(mA,true);if(mB)extB=toPoint(mB,false);if(!mA&&startKind!=="butt")extend(true,startKind);if(!mB&&endKind!=="butt")extend(false,endKind);}
const n=res.length,all=[],capWin=Math.round(1.5 / fine);
const hw=(()=>{const v=[];for(let i=extA;i<n-extB;i+=3)v.push(dAt(res[i].x,res[i].y));v.sort((a,b)=>a-b);return v.length?v[Math.floor(v.length*0.5)]:Infinity;})();
const kk=o.pic&&o.units&&isFinite(hw)?Math.max(8,Math.min(40,Math.round(hw / fine))):8;
for(let i=0;i<n;i++){
const wrap=j=>closed?res[((j%(n-1))+(n-1))%(n-1)]:res[Math.max(0,Math.min(n-1,j))];
const a=wrap(i-kk),c=wrap(i+kk);
const L=dist(a,c)||1,p=res[i];
let nx=-(c.y-a.y) / L,ny=(c.x-a.x) / L;
for(const[J,d0]of[[startKind==="butt"&&!shortA?join:null,i*fine],[endKind==="butt"&&!shortB?joinE:null,(n-1-i)*fine]]){
if(!J||(o.pic&&o.units))continue;
const f=Math.min(1,d0 / Math.max(0.5,2.2*J.hw)),e=f*f*(3-2*f);
if(e>=1)continue;
const sg=J.tx*nx+J.ty*ny>=0?1:-1,bx=(1-e)*sg*J.tx+e*nx,by=(1-e)*sg*J.ty+e*ny,bl=Math.hypot(bx,by)||1;
nx=bx / bl;ny=by / bl;
}
const lo=Math.min(extA,n-1),hi=Math.max(lo,n-1-extB),ic=Math.min(hi,Math.max(lo,i));
let dmin=Infinity;for(let j=Math.max(lo,ic-capWin);j<=Math.min(hi,ic+capWin);j+=4)dmin=Math.min(dmin,dAt(res[j].x,res[j].y));
const cap=(o.pic&&o.units?1.15:1.35)*Math.min(dmin,1.2*hw)+0.3;
const ray=sgn=>{let t=0;while(t<cap&&inside(p.x+sgn*nx*(t+pxmm*0.5),p.y+sgn*ny*(t+pxmm*0.5)))t+=pxmm*0.5;return t;};
const tl=ray(1),tr=ray(-1);
const M=mA&&i<extA?mA:mB&&i>=n-extB?mB:null;
if(!M&&tl+tr<0.2)continue;
all.push({M,p,nx,ny,tl,tr,L:{x:p.x+nx*tl,y:p.y+ny*tl},R:{x:p.x-nx*tr,y:p.y-ny*tr}});
}
if(all.length>5){
const win=Math.max(2,Math.round(0.3 / fine)),med=(arr,i)=>{const v=[];for(let j=Math.max(0,i-win);j<=Math.min(arr.length-1,i+win);j++)v.push(arr[j]);v.sort((a,b)=>a-b);return v[v.length>>1];};
const tls=all.map(r=>r.tl),trs=all.map(r=>r.tr);
const avg=(arr,i)=>{let s2=0,n2=0;for(let j=Math.max(0,i-win);j<=Math.min(arr.length-1,i+win);j++){s2+=arr[j];n2++;}return s2 / n2;};
const mtl=tls.map((v,i)=>med(tls,i)),mtr=trs.map((v,i)=>med(trs,i));
all.forEach((r,i)=>{
r.tl=Math.min(tls[i]+pxmm,avg(mtl,i));r.tr=Math.min(trs[i]+pxmm,avg(mtr,i));
r.L={x:r.p.x+r.nx*r.tl,y:r.p.y+r.ny*r.tl};r.R={x:r.p.x-r.nx*r.tr,y:r.p.y-r.ny*r.tr};
});
}
for(const M of[mA,mB]){
if(!M||!all.some(r=>r.M===M))continue;
let nx=-M.d.y,ny=M.d.x;if(nx*M.m.x+ny*M.m.y<0){nx=-nx;ny=-ny;}
const near=all.filter(r=>!r.M&&sAt(M,r.p)<M.s0+1.2&&dist(r.p,M.V)<M.s0+3),side=out=>{const v=near.map(r=>(r.nx*nx+r.ny*ny>0)===out?r.tl:r.tr).sort((a,b)=>a-b);return v.length?v[v.length>>1]:hw;};
const hO=side(true),hI=side(false),nm=nx*M.m.x+ny*M.m.y;
const inner=r=>{let t=0;while(t<1.4*hI+0.2&&inside(r.p.x-nx*(t+pxmm*0.5),r.p.y-ny*(t+pxmm*0.5)))t+=pxmm*0.5;return-t;};
for(const r of all){
if(r.M!==M)continue;
const t0=-((r.p.x-M.V.x)*M.m.x+(r.p.y-M.V.y)*M.m.y) / nm;
let t=Math.max(t0,-0.5*hI);if(inside(r.p.x+nx*(t+pxmm),r.p.y+ny*(t+pxmm)))while(t<1.4*hO+0.2&&inside(r.p.x+nx*(t+pxmm*0.5),r.p.y+ny*(t+pxmm*0.5)))t+=pxmm*0.5;
r.t0=t0;r.t=t;r.tl=t-t0<0.15?-1:1;r.tr=0;
}
const V=all.filter(r=>r.M===M&&r.tl>0),win=Math.max(2,Math.round(0.3 / fine));
V.forEach((r,i)=>{
let s2=0,n2=0;for(let j=Math.max(0,i-win);j<=Math.min(V.length-1,i+win);j++){s2+=V[j].t;n2++;}
const t=Math.min(r.t+pxmm,s2 / n2),lo=Math.max(r.t0-0.3,inner(r)),c=(t+lo) / 2,l=(t-lo) / 2;if(l<0.2){r.tl=-1;return;}
r.p={x:r.p.x+nx*c,y:r.p.y+ny*c};r.nx=nx;r.ny=ny;r.tl=r.tr=l;
});
const own=all.filter(r=>!r.M),f=M===mA?own[0]:own[own.length-1],fl=f&&f.nx*nx+f.ny*ny<0?-1:1;
for(const r of all)if(r.M===M&&r.tl>0){r.nx*=fl;r.ny*=fl;r.L={x:r.p.x+r.nx*r.tl,y:r.p.y+r.ny*r.tl};r.R={x:r.p.x-r.nx*r.tr,y:r.p.y-r.ny*r.tr};}
}
if(mA||mB)all.splice(0,all.length,...all.filter(r=>r.tl+r.tr>0));
let rails=[];
if(all.length){
rails.push(all[0]);
let acc=0;
for(let i=1;i<all.length;i++){
const prev=all[i-1],cur=all[i];
const step=Math.max(dist(cur.L,prev.L),dist(cur.R,prev.R));
if(step<1e-9)continue;
let at=ss-acc;
while(at<=step+1e-9){
const f=Math.max(0,Math.min(1,at / step));
const p={x:prev.p.x+(cur.p.x-prev.p.x)*f,y:prev.p.y+(cur.p.y-prev.p.y)*f};
const lx=prev.nx+(cur.nx-prev.nx)*f,ly=prev.ny+(cur.ny-prev.ny)*f,nl=Math.hypot(lx,ly)||1;
const nx=lx / nl,ny=ly / nl;
const tl=prev.tl+(cur.tl-prev.tl)*f,tr=prev.tr+(cur.tr-prev.tr)*f;
rails.push({p,nx,ny,tl,tr,L:{x:p.x+nx*tl,y:p.y+ny*tl},R:{x:p.x-nx*tr,y:p.y-ny*tr}});
at+=ss;
}
acc=step-(at-ss);
}
const last=all[all.length-1],tail=rails[rails.length-1];
if(Math.max(dist(last.L,tail.L),dist(last.R,tail.R))>ss*0.35)rails.push(last);
}
if(fpAll&&!closed)rails=clipDrawn(rails);
if(rails.length<2)return;
emitRails(editColumn(rails,closed,o,cover,now.tag),closed);
};
return processPath;
}
function branchTagger(C,{run}){
const{o,D,pxmm}=C;
const branchTag=(b,bi,pts,nSeg)=>{
if(!o.cols||pts.length<2)return null;
const bcl=cumLen(pts),blen=bcl[bcl.length-1];if(!(blen>0.3))return null;
let k=1;while(k<pts.length-1&&bcl[k]<blen / 2)k++;
const f=bcl[k]-bcl[k-1]>0?(blen / 2-bcl[k-1]) / (bcl[k]-bcl[k-1]):0;
const bat={x:Math.round((pts[k-1].x+(pts[k].x-pts[k-1].x)*f)*1000) / 1000,y:Math.round((pts[k-1].y+(pts[k].y-pts[k-1].y)*f)*1000) / 1000};
const hws=b.px.map(i=>D[i]*pxmm),srt=hws.slice().sort((x,y)=>x-y),avgW=2*(srt[srt.length>>1]||0);
const near=(q,i0,i1)=>{let bi2=-1,bd=Infinity,bu=0;for(let i=Math.max(0,i0);i<Math.min(pts.length-1,i1);i++){const a=pts[i],c=pts[i+1],vx=c.x-a.x,vy=c.y-a.y,L2=vx*vx+vy*vy;const u=L2>1e-12?Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / L2)):0,d=Math.hypot(a.x+vx*u-q.x,a.y+vy*u-q.y);if(d<bd){bd=d;bi2=i;bu=u;}}return{i:bi2,u:bu,d:bd};};
const tFor=(s0,e0)=>{
let last=s0;
return q=>{
const lo=Math.max(0,s0-2),hi=Math.min(pts.length,e0+2),r1=near(q,Math.max(lo,last-40),Math.min(hi,last+40)),r2=near(q,lo,hi);
const r=r1.i>=0&&r1.d<=r2.d+0.1?r1:r2;
if(r.i<0)return 0;
last=r.i;return(bcl[r.i]+(bcl[r.i+1]-bcl[r.i])*r.u) / blen;
};
};
const tag={br:run+"."+bi,bat,blen:Math.round(blen*1000) / 1000,tFor,nSeg};
let e=null,ei=-1,bd=Infinity;
(o.cols.edits||[]).forEach((ed,j)=>{
if(!ed||!ed.bat||o.cols.used.has(j)||(ed.label!=null&&ed.label!==o.cols.label))return;
const d=dist(ed.bat,bat);
if(d<bd&&d<Math.max(0.8,0.4*avgW)&&(!ed.blen||Math.abs(ed.blen-blen)<0.35*ed.blen+1)){bd=d;e=ed;ei=j;}
});
if(e){
o.cols.used.add(ei);
const ws=Math.max(0.3,Math.min(3,+e.w||1)),S=[];
let at0=-1;pts.forEach((q,i)=>{if(at0<0||bcl[i]-at0>=0.4||i===pts.length-1){S.push({x:q.x,y:q.y,t:bcl[i] / blen,hw:hws[i]*ws});at0=bcl[i];}});
const fit=b.closed||nodeList(e.nodes).length?{K:[],kf:1}:fitKnots(S,knotList(e.knots));
const nodes=relNodes(e,bat,blen);if(nodes!==e.nodes)e={...e,nodes};
Object.assign(tag,{e,ei,K:fit.K,kf:fit.kf});
}
return tag;
};
const pieceTag=(tag,seg,ka,kb,s0,e0)=>{
if(!tag)return null;
const t={...tag,seg,ka,kb,tOf:tag.tFor(s0,e0)};delete t.e;delete t.nSeg;delete t.tFor;
if(tag.e){const e=tag.e;t.ed={a:seg===0?e.a:0,b:seg===tag.nSeg-1?e.b:0,w:e.w,d:e.d,p:e.p,nodes:e.nodes,to:e.to?{a:seg===0?e.to.a:null,b:seg===tag.nSeg-1?e.to.b:null}:null};}
return t;
};
return{branchTag,pieceTag};
}
function sewBranches(C,{branches,isEnd,cornersPx,branchTag,outside,now,pieceTag,runPath,underDrawn}){
const{w,pxmm,D,o}=C,points=o.pic&&o.units;
for(const[bi,b]of branches.entries()){
if(b.px.length<3)continue;
let pts=b.px.map(i=>({x:(i%w+0.5)*pxmm,y:(((i / w)|0)+0.5)*pxmm}));
const k=Math.max(1,Math.round(0.35 / pxmm));
for(let pass=0;pass<2;pass++)pts=pts.map((p,i)=>{
if(!b.closed&&(i===0||i===pts.length-1))return p;
let sx=0,sy=0,n=0;
for(let j=i-k;j<=i+k;j++){const q=pts[b.closed?(j+pts.length)%pts.length:Math.min(pts.length-1,Math.max(0,j))];sx+=q.x;sy+=q.y;n++;}
return{x:sx / n,y:sy / n};
});
const kind=c=>c>=0&&isEnd[c]?"tip":"junction";
const kc=Math.max(3,Math.round(1.0 / pxmm)),cuts=[];
if(!b.closed&&pts.length>2*kc+2){
const ang=pts.map((p,i)=>{
if(i<kc||i>=pts.length-kc)return 0;
const u={x:p.x-pts[i-kc].x,y:p.y-pts[i-kc].y},v={x:pts[i+kc].x-p.x,y:pts[i+kc].y-p.y};
const c=(u.x*v.x+u.y*v.y) / ((Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y))||1);
return Math.acos(Math.max(-1,Math.min(1,c)));
});
for(let i=kc;i<pts.length-kc;i++){
if(ang[i]<0.6)continue;
const reach=1.6*D[b.px[i]]*pxmm+0.3,p=pts[i];
const tight=ang[i]>=0.75&&(2*kc*pxmm) / ang[i]<1.4*D[b.px[i]]*pxmm;
if(!tight&&!cornersPx.some(c=>Math.abs(c.x-p.x)<reach&&Math.abs(c.y-p.y)<reach&&dist(c,p)<reach))continue;
let peak=true;for(let j=i-kc;j<=i+kc;j++)if(ang[j]>ang[i]){peak=false;break;}
if(peak&&(!cuts.length||i-cuts[cuts.length-1]>kc))cuts.push(i);
}
}
const kA=b.mA?"corner":b.kA||kind(b.a),kB=b.mB?"corner":b.kB||kind(b.b),btag=branchTag(b,bi,pts,cuts.length+1);
const runOut=(P,s0,k0,k1,j0,j1,j)=>{for(const[a,z]of outside(P)){const ka=a?"butt":k0,kz=z<P.length-1?"butt":k1;now.tag=pieceTag(btag,j,ka,kz,s0+a,s0+z);runPath(P.slice(a,z+1),ka,kz,false,a?null:j0,z<P.length-1?null:j1);now.tag=null;}};
if(!cuts.length){if(underDrawn(pts)){runOut(pts,0,kA,kB,b.jA||null,b.jB||null,0);continue;}now.tag=pieceTag(btag,0,kA,kB,0,pts.length-1);runPath(pts,kA,kB,!!b.closed,b.jA||null,b.jB||null,b.mA,b.mB);now.tag=null;}
else{
let from=0;
const bounds=[0,...cuts,pts.length-1];
const sideInfo=(c,dir,lo,hi)=>{
const hwPx=Math.max(kc,Math.round(D[b.px[c]]*1.0)),i1=c+dir*Math.max(kc,Math.round(0.6 / pxmm));
const i2=c+dir*(Math.max(kc,Math.round(0.6 / pxmm))+2*hwPx),i3=c+dir*(Math.max(kc,Math.round(0.6 / pxmm))+4*hwPx);
const cl=i=>Math.min(hi,Math.max(lo,i)),A=pts[cl(i1)],B=pts[cl(i2)],C=pts[cl(i3)];
const d1={x:A.x-B.x,y:A.y-B.y},d2={x:B.x-C.x,y:B.y-C.y},L1=Math.hypot(d1.x,d1.y)||1,L2=Math.hypot(d2.x,d2.y)||1;
const turn=Math.acos(Math.max(-1,Math.min(1,(d1.x*d2.x+d1.y*d2.y) / (L1*L2))));
return{turn,join:{tx:d1.x / L1,ty:d1.y / L1,base:A,hw:D[b.px[cl(i1)]]*pxmm}};
};
const mainBefore=cuts.map((c,j)=>{const a=sideInfo(c,-1,bounds[j],c),z=sideInfo(c,1,c,bounds[j+2]);return{before:a.turn<=z.turn,a,z};});
const pointAt=cuts.map((c,j)=>{
if(!points)return null;
const geo=dir=>{
const end=dir<0?bounds[j]:bounds[j+2],dj=D[b.px[c]],i0=Math.round(1.6*dj),i1=Math.min(Math.abs(end-c)-Math.round(1.6*dj),Math.round(4*dj));if(i1-i0<Math.max(4,0.7*dj))return null;
const p=pts[c+dir*i0],q=pts[c+dir*i1],l=dist(p,q)||1;return{p,L:l,d:{x:(q.x-p.x) / l,y:(q.y-p.y) / l},at0:pts[c],dj:dj*pxmm,hw:D[b.px[c+dir*((i0+i1)>>1)]]*pxmm};
};
const g=geo(-1),k=geo(1);return g&&k?pointOf(g,k,D,w,pxmm):null;
});
for(let j=0;j<=cuts.length;j++){
const s0=bounds[j],e0=bounds[j+1];
const pin=j>0?mainBefore[j-1]:null,pout=j<cuts.length?mainBefore[j]:null;
const mi=j>0?pointAt[j-1]:null,mo=j<cuts.length?pointAt[j]:null;
const sk=!pin?kA:mi?"corner":pin.before?"butt":"corner",sj=mi?null:pin?(pin.before?pin.a.join:null):b.jA||null;
const ek=!pout?kB:mo||pout.before?"corner":"butt",ej=mo?null:pout?(!pout.before?pout.z.join:null):b.jB||null;
if(underDrawn(pts.slice(s0,e0+1))){runOut(pts.slice(s0,e0+1),s0,sk,ek,sj,ej,j);continue;}
now.tag=pieceTag(btag,j,sk,ek,s0,e0);runPath(pts.slice(s0,e0+1),sk,ek,false,sj,ej,j?mi&&mi[1]:b.mA,j<cuts.length?mo&&mo[0]:b.mB);now.tag=null;
}
}
}
}
function contourSatinComponent(comp,m,w,h,pxmm,o){
const ox=comp.x0-1,oy=comp.y0-1;
const cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3;
const cm=new Uint8Array(cw*ch);
for(const i of comp.idx)cm[((i / w|0)-oy)*cw+(i%w)-ox]=1;
const rawLoops=msLoops(cm,cw,ch,pxmm,ox,oy);
if(!rawLoops.length)return null;
const outers=[],holes=[];
for(const lp of rawLoops){
const a=polySignedArea(lp);
if(Math.abs(a)<0.12)continue;
if(a>0)outers.push({pts:lp,area:a});
else holes.push({pts:lp,area:a});
}
if(outers.length!==1)return null;
const eps=Math.max(0.08,0.68*pxmm);
const outerPts=cleanContourLoop(outers[0].pts,eps,pxmm);
if(outerPts.length<3)return null;
const holeList=[];
for(const hl of holes){
const hp=cleanContourLoop(hl.pts,eps,pxmm);
if(hp.length>=3&&Math.abs(polySignedArea(hp))>=0.15)holeList.push(hp);
}
const maxW=Math.max(4,(o.shapeMax||o.maxSatin||7)*1.15);
const loops=injectContourSteiner([outerPts,...holeList],maxW);
const cdt=triangulatePolygonCDT(loops);
if(!cdt||!cdt.tris.length)return null;
const pruned=pruneTerminalCaps(cdt);
const cols=extractAndResolveColumns(cdt,pruned,o);
if(!cols||!cols.length)return null;
const ss=(o.spacing||0.4) / 2;
const built=[];
for(const col of cols){
const rails=sampleContourRails(col,ss,o);
if(rails&&rails.length>=2){
built.push({
rails,closed:!!col.closed,colId:col.id,tucks:col.tucks||[],
group:col.group||null,seg:col.seg||0,nSeg:col.nSeg||1,
ka:col.ka||"tip",kb:col.kb||"tip",
});
}
}
return built.length?built:null;
}
function polySignedArea(P){
let a=0;
for(let i=0,j=P.length-1;i<P.length;j=i++)a+=P[j].x*P[i].y-P[i].x*P[j].y;
return a*0.5;
}
function msLoops(cm,cw,ch,pxmm,ox,oy){
const W2=2*cw+2;
const key=(x2,y2)=>y2*W2+x2;
const nextMap=new Map();
const addSeg=(ax,ay,bx,by)=>{
const ka=key(ax,ay),kb=key(bx,by);
const list=nextMap.get(ka);
if(list)list.push(kb);else nextMap.set(ka,[kb]);
};
for(let y=0;y<ch-1;y++){
const r0=y*cw,r1=r0+cw;
for(let x=0;x<cw-1;x++){
const tl=cm[r0+x],tr=cm[r0+x+1],br=cm[r1+x+1],bl=cm[r1+x];
const code=tl|(tr<<1)|(br<<2)|(bl<<3);
if(code===0||code===15)continue;
const tx=2*x+1,ty=2*y;
const rx=2*x+2,ry=2*y+1;
const bx=2*x+1,by=2*y+2;
const lx=2*x,ly=2*y+1;
switch(code){
case 1:addSeg(tx,ty,lx,ly);break;
case 2:addSeg(rx,ry,tx,ty);break;
case 3:addSeg(rx,ry,lx,ly);break;
case 4:addSeg(bx,by,rx,ry);break;
case 5:addSeg(tx,ty,rx,ry);addSeg(bx,by,lx,ly);break;
case 6:addSeg(bx,by,tx,ty);break;
case 7:addSeg(bx,by,lx,ly);break;
case 8:addSeg(lx,ly,bx,by);break;
case 9:addSeg(tx,ty,bx,by);break;
case 10:addSeg(rx,ry,bx,by);addSeg(lx,ly,tx,ty);break;
case 11:addSeg(rx,ry,bx,by);break;
case 12:addSeg(lx,ly,rx,ry);break;
case 13:addSeg(tx,ty,rx,ry);break;
case 14:addSeg(lx,ly,tx,ty);break;
}
}
}
const loops=[];
while(nextMap.size){
const start=nextMap.keys().next().value;
const chain=[];
let cur=start,guard=0;
while(guard++<cw*ch*4+16){
chain.push(cur);
const list=nextMap.get(cur);
if(!list||!list.length)break;
const nxt=list.pop();
if(!list.length)nextMap.delete(cur);
cur=nxt;
if(cur===start)break;
}
if(chain.length>=3){
loops.push(chain.map(k=>{
const x2=k%W2,y2=(k / W2)|0;
return{x:(x2*0.5+ox+0.5)*pxmm,y:(y2*0.5+oy+0.5)*pxmm};
}));
}
}
return loops;
}
function cleanContourLoop(raw,eps,pxmm){
if(raw.length<4)return raw.slice();
const col=[];
for(let i=0;i<raw.length;i++){
const a=raw[(i-1+raw.length)%raw.length],b=raw[i],c=raw[(i+1)%raw.length];
if(Math.abs((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x))>1e-9)col.push(b);
}
if(col.length<3)return col;
let i0=0,i1=0,bestD=-1;
for(let i=0;i<col.length;i++){
const d=dist(col[0],col[i]);
if(d>bestD){bestD=d;i0=i;}
}
bestD=-1;
for(let i=0;i<col.length;i++){
const d=dist(col[i0],col[i]);
if(d>bestD){bestD=d;i1=i;}
}
const rdp=(pts,lo,hi,out)=>{
const a=pts[lo],b=pts[hi];
const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1;
let mx=-1,mi=-1;
for(let i=lo+1;i<hi;i++){
const d=Math.abs((pts[i].x-a.x)*dy-(pts[i].y-a.y)*dx) / L;
if(d>mx){mx=d;mi=i;}
}
if(mx>eps&&mi>lo&&mi<hi){
rdp(pts,lo,mi,out);
out.push(pts[mi]);
rdp(pts,mi,hi,out);
}
};
const slice=(a,b)=>{
const s=[];
let k=a;
for(;;){s.push(col[k]);if(k===b)break;k=(k+1)%col.length;}
return s;
};
const s1=slice(i0,i1),s2=slice(i1,i0);
const out=[s1[0]];rdp(s1,0,s1.length-1,out);
out.push(s2[0]);rdp(s2,0,s2.length-1,out);
const maxBevel=Math.max(0.32,2.2*pxmm);
let pts=out;
for(let pass=0;pass<2&&pts.length>4;pass++){
const next=[];
let changed=false;
const n=pts.length;
for(let i=0;i<n;i++){
const p0=pts[(i-1+n)%n],p1=pts[i],p2=pts[(i+1)%n],p3=pts[(i+2)%n];
const l1=dist(p0,p1),lb=dist(p1,p2),l2=dist(p2,p3);
if(lb<=maxBevel&&l1>=0.7&&l2>=0.7){
const u1x=(p1.x-p0.x) / l1,u1y=(p1.y-p0.y) / l1;
const u2x=(p3.x-p2.x) / l2,u2y=(p3.y-p2.y) / l2;
const cr=u1x*u2y-u1y*u2x,dot=u1x*u2x+u1y*u2y;
if(Math.abs(cr)>0.35&&dot<0.75){
const t=((p2.x-p0.x)*u2y-(p2.y-p0.y)*u2x) / cr;
const X={x:p0.x+u1x*t,y:p0.y+u1y*t};
if(dist(X,p1)<=maxBevel*1.4&&dist(X,p2)<=maxBevel*1.4){
next.push(X);
i++;
changed=true;
continue;
}
}
}
next.push(p1);
}
pts=next;
if(!changed)break;
}
const dedup=[];
for(let i=0;i<pts.length;i++){
const p=pts[i],prev=dedup[dedup.length-1];
if(!prev||dist(p,prev)>0.04)dedup.push(p);
}
if(dedup.length>2&&dist(dedup[0],dedup[dedup.length-1])<=0.04)dedup.pop();
return dedup;
}
function injectContourSteiner(loops,maxW){
const edges=[];
for(let li=0;li<loops.length;li++){
const lp=loops[li],n=lp.length;
for(let i=0;i<n;i++){
edges.push({li,i,a:lp[i],b:lp[(i+1)%n],splits:[]});
}
}
const segRayHit=(ox,oy,dx,dy,a,b)=>{
const sx=b.x-a.x,sy=b.y-a.y;
const den=dx*sy-dy*sx;
if(Math.abs(den)<1e-9)return null;
const t=((a.x-ox)*sy-(a.y-oy)*sx) / den;
const u=((a.x-ox)*dy-(a.y-oy)*dx) / den;
if(t>0.12&&t<=maxW&&u>0.02&&u<0.98){
return{t,u,x:ox+dx*t,y:oy+dy*t};
}
return null;
};
for(let li=0;li<loops.length;li++){
const lp=loops[li],n=lp.length;
for(let i=0;i<n;i++){
const p0=lp[(i-1+n)%n],p1=lp[i],p2=lp[(i+1)%n];
const ax=p1.x-p0.x,ay=p1.y-p0.y,la=Math.hypot(ax,ay)||1;
const bx=p2.x-p1.x,by=p2.y-p1.y,lb=Math.hypot(bx,by)||1;
const cr=(ax*by-ay*bx) / (la*lb);
if(cr>=-0.22)continue;
const dirs=[
[ax / la,ay / la],
[-bx / lb,-by / lb],
];
for(const[dx,dy]of dirs){
let best=null,bestEdge=null;
for(const e of edges){
if(e.li===li&&(e.i===i||e.i===(i-1+n)%n))continue;
const hit=segRayHit(p1.x,p1.y,dx,dy,e.a,e.b);
if(!hit)continue;
const el=dist(e.a,e.b)||1;
const enx=-(e.b.y-e.a.y) / el,eny=(e.b.x-e.a.x) / el;
if(dx*enx+dy*eny>-0.45)continue;
if(!best||hit.t<best.t){best=hit;bestEdge=e;}
}
if(best&&bestEdge){
const el=dist(bestEdge.a,bestEdge.b);
if(best.u*el>=0.22&&(1-best.u)*el>=0.22){
bestEdge.splits.push(best.u);
}
}
}
}
}
const MAX_SEG=1.35;
const out=loops.map(()=>[]);
for(const e of edges){
const dst=out[e.li];
const us=[0];
e.splits.sort((a,b)=>a-b);
const el=dist(e.a,e.b)||1;
for(const u of e.splits){
if((u-us[us.length-1])*el>=0.20&&(1-u)*el>=0.20)us.push(u);
}
us.push(1);
for(let k=0;k<us.length-1;k++){
const u0=us[k],u1=us[k+1],segL=(u1-u0)*el;
const sub=Math.max(1,Math.ceil(segL / MAX_SEG));
for(let s=0;s<sub;s++){
const u=u0+(u1-u0)*s / sub;
dst.push({x:e.a.x+(e.b.x-e.a.x)*u,y:e.a.y+(e.b.y-e.a.y)*u});
}
}
}
return out;
}
function triangulatePolygonCDT(loops){
const V=[];
const loopIds=[];
const CSet=new Set();
for(let li=0;li<loops.length;li++){
const lp=loops[li],n=lp.length,ids=[];
for(let i=0;i<n;i++){
const p0=lp[(i-1+n)%n],p1=lp[i],p2=lp[(i+1)%n];
const ax=p1.x-p0.x,ay=p1.y-p0.y,la=Math.hypot(ax,ay)||1;
const bx=p2.x-p1.x,by=p2.y-p1.y,lb=Math.hypot(bx,by)||1;
const cr=(ax*by-ay*bx) / (la*lb);
const dot=(ax*bx+ay*by) / (la*lb);
const id=V.length;
V.push({x:p1.x,y:p1.y,loop:li,reflex:cr<-0.22,sharp:Math.abs(cr)>0.35||dot<0.7});
ids.push(id);
}
loopIds.push(ids);
}
const nV=V.length;
const ek=(a,b)=>a<b?a*nV+b:b*nV+a;
for(const ids of loopIds){
for(let i=0;i<ids.length;i++)CSet.add(ek(ids[i],ids[(i+1)%ids.length]));
}
let ring=loopIds[0].slice();
if(loopIds.length>1){
const holes=loopIds.slice(1).map(ids=>{
let best=0;
for(let i=1;i<ids.length;i++)if(V[ids[i]].x>V[ids[best]].x||(V[ids[i]].x===V[ids[best]].x&&V[ids[i]].y<V[ids[best]].y))best=i;
return{ids,mi:best,mx:V[ids[best]].x};
}).sort((a,b)=>b.mx-a.mx);
for(const hl of holes){
const mId=hl.ids[hl.mi],M=V[mId];
let bestX=Infinity,hitIdx=-1;
const rn=ring.length;
for(let i=0;i<rn;i++){
const a=V[ring[i]],b=V[ring[(i+1)%rn]];
if(a.y===b.y)continue;
if((a.y>M.y)===(b.y>M.y))continue;
const t=(M.y-a.y) / (b.y-a.y);
const ix=a.x+(b.x-a.x)*t;
if(ix>=M.x-1e-9&&ix<bestX){bestX=ix;hitIdx=i;}
}
if(hitIdx<0)return null;
const aId=ring[hitIdx],bId=ring[(hitIdx+1)%rn];
let pIdx=V[aId].x>=V[bId].x?hitIdx:(hitIdx+1)%rn;
const I={x:bestX,y:M.y};
let P=V[ring[pIdx]];
const inTri=(q,t0,t1,t2)=>{
const c1=(t1.x-t0.x)*(q.y-t0.y)-(t1.y-t0.y)*(q.x-t0.x);
const c2=(t2.x-t1.x)*(q.y-t1.y)-(t2.y-t1.y)*(q.x-t1.x);
const c3=(t0.x-t2.x)*(q.y-t2.y)-(t0.y-t2.y)*(q.x-t2.x);
const hasNeg=(c1<-1e-9)||(c2<-1e-9)||(c3<-1e-9);
const hasPos=(c1>1e-9)||(c2>1e-9)||(c3>1e-9);
return!(hasNeg&&hasPos);
};
let bestAng=Infinity,bestDist=Infinity;
for(let i=0;i<rn;i++){
const vid=ring[i];
if(vid===ring[pIdx]||vid===mId)continue;
const q=V[vid];
if(q.x<M.x-1e-9)continue;
const prev=V[ring[(i-1+rn)%rn]],nxt=V[ring[(i+1)%rn]];
if((q.x-prev.x)*(nxt.y-q.y)-(q.y-prev.y)*(nxt.x-q.x)>=0)continue;
if(inTri(q,M,I,P)){
const ang=Math.abs(Math.atan2(q.y-M.y,q.x-M.x));
const d=dist(M,q);
if(ang<bestAng-1e-7||(Math.abs(ang-bestAng)<=1e-7&&d<bestDist)){
bestAng=ang;bestDist=d;pIdx=i;P=q;
}
}
}
const rotated=[];
for(let k=0;k<hl.ids.length;k++)rotated.push(hl.ids[(hl.mi+k)%hl.ids.length]);
ring=ring.slice(0,pIdx+1).concat(rotated,[mId,ring[pIdx]],ring.slice(pIdx+1));
}
}
const tris=[];
const cross2=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const ptInTri=(q,a,b,c)=>{
if((q.x===a.x&&q.y===a.y)||(q.x===b.x&&q.y===b.y)||(q.x===c.x&&q.y===c.y))return false;
const c1=cross2(a,b,q),c2=cross2(b,c,q),c3=cross2(c,a,q);
return c1>=-1e-9&&c2>=-1e-9&&c3>=-1e-9;
};
const poly=ring.slice();
let guard=poly.length*poly.length+100;
while(poly.length>3&&guard-->0){
let clipped=false;
const m=poly.length;
for(let i=0;i<m;i++){
if(poly[(i-1+m)%m]===poly[(i+1)%m]){
poly.splice(i,1);
clipped=true;
break;
}
}
if(clipped)continue;
for(let i=0;i<m;i++){
const ia=poly[(i-1+m)%m],ib=poly[i],ic=poly[(i+1)%m];
if(ia===ib||ib===ic||ia===ic)continue;
const a=V[ia],b=V[ib],c=V[ic];
const cr=cross2(a,b,c);
if(cr<=1e-9)continue;
let blocked=false;
for(let j=0;j<m;j++){
const ij=poly[j];
if(ij===ia||ij===ib||ij===ic)continue;
if(ptInTri(V[ij],a,b,c)){blocked=true;break;}
}
if(!blocked){
tris.push([ia,ib,ic]);
poly.splice(i,1);
clipped=true;
break;
}
}
if(!clipped){
let bestI=-1,bestAbs=Infinity;
for(let i=0;i<m;i++){
const ia=poly[(i-1+m)%m],ib=poly[i],ic=poly[(i+1)%m];
const cr=Math.abs(cross2(V[ia],V[ib],V[ic]));
if(cr<bestAbs){bestAbs=cr;bestI=i;}
}
if(bestI>=0&&bestAbs<1e-4){poly.splice(bestI,1);continue;}
return null;
}
}
if(poly.length===3){
const cr=cross2(V[poly[0]],V[poly[1]],V[poly[2]]);
if(cr>1e-9)tris.push([poly[0],poly[1],poly[2]]);
else if(cr<-1e-9)tris.push([poly[0],poly[2],poly[1]]);
}
if(!tris.length)return null;
const buildAdj=()=>{
const adj=tris.map(()=>[-1,-1,-1]);
const eMap=new Map();
for(let ti=0;ti<tris.length;ti++){
const t=tris[ti];
for(let s=0;s<3;s++){
const u=t[s],v=t[(s+1)%3],k=ek(u,v);
if(CSet.has(k))continue;
const prev=eMap.get(k);
if(prev){
adj[ti][s]=prev.ti;
adj[prev.ti][prev.s]=ti;
eMap.delete(k);
}else eMap.set(k,{ti,s});
}
}
return adj;
};
const inCircle=(a,b,c,d)=>{
const ax=a.x-d.x,ay=a.y-d.y,a2=ax*ax+ay*ay;
const bx=b.x-d.x,by=b.y-d.y,b2=bx*bx+by*by;
const cx=c.x-d.x,cy=c.y-d.y,c2=cx*cx+cy*cy;
return a2*(bx*cy-by*cx)-b2*(ax*cy-ay*cx)+c2*(ax*by-ay*bx);
};
const adj=buildAdj();
const maxFlips=tris.length*16;
let flips=0;
let changed=true;
while(changed&&flips<maxFlips){
changed=false;
for(let ti=0;ti<tris.length&&flips<maxFlips;ti++){
for(let s=0;s<3;s++){
const nb=adj[ti][s];
if(nb<0||nb<ti)continue;
const t1=tris[ti],t2=tris[nb];
const a=t1[s],b=t1[(s+1)%3],c=t1[(s+2)%3];
if(CSet.has(ek(a,b)))continue;
let s2=-1;
for(let k=0;k<3;k++)if(t2[k]===b&&t2[(k+1)%3]===a){s2=k;break;}
if(s2<0)continue;
const d=t2[(s2+2)%3];
if(c===d)continue;
if(cross2(V[c],V[a],V[d])<=1e-8||cross2(V[d],V[b],V[c])<=1e-8)continue;
if(inCircle(V[a],V[b],V[c],V[d])<=1e-7)continue;
const adj_ca=adj[ti][(s+2)%3],adj_bc=adj[ti][(s+1)%3];
const adj_ad=adj[nb][(s2+1)%3],adj_db=adj[nb][(s2+2)%3];
tris[ti]=[c,a,d];
tris[nb]=[d,b,c];
adj[ti]=[adj_ca,adj_ad,nb];
adj[nb]=[adj_db,adj_bc,ti];
const fixNb=(other,oldT,newT)=>{
if(other<0)return;
for(let k=0;k<3;k++)if(adj[other][k]===oldT){adj[other][k]=newT;break;}
};
fixNb(adj_ad,nb,ti);
fixNb(adj_bc,ti,nb);
flips++;
changed=true;
break;
}
}
}
return{V,tris,adj,CSet,ek};
}
function pruneTerminalCaps(cdt){
const{V,tris,adj}=cdt;
const nT=tris.length;
const alive=new Uint8Array(nT).fill(1);
const pdeg=new Int8Array(nT);
const sidePoly=tris.map((t,ti)=>[0,1,2].map(s=>adj[ti][s]<0?[t[s],t[(s+1)%3]]:null));
for(let ti=0;ti<nT;ti++){
let d=0;
for(let s=0;s<3;s++)if(adj[ti][s]>=0)d++;
pdeg[ti]=d;
}
const q=[];
for(let ti=0;ti<nT;ti++)if(pdeg[ti]===1)q.push(ti);
const perpDist=(p,a,b)=>{
const dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1;
return Math.abs((p.x-a.x)*dy-(p.y-a.y)*dx) / L;
};
for(let qi=0;qi<q.length;qi++){
const ti=q[qi];
if(!alive[ti]||pdeg[ti]!==1)continue;
let sInt=-1,nb=-1;
for(let s=0;s<3;s++){
const j=adj[ti][s];
if(j>=0&&alive[j]){sInt=s;nb=j;break;}
}
if(nb<0)continue;
const t=tris[ti];
const u=t[sInt],v=t[(sInt+1)%3];
const p1=sidePoly[ti][(sInt+1)%3]||[v,t[(sInt+2)%3]];
const p2=sidePoly[ti][(sInt+2)%3]||[t[(sInt+2)%3],u];
const poly=p1.concat(p2.slice(1));
const chordL=dist(V[u],V[v]);
if(chordL<1e-6)continue;
let hMax=0,hasInnerReflex=false;
for(let k=1;k<poly.length-1;k++){
const h=perpDist(V[poly[k]],V[u],V[v]);
if(h>hMax)hMax=h;
if(V[poly[k]].reflex)hasInnerReflex=true;
}
if(hasInnerReflex)continue;
const endReflex=V[u].reflex||V[v].reflex;
const maxRatio=endReflex?0.28:0.56;
if(hMax>chordL*maxRatio)continue;
if(endReflex&&hMax>=0.55)continue;
alive[ti]=0;
pdeg[ti]=0;
pdeg[nb]--;
for(let s=0;s<3;s++){
if(adj[nb][s]===ti){
sidePoly[nb][s]=poly;
break;
}
}
if(pdeg[nb]===1)q.push(nb);
}
return{alive,pdeg,sidePoly};
}
function extractAndResolveColumns(cdt,pruned,o){
const{V,tris,adj}=cdt;
const{alive,pdeg,sidePoly}=pruned;
const nT=tris.length;
const aliveNbs=ti=>{
const out=[];
for(let s=0;s<3;s++){
const j=adj[ti][s];
if(j>=0&&alive[j])out.push({s,nb:j,u:tris[ti][s],v:tris[ti][(s+1)%3]});
}
return out;
};
const jClus=new Int32Array(nT).fill(-1);
const clusters=[];
for(let ti=0;ti<nT;ti++){
if(!alive[ti]||pdeg[ti]!==3||jClus[ti]>=0)continue;
const cid=clusters.length,list=[],st=[ti];
jClus[ti]=cid;
while(st.length){
const a=st.pop();list.push(a);
for(const e of aliveNbs(a))if(pdeg[e.nb]===3&&jClus[e.nb]<0){jClus[e.nb]=cid;st.push(e.nb);}
}
clusters.push({id:cid,tris:list});
}
const usedEdge=new Set();
const eKey2=(a,b)=>a<b?a*nT+b:b*nT+a;
const chains=[];
const traceChain=(fromT,startT,startClus)=>{
const ek0=eKey2(fromT,startT);
if(usedEdge.has(ek0))return null;
const L=[],R=[],anchors=[];
const t0=tris[startT];
let sIn=-1;
for(let s=0;s<3;s++)if(adj[startT][s]===fromT){sIn=s;break;}
if(sIn<0)return null;
let curR=t0[sIn],curL=t0[(sIn+1)%3];
L.push(V[curL]);R.push(V[curR]);
anchors.push([0,0]);
let lenL=0,lenR=0;
const pushL=p=>{const d=dist(L[L.length-1],p);if(d>1e-6){lenL+=d;L.push(p);}};
const pushR=p=>{const d=dist(R[R.length-1],p);if(d>1e-6){lenR+=d;R.push(p);}};
const addPolyL=ids=>{for(let k=1;k<ids.length;k++)pushL(V[ids[k]]);};
const addPolyR=ids=>{for(let k=ids.length-2;k>=0;k--)pushR(V[ids[k]]);};
let prevT=fromT,curT=startT;
let endClus=-1,capEnd=null;
const tList=[];
let guard=0;
while(guard++<nT+4){
usedEdge.add(eKey2(prevT,curT));
tList.push(curT);
if(pdeg[curT]===3){
endClus=jClus[curT];
break;
}
const t=tris[curT];
let se=-1;
for(let s=0;s<3;s++)if(adj[curT][s]===prevT){se=s;break;}
if(se<0)break;
const s1=(se+1)%3;
const s2=(se+2)%3;
const opp=t[s2];
if(pdeg[curT]===1){
const p1=sidePoly[curT][s1]||[curL,opp];
const p2=sidePoly[curT][s2]||[opp,curR];
capEnd=p1.concat(p2.slice(1));
break;
}
const nb1=adj[curT][s1],nb2=adj[curT][s2];
const out1=nb1>=0&&alive[nb1],out2=nb2>=0&&alive[nb2];
if(out1&&!out2){
addPolyR(sidePoly[curT][s2]||[opp,curR]);
curR=opp;
anchors.push([lenL,lenR]);
prevT=curT;curT=nb1;
}else if(out2&&!out1){
addPolyL(sidePoly[curT][s1]||[curL,opp]);
curL=opp;
anchors.push([lenL,lenR]);
prevT=curT;curT=nb2;
}else break;
}
if(capEnd&&capEnd.length>=2){
absorbCapIntoRails(capEnd,V,L,R,anchors);
}
const widths=[];
const clL=cumLen(L),clR=cumLen(R);
for(const[aL,aR]of anchors){
widths.push(dist(pointAt(L,clL,aL),pointAt(R,clR,aR)));
}
widths.sort((a,b)=>a-b);
const W=widths.length?widths[widths.length>>1]:dist(L[0],R[0]);
return{
id:chains.length,
L,R,anchors,
jA:startClus,jB:endClus,
W,closed:false,tucks:[],
tris:tList,
chordA:[t0[(sIn+1)%3],t0[sIn]],
chordB:[curL,curR],
};
};
for(let ti=0;ti<nT;ti++){
if(!alive[ti]||pdeg[ti]!==0)continue;
const poly=[];
for(let s=0;s<3;s++){
const sp=sidePoly[ti][s]||[tris[ti][s],tris[ti][(s+1)%3]];
for(let k=0;k<sp.length-1;k++)poly.push(V[sp[k]]);
}
if(poly.length>=3){
const col=compactPolyColumn(poly,chains.length);
if(col)chains.push(col);
}
}
for(const cl of clusters){
for(const ti of cl.tris){
for(const e of aliveNbs(ti)){
if(pdeg[e.nb]===3)continue;
const ch=traceChain(ti,e.nb,cl.id);
if(ch)chains.push(ch);
}
}
}
for(let ti=0;ti<nT;ti++){
if(!alive[ti]||pdeg[ti]!==1)continue;
const nbs=aliveNbs(ti);
if(!nbs.length)continue;
const e=nbs[0];
if(usedEdge.has(eKey2(ti,e.nb)))continue;
const ch=traceChain(ti,e.nb,-1);
if(!ch)continue;
const sInt=e.s,t=tris[ti];
const s1=(sInt+1)%3,s2=(sInt+2)%3;
const p1=sidePoly[ti][s1]||[t[s1],t[s2]];
const p2=sidePoly[ti][s2]||[t[s2],t[sInt]];
const capStart=p1.concat(p2.slice(1)).reverse();
ch.L.reverse();ch.R.reverse();
const tL=cumLen(ch.L).pop(),tR=cumLen(ch.R).pop();
ch.anchors=ch.anchors.reverse().map(([a,b])=>[tL-a,tR-b]);
absorbCapIntoRails(capStart,V,ch.L,ch.R,ch.anchors);
ch.L.reverse();ch.R.reverse();
const tL2=cumLen(ch.L).pop(),tR2=cumLen(ch.R).pop();
ch.anchors=ch.anchors.reverse().map(([a,b])=>[tL2-a,tR2-b]);
chains.push(ch);
}
for(let ti=0;ti<nT;ti++){
if(!alive[ti]||pdeg[ti]!==2)continue;
const nbs=aliveNbs(ti);
if(nbs.length!==2||usedEdge.has(eKey2(ti,nbs[0].nb)))continue;
const L=[],R=[],anchors=[];
const t0=tris[ti];
let sIn=nbs[1].s;
let curR=t0[sIn],curL=t0[(sIn+1)%3];
L.push(V[curL]);R.push(V[curR]);anchors.push([0,0]);
let lenL=0,lenR=0;
const pushL=p=>{const d=dist(L[L.length-1],p);if(d>1e-6){lenL+=d;L.push(p);}};
const pushR=p=>{const d=dist(R[R.length-1],p);if(d>1e-6){lenR+=d;R.push(p);}};
let prevT=nbs[1].nb,curT=ti,guard=0;
while(guard++<nT+4){
usedEdge.add(eKey2(prevT,curT));
const t=tris[curT];
let se=-1;
for(let s=0;s<3;s++)if(adj[curT][s]===prevT){se=s;break;}
if(se<0)break;
const s1=(se+1)%3,s2=(se+2)%3,opp=t[s2];
const nb1=adj[curT][s1],nb2=adj[curT][s2];
const out1=nb1>=0&&alive[nb1],out2=nb2>=0&&alive[nb2];
if(out1&&!out2){
const sp=sidePoly[curT][s2]||[opp,curR];
for(let k=sp.length-2;k>=0;k--)pushR(V[sp[k]]);
curR=opp;anchors.push([lenL,lenR]);
prevT=curT;curT=nb1;
}else if(out2&&!out1){
const sp=sidePoly[curT][s1]||[curL,opp];
for(let k=1;k<sp.length;k++)pushL(V[sp[k]]);
curL=opp;anchors.push([lenL,lenR]);
prevT=curT;curT=nb2;
}else break;
if(curT===ti){usedEdge.add(eKey2(prevT,curT));break;}
}
if(L.length>=3&&R.length>=3){
const clL=cumLen(L),clR=cumLen(R);
const ws=anchors.map(([a,b])=>dist(pointAt(L,clL,a),pointAt(R,clR,b))).sort((a,b)=>a-b);
chains.push({id:chains.length,L,R,anchors,jA:-1,jB:-1,W:ws[ws.length>>1]||2,closed:true,tucks:[]});
}
}
if(!chains.length)return null;
let live=chains.slice();
const endVec=(ch,atA)=>{
const clL=cumLen(ch.L),clR=cumLen(ch.R),LL=clL[clL.length-1],LR=clR[clR.length-1];
const back=Math.min(Math.max(1.2,ch.W*1.1),Math.min(LL,LR)*0.95);
const midAt=f=>{
const pL=pointAt(ch.L,clL,f*LL),pR=pointAt(ch.R,clR,f*LR);
return{x:(pL.x+pR.x)*0.5,y:(pL.y+pR.y)*0.5};
};
const ePt=midAt(atA?0:1);
const fBack=Math.max(0.05,Math.min(0.95,back / Math.max(0.1,Math.max(LL,LR))));
const iPt=midAt(atA?fBack:1-fBack);
const dx=ePt.x-iPt.x,dy=ePt.y-iPt.y,l=Math.hypot(dx,dy)||1;
return{ux:dx / l,uy:dy / l,pt:ePt,len:Math.max(LL,LR)};
};
const reverseChain=ch=>{
ch.L.reverse();ch.R.reverse();
const tL=cumLen(ch.L).pop(),tR=cumLen(ch.R).pop();
ch.anchors=ch.anchors.reverse().map(([a,b])=>[tL-a,tR-b]);
const tmp=ch.L;ch.L=ch.R;ch.R=tmp;
ch.anchors=ch.anchors.map(([a,b])=>[b,a]);
const tj=ch.jA;ch.jA=ch.jB;ch.jB=tj;
for(const tk of ch.tucks)tk.end=tk.end==="a"?"b":"a";
};
const mergePair=(A,atA,B,atB)=>{
if(atA)reverseChain(A);
if(!atB)reverseChain(B);
const aL=A.L[A.L.length-1],aR=A.R[A.R.length-1];
const bL=B.L[0],bR=B.R[0];
if(dist(aL,bR)+dist(aR,bL)<dist(aL,bL)+dist(aR,bR)){
const tmp=B.L;B.L=B.R;B.R=tmp;
B.anchors=B.anchors.map(([x,y])=>[y,x]);
}
const offL=cumLen(A.L).pop()+dist(A.L[A.L.length-1],B.L[0]);
const offR=cumLen(A.R).pop()+dist(A.R[A.R.length-1],B.R[0]);
const L=A.L.concat(B.L);
const R=A.R.concat(B.R);
const anchors=A.anchors.concat(B.anchors.map(([a,b])=>[offL+a,offR+b]));
return{
id:A.id,L,R,anchors,
jA:A.jA,jB:B.jB,
W:(A.W+B.W)*0.5,
closed:false,
tucks:A.tucks.concat(B.tucks.map(t=>({...t}))),
};
};
const clusMain=new Map();
for(const cl of clusters){
for(let guard=0;guard<8;guard++){
const ends=[];
for(const ch of live){
if(ch.closed)continue;
if(ch.jA===cl.id)ends.push({ch,atA:true,v:endVec(ch,true)});
if(ch.jB===cl.id)ends.push({ch,atA:false,v:endVec(ch,false)});
}
if(ends.length<2)break;
let best=null,bestScore=-0.74;
for(let i=0;i<ends.length;i++){
for(let j=i+1;j<ends.length;j++){
const a=ends[i],b=ends[j];
if(a.ch===b.ch)continue;
const dot=a.v.ux*b.v.ux+a.v.uy*b.v.uy;
if(dot>=bestScore)continue;
if(Math.max(a.ch.W,b.ch.W)>1.75*Math.min(a.ch.W,b.ch.W))continue;
bestScore=dot;
best=[a,b];
}
}
if(!best)break;
const[E1,E2]=best;
const merged=mergePair(E1.ch,E1.atA,E2.ch,E2.atA);
live=live.filter(c=>c!==E1.ch&&c!==E2.ch);
live.push(merged);
if(!clusMain.has(cl.id))clusMain.set(cl.id,merged);
}
}
const extendEnd=(ch,atA,dx,dy,distMM)=>{
if(distMM<=0.02)return;
if(atA){
const pL={x:ch.L[0].x+dx*distMM,y:ch.L[0].y+dy*distMM};
const pR={x:ch.R[0].x+dx*distMM,y:ch.R[0].y+dy*distMM};
ch.L.unshift(pL);ch.R.unshift(pR);
ch.anchors=[[0,0]].concat(ch.anchors.map(([a,b])=>[a+distMM,b+distMM]));
}else{
const l0=ch.L[ch.L.length-1],r0=ch.R[ch.R.length-1];
const pL={x:l0.x+dx*distMM,y:l0.y+dy*distMM};
const pR={x:r0.x+dx*distMM,y:r0.y+dy*distMM};
const tL=cumLen(ch.L).pop()+distMM,tR=cumLen(ch.R).pop()+distMM;
ch.L.push(pL);ch.R.push(pR);
ch.anchors.push([tL,tR]);
}
};
for(const cl of clusters){
const ends=[];
for(const ch of live){
if(ch.closed)continue;
if(ch.jA===cl.id)ends.push({ch,atA:true,v:endVec(ch,true)});
if(ch.jB===cl.id)ends.push({ch,atA:false,v:endVec(ch,false)});
}
if(!ends.length)continue;
const cVerts=[];
for(const ti of cl.tris){
const t=tris[ti];
for(let s=0;s<3;s++){
const sp=sidePoly[ti][s];
if(sp)for(const vid of sp)cVerts.push(V[vid]);
else cVerts.push(V[t[s]]);
}
}
const main=clusMain.get(cl.id);
let cornerEnds=ends;
if(!main&&ends.length>2){
const longE=ends.filter(e=>e.v.len>=Math.max(2.0,e.ch.W*1.3));
const shortE=ends.filter(e=>e.v.len<Math.max(2.0,e.ch.W*1.3)&&(e.atA?e.ch.jB<0:e.ch.jA<0));
if(longE.length===2&&longE.length+shortE.length===ends.length){
for(const se of shortE)live=live.filter(c=>c!==se.ch);
cornerEnds=longE;
}
}
if(main){
for(const E of ends){
const tuck=Math.min(0.60,Math.max(0.35,0.45*main.W));
extendEnd(E.ch,E.atA,E.v.ux,E.v.uy,tuck);
const endPt=E.atA
?{x:(E.ch.L[0].x+E.ch.R[0].x)*0.5,y:(E.ch.L[0].y+E.ch.R[0].y)*0.5}
:{x:(E.ch.L[E.ch.L.length-1].x+E.ch.R[E.ch.R.length-1].x)*0.5,y:(E.ch.L[E.ch.L.length-1].y+E.ch.R[E.ch.R.length-1].y)*0.5};
E.ch.tucks.push({end:E.atA?"a":"b",T:endPt,targetId:main.id,w:main.W});
}
}else if(cornerEnds.length===2){
const[E1,E2]=cornerEnds;
const dot=Math.max(-1,Math.min(1,E1.v.ux*E2.v.ux+E1.v.uy*E2.v.uy));
const armAngle=Math.acos(dot);
if(armAngle>=1.05){
const s1=E1.v.len+Math.abs(E1.v.uy)*3;
const s2=E2.v.len+Math.abs(E2.v.uy)*3;
const dom=s1>=s2?E1:E2,sub=dom===E1?E2:E1;
let reach=0;
for(const q of cVerts){
const p=(q.x-dom.v.pt.x)*dom.v.ux+(q.y-dom.v.pt.y)*dom.v.uy;
if(p>reach)reach=p;
}
reach=Math.min(reach,dom.ch.W*1.4+0.4);
extendEnd(dom.ch,dom.atA,dom.v.ux,dom.v.uy,reach);
const tuck=Math.min(0.60,Math.max(0.35,0.45*dom.ch.W));
extendEnd(sub.ch,sub.atA,sub.v.ux,sub.v.uy,tuck);
const endPt=sub.atA
?{x:(sub.ch.L[0].x+sub.ch.R[0].x)*0.5,y:(sub.ch.L[0].y+sub.ch.R[0].y)*0.5}
:{x:(sub.ch.L[sub.ch.L.length-1].x+sub.ch.R[sub.ch.R.length-1].x)*0.5,y:(sub.ch.L[sub.ch.L.length-1].y+sub.ch.R[sub.ch.R.length-1].y)*0.5};
sub.ch.tucks.push({end:sub.atA?"a":"b",T:endPt,targetId:dom.ch.id,w:dom.ch.W});
}else{
const bx=E1.v.ux+E2.v.ux,by=E1.v.uy+E2.v.uy,bl=Math.hypot(bx,by)||1;
const bux=bx / bl,buy=by / bl;
let tip=cVerts[0],bestP=-Infinity;
for(const q of cVerts){
const p=(q.x-E1.v.pt.x)*bux+(q.y-E1.v.pt.y)*buy;
if(p>bestP){bestP=p;tip=q;}
}
const dom=E1.v.len>=E2.v.len?E1:E2,sub=dom===E1?E2:E1;
const reachOf=E=>Math.max(0,Math.min(E.ch.W*1.15,(tip.x-E.v.pt.x)*E.v.ux+(tip.y-E.v.pt.y)*E.v.uy));
const rDom=reachOf(dom);
if(rDom>0.05){
extendEnd(dom.ch,dom.atA,dom.v.ux,dom.v.uy,rDom*0.95);
const eL=dom.atA?dom.ch.L[0]:dom.ch.L[dom.ch.L.length-1];
const eR=dom.atA?dom.ch.R[0]:dom.ch.R[dom.ch.R.length-1];
const near=dist(eL,tip)<dist(eR,tip)?eL:eR;
if(dist(near,tip)<=dom.ch.W*0.9+0.4){near.x=tip.x;near.y=tip.y;}
}
const rSub=Math.min(reachOf(sub)*0.72+0.3,sub.ch.W*1.05);
extendEnd(sub.ch,sub.atA,sub.v.ux,sub.v.uy,rSub);
const endPt=sub.atA
?{x:(sub.ch.L[0].x+sub.ch.R[0].x)*0.5,y:(sub.ch.L[0].y+sub.ch.R[0].y)*0.5}
:{x:(sub.ch.L[sub.ch.L.length-1].x+sub.ch.R[sub.ch.R.length-1].x)*0.5,y:(sub.ch.L[sub.ch.L.length-1].y+sub.ch.R[sub.ch.R.length-1].y)*0.5};
sub.ch.tucks.push({end:sub.atA?"a":"b",T:endPt,targetId:dom.ch.id,w:dom.ch.W});
}
if(!E1.ch.group&&!E2.ch.group){
const midPts=ch=>{
const clL=cumLen(ch.L),clR=cumLen(ch.R),LL=clL[clL.length-1],LR=clR[clR.length-1];
const m=Math.max(4,Math.round(Math.max(LL,LR) / 0.4));
const out=[];
for(let i=0;i<=m;i++){
const pL=pointAt(ch.L,clL,LL*i / m),pR=pointAt(ch.R,clR,LR*i / m);
out.push({x:(pL.x+pR.x)*0.5,y:(pL.y+pR.y)*0.5});
}
return out;
};
if(E1.atA)reverseChain(E1.ch);
if(!E2.atA)reverseChain(E2.ch);
const p1=midPts(E1.ch),p2=midPts(E2.ch);
const group={pts:p1.concat(p2),W:(E1.ch.W+E2.ch.W)*0.5,nSeg:2};
E1.ch.group=group;E1.ch.seg=0;E1.ch.nSeg=2;E1.ch.ka="tip";E1.ch.kb="corner";
E2.ch.group=group;E2.ch.seg=1;E2.ch.nSeg=2;E2.ch.ka="butt";E2.ch.kb="tip";
}
}else{
ends.sort((a,b)=>b.v.len-a.v.len);
const dom=ends[0];
let reach=0;
for(const q of cVerts){
const p=(q.x-dom.v.pt.x)*dom.v.ux+(q.y-dom.v.pt.y)*dom.v.uy;
if(p>reach)reach=p;
}
extendEnd(dom.ch,dom.atA,dom.v.ux,dom.v.uy,Math.min(reach,dom.ch.W*1.2));
for(let k=1;k<ends.length;k++){
const sub=ends[k];
const tuck=Math.min(0.55,Math.max(0.30,0.45*dom.ch.W));
extendEnd(sub.ch,sub.atA,sub.v.ux,sub.v.uy,tuck);
const endPt=sub.atA
?{x:(sub.ch.L[0].x+sub.ch.R[0].x)*0.5,y:(sub.ch.L[0].y+sub.ch.R[0].y)*0.5}
:{x:(sub.ch.L[sub.ch.L.length-1].x+sub.ch.R[sub.ch.R.length-1].x)*0.5,y:(sub.ch.L[sub.ch.L.length-1].y+sub.ch.R[sub.ch.R.length-1].y)*0.5};
sub.ch.tucks.push({end:sub.atA?"a":"b",T:endPt,targetId:dom.ch.id,w:dom.ch.W});
}
}
}
const finalCols=[];
for(const ch of live){
if(ch.closed){finalCols.push(ch);continue;}
const splits=splitSharpChainCorners(ch);
finalCols.push(...splits);
}
const endPos=(ch,atA)=>atA
?{x:(ch.L[0].x+ch.R[0].x)*0.5,y:(ch.L[0].y+ch.R[0].y)*0.5}
:{x:(ch.L[ch.L.length-1].x+ch.R[ch.R.length-1].x)*0.5,y:(ch.L[ch.L.length-1].y+ch.R[ch.R.length-1].y)*0.5};
const midLine=ch=>{
const clL=cumLen(ch.L),clR=cumLen(ch.R),LL=clL[clL.length-1],LR=clR[clR.length-1];
const m=Math.max(4,Math.round(Math.max(LL,LR) / 0.4));
const out=[];
for(let i=0;i<=m;i++){
const pL=pointAt(ch.L,clL,LL*i / m),pR=pointAt(ch.R,clR,LR*i / m);
out.push({x:(pL.x+pR.x)*0.5,y:(pL.y+pR.y)*0.5});
}
return out;
};
const allEnds=[];
for(const ch of finalCols){
if(ch.closed||ch.group)continue;
allEnds.push({ch,atA:true,p:endPos(ch,true)},{ch,atA:false,p:endPos(ch,false)});
}
for(let i=0;i<allEnds.length;i++){
const A=allEnds[i];
if(A.ch.group)continue;
const rad=Math.max(1.8,A.ch.W*1.15);
const near=allEnds.filter(E=>E.ch!==A.ch&&dist(E.p,A.p)<=Math.max(rad,E.ch.W*1.15));
if(near.length!==1)continue;
const B=near[0];
if(B.ch.group)continue;
const nearB=allEnds.filter(E=>E.ch!==B.ch&&dist(E.p,B.p)<=Math.max(1.8,B.ch.W*1.15));
if(nearB.length!==1||nearB[0].ch!==A.ch)continue;
if(A.atA)reverseChain(A.ch);
if(!B.atA)reverseChain(B.ch);
const p1=midLine(A.ch),p2=midLine(B.ch);
const group={pts:p1.concat(p2),W:(A.ch.W+B.ch.W)*0.5,nSeg:2};
A.ch.group=group;A.ch.seg=0;A.ch.nSeg=2;A.ch.ka="tip";A.ch.kb="corner";
B.ch.group=group;B.ch.seg=1;B.ch.nSeg=2;B.ch.ka="butt";B.ch.kb="tip";
}
return finalCols;
}
function absorbCapIntoRails(capIds,V,L,R,anchors){
const pts=capIds.map(id=>V[id]);
if(pts.length<=2)return;
const pL=L[L.length-1],pR=R[R.length-1];
if(dist(pts[0],pR)+dist(pts[pts.length-1],pL)<dist(pts[0],pL)+dist(pts[pts.length-1],pR)){
pts.reverse();
}
const mid={x:(pL.x+pR.x)*0.5,y:(pL.y+pR.y)*0.5};
const chordL=dist(pL,pR)||1;
let ux=0,uy=0;
const clL0=cumLen(L),clR0=cumLen(R);
const LL0=clL0[clL0.length-1],LR0=clR0[clR0.length-1];
const back=Math.min(Math.max(0.8,chordL*0.8),Math.max(LL0,LR0));
if(back>=0.3){
const bL=pointAt(L,clL0,Math.max(0,LL0-back));
const bR=pointAt(R,clR0,Math.max(0,LR0-back));
const bMid={x:(bL.x+bR.x)*0.5,y:(bL.y+bR.y)*0.5};
const dx=mid.x-bMid.x,dy=mid.y-bMid.y,dl=Math.hypot(dx,dy);
if(dl>0.15){ux=dx / dl;uy=dy / dl;}
}
if(!ux&&!uy){
ux=-(pR.y-pL.y) / chordL;uy=(pR.x-pL.x) / chordL;
let cx=0,cy=0;
for(const q of pts){cx+=q.x / pts.length;cy+=q.y / pts.length;}
if((cx-mid.x)*ux+(cy-mid.y)*uy<0){ux=-ux;uy=-uy;}
}
const projs=pts.map(q=>(q.x-mid.x)*ux+(q.y-mid.y)*uy);
let maxP=-Infinity;
for(const pr of projs)if(pr>maxP)maxP=pr;
const minEnd=Math.min(projs[0],projs[pts.length-1]);
if(maxP-minEnd<=0.05)return;
const tol=Math.max(0.14,Math.min(0.32,(maxP-minEnd)*0.20));
let kL=0,kR=pts.length-1;
for(let k=0;k<pts.length;k++){if(projs[k]>=maxP-tol){kL=k;break;}}
for(let k=pts.length-1;k>=0;k--){if(projs[k]>=maxP-tol){kR=k;break;}}
let lenL=LL0,lenR=LR0;
if(kL===kR&&kL>0&&kL<pts.length-1){
for(let k=1;k<=kL;k++){
const d=dist(L[L.length-1],pts[k]);
if(d>1e-6){lenL+=d;L.push(pts[k]);}
}
for(let k=pts.length-2;k>=kR;k--){
const d=dist(R[R.length-1],pts[k]);
if(d>1e-6){lenR+=d;R.push(pts[k]);}
}
anchors.push([lenL,lenR]);
}else if(kL<kR){
for(let k=1;k<=kL;k++){
const d=dist(L[L.length-1],pts[k]);
if(d>1e-6){lenL+=d;L.push(pts[k]);}
}
for(let k=pts.length-2;k>=kR;k--){
const d=dist(R[R.length-1],pts[k]);
if(d>1e-6){lenR+=d;R.push(pts[k]);}
}
anchors.push([lenL,lenR]);
}
}
function compactPolyColumn(poly,id){
let cx=0,cy=0;
for(const p of poly){cx+=p.x / poly.length;cy+=p.y / poly.length;}
let sxx=0,syy=0,sxy=0;
for(const p of poly){const dx=p.x-cx,dy=p.y-cy;sxx+=dx*dx;syy+=dy*dy;sxy+=dx*dy;}
const ang=0.5*Math.atan2(2*sxy,sxx-syy);
const ux=Math.cos(ang),uy=Math.sin(ang);
const nx=-uy,ny=ux;
let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
for(const p of poly){
const u=(p.x-cx)*ux+(p.y-cy)*uy;
const v=(p.x-cx)*nx+(p.y-cy)*ny;
if(u<u0)u0=u;if(u>u1)u1=u;
if(v<v0)v0=v;if(v>v1)v1=v;
}
const len=u1-u0,W=v1-v0;
if(len<0.25||W<0.25)return null;
const steps=Math.max(4,Math.ceil(len / 0.35));
const L=[],R=[],anchors=[];
let lenL=0,lenR=0;
for(let k=0;k<=steps;k++){
const u=u0+(u1-u0)*k / steps;
let vmin=Infinity,vmax=-Infinity;
for(let i=0;i<poly.length;i++){
const a=poly[i],b=poly[(i+1)%poly.length];
const ua=(a.x-cx)*ux+(a.y-cy)*uy,ub=(b.x-cx)*ux+(b.y-cy)*uy;
if((ua<=u&&ub>=u)||(ub<=u&&ua>=u)){
const du=ub-ua,f=Math.abs(du)>1e-9?(u-ua) / du:0.5;
const x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
const v=(x-cx)*nx+(y-cy)*ny;
if(v<vmin)vmin=v;if(v>vmax)vmax=v;
}
}
if(!isFinite(vmin)||vmax-vmin<0.15)continue;
const pL={x:cx+ux*u+nx*vmax,y:cy+uy*u+ny*vmax};
const pR={x:cx+ux*u+nx*vmin,y:cy+uy*u+ny*vmin};
if(L.length){lenL+=dist(L[L.length-1],pL);lenR+=dist(R[R.length-1],pR);}
L.push(pL);R.push(pR);anchors.push([lenL,lenR]);
}
return L.length>=2?{id,L,R,anchors,jA:-1,jB:-1,W,closed:false,tucks:[]}:null;
}
function splitSharpChainCorners(ch){
const clL=cumLen(ch.L),clR=cumLen(ch.R),LL=clL[clL.length-1],LR=clR[clR.length-1];
if(Math.min(LL,LR)<Math.max(2.5,ch.W*1.4))return[ch];
const n=Math.max(8,Math.round(Math.max(LL,LR) / 0.35));
const C=[];
for(let i=0;i<=n;i++){
const f=i / n;
const pL=pointAt(ch.L,clL,f*LL),pR=pointAt(ch.R,clR,f*LR);
C.push({x:(pL.x+pR.x)*0.5,y:(pL.y+pR.y)*0.5,f});
}
const win=Math.max(2,Math.round(Math.max(0.9,ch.W*0.55) / 0.35));
if(C.length<=2*win+3)return[ch];
const ang=C.map((p,i)=>{
if(i<win||i>C.length-1-win)return 0;
const a=C[i-win],b=C[i+win];
const u1x=p.x-a.x,u1y=p.y-a.y,l1=Math.hypot(u1x,u1y)||1;
const u2x=b.x-p.x,u2y=b.y-p.y,l2=Math.hypot(u2x,u2y)||1;
const dot=Math.max(-1,Math.min(1,(u1x*u2x+u1y*u2y) / (l1*l2)));
return Math.acos(dot);
});
const cuts=[];
for(let i=win;i<=C.length-1-win;i++){
if(ang[i]<1.18)continue;
let peak=true;
for(let j=i-win;j<=i+win;j++)if(ang[j]>ang[i]){peak=false;break;}
if(peak&&(!cuts.length||i-cuts[cuts.length-1]>win*1.5))cuts.push(i);
}
if(!cuts.length)return[ch];
const bounds=[0,...cuts.map(i=>C[i].f),1];
const slicePoly=(P,cl,s0,s1)=>{
const out=[pointAt(P,cl,s0)];
for(let i=1;i<P.length-1;i++)if(cl[i]>s0+1e-4&&cl[i]<s1-1e-4)out.push(P[i]);
out.push(pointAt(P,cl,s1));
return out;
};
const pieces=[];
for(let k=0;k<bounds.length-1;k++){
const f0=bounds[k],f1=bounds[k+1];
const pL=slicePoly(ch.L,clL,f0*LL,f1*LL);
const pR=slicePoly(ch.R,clR,f0*LR,f1*LR);
const plL=cumLen(pL).pop(),plR=cumLen(pR).pop();
if(Math.max(plL,plR)<0.35)continue;
const pAnc=[[0,0]];
const sL0=f0*LL,sL1=f1*LL,sR0=f0*LR,sR1=f1*LR;
for(const[aL,aR]of ch.anchors){
if(aL>sL0+0.05&&aL<sL1-0.05&&aR>sR0+0.05&&aR<sR1-0.05){
pAnc.push([aL-sL0,aR-sR0]);
}
}
pAnc.push([plL,plR]);
const tks=[];
if(k===0)for(const t of ch.tucks)if(t.end==="a")tks.push(t);
if(k===bounds.length-2)for(const t of ch.tucks)if(t.end==="b")tks.push(t);
pieces.push({id:ch.id*100+k,L:pL,R:pR,anchors:pAnc,jA:-1,jB:-1,W:ch.W,closed:false,tucks:tks});
}
if(pieces.length>=2){
const group={pts:C.map(q=>({x:q.x,y:q.y})),W:ch.W,nSeg:pieces.length};
pieces.forEach((pc,k)=>{
pc.group=group;pc.seg=k;pc.nSeg=pieces.length;
pc.ka=k===0?"tip":"butt";
pc.kb=k===pieces.length-1?"tip":"corner";
});
}
return pieces.length?pieces:[ch];
}
function projectWindow(P,cl,q,lo,hi){
let bestS=lo,bestD=Infinity;
for(let i=1;i<P.length;i++){
const s0=cl[i-1],s1=cl[i];
if(s1<lo-1e-6||s0>hi+1e-6)continue;
const a=P[i-1],b=P[i],dx=b.x-a.x,dy=b.y-a.y,L2=dx*dx+dy*dy;
if(L2<1e-12)continue;
let t=((q.x-a.x)*dx+(q.y-a.y)*dy) / L2;
const tMin=Math.max(0,(lo-s0) / Math.sqrt(L2));
const tMax=Math.min(1,(hi-s0) / Math.sqrt(L2));
t=Math.max(tMin,Math.min(tMax,t));
const d=Math.hypot(a.x+dx*t-q.x,a.y+dy*t-q.y);
if(d<bestD){bestD=d;bestS=s0+t*Math.sqrt(L2);}
}
return bestS;
}
function sampleContourRails(col,ss,o){
const{L,R}=col;
if(!L||!R||L.length<2||R.length<2)return null;
const clL=cumLen(L),clR=cumLen(R);
const LL=clL[clL.length-1],LR=clR[clR.length-1];
if(Math.max(LL,LR)<Math.max(0.25,ss*0.5))return null;
const raw=(col.anchors&&col.anchors.length>=2)?col.anchors:[[0,0],[LL,LR]];
const spineRaw=[];
for(const[a,b]of raw){
const pL=pointAt(L,clL,Math.max(0,Math.min(LL,a)));
const pR=pointAt(R,clR,Math.max(0,Math.min(LR,b)));
const m={x:(pL.x+pR.x)*0.5,y:(pL.y+pR.y)*0.5};
if(!spineRaw.length||dist(spineRaw[spineRaw.length-1],m)>0.08)spineRaw.push(m);
}
if(spineRaw.length<2){
spineRaw.length=0;
spineRaw.push(
{x:(L[0].x+R[0].x)*0.5,y:(L[0].y+R[0].y)*0.5},
{x:(L[L.length-1].x+R[R.length-1].x)*0.5,y:(L[L.length-1].y+R[R.length-1].y)*0.5}
);
}
let anc=[[0,0]];
const spCl=cumLen(spineRaw),spLen=spCl[spCl.length-1];
const nSpan=Math.max(1,Math.round(spLen / Math.max(0.8,Math.min(1.6,(col.W||2.5)*0.6))));
if(nSpan>=2&&spLen>0.6){
const S=[];
for(let k=0;k<=nSpan;k++)S.push(pointAt(spineRaw,spCl,spLen*k / nSpan));
for(let pass=0;pass<2&&S.length>2;pass++){
for(let i=1;i<S.length-1;i++){
S[i]={x:(S[i-1].x+2*S[i].x+S[i+1].x)*0.25,y:(S[i-1].y+2*S[i].y+S[i+1].y)*0.25};
}
}
const win=Math.max(2.0,(col.W||2.5)*1.4);
let prevL=0,prevR=0;
for(let k=1;k<S.length-1;k++){
const expL=LL*k / nSpan,expR=LR*k / nSpan;
const sL=projectWindow(L,clL,S[k],Math.max(prevL,expL-win),Math.min(LL,expL+win));
const sR=projectWindow(R,clR,S[k],Math.max(prevR,expR-win),Math.min(LR,expR+win));
if(sL>=prevL+0.05&&sR>=prevR+0.05&&sL<=LL-0.05&&sR<=LR-0.05){
anc.push([sL,sR]);
prevL=sL;prevR=sR;
}
}
}
anc.push([LL,LR]);
const pairs=[];
let rem=0;
for(let k=0;k<anc.length-1;k++){
const aL=anc[k][0],aR=anc[k][1],bL=anc[k+1][0],bR=anc[k+1][1];
const dL=bL-aL,dR=bR-aR,dMax=Math.max(dL,dR);
if(dMax<1e-6)continue;
if(pairs.length===0){
pairs.push([pointAt(L,clL,aL),pointAt(R,clR,aR)]);
}
let s=ss-rem;
while(s<=dMax+1e-9){
const f=Math.max(0,Math.min(1,s / dMax));
pairs.push([pointAt(L,clL,aL+dL*f),pointAt(R,clR,aR+dR*f)]);
s+=ss;
}
rem=dMax-(s-ss);
}
const endL=pointAt(L,clL,LL),endR=pointAt(R,clR,LR);
const tail=pairs[pairs.length-1];
if(!tail||Math.max(dist(endL,tail[0]),dist(endR,tail[1]))>ss*0.35){
pairs.push([endL,endR]);
}
if(pairs.length<2)return null;
const rails=[];
for(let i=0;i<pairs.length;i++){
const pL=pairs[i][0],pR=pairs[i][1];
const dx=pL.x-pR.x,dy=pL.y-pR.y,w=Math.hypot(dx,dy);
if(w<0.15)continue;
const nx=dx / w,ny=dy / w,hw=w*0.5;
const p={x:(pL.x+pR.x)*0.5,y:(pL.y+pR.y)*0.5};
let fan=false;
if(rails.length>=2){
const p2=rails[rails.length-2];
const stepL=dist(pL,p2.L),stepR=dist(pR,p2.R);
if(Math.min(stepL,stepR)<ss*1.3&&Math.max(stepL,stepR)>ss*1.6)fan=true;
}
rails.push({p,nx,ny,tl:hw,tr:hw,L:pL,R:pR,fan});
}
return rails.length>=2?rails:null;
}
function patchGaps(C){
const{w,h,m,covered,pxmm,o}=C;
const gap=new Uint8Array(w*h);
for(let i=0;i<gap.length;i++)gap[i]=m[i]&&!covered[i]?1:0;
const g2=despeckle(erode(gap,w,h,1),w,h,Math.max(6,Math.round(0.25 / (pxmm*pxmm))));
let pre=[];
if(g2.some(v=>v)){
const grown=new Uint8Array(w*h);
for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x;if(m[i]&&(g2[i]||g2[i-1]||g2[i+1]||g2[i-w]||g2[i+w]))grown[i]=1;}
const pa=o.patchAngle||45;
for(const comp of components(grown,w,h)){
const bw=(comp.x1-comp.x0+1)*pxmm,bh=(comp.y1-comp.y0+1)*pxmm;
const offX=comp.x0-1,offY=comp.y0-1,cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3;
const cm=new Uint8Array(cw*ch);for(const i of comp.idx)cm[((i / w|0)-offY)*cw+(i%w)-offX]=1;
if(Math.min(bw,bh)<=Math.min(6,o.shapeMax||o.maxSatin)){
for(const set of satinStitches(cm,cw,ch,pxmm,{angle:"auto",spacing:o.spacing,pull:o.pull*0.5,cut:o.cut,seam:o.seam,width:Math.min(bw,bh),underlay:o.underlay,maxSatin:o.maxSatin,offX,offY,pic:o.pic})){for(const v of set)v.patch=true;pre.push(set);}
continue;
}
const fsp=o.fillSpacing||0.25;
let f=fillStitches(cm,cw,ch,pxmm,{angle:pa,spacing:fsp,stitchLen:2.5,pull:0.1,minRun:0.25,offX,offY});
if(o.underlay){
const um=ulErode(cm,cw,ch,pxmm);
const u=fillStitches(um,cw,ch,pxmm,{angle:pa+90,spacing:ulSpacing(fsp),stitchLen:ULK.len,pull:0,minRun:0.4,offX,offY});
if(u.length){const near=nearestEnd(u);f=f.map(set=>set.map(v=>{const out=near(v[0]).concat(v);out.noReverse=true;return out;}));}
}
if(o.units)for(const set of f)for(const v of set)v.patch=true;
pre.push(...f);
}
}
return pre;
}
function strokeSatin(m,w,h,pxmm,o){
const D=distanceMap(m,w,h);
const DR=o.drawn&&o.drawn.length?o.drawn:null,fpAll=DR?new Uint8Array(w*h):null;
if(DR)for(const d of DR)for(let i=0;i<fpAll.length;i++)if(d.fp[i])fpAll[i]=1;
const{underDrawn,outside}=drawnOver({pxmm,w,h,fpAll});
const cp=compactPieces({o,m,w,h,pxmm,D,underDrawn}),compact=cp.compact;m=cp.m;
const ss=o.spacing / 2,top=[],underlays=[],covered=new Uint8Array(w*h);
const C={m,w,h,pxmm,o,D,ss,top,underlays,covered,fpAll};
const cover=coverer(C);
const satinPass=satinPasser(C);
for(let rails of compact){
rails=editColumn(rails,false,o,null);
const v1=satinPass(rails),v2=satinPass(rails.slice().reverse());
v1.col=v2.col={rails,satinPass};
top.push(joinTag(columnUnit(rails,v1,v2,o),rails.jn));
}
const clipDrawn=drawnClipper(C);
const emitRails=railEmitter(C,{satinPass,cover});
const run=o.cols?(o.cols.runs=(o.cols.runs||0)+1):0;
const groupTags=new Map();
const makeContourBTag=(pts,avgW,closed,bi,nSeg)=>{
const bcl=cumLen(pts),blen=bcl[bcl.length-1];
if(!(blen>0.3))return null;
let k=1;while(k<pts.length-1&&bcl[k]<blen / 2)k++;
const f=bcl[k]-bcl[k-1]>0?(blen / 2-bcl[k-1]) / (bcl[k]-bcl[k-1]):0;
const bat={x:Math.round((pts[k-1].x+(pts[k].x-pts[k-1].x)*f)*1000) / 1000,y:Math.round((pts[k-1].y+(pts[k].y-pts[k-1].y)*f)*1000) / 1000};
const tOf=q=>{
let bi2=0,bd=Infinity,bu=0;
for(let i=0;i<pts.length-1;i++){
const a=pts[i],c=pts[i+1],vx=c.x-a.x,vy=c.y-a.y,L2=vx*vx+vy*vy;
const u=L2>1e-12?Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / L2)):0;
const d=Math.hypot(a.x+vx*u-q.x,a.y+vy*u-q.y);
if(d<bd){bd=d;bi2=i;bu=u;}
}
return(bcl[bi2]+(bcl[bi2+1]-bcl[bi2])*bu) / blen;
};
const tag={br:run+".c"+bi,bat,blen:Math.round(blen*1000) / 1000,tOf,nSeg};
let e=null,ei=-1,bd=Infinity;
(o.cols.edits||[]).forEach((ed,j)=>{
if(!ed||!ed.bat||o.cols.used.has(j)||(ed.label!=null&&ed.label!==o.cols.label))return;
const d=dist(ed.bat,bat);
if(d<bd&&d<Math.max(0.8,0.4*avgW)&&(!ed.blen||Math.abs(ed.blen-blen)<0.35*ed.blen+1)){bd=d;e=ed;ei=j;}
});
if(e){
o.cols.used.add(ei);
const ws=Math.max(0.3,Math.min(3,+e.w||1)),S=[];
let at0=-1;pts.forEach((q,i)=>{if(at0<0||bcl[i]-at0>=0.4||i===pts.length-1){S.push({x:q.x,y:q.y,t:bcl[i] / blen,hw:(avgW*0.5)*ws});at0=bcl[i];}});
const fit=closed||nodeList(e.nodes).length?{K:[],kf:1}:fitKnots(S,knotList(e.knots));
const nodes=relNodes(e,bat,blen);if(nodes!==e.nodes)e={...e,nodes};
Object.assign(tag,{e,ei,K:fit.K,kf:fit.kf});
}
return tag;
};
const contourTag=(item,rails,nextBi)=>{
if(!o.cols||rails.length<2)return null;
let btag;
if(item.group){
btag=groupTags.get(item.group);
if(btag===undefined){
btag=makeContourBTag(item.group.pts,item.group.W||2,false,nextBi(),item.group.nSeg||2);
groupTags.set(item.group,btag);
}
}else{
const hws=rails.map(r=>(r.tl+r.tr)*0.5).sort((a,b)=>a-b);
btag=makeContourBTag(rails.map(r=>r.p),2*(hws[hws.length>>1]||1),item.closed,nextBi(),1);
}
if(!btag)return null;
const seg=item.seg||0,nSeg=btag.nSeg||1;
const t={...btag,seg,ka:item.ka||"tip",kb:item.kb||"tip"};delete t.e;delete t.nSeg;
if(btag.e){
const e=btag.e;
t.ed={a:seg===0?e.a:0,b:seg===nSeg-1?e.b:0,w:e.w,d:e.d,p:e.p,nodes:e.nodes,to:e.to?{a:seg===0?e.to.a:null,b:seg===nSeg-1?e.to.b:null}:null};
}
return t;
};
const fpAt=q=>{if(!fpAll)return false;const x=Math.floor(q.x / pxmm),y=Math.floor(q.y / pxmm);return x>=0&&y>=0&&x<w&&y<h&&!!fpAll[y*w+x];};
let mRest=m;
if(WALL.contourSatin&&!o.seam){
mRest=new Uint8Array(w*h);
let anyRest=false,jid=1,cbi=0;
const nextBi=()=>cbi++;
for(const comp of components8(m,w,h)){
const area=comp.idx.length*pxmm*pxmm;
const built=area>=0.4?contourSatinComponent(comp,m,w,h,pxmm,o):null;
if(!built||!built.length){
for(const i of comp.idx)mRest[i]=1;
anyRest=true;
continue;
}
for(const item of built){
let rails=item.rails;
if(DR&&underDrawn(rails.map(r=>r.p)))continue;
if(fpAll&&!item.closed){
const hadIn=rails.some(r=>fpAt(r.p));
rails=clipDrawn(rails);
if(hadIn&&rails.length>=2){
let outL=0,wSum=0;
for(let i=0;i<rails.length;i++)wSum+=rails[i].tl+rails[i].tr;
const avgW=wSum / rails.length;
for(let i=1;i<rails.length;i++)if(!fpAt(rails[i].p)&&!fpAt(rails[i-1].p))outL+=dist(rails[i].p,rails[i-1].p);
if(outL<2.5||(outL<3.6&&outL<1.25*avgW))continue;
}
}
if(rails.length<2)continue;
if(item.tucks&&item.tucks.length){
const keepT=item.tucks.filter(t=>!fpAt(t.T));
if(keepT.length){
const jns=keepT.map(t=>({id:"ct"+(jid++),end:t.end,T:t.T,w:t.w||2}));
rails.jn=rails.jn?rails.jn.concat(jns):jns;
}
}
emitRails(editColumn(rails,item.closed,o,cover,contourTag(item,rails,nextBi)),item.closed);
}
}
if(!anyRest)mRest=null;
}
if(mRest){
const C2={...C,m:mRest};
const sk=thin(mRest,w,h);
const{branches,isEnd,cornerClus,clus}=skeletonBranches(sk,w,h,D,pxmm,!!(o.pic&&o.units));
const inside=(x,y)=>{const ix=Math.floor(x / pxmm),iy=Math.floor(y / pxmm);return ix>=0&&iy>=0&&ix<w&&iy<h&&mRest[iy*w+ix]===1;};
const dAt=(x,y)=>{const ix=Math.min(w-1,Math.max(0,Math.floor(x / pxmm))),iy=Math.min(h-1,Math.max(0,Math.floor(y / pxmm)));return D[iy*w+ix]*pxmm;};
const cornersPx=outlineCorners(C2);
const now={tag:null};
const processPath=pathSewer(C2,{dAt,inside,clipDrawn,emitRails,cover,now});
const{branchTag,pieceTag}=branchTagger(C2,{run});
const added=[],runPath=(...a)=>{
const t0=top.length,u0=underlays.length,c0=o.cols?o.cols.out.length:0;
processPath(...a);
added.push({t0,t1:top.length,u0,u1:underlays.length,col:o.cols&&o.cols.out.length>c0?o.cols.out[o.cols.out.length-1]:null});
};
sewBranches(C2,{branches,isEnd,cornersPx,branchTag,outside,now,pieceTag,runPath,underDrawn});
if(o.cols&&o.cols.cuts&&o.cols.cuts.length)for(let k=added.length-1;k>=0;k--){
const A=added[k],c=A.col;if(!c||c.edit>=0||c.len>4)continue;
const pts=c.pts.map(q=>({x:q[0],y:q[1]}));
if(pts.filter(q=>o.cols.cuts.some(pg=>inPoly(q,pg))).length<pts.length*0.6)continue;
top.splice(A.t0,A.t1-A.t0);underlays.splice(A.u0,A.u1-A.u0);
const ci=o.cols.out.indexOf(c);if(ci>=0)o.cols.out.splice(ci,1);
}
}
const drawnSew=drawnSewer(C,{emitRails});
if(DR){for(let i=0;i<fpAll.length;i++)if(fpAll[i])covered[i]=1;if((o.drawnSew||DR).length)drawnSew(o.drawnSew||DR);}
const pre=patchGaps(C);
joinTargets(top);
return{top,pre:underlays.concat(pre)};
}
function openRails(pts,cs,W,ss,maxW,ring){
pts=(Array.isArray(pts)?pts:[]).filter(q=>q&&isFinite(+q.x)&&isFinite(+q.y)).map(q=>({x:+q.x,y:+q.y}));
if(pts.length<2)return null;
const cl=cumLen(pts),L=cl[cl.length-1];if(!(L>0.5))return null;
const fine=0.05,n=Math.max(2,Math.ceil(L / fine)),res=[];for(let i=0;i<=n;i++)res.push(pointAt(pts,cl,L*i / n));
const hw=Math.max(0.3,Math.min((maxW||7) / 2,(+W||2) / 2)),kk=Math.max(6,Math.min(30,Math.round(hw / fine)));
const CI=[];let j0=0;
for(const c of Array.isArray(cs)?cs:[]){if(!c||!isFinite(+c.x)||!isFinite(+c.y))continue;let bj=j0,bd=Infinity;for(let j=j0;j<=n;j++){const d=Math.hypot(res[j].x-c.x,res[j].y-c.y);if(d<bd){bd=d;bj=j;}if(d>bd+2&&j>bj+40)break;}if(bd<0.3&&bj>0&&bj<n&&(!CI.length||bj>CI[CI.length-1]+2))CI.push(bj);j0=bj;}
const lo=i=>{let v=0;for(const c of CI)if(c<=i)v=c;return v;},hi=i=>{for(const c of CI)if(c>=i)return c;return n;};
const unit=(a,b)=>{const l=dist(a,b)||1;return{x:(b.x-a.x) / l,y:(b.y-a.y) / l};};
const MIT=CI.map((j,k)=>{const d0=unit(res[Math.max(k?CI[k-1]:0,j-kk)],res[j]),d1=unit(res[j],res[Math.min(k+1<CI.length?CI[k+1]:n,j+kk)]),ux=d0.x+d1.x,uy=d0.y+d1.y,ul=Math.hypot(ux,uy);
return ul>0.2?{j,nx:-uy / ul,ny:ux / ul,k:Math.min(2,1 / Math.max(0.5,(ux*d0.x+uy*d0.y) / ul))}:{j,nx:-d0.y,ny:d0.x,k:1};});
if(ring){const d0=unit(res[Math.max(CI.length?CI[CI.length-1]:0,n-kk)],res[n]),d1=unit(res[0],res[Math.min(CI.length?CI[0]:n,kk)]),ux=d0.x+d1.x,uy=d0.y+d1.y,ul=Math.hypot(ux,uy);
const m=ul>0.2?{nx:-uy / ul,ny:ux / ul,k:Math.min(2,1 / Math.max(0.5,(ux*d0.x+uy*d0.y) / ul))}:{nx:-d1.y,ny:d1.x,k:1};MIT.push({j:0,...m},{j:n,...m});}
const dirs=MIT.map(m=>{const a=m.j===0&&ring?n:m.j,b=m.j===n&&ring?0:m.j,k=CI.indexOf(m.j),d0=unit(res[Math.max(k>0?CI[k-1]:a===n&&CI.length?CI[CI.length-1]:0,a-kk)],res[a]),d1=unit(res[b],res[Math.min(k>=0&&k+1<CI.length?CI[k+1]:b===0&&CI.length?CI[0]:n,b+kk)]);return{d0,d1,turn:Math.atan2(d0.x*d1.y-d0.y*d1.x,d0.x*d1.x+d0.y*d1.y)};});
const SH=MIT.map((m,i)=>({...m,...dirs[i]})).filter(m=>Math.abs(m.turn)>1.2);
const far=Math.ceil(4*hw*n / L),sideOf=(m,dir)=>{const o=[];for(let q=4;q<=far;q+=3){const i=m.j+dir*q,k=ring?((i%n)+n)%n:i;if(k<0||k>n)break;o.push(res[k]);if(q>4&&CI.some(c=>c!==m.j&&Math.abs(c-k)<3))break;}return o;};
for(const m of SH){m.before=sideOf(m,-1);m.after=sideOf(m,1);m.sg=m.turn>0?1:-1;}
const cutRail=(p,nx,ny,sg,out,inn)=>{const a={x:p.x-nx*sg*out,y:p.y-ny*sg*out},b={x:p.x+nx*sg*inn,y:p.y+ny*sg*inn},h=(out+inn) / 2,c={x:(a.x+b.x) / 2,y:(a.y+b.y) / 2};
return{p:c,nx,ny,tl:h,tr:h,L:{x:c.x+nx*h,y:c.y+ny*h},R:{x:c.x-nx*h,y:c.y-ny*h}};};
const lap=t=>Math.min(0.3,Math.max(0,t)),tips=(m,dir)=>{
const d=dir<0?m.d0:m.d1,T=Math.tan(Math.abs(m.turn) / 2),e=Math.min(hw*T,1.4*hw),al=Math.PI-Math.abs(m.turn),room=al>1.45?9:Math.tan(al)*T-1,over=q=>Math.max(lap(q),Math.min(0.75-q,q*room)),o=[];
let nx=-d.y,ny=d.x;
for(let s=Math.max(0,(e-0.15)%ss);s<=e;s+=ss){const t=-s / T,q=hw+t;if(q+over(q)<0.4)break;const c=res[m.j],x=dir<0?1:-1;o.push(cutRail({x:c.x+d.x*s*x,y:c.y+d.y*s*x},nx,ny,m.sg,hw,t+over(q)));}
return dir<0?o:o.reverse();
};
const sharpRail=i=>{
let m=null,bs=far+1;for(const o of SH){const s=Math.abs(i-o.j);if(s<bs){bs=s;m=o;}}if(!m||i===m.j&&SH.length===0)return null;
const dir=i<m.j||(i===m.j&&m.j===n)?-1:1,a=res[Math.max(lo(dir>0?Math.max(i,m.j):Math.max(0,i-1)),i-kk)],c=res[Math.min(dir<0?Math.min(m.j,hi(i)):hi(Math.min(n,i+1)),i+kk)],l=dist(a,c)||1,nx=i===m.j?-(dir<0?m.d0:m.d1).y:-(c.y-a.y) / l,ny=i===m.j?(dir<0?m.d0:m.d1).x:(c.x-a.x) / l;
let t=i===m.j?0:hw;const p=res[i],ix=nx*m.sg,iy=ny*m.sg;
if(t)for(const q of dir<0?m.after:m.before){const dx=q.x-p.x,dy=q.y-p.y,w=dx*ix+dy*iy,d2=dx*dx+dy*dy;if(w>0.02&&d2<2*w*t)t=d2 / (2*w);}
return cutRail(p,nx,ny,m.sg,hw,t>=hw-0.02?hw:Math.min(hw,t+0.3));
};
const rail=i=>{
const sr=sharpRail(i);if(sr)return sr;
const p=res[i];let nx,ny,h=hw,m=MIT.find(o=>o.j===i);
if(m){nx=m.nx;ny=m.ny;h=hw*m.k;}
else{const a=res[Math.max(lo(i),i-kk)],c=res[Math.min(hi(i),i+kk)],l=dist(a,c)||1;nx=-(c.y-a.y) / l;ny=(c.x-a.x) / l;
let best=null,bs=Infinity;for(const o of MIT){const s=Math.abs(i-o.j)*L / n;if(s<bs){bs=s;best=o;}}
if(best){const f=Math.max(0,Math.min(1,bs / (2.5*hw)));if(f<1){let mx=best.nx,my=best.ny;if(mx*nx+my*ny<0){mx=-mx;my=-my;}const bx=mx+(nx-mx)*f,by=my+(ny-my)*f,bl=Math.hypot(bx,by)||1,px=nx,py=ny;nx=bx / bl;ny=by / bl;h=hw / Math.max(0.5,nx*px+ny*py);}}}
return{p,nx,ny,tl:h,tr:h,L:{x:p.x+nx*h,y:p.y+ny*h},R:{x:p.x-nx*h,y:p.y-ny*h}};
};
const rails=[];
for(let i=0;i<=n;i++){
const c=SH.find(m=>m.j===i),T=c&&i===n?-1:c&&i===0?1:0;
if(c&&T<=0)rails.push(...tips(c,-1));
if(c&&T>=0){rails.push(...tips(c,1));continue;}
if(c)continue;
const r=rail(i),q=rails[rails.length-1];if(!q||i===n||CI.includes(i)||(SH.length&&sharpRail(i)?Math.hypot(r.p.x+r.nx*r.tl-q.p.x-q.nx*q.tl,r.p.y+r.ny*r.tl-q.p.y-q.ny*q.tl)>=ss&&dist(r.R,q.R)>=ss*0.9||railGo(q,r,SH,i)>=ss:Math.max(dist(r.L,q.L),dist(r.R,q.R))>=ss))rails.push(r);
}
return rails.length>=2?rails:null;
}
const railGo=(q,r,SH,i)=>{let m=SH[0];for(const o of SH)if(Math.abs(o.j-i)<Math.abs(m.j-i))m=o;return m.sg>0?dist(r.R,q.R):dist(r.L,q.L);};
function ringRails(pts,cs,W,ss,maxW,hole,clip){
pts=(Array.isArray(pts)?pts:[]).filter(q=>q&&isFinite(+q.x)&&isFinite(+q.y)).map(q=>({x:+q.x,y:+q.y}));
if(pts.length>1&&dist(pts[0],pts[pts.length-1])<1e-6)pts.pop();
if(pts.length<3)return null;
let A=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];A+=a.x*b.y-b.x*a.y;}
const sg=(A>0?1:-1)*(hole?-1:1);
cs=(Array.isArray(cs)?cs:[]).filter(c=>c&&isFinite(+c.x)&&isFinite(+c.y));
let rails;
if(cs.length){
const G=ringCut(pts,cs,W,ss,maxW,!!hole,clip);if(G)return G;
let s0=0,bd=Infinity;pts.forEach((p,i)=>{const d=dist(p,cs[0]);if(d<bd){bd=d;s0=i;}});
const P=pts.slice(s0).concat(pts.slice(0,s0));P.push({...P[0]});
const cl=cumLen(P),ord=cs.slice(1).map(c=>{let bj=0,b=Infinity;P.forEach((p,i)=>{const d=dist(p,c);if(d<b){b=d;bj=i;}});return{c,t:cl[bj]};}).sort((a,b)=>a.t-b.t).map(o=>o.c);
rails=openRails(P,ord,W,ss,maxW,true);if(!rails)return null;
const rl=railLens(rails),L=rl[rl.length-1]||1;rails.forEach((r,i)=>{r.t0=rl[i] / L;});
rails[rails.length-1]={...rails[0],t0:1};rails.loop=2;
}else{rails=loopRails(pts,W,ss,maxW,1);if(!rails)return null;}
const out=rails.map(r=>{const ox=r.nx*r.tl*sg,oy=r.ny*r.tl*sg,L={x:r.L.x+ox,y:r.L.y+oy},R={x:r.R.x+ox,y:r.R.y+oy};
const o=sg>0?R:L;let q=sg>0?L:R,l=dist(o,q);
const mx=Math.max(1,(maxW||7)-0.8);
if(l>mx){const f=mx / l;q={x:o.x+(q.x-o.x)*f,y:o.y+(q.y-o.y)*f};}
if(clip)q=clip(o,q)||q;
l=dist(o,q);const h=Math.max(0.05,l / 2);
return{...r,p:{x:(o.x+q.x) / 2,y:(o.y+q.y) / 2},tl:h,tr:h,L:sg>0?q:o,R:sg>0?o:q};});
out.loop=rails.loop;return out;
}
function ringCut(pts,cs,W,ss,maxW,hole,clip){
let P=loopResample(pts,Math.min(0.25,Math.max(0.1,W / 6)));if(loopArea(P)>0===hole)P=P.slice().reverse();
const C=new Uint8Array(P.length);for(const c of cs){let bi=0,bd=Infinity;P.forEach((p,i)=>{const d=dist(p,c);if(d<bd){bd=d;bi=i;}});if(bd<0.4)C[bi]=1;}
const N=loopNormals(P);
const mx=Math.max(1,(maxW||7)-0.8),R=coverRails(P,N,C,Math.min(W,mx),ss,0);if(!R||R.length<4)return null;
const out=R.map(r=>{let q=r.R;if(clip)q=clip(r.L,q)||q;const h=Math.max(0.05,dist(r.L,q) / 2),l=2*h,nx=(r.L.x-q.x) / l,ny=(r.L.y-q.y) / l;return{p:{x:(r.L.x+q.x) / 2,y:(r.L.y+q.y) / 2},nx,ny,tl:h,tr:h,L:r.L,R:q};});
const rl=railLens(out),T=rl[rl.length-1]||1;out.forEach((r,i)=>{r.t0=rl[i] / T;});out[out.length-1]={...out[0],t0:1};out.loop=2;return out;
}
function drawnRails(pts,W,ss,maxW){
pts=(Array.isArray(pts)?pts:[]).filter(q=>q&&isFinite(+q.x)&&isFinite(+q.y)).map(q=>({x:+q.x,y:+q.y,w:q.w!=null&&isFinite(+q.w)&&+q.w>0?+q.w:null}));
if(pts.length<2)return null;
const cl=cumLen(pts),L=cl[cl.length-1];if(!(L>0.5))return null;
const fine=0.05,n=Math.max(2,Math.ceil(L / fine));let res=[];
for(let i=0;i<=n;i++)res.push(pointAt(pts,cl,L*i / n));
const k=Math.round(0.5 / fine);
for(let pass=0;pass<2;pass++){const c=res.slice();res=c.map((p,i)=>{const r=Math.min(k,i,n-i);if(r<1)return p;let sx=0,sy=0;for(let j=i-r;j<=i+r;j++){sx+=c[j].x;sy+=c[j].y;}return{x:sx / (2*r+1),y:sy / (2*r+1)};});}
const hwOf=v=>Math.max(0.3,Math.min((maxW||7) / 2,(+v||2) / 2)),hw0=hwOf(W),each=pts.every(q=>q.w!=null);
const hwAt=s=>{if(!each)return hw0;let j=1;while(j<cl.length-1&&cl[j]<s)j++;const f=Math.max(0,Math.min(1,(s-cl[j-1]) / ((cl[j]-cl[j-1])||1)));return hwOf(pts[j-1].w+(pts[j].w-pts[j-1].w)*f);};
if(!each){const c=lineCorners(pts,2*hw0),r=c.cs.length&&!c.ring?openRails(c.pts,c.cs,W,ss,maxW):null;if(r)return r;}
const kk=Math.max(6,Math.min(30,Math.round(hw0 / fine)));
const rails=[];
for(let i=0;i<=n;i++){
const a=res[Math.max(0,i-kk)],c=res[Math.min(n,i+kk)],l=dist(a,c)||1,p=res[i],nx=-(c.y-a.y) / l,ny=(c.x-a.x) / l,hw=hwAt(L*i / n);
const r={p,nx,ny,tl:hw,tr:hw,L:{x:p.x+nx*hw,y:p.y+ny*hw},R:{x:p.x-nx*hw,y:p.y-ny*hw}};
const q=rails[rails.length-1];if(!q||i===n||Math.max(dist(r.L,q.L),dist(r.R,q.R))>=ss)rails.push(r);
}
return rails.length>=2?rails:null;
}
function rungRails(A,B,rungs,ss){
const ok=q=>q&&isFinite(+q.x)&&isFinite(+q.y),f=R=>(Array.isArray(R)?R:[]).filter(ok).map(q=>({x:+q.x,y:+q.y}));
A=f(A);B=f(B);if(A.length<2||B.length<2)return null;
const rg=(Array.isArray(rungs)?rungs:[]).filter(r=>Array.isArray(r)&&ok(r[0])&&ok(r[1]));
const pairs=railPairs(A,B,rg,Math.max(0.05,ss)),rails=[];
for(const[a,b]of pairs){const l=dist(a,b);if(!(l>0.05))continue;const h=l / 2,p={x:(a.x+b.x) / 2,y:(a.y+b.y) / 2};rails.push({p,nx:(a.x-b.x) / l,ny:(a.y-b.y) / l,tl:h,tr:h,L:{x:a.x,y:a.y},R:{x:b.x,y:b.y},fan:1});}
return rails.length>=2?rails:null;
}
const LOOP_LAP=0.6;
function loopRails(pts,W,ss,maxW,loop){
pts=(Array.isArray(pts)?pts:[]).filter(q=>q&&isFinite(+q.x)&&isFinite(+q.y)).map(q=>({x:+q.x,y:+q.y,w:q.w!=null&&isFinite(+q.w)&&+q.w>0?+q.w:null}));
if(pts.length<3)return null;
if(dist(pts[0],pts[pts.length-1])>1e-6)pts.push({...pts[0]});
const cl=cumLen(pts),L=cl[cl.length-1];if(!(L>2))return null;
const corner=loop===2,fine=0.05,n=Math.max(16,Math.ceil(L / fine)),k=Math.round(0.5 / fine);
let res=[];for(let i=0;i<n;i++)res.push(pointAt(pts,cl,L*i / n));
if(corner){res.push({...res[0]});for(let pass=0;pass<2;pass++){const c=res.slice();res=c.map((p,i)=>{const r=Math.min(k,i,n-i);if(r<1)return p;let sx=0,sy=0;for(let j=i-r;j<=i+r;j++){sx+=c[j].x;sy+=c[j].y;}return{x:sx / (2*r+1),y:sy / (2*r+1)};});}}
else{for(let pass=0;pass<2;pass++){const c=res.slice();res=c.map((p,i)=>{let sx=0,sy=0;for(let j=i-k;j<=i+k;j++){const q=c[((j%n)+n)%n];sx+=q.x;sy+=q.y;}return{x:sx / (2*k+1),y:sy / (2*k+1)};});}res.push({...res[0]});}
const hwOf=v=>Math.max(0.3,Math.min((maxW||7) / 2,(+v||2) / 2)),hw0=hwOf(W),each=pts.every(q=>q.w!=null);
const hwAt=s=>{if(!each)return hw0;let j=1;while(j<cl.length-1&&cl[j]<s)j++;const f=Math.max(0,Math.min(1,(s-cl[j-1]) / ((cl[j]-cl[j-1])||1)));return hwOf(pts[j-1].w+(pts[j].w-pts[j-1].w)*f);};
const kk=Math.max(6,Math.min(30,Math.round(hw0 / fine))),R=j=>corner?res[Math.max(0,Math.min(n,j))]:res[((j%n)+n)%n];
let mit=null;
if(corner){
const a=res[Math.min(n,kk)],b=res[Math.max(0,n-kk)],o=res[0],la=dist(a,o)||1,lb=dist(o,b)||1;
const d0={x:(a.x-o.x) / la,y:(a.y-o.y) / la},d1={x:(o.x-b.x) / lb,y:(o.y-b.y) / lb},ux=d0.x+d1.x,uy=d0.y+d1.y,ul=Math.hypot(ux,uy);
if(ul>0.2)mit={nx:-uy / ul,ny:ux / ul,k:Math.min(2,1 / Math.max(0.5,(ux*d0.x+uy*d0.y) / ul))};
}
const rail=(i,t0)=>{
const a=R(i-kk),c=R(i+kk),l=dist(a,c)||1,p=R(i),hw=hwAt(L*(((i%n)+n)%n) / n);
let nx=-(c.y-a.y) / l,ny=(c.x-a.x) / l,h=hw;
if(mit){
const s=Math.min(i,n-i)*L / n,f=Math.max(0,Math.min(1,s / (2.5*hw)));
if(f<1){let mx=mit.nx,my=mit.ny;if(mx*nx+my*ny<0){mx=-mx;my=-my;}const bx=mx+(nx-mx)*f,by=my+(ny-my)*f,bl=Math.hypot(bx,by)||1;nx=bx / bl;ny=by / bl;h=hw*(mit.k+(1-mit.k)*f);}
}
return{p,nx,ny,tl:h,tr:h,L:{x:p.x+nx*h,y:p.y+ny*h},R:{x:p.x-nx*h,y:p.y-ny*h},t0};
};
const rails=[];
for(let i=0;i<=n;i++){const r=rail(i,i / n),q=rails[rails.length-1];if(!q||i===n||Math.max(dist(r.L,q.L),dist(r.R,q.R))>=ss)rails.push(r);}
if(mit)rails[rails.length-1]={...rails[0],t0:1};
else{let along=0;for(let i=1;i<=n&&along<LOOP_LAP;i++){along+=L / n;const r=rail(i,1+i / n),q=rails[rails.length-1];if(along>=LOOP_LAP||Math.max(dist(r.L,q.L),dist(r.R,q.R))>=ss)rails.push(r);}}
if(rails.length<4)return null;
rails.loop=corner?2:1;return rails;
}
function loopFromNodes(nodes,pts){
const C=nodeCurve(nodes,true);if(!C)return null;
const P=(Array.isArray(pts)?pts:[]).filter(q=>q&&isFinite(+q.x)&&isFinite(+q.y)),each=P.length>1&&P.every(q=>q.w!=null&&+q.w>0);
const pc=each?cumLen(P.concat([P[0]])):null,PL=pc?pc[pc.length-1]||1:1;
const wAt=t=>{const s=(((t%1)+1)%1)*PL;let j=1;while(j<pc.length-1&&pc[j]<s)j++;const a=P[j-1],b=P[j%P.length],f=Math.max(0,Math.min(1,(s-pc[j-1]) / ((pc[j]-pc[j-1])||1)));return+a.w+(+b.w-+a.w)*f;};
const out=[];let last=null;
for(const q of C.pts()){if(last&&dist(q,last)<0.25)continue;out.push({x:q.x,y:q.y,...(each?{w:wAt(q.t)}:{})});last=q;}
if(out.length>2&&dist(out[out.length-1],out[0])<0.1)out.pop();
return out.length>=3?{pts:out,loop:C.N[0][3]?2:1}:null;
}
const loopEd=e=>({...e,a:0,b:0,to:null,nodes:null,knots:null});
function joinTag(x,J){if(x&&J&&J.length){x.jo=J.map(q=>q.id);x.jT=J[0].T;x.jW=J[0].w;x.jE=J;}return x;}
function joinTargets(top){
const want=new Map();for(const set of top)if(set.jo&&set.jT)for(const id of set.jo)if(!(set.jE||[]).some(q=>q.id===id&&q.x))want.set(id,{T:set.jT,own:set});
for(const[id,{T,own}]of want){
let best=null,bd=0.4;
for(const set of top){
if(set===own||(set.jo&&set.jo.includes(id)))continue;
const R=set.rails||(set[0]&&set[0].col&&set[0].col.rails);if(!R)continue;
for(const r of R){const d=dist(r.p,T)-Math.max(r.tl,r.tr);if(d<bd){bd=d;best=set;}}
}
if(best){for(const x of[best,...(best.unit?[]:best)])x.tg=(x.tg||[]).concat(id);for(const q of own.jE||[])if(q.id===id)q.ok=true;}
}
}
function chainFrom(mv,P){
for(const s of mv){
if(!P||s.length<2){if(s.length)P=s[s.length-1];continue;}
if(s.walk&&s.walk.loop&&s.length>3){let k=0;s.forEach((p,j)=>{if(dist(p,P)<dist(s[k],P))k=j;});if(k){const r=s.slice(k).concat(s.slice(0,k+1));s.length=0;s.push(...r);}}
else if(!s.noReverse&&dist(s[s.length-1],P)<dist(s[0],P))s.reverse();
P=s[s.length-1];
}
}
function chainBest(mv,P,N){
if(mv.some(s=>s.length<2)){chainFrom(mv,P);return;}
const was=mv.map(s=>s.slice()),put=v=>mv.forEach((s,k)=>{s.length=0;s.push(...v[k]);});
const isLoop=s=>!!(s.walk&&s.walk.loop&&s.length>3);
const cost=()=>{let c=dist(P,mv[0][0]);for(let k=1;k<mv.length;k++)c+=dist(mv[k-1][mv[k-1].length-1],mv[k][0]);const e=mv[mv.length-1][mv[mv.length-1].length-1];if(N)c+=Math.min(...N.map(q=>dist(q,e)));return c;};
const tries=[];
chainFrom(mv,P);tries.push({c:cost(),v:mv.map(s=>s.slice())});
const free=mv.map((s,k)=>!isLoop(s)&&!s.noReverse?k:-1).filter(k=>k>=0);
if(N&&free.length<=4)for(let bits=0;bits<1<<free.length;bits++){
put(was);free.forEach((k,j)=>{if(bits>>j&1)mv[k].reverse();});
for(let k=0;k<mv.length;k++){
const s=mv[k];if(!isLoop(s))continue;
const a=k?mv[k-1][mv[k-1].length-1]:P,nx=mv[k+1],b=nx?nx[0]:null;
let bk=0,bc=Infinity;s.forEach((q,j)=>{const c=dist(a,q)+(b?dist(q,b):0);if(c<bc){bc=c;bk=j;}});
if(bk){const r=s.slice(bk).concat(s.slice(0,bk+1));s.length=0;s.push(...r);}
}
tries.push({c:cost(),v:mv.map(s=>s.slice())});
}
let best=tries[0];for(const t of tries)if(t.c<best.c-0.5)best=t;
put(best.v);
}
function tuckEnd(mv,id){
let li=-1,T=null;
mv.forEach((s,i)=>{const q=!s.under&&(s.jE||[]).find(q=>q.id===id&&q.tuck&&q.T);if(q){li=i;T=q.T;}});
if(li<0||mv.some(s=>s.length<2))return;
const flip=s=>{if(!s.noReverse)s.reverse();};
if(dist(mv[li][0],T)<dist(mv[li][mv[li].length-1],T))flip(mv[li]);
for(let i=li-1;i>=0;i--){
const s=mv[i],to=mv[i+1][0];
if(s.walk&&s.walk.loop&&s.length>3){
let k=0;s.forEach((p,j)=>{if(dist(p,to)<dist(s[k],to))k=j;});
if(k){const r=s.slice(k).concat(s.slice(0,k+1));s.length=0;s.push(...r);}
}else if(dist(s[s.length-1],to)>dist(s[0],to))flip(s);
}
}
function joinFirst(segs,lead){
const ids=new Set();for(const s of segs)if(s&&s.jo)for(const id of s.jo)ids.add(id);
for(const id of ids){
const ti=segs.findIndex(s=>s&&(!s.under||s.drawn)&&s.tg&&s.tg.includes(id));if(ti<0)continue;
const late=[];segs.forEach((s,i)=>{if(i>ti&&s.jo&&s.jo.includes(id))late.push(i);});if(!late.length)continue;
if(lead)for(let j=late[0]-1;j>ti;j--){const s=segs[j];if(!s||!s.under||s.jo||s.tg)break;late.unshift(j);if(s.letterStart)break;}
if(late.some(i=>(segs[i].jE||[]).some(q=>q.id===id&&q.tuck))){
const last=late[late.length-1],D=[];segs.forEach((s,i)=>{if(i<last&&s&&s.drawn&&s.tg&&s.tg.includes(id))D.push(i);});
const cross=new Set();for(const i of D)for(const j of segs[i].jo||[])cross.add(j);
const clash=segs.some((s,i)=>i>D[0]&&i<=last&&!D.includes(i)&&s&&s.tg&&s.tg.some(j=>cross.has(j)));
if(D.length&&D[D.length-1]<last&&!clash){
{
const blk=late.map(i=>segs[i]),near=(s,P)=>s.walk&&s.walk.loop?Math.min(...s.map(q=>dist(q,P))):Math.min(dist(s[0],P),dist(s[s.length-1],P));
const win=segs.slice(Math.max(0,late[0]-1),last+1).filter((s,k)=>s&&s.length&&!D.includes(k+Math.max(0,late[0]-1)));
const cost=()=>{let c=0;for(let k=1;k<win.length;k++)c+=dist(win[k-1][win[k-1].length-1],win[k][0]);return c+near(segs[D[0]],win[win.length-1][win[win.length-1].length-1]);};
const was=blk.map(s=>s.slice()),put=v=>blk.forEach((s,k)=>{s.length=0;s.push(...v[k]);});
const c0=cost();tuckEnd(blk,id);const v1=blk.map(s=>s.slice()),c1=cost();put(was);
tuckEnd(blk.filter(s=>!s.under),id);const v2=blk.map(s=>s.slice()),c2=cost();
put(c1<c0-0.5&&c1<=c2?v1:c2<c0-0.5?v2:was);
}
const mvD=D.map(i=>segs[i]),anchor=segs[last];
for(let k=D.length-1;k>=0;k--){
const s=segs[D[k]],nx=segs[D[k]+1];
if(nx&&!mvD.includes(nx))for(const f of["letterStart","wordStart","cut"])if(s[f])nx[f]=true;
if(!k&&nx&&!mvD.includes(nx)&&s.length)nx.via=s[0];
s.letterStart=s.wordStart=s.cut=false;segs.splice(D[k],1);
}
const at=segs.indexOf(anchor)+1;segs.splice(at,0,...mvD);
let z=at+mvD.length;while(z<segs.length&&segs[z].drawn&&segs[z].tg&&segs[z].tg.includes(id))z++;
const run=segs.slice(at,z),nx=segs[z],nxFree=nx&&!nx.jo&&!nx.tg&&!nx.letterStart&&!nx.noReverse&&nx.length>1;
chainBest(run,anchor[anchor.length-1],nx&&nx.length?(nxFree?[nx[0],nx[nx.length-1]]:[nx[0]]):null);
if(nx)chainFrom([nx].filter(s=>!s.jo&&!s.tg&&!s.letterStart),run[run.length-1][run[run.length-1].length-1]);
continue;
}
}
const mv=late.map(i=>segs[i]);
tuckEnd(mv,id);
for(let k=late.length-1;k>=0;k--){
const s=segs[late[k]],nx=segs[late[k]+1];
if(nx&&!mv.includes(nx))for(const f of["letterStart","wordStart","cut"])if(s[f])nx[f]=true;
s.letterStart=s.wordStart=s.cut=false;segs.splice(late[k],1);
}
segs.splice(ti,0,...mv);
}
return segs;
}
const P=(flat,s,ox,oy)=>{const o=[];for(let i=0;i<flat.length;i+=2)o.push({x:ox+flat[i]*s,y:oy+flat[i+1]*s});return o;};
const num=(p,k,d)=>(p&&p[k]!==undefined&&p[k]!==""&&!isNaN(+p[k]))?+p[k]:d;
const yes=(p,k)=>p&&(p[k]==="True"||p[k]==="true");
const cumLen=pts=>{const c=[0];for(let i=1;i<pts.length;i++)c.push(c[i-1]+dist(pts[i-1],pts[i]));return c;};
const pointAt=(pts,cl,s)=>{
if(s<=0)return{...pts[0]};
const L=cl[cl.length-1];if(s>=L)return{...pts[pts.length-1]};
let lo=0,hi=cl.length-1;
while(hi-lo>1){const mid=(lo+hi)>>1;if(cl[mid]<=s)lo=mid;else hi=mid;}
const t=(s-cl[lo]) / ((cl[hi]-cl[lo])||1);
return{x:pts[lo].x+(pts[hi].x-pts[lo].x)*t,y:pts[lo].y+(pts[hi].y-pts[lo].y)*t};
};
const project=(pts,cl,q)=>{
let best=0,bd=Infinity;
for(let i=1;i<pts.length;i++){
const a=pts[i-1],b=pts[i],dx=b.x-a.x,dy=b.y-a.y,L2=dx*dx+dy*dy||1e-12;
const t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy) / L2));
const d=Math.hypot(a.x+dx*t-q.x,a.y+dy*t-q.y);
if(d<bd){bd=d;best=cl[i-1]+t*Math.sqrt(L2);}
}
return best;
};
const splitRun=(pts,maxLen)=>{
const o=[pts[0]];
for(let i=1;i<pts.length;i++){
const a=pts[i-1],b=pts[i],n=Math.max(1,Math.ceil(dist(a,b) / maxLen));
for(let j=1;j<=n;j++)o.push({x:a.x+(b.x-a.x)*j / n,y:a.y+(b.y-a.y)*j / n});
}
return o;
};
const resample=(pts,step)=>{
const cl=cumLen(pts),L=cl[cl.length-1],n=Math.max(1,Math.round(L / step)),o=[];
for(let i=0;i<=n;i++)o.push(pointAt(pts,cl,L*i / n));
return o;
};
const RUN={len:2.5,tol:0.2};
const LINE={upTo:1.6,fineTo:1.0,beanLen:2.5,runLen:2.2,tol:0.18,beanMin:1.2,runMin:0.8,minLen:1.0,stubLen:1.5,minPx2:0.3,snap:0.5,underFrac:0.7};
function runPath(pts,bean,sl,tol,minStep){
sl=sl||RUN.len;tol=tol||RUN.tol;
pts=(pts||[]).filter(q=>q&&isFinite(q.x)&&isFinite(q.y));if(pts.length<2)return null;
const L=cumLen(pts),D=L[L.length-1]>0.05?resample(pts,0.1):null;if(!D)return null;
const off=(q,a,b)=>{const vx=b.x-a.x,vy=b.y-a.y,L2=vx*vx+vy*vy||1e-12,t=Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / L2));return Math.hypot(a.x+vx*t-q.x,a.y+vy*t-q.y);};
const corner=j=>{const a=D[Math.max(0,j-3)],b=D[j],c=D[Math.min(D.length-1,j+3)],ux=b.x-a.x,uy=b.y-a.y,vx=c.x-b.x,vy=c.y-b.y,l=Math.hypot(ux,uy)*Math.hypot(vx,vy);return l>1e-9&&(ux*vx+uy*vy) / l<0.5;};
const out=[D[0]];
for(let i=0;i<D.length-1;){
let best=i+1;
for(let j=i+2;j<D.length&&dist(D[i],D[j])<=sl;j++){let ok=true;for(let k=i+1;k<j&&ok;k++)if(off(D[k],D[i],D[j])>tol)ok=false;if(!ok)break;best=j;}
if(minStep)while(best<D.length-1&&dist(D[i],D[best])<minStep&&!corner(best))best++;
out.push(D[best]);i=best;
}
if(minStep&&out.length>2&&dist(out[out.length-2],out[out.length-1])<minStep){
const a=out[out.length-3],e=out[out.length-1];
if(off(out[out.length-2],a,e)<=0.3){if(dist(a,e)<=sl+0.05)out.splice(out.length-2,1);else out[out.length-2]={x:(a.x+e.x) / 2,y:(a.y+e.y) / 2};}
}
return bean?beanOf(out,bean):out;
}
const rails2line=(M,rails)=>rails&&rails.loop&&M.length>2?M.concat([M[0]]):M;
const beanOf=(path,n)=>{const b=[path[0]];for(let i=1;i<path.length;i++){for(let r=0;r<n;r++)b.push(path[i],path[i-1]);b.push(path[i]);}return b;};
function railMid(A,B){
if(!A||!B||A.length<2||B.length<2)return null;
const ca=cumLen(A),cb=cumLen(B),n=Math.max(2,Math.ceil(Math.max(ca[ca.length-1],cb[cb.length-1]) / 0.2)),o=[];
for(let i=0;i<=n;i++){const a=pointAt(A,ca,ca[ca.length-1]*i / n),b=pointAt(B,cb,cb[cb.length-1]*i / n);o.push({x:(a.x+b.x) / 2,y:(a.y+b.y) / 2});}
return o;
}
function fontLine(font){
let sat=0,n=0,b=0;
const len=e=>{const a=e.pts||[];let L=0;for(let i=2;i+1<a.length;i+=2)L+=Math.hypot(a[i]-a[i-2],a[i+1]-a[i-1]);return L||1e-3;};
for(const c in(font&&font.glyphs)||{})for(const e of font.glyphs[c]){if(e.t==="s")sat++;else if(e.t==="r"){const L=len(e);n+=L;const p=e.p||{};if(num(p,"bean_stitch_repeats",0)>=1||num(p,"repeats",1)>=3)b+=L;}}
return sat?"satin":!n?"satin":b*2>n?"bean":"run";
}
function railPairs(A,B,rungs,step){
const ca=cumLen(A),cb=cumLen(B),LA=ca[ca.length-1],LB=cb[cb.length-1];
const old=rungs.map(([u,v])=>[project(A,ca,u),project(B,cb,v)]).sort((p,q)=>p[0]-q[0]),simple=[[0,0]];
for(const c of old){const l=simple[simple.length-1];if(c[0]>l[0]+0.05&&c[1]>l[1]+0.05&&c[0]<LA-0.05&&c[1]<LB-0.05)simple.push(c);}
const crossings=(R,cR,u,v)=>{
const dx=v.x-u.x,dy=v.y-u.y,p0={x:u.x-dx*0.25,y:u.y-dy*0.25},ex=dx*1.5,ey=dy*1.5,ts=[];
for(let i=0;i+1<R.length;i++){
const a=R[i],sx=R[i+1].x-a.x,sy=R[i+1].y-a.y,den=ex*sy-ey*sx;
if(Math.abs(den)<1e-12)continue;
const t=((a.x-p0.x)*sy-(a.y-p0.y)*sx) / den,s=((a.x-p0.x)*ey-(a.y-p0.y)*ex) / den;
if(t>=0&&t<=1&&s>=-1e-9&&s<=1+1e-9){const q=cR[i]+(cR[i+1]-cR[i])*Math.min(1,Math.max(0,s));if(!ts.some(x=>Math.abs(x-q)<1e-6))ts.push(q);}
}
if(ts.length)return ts.slice(0,4);
const pu=project(R,cR,u),pv=project(R,cR,v);
return[dist(pointAt(R,cR,pu),u)<=dist(pointAt(R,cR,pv),v)?pu:pv];
};
const nodes=[];
if(simple.length-1===rungs.length)rungs=[];
rungs.forEach(([u,v],k)=>{for(const a of crossings(A,ca,u,v))for(const b of crossings(B,cb,u,v))if(a>0.05&&b>0.05&&a<LA-0.05&&b<LB-0.05)nodes.push({a,b,k});});
nodes.sort((p,q)=>p.a-q.a||p.b-q.b);
const best=nodes.map(()=>1),prev=nodes.map(()=>-1);
for(let i=0;i<nodes.length;i++)for(let j=0;j<i;j++)
if(nodes[j].k!==nodes[i].k&&nodes[i].a>nodes[j].a+0.05&&nodes[i].b>nodes[j].b+0.05&&best[j]+1>best[i]){best[i]=best[j]+1;prev[i]=j;}
let end=-1;for(let i=0;i<nodes.length;i++)if(end<0||best[i]>best[end])end=i;
const chain=[];for(let i=end;i>=0;i=prev[i])chain.unshift([nodes[i].a,nodes[i].b]);
const keep=(simple.length-1===old.length||chain.length<simple.length-1?simple:[[0,0],...chain]).concat([[LA,LB]]);
const pairs=[];
for(let k=1;k<keep.length;k++){
const[a0,b0]=keep[k-1],[a1,b1]=keep[k],la=a1-a0,lb=b1-b0,n=Math.max(1,Math.round(Math.max(la,lb) / step));
for(let i=pairs.length?1:0;i<=n;i++)pairs.push([pointAt(A,ca,a0+la*i / n),pointAt(B,cb,b0+lb*i / n)]);
}
const last=pairs[pairs.length-1],endA=pointAt(A,ca,LA),endB=pointAt(B,cb,LB);
if(!last||dist(last[0],endA)>step*0.3||dist(last[1],endB)>step*0.3)pairs.push([endA,endB]);
return pairs;
}
const insetPair=([a,b],d)=>{
const L=dist(a,b)||1e-9,ux=(b.x-a.x) / L,uy=(b.y-a.y) / L,dd=Math.min(d,L / 2-0.01);
return[{x:a.x+ux*dd,y:a.y+uy*dd},{x:b.x-ux*dd,y:b.y-uy*dd}];
};
function editPairs(pairs,e){
const mid=q=>({x:(q[0].x+q[1].x) / 2,y:(q[0].y+q[1].y) / 2});
let out=pairs;
const ws=Math.max(0.3,Math.min(3,+e.w||1));
if(ws!==1)out=out.map(q=>{const m=mid(q),r=q.map(p=>({x:m.x+(p.x-m.x)*ws,y:m.y+(p.y-m.y)*ws}));r.t=q.t;if(q.c)r.c=q.c;return r;});
const cl=[0];for(let i=1;i<out.length;i++)cl.push(cl[i-1]+dist(mid(out[i]),mid(out[i-1])));
const len=cl[cl.length-1],a=+e.a||0,b=+e.b||0;
let s0=a<0?-a:0,s1=b<0?len+b:len;
if(s1-s0<EDIT_MIN){const m=Math.max(EDIT_MIN / 2,Math.min(len-EDIT_MIN / 2,(s0+s1) / 2));s0=Math.max(0,m-EDIT_MIN / 2);s1=Math.min(len,m+EDIT_MIN / 2);}
if(s0>0||s1<len){const keep=out.filter((q,i)=>cl[i]>=s0-1e-6&&cl[i]<=s1+1e-6);if(keep.length>=2)out=keep;}
const untip=(list,W,vx,vy)=>{
const res=list.slice();let d=0;
for(let j=res.length-1;j>=0&&d<=2;j--){
const q=res[j],m=mid(q),w=dist(q[0],q[1]);
if(w<W-1e-3){const ux2=w>0.05?(q[0].x-q[1].x) / w:vx,uy2=w>0.05?(q[0].y-q[1].y) / w:vy,r=[{x:m.x+ux2*W / 2,y:m.y+uy2*W / 2},{x:m.x-ux2*W / 2,y:m.y-uy2*W / 2}];r.t=q.t;res[j]=r;}
if(j)d+=dist(mid(res[j]),mid(list[j-1]));
}
return res;
};
const ext=(list,mm)=>{
const n=list.length,e1=mid(list[n-1]);let k=n-1,d=0;while(k>0&&d<1.2){d+=dist(mid(list[k]),mid(list[k-1]));k--;}
const e0=mid(list[k]),L=dist(e0,e1)||1,ux=(e1.x-e0.x) / L,uy=(e1.y-e0.y) / L,last=list[n-1];
const ws2=[];d=0;for(let j=n-1;j>=0&&d<=2;j--){ws2.push(dist(list[j][0],list[j][1]));if(j)d+=dist(mid(list[j]),mid(list[j-1]));}
ws2.sort((p,q)=>p-q);
const W=Math.max(dist(last[0],last[1]),ws2[ws2.length>>1]),lw=dist(last[0],last[1])||1;
const flat=lw<0.05,vx=flat?-uy:(last[0].x-last[1].x) / lw,vy=flat?ux:(last[0].y-last[1].y) / lw;
const res=untip(list,W,vx,vy);for(let t=0.1;t<=mm+1e-6;t+=0.1){const c={x:e1.x+ux*t,y:e1.y+uy*t};res.push([{x:c.x+vx*W / 2,y:c.y+vy*W / 2},{x:c.x-vx*W / 2,y:c.y-vy*W / 2}]);}
return res;
};
const curve=(list,to)=>{
const n=list.length,e1=mid(list[n-1]);let k=n-1,d=0;while(k>0&&d<1.2){d+=dist(mid(list[k]),mid(list[k-1]));k--;}
const e0=mid(list[k]),L=dist(e0,e1)||1,ux=(e1.x-e0.x) / L,uy=(e1.y-e0.y) / L,last=list[n-1];
const ws2=[];d=0;for(let j=n-1;j>=0&&d<=2;j--){ws2.push(dist(list[j][0],list[j][1]));if(j)d+=dist(mid(list[j]),mid(list[j-1]));}
ws2.sort((p,q)=>p-q);
const W=Math.max(dist(last[0],last[1]),ws2[ws2.length>>1]),lw=dist(last[0],last[1])||1;
const flat=lw<0.05,vx=flat?-uy:(last[0].x-last[1].x) / lw,vy=flat?ux:(last[0].y-last[1].y) / lw;
const ca=ux*vx+uy*vy,sa=ux*vy-uy*vx;
const res=untip(list,W,vx,vy);
for(const q of curveJoin(e1,{x:ux,y:uy},to,0.1,to.w)){
const px=q.ux*ca-q.uy*sa,py=q.ux*sa+q.uy*ca;
res.push([{x:q.x+px*W / 2,y:q.y+py*W / 2},{x:q.x-px*W / 2,y:q.y-py*W / 2}]);
}
return res;
};
const toA=edTo(e,"a"),toB=edTo(e,"b");
if(toA)out=curve(out.slice().reverse(),toA).reverse();else if(a>0)out=ext(out.slice().reverse(),Math.min(a,30)).reverse();
if(toB)out=curve(out,toB);else if(b>0)out=ext(out,Math.min(b,30));
return out;
}
function knotList(knots){
const K=(Array.isArray(knots)?knots:[]).filter(k=>Array.isArray(k)&&isFinite(k[0])&&isFinite(k[1])&&isFinite(k[2]))
.map(k=>[Math.max(0.01,Math.min(0.99,+k[0])),+k[1],+k[2]]).sort((p,q)=>p[0]-q[0]),out=[];
for(const k of K){const l=out[out.length-1];if(l&&k[0]-l[0]<0.01)out[out.length-1]=k;else out.push(k);}
return out;
}
function knotDisp(knots,t){
const N=[[0,0,0],...knotList(knots),[1,0,0]];
if(N.length<3||!(t>0&&t<1))return{x:0,y:0,dx:0,dy:0};
let i=0;while(i<N.length-2&&t>N[i+1][0])i++;
const tan=j=>{if(j<=0||j>=N.length-1)return[0,0];const a=N[j-1],b=N[j+1],h=b[0]-a[0]||1;return[(b[1]-a[1]) / h,(b[2]-a[2]) / h];};
const p0=N[i],p1=N[i+1],h=p1[0]-p0[0]||1e-9,m0=tan(i),m1=tan(i+1),s=(t-p0[0]) / h,s2=s*s,s3=s2*s;
const h00=2*s3-3*s2+1,h10=s3-2*s2+s,h01=-2*s3+3*s2,h11=s3-s2;
const d00=6*s2-6*s,d10=3*s2-4*s+1,d01=-6*s2+6*s,d11=3*s2-2*s;
const f=k=>[h00*p0[k]+h10*h*m0[k-1]+h01*p1[k]+h11*h*m1[k-1],(d00*p0[k]+d10*h*m0[k-1]+d01*p1[k]+d11*h*m1[k-1]) / h];
const[x,dx]=f(1),[y,dy]=f(2);
return{x,y,dx,dy};
}
function bendWorst(S,knots,lim,tol){
const n=S.length,K=knotList(knots);if(n<3||!K.length)return 0;
const C=S.map(s=>{const D=knotDisp(K,s.t);return{x:s.x+D.x,y:s.y+D.y};}),cl=[0];
for(let i=1;i<n;i++)cl.push(cl[i-1]+dist(S[i],S[i-1]));
const turn=(Q,a,i,b)=>{
const ax=Q[i].x-Q[a].x,ay=Q[i].y-Q[a].y,bx=Q[b].x-Q[i].x,by=Q[b].y-Q[i].y,la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);
return la<1e-6||lb<1e-6?1e3:Math.abs(Math.atan2(ax*by-ay*bx,ax*bx+ay*by)) / ((la+lb) / 2);
};
let worst=-Infinity,j0=0,j1=1;
for(let i=1;i<n-1;i++){
while(j0+1<i&&cl[i]-cl[j0+1]>=0.5)j0++;
j1=Math.max(j1,i+1);while(j1<n-1&&cl[j1]-cl[i]<0.5)j1++;
const hw=S[i].hw||0.5,now=turn(C,j0,i,j1)*hw,was=turn(S,j0,i,j1)*hw;
worst=Math.max(worst,now-Math.max(lim,was*tol));
}
for(let i=1;i<n;i++){const was=cl[i]-cl[i-1];if(was>0.05)worst=Math.max(worst,0.5-dist(C[i],C[i-1]) / was);}
return worst;
}
const knotsTimes=(K,f)=>K.map(k=>[k[0],k[1]*f,k[2]*f]);
function warpPairs(pairs,knots,ws){
let K=knotList(knots);const n=pairs.length;if(!K.length||n<2)return pairs;
const M=pairs.map(q=>({x:(q[0].x+q[1].x) / 2,y:(q[0].y+q[1].y) / 2})),cl=[0];
for(let i=1;i<n;i++)cl.push(cl[i-1]+dist(M[i],M[i-1]));
const len=cl[n-1];if(!(len>0.3))return pairs;
const S=[];let at=-1;
pairs.forEach((q,i)=>{if(at<0||cl[i]-at>=0.4||i===n-1){S.push({x:M[i].x,y:M[i].y,t:q.t!=null?q.t:cl[i] / len,hw:dist(q[0],q[1]) / 2*(ws||1)});at=cl[i];}});
let kf=1;
if(bendWorst(S,K,0.85,1.3)>0){
let lo=0,hi=1;for(let it=0;it<8;it++){const m=(lo+hi) / 2;if(bendWorst(S,knotsTimes(K,m),0.85,1.3)>0)hi=m;else lo=m;}
kf=lo;K=knotsTimes(K,kf);
}
let j0=0,j1=0;
const out=pairs.map((q,i)=>{
while(j0<i&&cl[i]-cl[j0]>0.5)j0++;
while(j1<n-1&&cl[j1]-cl[i]<0.5)j1++;
const tx=M[j1].x-M[j0].x,ty=M[j1].y-M[j0].y,tl=Math.hypot(tx,ty)||1,ux=tx / tl,uy=ty / tl;
const t=q.t!=null?q.t:cl[i] / len,D=knotDisp(K,t),vx=ux+D.dx / len,vy=uy+D.dy / len;
const th=Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy),c=Math.cos(th),s=Math.sin(th),m=M[i];
const r=q.map(p=>{const ox=p.x-m.x,oy=p.y-m.y;return{x:m.x+D.x+ox*c-oy*s,y:m.y+D.y+ox*s+oy*c};});
r.t=t;r.th=th;return r;
});
out.kf=kf;return out;
}
function bendMap(orig,bent){
const n=Math.min(orig.length,bent.length);
const M=orig.slice(0,n).map(q=>({x:(q[0].x+q[1].x) / 2,y:(q[0].y+q[1].y) / 2,hw:dist(q[0],q[1]) / 2}));
const N=bent.slice(0,n).map(q=>({x:q.c?q.c.x:(q[0].x+q[1].x) / 2,y:q.c?q.c.y:(q[0].y+q[1].y) / 2,th:q.th||0}));
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,big=0;
for(const m of M){x0=Math.min(x0,m.x);x1=Math.max(x1,m.x);y0=Math.min(y0,m.y);y1=Math.max(y1,m.y);big=Math.max(big,m.hw);}
const pad=big+2;
return Q=>{
if(n<2||Q.x<x0-pad||Q.x>x1+pad||Q.y<y0-pad||Q.y>y1+pad)return Q;
let bi=0,bu=0,bd=Infinity;
for(let i=0;i+1<n;i++){
const a=M[i],b=M[i+1],vx=b.x-a.x,vy=b.y-a.y,L2=vx*vx+vy*vy;
const u=L2>1e-12?Math.max(0,Math.min(1,((Q.x-a.x)*vx+(Q.y-a.y)*vy) / L2)):0,d=Math.hypot(a.x+vx*u-Q.x,a.y+vy*u-Q.y);
if(d<bd){bd=d;bi=i;bu=u;}
}
const a=M[bi],b=M[bi+1],A=N[bi],B=N[bi+1],L=(p,q,k)=>p[k]+(q[k]-p[k])*bu;
const hw=L(a,b,"hw"),w=Math.max(0,Math.min(1,1-(bd-hw-0.3) / 1.5));if(!w)return Q;
const ox=Q.x-L(a,b,"x"),oy=Q.y-L(a,b,"y"),th=L(A,B,"th"),c=Math.cos(th),s=Math.sin(th);
const X=L(A,B,"x")+ox*c-oy*s,Y=L(A,B,"y")+ox*s+oy*c;
return{x:Q.x+(X-Q.x)*w,y:Q.y+(Y-Q.y)*w};
};
}
function satinColumn(el,s,ox,oy,g){
const p=el.p||{};
let A=P(el.a,s,ox,oy),B=P(el.b,s,ox,oy);
let rungs=(el.g||[]).map(r=>{const q=P(r,s,ox,oy);return[q[0],q[1]];})
.map(([u,v])=>{
const ca=cumLen(A),cb=cumLen(B);
const du=dist(pointAt(A,ca,project(A,ca,u)),u)+dist(pointAt(B,cb,project(B,cb,v)),v);
const dv=dist(pointAt(A,ca,project(A,ca,v)),v)+dist(pointAt(B,cb,project(B,cb,u)),u);
return du<=dv?[u,v]:[v,u];
});
let dense=null,bend=null,len0=0,kf=1;
if(g.edit||g.report){
dense=railPairs(A,B,rungs,0.1);
const cl=[0];for(let i=1;i<dense.length;i++)cl.push(cl[i-1]+dist({x:(dense[i][0].x+dense[i][1].x) / 2,y:(dense[i][0].y+dense[i][1].y) / 2},{x:(dense[i-1][0].x+dense[i-1][1].x) / 2,y:(dense[i-1][0].y+dense[i-1][1].y) / 2}));
len0=cl[cl.length-1]||0;dense.forEach((q,i)=>{q.t=len0>0?cl[i] / len0:0;});
}
if(g.edit&&dense.length>=2){
const NL=nodeList(g.edit.nodes);
if(NL.length){
const before=dense,E=dense.map(q=>({x:(q[0].x+q[1].x) / 2,y:(q[0].y+q[1].y) / 2,ax:q[0].x,ay:q[0].y,bx:q[1].x,by:q[1].y,t:q.t}));
const W=nodeWarp(E,NL,{frame:"fit",step:0.1});
if(W!==E){dense=W.map(q=>{const r=[{x:q.ax,y:q.ay},{x:q.bx,y:q.by}];r.t=q.t;r.th=q.th;r.c={x:q.x,y:q.y};return r;});bend=bendMap(W.map(q=>before[q.src]),dense);}
}else if(knotList(g.edit.knots).length){const before=dense;dense=warpPairs(dense,g.edit.knots,Math.max(0.3,Math.min(3,+g.edit.w||1)));if(dense!==before){bend=bendMap(before,dense);kf=dense.kf;}}
dense=editPairs(dense,g.edit);
A=dense.map(q=>q[0]);B=dense.map(q=>q[1]);
const mids=dense.map(q=>({x:(q[0].x+q[1].x) / 2,y:(q[0].y+q[1].y) / 2}));
rungs=[];let d=0;
dense.forEach((q,i)=>{if(i)d+=dist(mids[i],mids[i-1]);if(!i||d>=0.8||i===dense.length-1){rungs.push([q[0],q[1]]);d=0;}});
}
const ed=g.edit||{},dn=Math.max(0.5,Math.min(2,+ed.d||1)),own=ed.p!=null&&isFinite(+ed.p);
const zs=num(p,"zigzag_spacing_mm",0.4),zig=Math.max(0.2,(zs>0.4&&zs<1?0.4:zs)*(g.zigScale||1) / dn),pullMM=own?Math.max(0,Math.min(1,+ed.p)):num(p,"pull_compensation_mm",g.pull),pullPct=own?0:num(p,"pull_compensation_percent",0);
const maxLen=g.split===false||g.own?g.maxSatin:num(p,"max_stitch_length_mm",g.maxSatin)||g.maxSatin;
const shortD=num(p,"short_stitch_distance_mm",0.25),shortIn=num(p,"short_stitch_inset",15) / 100;
const pairs=railPairs(A,B,rungs,zig / 2);
const out={under:[],top:null};
if(g.edit){out.A=A;out.B=B;}
if(bend)out.bend=bend;
if(g.edit&&g.ei>=0){const J=[];for(const k of["a","b"]){const q=edTo(g.edit,k);if(q&&q.w>0)J.push({id:g.ei*2+(k==="b"?1:0),end:k,T:{x:q.x,y:q.y},w:q.w});}if(J.length)out.jn=J;}
if(dense){
const pts=[],ts=[],at=[];let prev=null,kept=null,len=0;
dense.forEach((q,i)=>{
const m=q.c||{x:(q[0].x+q[1].x) / 2,y:(q[0].y+q[1].y) / 2};if(prev)len+=dist(m,prev);prev=m;
if(!kept||dist(m,kept)>=0.4||i===dense.length-1){pts.push([m.x,m.y,q[0].x,q[0].y,q[1].x,q[1].y]);ts.push(q.t);at.push(len);kept=m;}
});
const f=ts.findIndex(v=>v!=null);let l=-1;for(let i=ts.length-1;i>=0;i--)if(ts[i]!=null){l=i;break;}
for(let i=0;i<ts.length;i++)if(ts[i]==null)ts[i]=f<0||!len0?(i / Math.max(1,ts.length-1)):i<f?ts[f]-(at[f]-at[i]) / len0:ts[l]+(at[i]-at[l]) / len0;
out.col={pts,len,w:dense.reduce((t,q)=>t+dist(q[0],q[1]),0) / dense.length,ts:ts.map(v=>Math.round(v*1e4) / 1e4)};
if(kf<1)out.col.kf=kf;
}
const walkPairs=railPairs(A,B,rungs,0.5);
if(yes(p,"center_walk_underlay")){
const pos=num(p,"center_walk_underlay_position",50) / 100,reps=Math.max(1,Math.round(num(p,"center_walk_underlay_repeats",2)));
const line=resample(walkPairs.map(([a,b])=>({x:a.x+(b.x-a.x)*pos,y:a.y+(b.y-a.y)*pos})),num(p,"center_walk_underlay_stitch_length_mm",1.5));
let w=[];for(let r=0;r<reps;r++)w=w.concat(r%2?line.slice().reverse():line);
out.under.push(w);
}
if(yes(p,"contour_underlay")){
const ins=num(p,"contour_underlay_inset_mm",0.4),sl=num(p,"contour_underlay_stitch_length_mm",1.5);
const ip=walkPairs.map(q=>insetPair(q,ins));
out.under.push(resample(ip.map(q=>q[0]),sl).concat(resample(ip.map(q=>q[1]).reverse(),sl)));
}
if(yes(p,"zigzag_underlay")){
const ins=num(p,"zigzag_underlay_inset_mm",num(p,"contour_underlay_inset_mm",0.4) / 2),sp=num(p,"zigzag_underlay_spacing_mm",3);
const zp=railPairs(A,B,rungs,sp / 2).map(q=>insetPair(q,ins));
const fwd=zp.map((q,i)=>q[i%2]),back=zp.slice().reverse().map((q,i)=>q[(i+1)%2]);
out.under.push(fwd.concat(back));
}
const comp=pairs.map(([a,b])=>{const w=dist(a,b);return insetPair([a,b],-(pullMM+w*pullPct / 200));});
const top=[],wasShort=[false,false];
comp.forEach((q,i)=>{
const side=i%2;
let pt=q[side];
const prevSame=i>=2?comp[i-2][side]:null;
const crowd=prevSame&&i<comp.length-1&&dist(prevSame,pt)<shortD&&!wasShort[side];
wasShort[side]=!!crowd;
if(crowd){const o=q[1-side];pt={x:pt.x+(o.x-pt.x)*shortIn,y:pt.y+(o.y-pt.y)*shortIn};}
if(top.length){const pr=top[top.length-1],d=dist(pr,pt),n=Math.ceil(d / maxLen);for(let j=1;j<n;j++)top.push({x:pr.x+(pt.x-pr.x)*j / n,y:pr.y+(pt.y-pr.y)*j / n});}
top.push(pt);
});
if(el.end){
const X0=P(el.end,s,ox,oy)[0],X=bend?bend(X0):X0;
let k=0,bd=Infinity;pairs.forEach((q,i)=>{const d=dist({x:(q[0].x+q[1].x) / 2,y:(q[0].y+q[1].y) / 2},X);if(d<bd){bd=d;k=i;}});
const n=pairs.length-1;
if(k>2&&k<n-2){
const mid=q=>({x:(q[0].x+q[1].x) / 2,y:(q[0].y+q[1].y) / 2});
const piece=(from,to)=>{const seq=[];const dir=to>=from?1:-1;for(let i=from;dir>0?i<=to:i>=to;i+=dir)seq.push(i);return seq.map((ii,j)=>comp[ii][j%2]);};
const run1=resample(pairs.slice(0).map(mid),2),run2=resample(pairs.slice(0,k+1).reverse().map(mid),2);
out.top=run1.concat(piece(n,k),run2,piece(0,k));
out.travelSplit=true;
return out;
}
if(k>=n-2){}
else{out.top=top.slice().reverse();return out;}
}
out.top=top;
return out;
}
function runningStitch(el,s,ox,oy,line){
const p=el.p||{},pts=P(el.pts,s,ox,oy);
if(pts.length<2)return null;
if(p.fixed)return pts;
const one=p.stroke_method==="manual_stitch"?pts:runPath(pts,0,num(p,"running_stitch_length_mm",2.5),Math.max(0.05,num(p,"running_stitch_tolerance_mm",0.2)))||splitRun(pts,2.5);
if(line)return line==="bean"?beanOf(one,1):one;
if(p.stroke_method==="manual_stitch")return pts;
let path=one;
const reps=Math.max(1,Math.round(num(p,"repeats",1)));
for(let r=1;r<reps;r++)path=path.concat((r%2?one.slice().reverse():one).slice(1));
const bean=Math.round(num(p,"bean_stitch_repeats",0));
if(bean>0){const b=[path[0]];for(let i=1;i<path.length;i++){for(let r=0;r<bean;r++)b.push(path[i],path[i-1]);b.push(path[i]);}path=b;}
return path;
}
function layoutText(font,text,o){
const s=Math.min(font.maxScale*1.6,Math.max(font.minScale*0.5,o.scale));
const lines=text.split("\n");
const placed=[];
let y=0;
const lineInfos=lines.map((line,li)=>{
const sp=Array.isArray(o.spacing)?+(o.spacing[li]??o.spacing[0]??0):o.spacing;
let x=0,prev=null;const items=[];
for(const raw of line){
let c=raw;
if(c!==" "&&!font.glyphs[c]){const alt=c===c.toUpperCase()?c.toLowerCase():c.toUpperCase();if(font.glyphs[alt])c=alt;}
if(c===" "){const sw=font.advSpace*s;x+=sp<0?Math.max(sw*0.3,sw+sp):sw+sp;prev=" ";continue;}
const gl=font.glyphs[c];
if(!gl){prev=null;continue;}
if(prev&&font.kern[prev+c])x-=font.kern[prev+c]*s;
const lsb=font.lsb&&font.lsb[c]||0,first=!prev||prev===" ";
if(!first)x+=lsb*s;
items.push({c,x,word:prev===" "||!items.length});
const adv=font.adv[c]??font.advDefault??glyphWidth(gl);
const step=(adv-lsb)*s;
x+=sp<0?Math.max(step*0.2,step+sp):step+sp;prev=c;
}
return{items,width:x-(items.length?sp:0)};
});
const maxW=Math.max(0,...lineInfos.map(l=>l.width));
lineInfos.forEach((l,li)=>{
const shift=o.align==="left"?0:o.align==="right"?maxW-l.width:(maxW-l.width) / 2;
for(const it of l.items)placed.push({c:it.c,x:it.x+shift,y:li*font.leading*s*o.lineSpacing,word:it.word,line:li});
});
return{placed,scale:s};
}
function glyphWidth(gl){let m=0;for(const e of gl)for(const k of["a","b","pts"])if(e[k])for(let i=0;i<e[k].length;i+=2)m=Math.max(m,e[k][i]);return m;}
function textWarp(font,placed,scale,shape,bend,whole){
let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
for(const pl of placed)for(const el of font.glyphs[pl.c])for(const k of["a","b","pts"])if(el[k])for(let i=0;i<el[k].length;i+=2){
const x=pl.x+el[k][i]*scale,y=pl.y+el[k][i+1]*scale;
if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
}
const W=x1-x0;if(!(W>1))return null;
const cx=(x0+x1) / 2,cy=(y0+y1) / 2,amt=Math.max(0.05,Math.min(1,bend||0.5));
const span=amt*Math.PI*0.9,R=W / span,rise=amt*W*0.5*(shape==="pennantUp"?-1:1);
const base=sx=>{
if(shape==="pennantUp"||shape==="pennantDown")return{X:sx,Y:(sx / W)*rise,rot:Math.atan2(rise,W)};
const th=sx / R;
if(shape==="archUp")return{X:R*Math.sin(th),Y:R*(1-Math.cos(th)),rot:th};
if(shape==="archDown")return{X:R*Math.sin(th),Y:-R*(1-Math.cos(th)),rot:-th};
const u=2*sx / W;return{X:sx,Y:amt*W*0.15*u*u,rot:0};
};
const mid=new Map(),tops=[],bots=[];
if(whole)for(const pl of placed){
let a=Infinity,b=-Infinity,t=Infinity,u=-Infinity;
for(const el of font.glyphs[pl.c])for(const k of["a","b","pts"])if(el[k])for(let i=0;i<el[k].length;i+=2){const x=pl.x+el[k][i]*scale,y=pl.y+el[k][i+1]*scale;if(x<a)a=x;if(x>b)b=x;if(y<t)t=y;if(y>u)u=y;}
if(a<=b){mid.set(pl,(a+b) / 2);tops.push(t);bots.push(u);}
}
const med=v=>v.slice().sort((p,q)=>p-q)[v.length>>1],ref=!tops.length?cy:shape==="archUp"?med(bots):shape==="archDown"?med(tops):cy;
const slant=shape==="pennantUp"||shape==="pennantDown";
const map=(x,y,pl)=>{
const lx=pl&&mid.get(pl);
if(lx==null){const m=base(x-cx),dy=y-cy;return[cx+m.X-dy*Math.sin(m.rot),cy+m.Y+dy*Math.cos(m.rot)];}
const s=lx-cx,m=slant?{X:s*Math.cos(Math.atan2(rise,W)),Y:s*Math.sin(Math.atan2(rise,W)),rot:Math.atan2(rise,W)}:base(s);
const dx=x-lx,dy=y-ref,c=Math.cos(m.rot),sn=Math.sin(m.rot);
return[cx+m.X+dx*c-dy*sn,ref+m.Y+dx*sn+dy*c];
};
const conv=(arr,pl)=>{if(!arr)return arr;const o2=[];for(let i=0;i+1<arr.length;i+=2)o2.push(...map(pl.x+arr[i]*scale,pl.y+arr[i+1]*scale,pl));return o2;};
const fn=(el,pl)=>({...el,a:conv(el.a,pl),b:conv(el.b,pl),pts:conv(el.pts,pl),end:conv(el.end,pl),g:el.g&&el.g.map(r=>conv(r,pl))});
fn.map=map;return fn;
}
function drawnEl(gp,gw,pl,scale,maxSatin,ed){
const pts=gp.filter(q=>Array.isArray(q)&&isFinite(+q[0])&&isFinite(+q[1])).map(q=>({x:pl.x+q[0]*scale,y:pl.y+q[1]*scale,w:q[2]!=null&&+q[2]>0?+q[2]*scale:null}));
const LN=ed&&ed.cl?(nodeList(ed.nodes).length>=3?loopFromNodes(ed.nodes,pts):null)||{pts,loop:+ed.cl===2?2:1}:null;
const rails=LN?loopRails(LN.pts,(+gw||0)*scale,0.4,maxSatin||7,LN.loop):drawnRails(pts,(+gw||0)*scale,0.4,maxSatin||7);if(!rails)return null;
const u=q=>[(q.x-pl.x) / scale,(q.y-pl.y) / scale],W=rails.map(r=>r.tl*2).sort((a,b)=>a-b)[rails.length>>1];
const p={zigzag_spacing_mm:"0.4"};
if(W<2)p.center_walk_underlay="True";else{p.contour_underlay="True";if(W>=3.5)p.zigzag_underlay="True";}
return{t:"s",a:rails.flatMap(r=>u(r.L)),b:rails.flatMap(r=>u(r.R)),g:rails.map(r=>u(r.L).concat(u(r.R))),p,...(LN?{loop:rails.loop}:{})};
}
function nearPoly(q,pg,tol){
if(inPoly(q,pg))return true;
for(let i=0,j=pg.length-1;i<pg.length;j=i++){const a=pg[j],b=pg[i],vx=b.x-a.x,vy=b.y-a.y,L2=vx*vx+vy*vy||1e-9,t=Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / L2));if(Math.hypot(a.x+vx*t-q.x,a.y+vy*t-q.y)<=tol)return true;}
return false;
}
function inPoly(q,pg){
let c=false;
for(let i=0,j=pg.length-1;i<pg.length;j=i++)if((pg[i].y>q.y)!==(pg[j].y>q.y)&&q.x<pg[i].x+(q.y-pg[i].y)*(pg[j].x-pg[i].x) / (pg[j].y-pg[i].y))c=!c;
return c;
}
function stitchText(font,text,o){
const{placed,scale}=layoutText(font,text,o);
const g={pull:o.pull??0,maxSatin:o.satinSplit===false?12:o.maxSatin??7,split:o.satinSplit!==false,own:!!o.maxSatinSet,zigScale:o.zigScale??1};
const warp=o.shape&&o.shape!=="straight"&&!text.includes("\n")?textWarp(font,placed,scale,o.shape,o.bend,!!o.whole):null;
if(o.edits&&o.edits.length&&!warp)o={...o,edits:o.edits.map(e=>{
if(!e||!e.to)return e;const to={};let ch=false;
for(const k of["a","b"]){const q=e.to[k];if(!q)continue;const L=q.l!=null?placed[q.l]:null;if(L&&isFinite(+q.gx)&&isFinite(+q.gy)){to[k]={...q,x:+q.gx*scale+L.x,y:+q.gy*scale+L.y};ch=true;}else to[k]=q;}
return ch?{...e,to}:e;
})};
const cvNow=warp?o.shape+":"+Math.round((o.bend||0)*100)+(o.whole?":w":""):"";
if(o.edits&&o.edits.length&&o.edits.some(e=>e&&e.nodes))o={...o,edits:o.edits.map(e=>{
if(!e||!e.nodes)return e;
if(!e.ng)return(e.cv||"")===cvNow?e:{...e,nodes:null};
const L=placed[e.add?e.l:+String(e.k).split(".")[0]];
return{...e,nodes:L?e.nodes.map(q=>{const x=q[1]*scale+L.x,y=q[2]*scale+L.y,m=warp?warp.map(x,y,L):[x,y];return[q[0],m[0],m[1],q[3]?1:0];}):null};
})};
const letters=[],shapes=[],columns=[],joins=[],polys=[];
const LN=v=>v==="run"||v==="bean"?v:null,lineOf=ed=>LN(ed&&ed.st)||LN(o.line);
const runLen=Math.max(1.5,Math.min(RUN.len,font.size*scale*0.2));
const midRun=(A,B,ln,ei,others)=>{
const M=railMid(A,B);if(!M)return null;
const len=cumLen(M)[M.length-1],W=(dist(A[0],B[0])+dist(A[A.length-1],B[B.length-1])+dist(A[A.length>>1],B[B.length>>1])) / 3;
if(others&&len<Math.max(1.2,1.6*W)&&M.some(q=>others.some(pg=>nearPoly(q,pg,0.2))))return null;
const r=runPath(M,ln==="bean"?1:0,runLen,0.15);if(!r||r.length<2)return null;r.under=true;r.maxLen=1e6;r.el=ei;shapes.push({line:r});grow(r);return r;};
let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
const grow=pts=>{for(const q of pts){if(q.x<minX)minX=q.x;if(q.x>maxX)maxX=q.x;if(q.y<minY)minY=q.y;if(q.y>maxY)maxY=q.y;}};
for(const[pi,pl]of placed.entries()){
const segs=[],was=[],now=[],runs=[];
const sc=warp?1:scale,px=warp?0:pl.x,py=warp?0:pl.y;
const els=font.glyphs[pl.c].map(el0=>warp?warp(el0,pl):el0);
const allPg=els.map(e=>e.t==="s"&&e.a&&e.b?P(e.a,sc,px,py).concat(P(e.b,sc,px,py).reverse()):null),colPg=LN(o.line)?allPg.filter(Boolean):[];
const edOf=ei=>o.edits?o.edits.find(x=>x&&x.k===pi+"."+ei&&(!x.c||x.c===pl.c))||null:null;
const cols=new Map(),shift=new Map(),drop=new Set(),bends=[];
if(o.edits&&o.edits.length){
const mid=(A,B,i)=>({x:(A[i].x+B[i].x) / 2,y:(A[i].y+B[i].y) / 2}),ends=[];
els.forEach((el,ei)=>{
const ed=el.t==="s"?edOf(ei):null,bent=!!ed&&(knotList(ed.knots).length>0||nodeList(ed.nodes).length>0);if(!ed||!(+ed.a||+ed.b||bent))return;
const col=satinColumn(el,sc,px,py,{...g,edit:ed,ei:o.edits.indexOf(ed),report:!!o.columns});cols.set(ei,col);
if(col.bend)bends.push(col.bend);
if(!(+ed.a||+ed.b))return;
const A=P(el.a,sc,px,py),B=P(el.b,sc,px,py),n=Math.min(A.length,B.length);if(!col.A||col.A.length<2||n<2)return;
const M=A.slice(0,n).map((q,i)=>mid(A,B,i)),cl=cumLen(M),len=cl[n-1],W=A.slice(0,n).reduce((t,q,i)=>t+dist(q,B[i]),0) / n;
const nA=Math.min(col.A.length,col.B.length);
for(const[k,i0,j]of[["a",0,0],["b",n-1,nA-1]]){
if(!(+ed[k]))continue;
const E0=M[i0],E1=mid(col.A,col.B,j),back=Math.min(1.2,len / 2);
const bi=k==="a"?cl.findIndex(v=>v>=back):cl.findIndex(v=>v>=len-back),bk=M[Math.max(0,bi)],ul=dist(E0,bk)||1;
const we=[];for(let i=0;i<n;i++)if(k==="a"?cl[i]<=2:len-cl[i]<=2)we.push(dist(A[i],B[i]));we.sort((p,q)=>p-q);
const Wend=Math.max(0.8,we.length?we[we.length>>1]:W),jt=edTo(ed,k);
ends.push({E0,d:{x:E1.x-E0.x,y:E1.y-E0.y},u:{x:(E0.x-bk.x) / ul,y:(E0.y-bk.y) / ul},W:Math.min(W,Wend*1.5),len,ei,drop:!!(jt&&jt.w>0)});
}
});
const near=(q,pg,tol)=>{if(inPoly(q,pg))return true;for(let i=0,j=pg.length-1;i<pg.length;j=i++){const a=pg[j],b=pg[i],vx=b.x-a.x,vy=b.y-a.y,L2=vx*vx+vy*vy||1e-9,t=Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / L2));if(Math.hypot(a.x+vx*t-q.x,a.y+vy*t-q.y)<=tol)return true;}return false;};
const caps=[];
if(ends.length)els.forEach((el,ei)=>{
if(el.t!=="s"||edOf(ei))return;
const pg=P(el.a,sc,px,py).concat(P(el.b,sc,px,py).reverse());if(pg.length<3)return;
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,gx=0,gy=0;
for(const q of pg){x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);gx+=q.x / pg.length;gy+=q.y / pg.length;}
const ext=Math.hypot(x1-x0,y1-y0);
for(const e of ends){
if(e.ei===ei||ext>Math.max(2*e.W,2)||ext>0.35*e.len)continue;
if((gx-e.E0.x)*e.u.x+(gy-e.E0.y)*e.u.y<-0.5*e.W)continue;
if(!near(e.E0,pg,0.5*e.W+0.5))continue;
if(e.drop){drop.add(ei);caps.push({pg,drop:true});break;}
shift.set(ei,e.d);caps.push({pg,d:e.d});break;
}
});
if(caps.length)els.forEach((el,ei)=>{
if(el.t!=="r"||!el.pts||el.pts.length<4)return;
const pts=P(el.pts,sc,px,py),k=caps.findIndex(c=>pts.every(q=>near(q,c.pg,0.3)));
if(k>=0){if(caps[k].drop)drop.add(ei);else shift.set(ei,caps[k].d);}
});
}
const zigs=new Map(),zmv=[];
if(o.columns||(o.edits&&o.edits.length))els.forEach((el,ei)=>{
if(el.t!=="r"||!el.p||!el.p.fixed)return;
zigs.set(ei,fpZigOf(font.glyphs[pl.c][ei]).map((v,k)=>{
const id=ei+"z"+k,e=edOf(id),z={v,e},zel=fpZigEl(el.pts,v);if(!o.columns&&!e)return z;
const col=satinColumn(zel,sc,px,py,{...g,edit:e,ei:e?o.edits.indexOf(e):-1,report:!!o.columns});
if(o.columns&&col.col)columns.push({k:pi+"."+id,c:pl.c,edit:e?o.edits.indexOf(e):-1,closed:false,...col.col,...(warp?{}:{lo:[pl.x,pl.y,scale]})});
if(!e||!col.A||col.A.length<2)return z;
const was=satinColumn(zel,sc,px,py,{...g,edit:{w:1},ei:-1});if(!was.A||was.A.length<2)return z;
z.col=col;z.map=fpZigMap(was.A,was.B,col.A,col.B);zmv.push(z.map.move);return z;
}));
});
const zigRun=(r,ei)=>{
const out=[],L=zigs.get(ei)||[],put=(a,b)=>{for(let i=a;i<b;i++)out.push(zmv.reduce((q,f)=>f(q),r[i]));};let at=0;
for(const z of L){
const a=z.v[0],b=z.v[z.v.length-1];put(at,a);at=b+1;
if(!z.map){out.push(...r.slice(a,b+1));continue;}
const ln=LN(z.e.st),M=ln?railMid(z.col.A,z.col.B):null,q=M&&runPath(M,ln==="bean"?1:0,runLen,0.15),pg=z.col.A.concat(z.col.B.slice().reverse());
out.push(...(q&&q.length>1?q:z.map.rows(r,z.v,Math.max(0.5,Math.min(2,+z.e.d||1)),z.e.p!=null?Math.max(0,Math.min(1,+z.e.p)):0,g.maxSatin)));
if(!(q&&q.length>1)){shapes.push({poly:pg});grow(pg);}
}
put(at,r.length);const all=[];for(const q of out){const b=all[all.length-1],m=b?Math.ceil(dist(b,q) / Math.max(g.maxSatin,7.5)):1;for(let h=1;h<m;h++)all.push({x:b.x+(q.x-b.x)*h / m,y:b.y+(q.y-b.y)*h / m});all.push(q);}return all;
};
const moved=(el,d)=>{const f=a=>a.map((v,i)=>v+(i%2?d.y:d.x) / sc);return{...el,...(el.a?{a:f(el.a),b:f(el.b)}:{}),...(el.g?{g:el.g.map(f)}:{}),...(el.pts?{pts:f(el.pts)}:{})};};
let gapNext=false;
const drawn=[];
if(o.edits&&!warp)o.edits.forEach((ed,j)=>{
if(!ed||!ed.add||ed.l!==pi||(ed.c&&ed.c!==pl.c)||!Array.isArray(ed.gp))return;
const el=drawnEl(ed.gp,ed.gw,pl,scale,g.maxSatin,ed);if(!el)return;
const DA=P(el.a,sc,px,py),DB=P(el.b,sc,px,py),C=DA.map((q,i)=>({x:(q.x+DB[i].x) / 2,y:(q.y+DB[i].y) / 2})),fp=DA.concat(DB.slice().reverse());
let gone=-1;
els.forEach((e2,ei)=>{
if(e2.t!=="s"||drop.has(ei)||edOf(ei))return;
const A2=P(e2.a,sc,px,py),B2=P(e2.b,sc,px,py);if(A2.length<2||B2.length<2)return;
const at2=(Q,t)=>{const cl=cumLen(Q),L=cl[cl.length-1]*t;let i=1;while(i<Q.length-1&&cl[i]<L)i++;const f=(L-cl[i-1]) / ((cl[i]-cl[i-1])||1);return{x:Q[i-1].x+(Q[i].x-Q[i-1].x)*f,y:Q[i-1].y+(Q[i].y-Q[i-1].y)*f};};
let k=0;for(let i=0;i<=20;i++){const a=at2(A2,i / 20),b=at2(B2,i / 20);if(inPoly({x:(a.x+b.x) / 2,y:(a.y+b.y) / 2},fp))k++;}
if(k>=0.7*21){drop.add(ei);if(gone<0)gone=ei;}
});
let at=gone>=0?gone:els.length;
for(let ei=0;ei<els.length&&at===els.length;ei++){const e2=els[ei];if(e2.t!=="s"||drop.has(ei))continue;const pg=P(e2.a,sc,px,py).concat(P(e2.b,sc,px,py).reverse());if(pg.length>2&&C.some(q=>inPoly(q,pg)))at=ei;}
const ref=at<els.length?els[at]:els.find(e2=>e2.t==="s");
if(ref&&ref.p)for(const k of["pull_compensation_mm","zigzag_spacing_mm"])if(ref.p[k]!=null&&ref.p[k]!=="")el.p[k]=ref.p[k];
if(at<els.length){
const inD=q=>nearPoly(q,fp,0.3);
let nx=at;
for(;nx<els.length;nx++){
const e2=els[nx];if(drop.has(nx))continue;
if(e2.t!=="s"&&e2.pts&&e2.pts.length>=4){const Q=P(e2.pts,sc,px,py);if(Q.filter(inD).length>=0.9*Q.length){drop.add(nx);continue;}}
break;
}
const e2=els[nx],N=!e2?null:e2.t==="s"&&e2.a&&e2.b&&e2.a.length>=2?P([(e2.a[0]+e2.b[0]) / 2,(e2.a[1]+e2.b[1]) / 2],sc,px,py)[0]:e2.pts&&e2.pts.length>=2?P(e2.pts.slice(0,2),sc,px,py)[0]:null;
if(N){
let k=0,bd=Infinity;C.forEach((q,i)=>{const d=dist(q,N);if(d<bd){bd=d;k=i;}});
const cl=cumLen(C),L=cl[cl.length-1],hw=dist(DA[k],DB[k]) / 2;
if(bd<=hw+2&&cl[k]>=2&&L-cl[k]>=2&&Math.min(dist(C[0],N),dist(C[C.length-1],N))>bd+2)el.end=[(C[k].x-px) / sc,(C[k].y-py) / sc];
}
}
drawn.push({ed,j,el,at});
});
const drawnSegs=d=>{
const col=satinColumn(d.el,sc,px,py,{...g,edit:d.el.loop?loopEd(d.ed):d.ed,ei:d.j,report:!!o.columns});
if(col.col)columns.push({k:pi+".d"+d.j,c:pl.c,edit:d.j,closed:false,drawn:true,...col.col,lo:[pl.x,pl.y,scale],...(d.el.loop?{loop:d.el.loop}:{})});
const ln=lineOf(d.ed);if(ln){const r=midRun(col.A&&col.A.length>1?col.A:P(d.el.a,sc,px,py),col.B&&col.B.length>1?col.B:P(d.el.b,sc,px,py),ln,-1);if(r){r.drawn=true;segs.push(r);}return;}
if(col.jn&&col.top){const ids=col.jn.map(q=>q.id);for(const u of col.under)u.jo=ids;col.top.jo=ids;col.top.jT=col.jn[0].T;col.top.jW=col.jn[0].w;col.top.jE=col.jn;for(const q of col.jn)joins.push({...q,top:col.top,src:q});}
for(const u of col.under)if(u.length>1){u.under=true;u.maxLen=1e6;u.el=-1;segs.push(u);}
if(col.top&&col.top.length>1){col.top.maxLen=1e6;col.top.el=-1;col.top.drawn=true;segs.push(col.top);}
const pg=col.A.concat(col.B.slice().reverse());shapes.push({poly:pg});grow(col.A);grow(col.B);now.push(pg);was.push(pg);
if(col.top)polys.push({poly:pg,top:col.top});
};
els.forEach((el0,ei)=>{
for(const d of drawn)if(d.at===ei)drawnSegs(d);
if(drop.has(ei))return;
const el=shift.has(ei)?moved(el0,shift.get(ei)):el0,n0=segs.length;
const short=elSegs(el,el0,ei);
if(el0.ci!=null)for(let k=n0;k<segs.length;k++)segs[k].ci=el0.ci;
if(segs.length>n0){if(gapNext||short)segs[n0].gapIn=true;gapNext=short;}
});
for(const d of drawn)if(d.at>=els.length)drawnSegs(d);
function elSegs(el,el0,ei){
if(el.t==="s"){
const key=pi+"."+ei,ed=edOf(ei);
const col=cols.get(ei)||satinColumn(el,sc,px,py,{...g,edit:ed,ei:ed?o.edits.indexOf(ed):-1,report:!!o.columns});
if(col.col)columns.push({k:key,c:pl.c,edit:ed?o.edits.indexOf(ed):-1,closed:false,...col.col,...(warp?{}:{lo:[pl.x,pl.y,scale]})});
const ln=lineOf(ed);
if(ln){const r=midRun(col.A&&col.A.length>1?col.A:P(el.a,sc,px,py),col.B&&col.B.length>1?col.B:P(el.b,sc,px,py),ln,ei,allPg.filter((pg,k)=>k!==ei&&pg));if(r)segs.push(r);return false;}
if(col.jn&&col.top){const ids=col.jn.map(q=>q.id);for(const u of col.under)u.jo=ids;col.top.jo=ids;col.top.jT=col.jn[0].T;col.top.jW=col.jn[0].w;col.top.jE=col.jn;for(const q of col.jn)joins.push({...q,top:col.top,src:q});}
const short=!!ed&&(+ed.a<0||+ed.b<0);
for(const u of col.under)if(u.length>1){u.under=true;u.maxLen=1e6;u.el=ei;segs.push(u);}
if(col.top&&col.top.length>1){col.top.maxLen=1e6;col.top.el=ei;if(col.travelSplit)col.top.keepDir=true;segs.push(col.top);}
const A=P(el.a,sc,px,py),B=P(el.b,sc,px,py),poly=A.concat(B.slice().reverse());
const polyNow=col.A?col.A.concat(col.B.slice().reverse()):poly;
const polyWas=el===el0?poly:P(el0.a,sc,px,py).concat(P(el0.b,sc,px,py).reverse());
was.push(polyWas);now.push(polyNow);shapes.push({poly:polyNow});grow(col.A||A);grow(col.B||B);
if(col.top)polys.push({poly:polyNow,top:col.top});
return short;
}else if(el.t==="r"){
if(LN(o.line)&&colPg.length){const Q0=P(el.pts,sc,px,py),Q=Q0.length>1&&cumLen(Q0)[Q0.length-1]>0.05?resample(Q0,0.3):Q0;if(Q.filter(q=>colPg.some(pg=>nearPoly(q,pg,0.4))).length>=0.8*Q.length)return false;}
let r=runningStitch(el,sc,px,py,LN(o.line));
if(r&&zmv.length&&el.p&&el.p.fixed)r=zigRun(r,ei);
if(r&&bends.length)r=r.map(q=>bends.reduce((p,f)=>f(p),q));
if(r){if(!(el.p&&el.p.fixed))r.under=true;r.maxLen=1e6;r.el=ei;if(el!==el0)r.moved=true;segs.push(r);runs.push(r);shapes.push({line:bends.length||zmv.length?r:P(el.pts,sc,px,py)});grow(r);}
}
return false;
}
if(runs.length&&was.some((q,i)=>q!==now[i])){
const out=q=>was.some(pg=>inPoly(q,pg))&&!now.some(pg=>inPoly(q,pg));
for(const r of runs){
if(r.moved)continue;
const at=segs.indexOf(r),parts=[];let cur=[];
r.forEach((q,i)=>{
const mid=i?{x:(q.x+r[i-1].x) / 2,y:(q.y+r[i-1].y) / 2}:q;
if(out(q)||out(mid)){if(cur.length>1)parts.push(cur);cur=out(q)?[]:[q];}else cur.push(q);
});
if(cur.length>1)parts.push(cur);
for(const u of parts){u.under=true;u.maxLen=1e6;u.el=r.el;if(r.ci!=null)u.ci=r.ci;}
parts.forEach((u,k)=>{if(k||u[0]!==r[0]||r.gapIn)u.gapIn=true;});
const lastP=parts[parts.length-1],nx=segs[at+1];
if(nx&&(!lastP||lastP[lastP.length-1]!==r[r.length-1]))nx.gapIn=true;
segs.splice(at,1,...parts);
}
}
if(font.threads){let t=segs.find(s=>s.ci!=null);t=t?t.ci:0;for(const s of segs){if(s.ci==null)s.ci=t;t=s.ci;}}
if(segs.length)letters.push({c:pl.c,segs,word:pl.word,line:pl.line});
}
for(const J of joins){
let best=null,bd=0.4;
for(const c of polys){
if(c.top===J.top)continue;
let e=Infinity;const pg=c.poly;
for(let i=0,j=pg.length-1;i<pg.length;j=i++){const a=pg[j],b=pg[i],vx=b.x-a.x,vy=b.y-a.y,L2=vx*vx+vy*vy||1e-9,t=Math.max(0,Math.min(1,((J.T.x-a.x)*vx+(J.T.y-a.y)*vy) / L2));e=Math.min(e,Math.hypot(a.x+vx*t-J.T.x,a.y+vy*t-J.T.y));}
const d=inPoly(J.T,pg)?-e:e;if(d<bd){bd=d;best=c;}
}
if(best){best.top.tg=(best.top.tg||[]).concat(J.id);J.src.ok=true;}
}
return{letters,shapes,columns,scale,bounds:{minX,minY,maxX,maxY}};
}
function fontDesign(font,text,o){
const r=stitchText(font,text,o);
if(!r.letters.length)return null;
const pxmm=o.pxmm||0.1,pad=o.pad||1.5;
const{minX,minY,maxX,maxY}=r.bounds,dx=-minX+pad,dy=-minY+pad;
const w=Math.ceil((maxX-minX+2*pad) / pxmm),h=Math.ceil((maxY-minY+2*pad) / pxmm);
const m=new Uint8Array(w*h);
const fillPoly=poly=>{
const ys=poly.map(q=>(q.y+dy) / pxmm),xs=poly.map(q=>(q.x+dx) / pxmm);
const y0=Math.max(0,Math.floor(Math.min(...ys))),y1=Math.min(h-1,Math.ceil(Math.max(...ys)));
for(let y=y0;y<=y1;y++){
const yc=y+0.5,xi=[];
for(let i=0,j=poly.length-1;i<poly.length;j=i++)if((ys[i]>yc)!==(ys[j]>yc))xi.push(xs[i]+(yc-ys[i])*(xs[j]-xs[i]) / (ys[j]-ys[i]));
xi.sort((a,b)=>a-b);
for(let k2=0;k2+1<xi.length;k2+=2)for(let x=Math.max(0,Math.ceil(xi[k2]-0.5));x<=Math.min(w-1,Math.floor(xi[k2+1]-0.5));x++)m[y*w+x]=1;
}
};
const stroke=(line,rad)=>{
const rp=Math.max(1,Math.round(rad / pxmm));
for(let i=1;i<line.length;i++){
const a=line[i-1],b=line[i],n=Math.max(1,Math.ceil(dist(a,b) / (pxmm*0.7)));
for(let k2=0;k2<=n;k2++){
const x=Math.round((a.x+(b.x-a.x)*k2 / n+dx) / pxmm),y=Math.round((a.y+(b.y-a.y)*k2 / n+dy) / pxmm);
for(let yy=y-rp;yy<=y+rp;yy++)for(let xx=x-rp;xx<=x+rp;xx++)if(xx>=0&&yy>=0&&xx<w&&yy<h)m[yy*w+xx]=1;
}
}
};
for(const sh of r.shapes){if(sh.poly)fillPoly(sh.poly);else stroke(sh.line,0.3);}
const labels=new Int16Array(w*h);for(let i=0;i<m.length;i++)labels[i]=m[i]?0:-1;
for(const L of r.letters)for(const sg of L.segs)for(let i=0;i<sg.length;i++)sg[i]={x:sg[i].x+dx,y:sg[i].y+dy};
const jTs=new Map();for(const L of r.letters)for(const sg of L.segs)if(sg.jT){if(!jTs.has(sg.jT))jTs.set(sg.jT,{x:sg.jT.x+dx,y:sg.jT.y+dy});sg.jT=jTs.get(sg.jT);if(sg.jE)sg.jE=sg.jE.map(q=>({...q,T:{x:q.T.x+dx,y:q.T.y+dy}}));}
const columns=o.columns?r.columns.map(c=>({...c,pts:c.pts.map(q=>q.map((v,k)=>v+(k%2?dy:dx)))})):undefined;
const many=font.threads&&font.threads.length>1?fontPasses(r.letters,w,h,pxmm):null;
return{labels,w,h,pxmm,letters:r.letters,scale:r.scale,columns,org:[dx,dy],...(many?{threads:font.threads,passes:many.passes,cmap:many.cmap,...(font.steps?{steps:true}:{})}:{})};
}
function fontPasses(letters,w,h,pxmm){
const seqs=letters.map(L=>{const b=[];for(const s of L.segs){const c=s.ci|0;if(!b.length||b[b.length-1].ci!==c)b.push({ci:c,segs:[]});b[b.length-1].segs.push(s);}return b;});
const n=seqs.length,key=at=>at.join(","),left=at=>{let m=0,s=0;at.forEach((k,i)=>{const r=seqs[i].length-k;m=Math.max(m,r);s+=r;});return m*1000+s;};
let layer=[{at:seqs.map(()=>0),path:[]}],done=null;
for(let depth=0;depth<4096&&!done;depth++){
const next=new Map();
for(const st of layer){
const cs=new Set();st.at.forEach((k,i)=>{if(k<seqs[i].length)cs.add(seqs[i][k].ci);});
if(!cs.size){done=st;break;}
for(const c of cs){const at=st.at.map((k,i)=>k<seqs[i].length&&seqs[i][k].ci===c?k+1:k),kk=key(at);if(!next.has(kk))next.set(kk,{at,path:st.path.concat(c)});}
}
if(done)break;
layer=[...next.values()].sort((a,b)=>left(a.at)-left(b.at)).slice(0,n>6?600:4000);
if(!layer.length)break;
}
const passes=(done?done.path:[]).map(ci=>({ci})),at=seqs.map(()=>0);
passes.forEach((p,k)=>seqs.forEach((q,i)=>{if(at[i]<q.length&&q[at[i]].ci===p.ci){for(const s of q[at[i]].segs)s.pass=k;at[i]++;}}));
const cmap=new Int16Array(w*h).fill(-1),rp=Math.max(1,Math.round(0.35 / pxmm)),by=passes.map(()=>[]);
for(const L of letters)for(const s of L.segs)if(s.pass!=null)by[s.pass].push(s);
by.forEach((list,p)=>{const v=passes[p].ci;for(const sg of list)for(let i=0;i<sg.length;i++){
const a=sg[i],b=sg[i+1]||a,n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y) / (pxmm*0.7)));
for(let k=0;k<=n;k++){const x=Math.round((a.x+(b.x-a.x)*k / n) / pxmm),y=Math.round((a.y+(b.y-a.y)*k / n) / pxmm);
for(let yy=y-rp;yy<=y+rp;yy++)for(let xx=x-rp;xx<=x+rp;xx++)if(xx>=0&&yy>=0&&xx<w&&yy<h)cmap[yy*w+xx]=v;}
}});
return{passes,cmap};
}
const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
function nearestEnd(u){
const ends=[];for(const c2 of u)for(const cv of c2)ends.push(cv);
const scan=p=>{let best=u[0][0],bd=Infinity;for(const cv of ends){const d=dist(cv[cv.length-1],p);if(d<bd){bd=d;best=cv;}}return best;};
if(ends.length<=24)return scan;
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const cv of ends){const q=cv[cv.length-1];if(!isFinite(q.x)||!isFinite(q.y))return scan;if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y;}
const cell=Math.max(0.25,Math.sqrt(((x1-x0)*(y1-y0)||1) / ends.length));
const gw=Math.floor((x1-x0) / cell)+1,gh=Math.floor((y1-y0) / cell)+1,grid=new Map();
ends.forEach((cv,k)=>{const q=cv[cv.length-1],key=Math.floor((q.y-y0) / cell)*gw+Math.floor((q.x-x0) / cell);const a=grid.get(key);if(a)a.push(k);else grid.set(key,[k]);});
return p=>{
if(!isFinite(p.x)||!isFinite(p.y))return scan(p);
const cx=Math.floor((p.x-x0) / cell),cy=Math.floor((p.y-y0) / cell);
let bk=-1,bd=Infinity;
const look=(gx,gy)=>{
if(gx<0||gy<0||gx>=gw||gy>=gh)return;
const a=grid.get(gy*gw+gx);if(!a)return;
for(const k of a){const cv=ends[k],d=dist(cv[cv.length-1],p);if(d<bd||(d===bd&&k<bk)){bd=d;bk=k;}}
};
const rmax=Math.max(Math.abs(cx),Math.abs(cx-gw+1),Math.abs(cy),Math.abs(cy-gh+1));
for(let r=0;r<=rmax;r++){
if(bk>=0&&(r-2)*cell>bd)break;
if(r===0)look(cx,cy);
else for(let t=-r;t<=r;t++){look(cx+t,cy-r);look(cx+t,cy+r);if(t>-r&&t<r){look(cx-r,cy+t);look(cx+r,cy+t);}}
}
return bk>=0?ends[bk]:u[0][0];
};
}
function orderRuns(runSets,pos){
const left=runSets.slice(),out=[];
while(left.length){
let best=null,bd=Infinity,bi=-1;
left.forEach((set,i)=>{
for(const v of set){
const cands=[v];
if(!v.noReverse){const r=v.slice().reverse();r.maxLen=v.maxLen;cands.push(r);}
for(const cand of cands){
const d=pos?dist(pos,cand[0]):0;
if(d<bd){bd=d;best=cand;bi=i;}
}
}
});
out.push(best);pos=best[best.length-1];left.splice(bi,1);
}
return out;
}
const WALL={on:true,mix:true,minCover:0.75,units:true,over:40,pops:4000,soft:4,softFallback:false,trim:50,look:0.5,pilot:10,most:2e7,cutCost:8,redoPilot:6,redoMost:2e6,tree:true,contourSatin:true,splitMixed:true};
function makeRouter(allowedCount,sameCount,gw,gh,cell,perCell,walls,cutCell,minCover=0.45){
const cost=new Float32Array(gw*gh),region=new Int32Array(gw*gh).fill(-1);
for(let i=0;i<cost.length;i++){
if(allowedCount[i]>=perCell*minCover)cost[i]=sameCount[i]>=allowedCount[i] / 2?1:1.3;
}
if(walls){
const edge=new Uint8Array(gw*gh);
for(let i=0;i<cost.length;i++){if(!cost[i])continue;const x=i%gw,y=(i / gw)|0;if(x===0||y===0||x===gw-1||y===gh-1||!cost[i-1]||!cost[i+1]||!cost[i-gw]||!cost[i+gw])edge[i]=1;}
for(let i=0;i<cost.length;i++)if(edge[i])cost[i]*=4;
if(cutCell)for(let i=0;i<cost.length;i++)if(cutCell[i]&&cost[i])cost[i]=Math.max(cost[i],WALL.cutCost);
}
let nreg=0;const stack=[];
for(let s=0;s<cost.length;s++){
if(!cost[s]||region[s]>=0)continue;
region[s]=nreg;stack.push(s);
while(stack.length){
const i=stack.pop(),x=i%gw,y=(i / gw)|0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=gw||yy>=gh)continue;
const j=yy*gw+xx;if(cost[j]&&region[j]<0){region[j]=nreg;stack.push(j);}
}
}
nreg++;
}
const covered=new Uint8Array(gw*gh);
const zA=walls?new Int32Array(gw*gh):null,zB=walls?new Int32Array(gw*gh):null,memo=new Map();let zh=0,zg=0;
if(walls){const maker=a=>()=>{let t=(a=(a+0x6D2B79F5)|0);t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return(t^(t>>>14))|0;},nA=maker(0x9e3779b9),nB=maker(0x85ebca6b);for(let i=0;i<zA.length;i++){zA[i]=nA();zB[i]=nB();}}
const joined=new Uint8Array(gw*gh);let anyJoined=false;
const cellOf=(p,reach)=>{
const x=Math.floor(p.x / cell),y=Math.floor(p.y / cell);
let best=-1,bd=Infinity;
for(let r=0,R=reach?Math.max(2,Math.ceil(reach / cell)):2;r<=R&&best<0;r++)
for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=gw||yy>=gh)continue;
const j=yy*gw+xx;if(!cost[j])continue;
const d=dx*dx+dy*dy;if(d<bd){bd=d;best=j;}
}
return best;
};
const regionOf=p=>{const c=cellOf(p);return c<0?-1:region[c];};
const markLine=(p,q,log,jn)=>{
const n=Math.max(1,Math.ceil(dist(p,q) / (cell*0.7)));
const E=jn&&jn.ends&&jn.ends.length?jn.ends:null,inE=(x,y)=>!!E&&E.some(e=>Math.hypot(x-e.T.x,y-e.T.y)<e.r);
if(inE((p.x+q.x) / 2,(p.y+q.y) / 2))return;
for(let k=0;k<=n;k++){
const x=Math.floor((p.x+(q.x-p.x)*k / n) / cell),y=Math.floor((p.y+(q.y-p.y)*k / n) / cell);
if(x>=0&&y>=0&&x<gw&&y<gh){const j=y*gw+x;if(inE((x+0.5)*cell,(y+0.5)*cell))continue;if(!covered[j]){if(log)log.push(j);if(walls){zh^=zA[j];zg^=zB[j];}}covered[j]=1;if(jn){joined[j]=1;anyJoined=true;}}
}
};
const unmark=log=>{
for(let k=0,L=log.length;k<L;k++){
const e=log[k];
if(typeof e==="number"){if(walls&&covered[e]){zh^=zA[e];zg^=zB[e];}covered[e]=0;}
else{
let xa=0,xb=0;
for(let m=0,M=e.length;m<M;m++){const j=e[m];if(!covered[j]&&walls){xa^=zA[j];xb^=zB[j];}covered[j]=0;}
if(walls){zh^=e.fa^xa;zg^=e.fb^xb;}
}
}
};
const cellsOf=(p,q,out)=>{
const n=Math.max(1,Math.ceil(dist(p,q) / (cell*0.7)));
for(let k=0;k<=n;k++){
const x=Math.floor((p.x+(q.x-p.x)*k / n) / cell),y=Math.floor((p.y+(q.y-p.y)*k / n) / cell);
if(x>=0&&y>=0&&x<gw&&y<gh)out.push(y*gw+x);
}
return out;
};
let ust=null,ugen=0;
const cellList=all=>{
if(!ust)ust=new Int32Array(gw*gh);ugen++;const o=[];let fa=0,fb=0;
for(let k=0;k<all.length;k++){const j=all[k];if(ust[j]!==ugen){ust[j]=ugen;o.push(j);if(walls){fa^=zA[j];fb^=zB[j];}}}
const c=Int32Array.from(o);c.fa=fa;c.fb=fb;return c;
};
let was=new Int32Array(256);
const markCells=(c,log)=>{
const L=c.length;let n=0,xa=0,xb=0;
for(let k=0;k<L;k++){const j=c[k];if(covered[j]){if(n===was.length){const w2=new Int32Array(n*2);w2.set(was);was=w2;}was[n++]=k;if(walls){xa^=zA[j];xb^=zB[j];}}else covered[j]=1;}
if(n===L)return;
if(walls){zh^=c.fa^xa;zg^=c.fb^xb;}
if(!log)return;
if(!n){log.push(c);return;}
for(let k=0,w=0;k<L;k++){if(w<n&&was[w]===k){w++;continue;}log.push(c[k]);}
};
const dump=(p,q,cutCell)=>{
const x0=Math.floor(Math.min(p.x,q.x) / cell)-6,x1=Math.ceil(Math.max(p.x,q.x) / cell)+6,y0=Math.floor(Math.min(p.y,q.y) / cell)-6,y1=Math.ceil(Math.max(p.y,q.y) / cell)+6;
const sp=cellOf(p),sq=cellOf(q),rows=[];
for(let y=y0;y<=y1;y++){let r="";for(let x=x0;x<=x1;x++){if(x<0||y<0||x>=gw||y>=gh){r+=" ";continue;}const j=y*gw+x;r+=j===sp?"P":j===sq?"Q":!cost[j]?" ":covered[j]?"X":cost[j]>=8?"c":cost[j]>=4?"e":".";}rows.push(r);}
return rows;
};
const g=new Float64Array(gw*gh),from=new Int32Array(gw*gh),stamp=new Int32Array(gw*gh);
let gen=0,work=0;
let hf=new Float64Array(1024),hi=new Int32Array(1024),hn=0;
const hpush=(f,i)=>{
if(hn===hf.length){const nf=new Float64Array(hn*2),ni=new Int32Array(hn*2);nf.set(hf);ni.set(hi);hf=nf;hi=ni;}
let k=hn++;
while(k>0){const pk=(k-1)>>1;if(hf[pk]<=f)break;hf[k]=hf[pk];hi[k]=hi[pk];k=pk;}
hf[k]=f;hi[k]=i;
};
const hpop=()=>{
const top=hi[0],lf=hf[--hn],li=hi[hn];
let k=0;
for(;;){const l=2*k+1;if(l>=hn)break;const r=l+1,m=r<hn&&hf[r]<hf[l]?r:l;if(hf[m]>=lf)break;hf[k]=hf[m];hi[k]=hi[m];k=m;}
hf[k]=lf;hi[k]=li;return top;
};
const nearEnd=(x,y,p,q)=>{const r=2.5*cell;return Math.hypot((x+0.5)*cell-p.x,(y+0.5)*cell-p.y)<=r||Math.hypot((x+0.5)*cell-q.x,(y+0.5)*cell-q.y)<=r;};
function straightOpen(p,q){
const n=Math.max(1,Math.ceil(dist(p,q) / (cell*0.5)));
for(let k=1;k<n;k++){const x=Math.floor((p.x+(q.x-p.x)*k / n) / cell),y=Math.floor((p.y+(q.y-p.y)*k / n) / cell);if(x<0||y<0||x>=gw||y>=gh||!cost[y*gw+x]||(joined[y*gw+x]&&!nearEnd(x,y,p,q)))return false;}
return true;
}
function straight(p,q){
const n=Math.max(1,Math.ceil(dist(p,q) / (cell*0.5)));
for(let k=1;k<n;k++){
const x=Math.floor((p.x+(q.x-p.x)*k / n) / cell),y=Math.floor((p.y+(q.y-p.y)*k / n) / cell);
if(x<0||y<0||x>=gw||y>=gh||!cost[y*gw+x])return false;
if(walls&&covered[y*gw+x]&&!nearEnd(x,y,p,q))return false;
}
return true;
}
function route(p,q,soft,reach){
const hard=walls&&!soft;
const s=cellOf(p,reach),t=cellOf(q,reach);
if(s<0||t<0||region[s]!==region[t]){if(WALL.why)WALL.why.push(s<0||t<0?"nocell":"region");return null;}
if(dist(p,q)<6&&(hard?straight(p,q):straightOpen(p,q)))return[p,q];
if(!hard||WALL.why)return search(p,q,s,t,hard);
const key=zh+","+zg+","+s+","+t+","+p.x+","+p.y+","+q.x+","+q.y,was=memo.get(key);
if(was!==undefined)return was&&was.map((v,i)=>i===0?p:i===was.length-1?q:{x:v.x,y:v.y});
const r=search(p,q,s,t,hard);
if(memo.size>=200000)memo.clear();
memo.set(key,r&&r.slice());
return r;
}
let rst=null,rd=null,sHeld=0;const smemo=new Map();
const seen1=j=>{if(rst[j]!==gen){rst[j]=gen;rd.push(j);}};
function search(p,q,s,t,hard){
if(hard&&!WALL.why){
const key=s+","+t+","+p.x+","+p.y+","+q.x+","+q.y+","+WALL.pops+","+WALL.over,list=smemo.get(key);
if(list)for(let e=list.length-1;e>=0;e--){
const E=list[e],C=E.cells,V=E.vals;let k=0;const L=C.length;
while(k<L&&covered[C[k]]===V[k])k++;
if(k<L)continue;
work+=E.work;
const r=E.r;return r&&r.map((v,i)=>i===0?p:i===r.length-1?q:{x:v.x,y:v.y});
}
if(!rst)rst=new Int32Array(gw*gh);rd=[];const w0=work,r=search0(p,q,s,t,hard),C=Int32Array.from(rd),V=new Uint8Array(C.length);rd=null;
for(let k=0;k<C.length;k++)V[k]=covered[C[k]];
if(sHeld+C.length>4e6){smemo.clear();sHeld=0;}
let l2=smemo.get(key);if(!l2)smemo.set(key,l2=[]);if(l2.length>=8)sHeld-=l2.shift().cells.length;
l2.push({cells:C,vals:V,work:work-w0,r:r&&r.map(v=>({x:v.x,y:v.y}))});sHeld+=C.length;
return r;
}
return search0(p,q,s,t,hard);
}
let hT=null,exG=null,exD=null;
function search0(p,q,s,t,hard){
if(!hT){hT=new Float64Array(gw*gh).fill(-1);exG=new Int32Array(gw*gh);exD=new Float64Array(gw*gh);}
gen++;hn=0;
const tx=t%gw,ty=(t / gw)|0;
const H=(x,y)=>{const k=(x<tx?tx-x:x-tx)+(y<ty?ty-y:y-ty)*gw;let h=hT[k];if(h<0)h=hT[k]=Math.hypot(x-tx,y-ty)*1.4;return h;};
g[s]=0;stamp[s]=gen;from[s]=-1;hpush(H(s%gw,(s / gw)|0),s);
let pops=0;
const PO=WALL.pops,overM=walls?WALL.over:5,track=rd!==null;
while(hn){
const i=hpop();
if(i===t)break;
if(hard&&(work++,++pops>PO)){if(WALL.why)WALL.why.push("pops");return null;}
const gi=g[i];
if(exG[i]===gen&&exD[i]===gi)continue;
exG[i]=gen;exD[i]=gi;
const x=i%gw,y=(i / gw)|0;
for(let dy=-1;dy<=1;dy++){
const yy=y+dy;if(yy<0||yy>=gh)continue;
for(let dx=-1;dx<=1;dx++){
if(!dx&&!dy)continue;
const xx=x+dx;if(xx<0||xx>=gw)continue;
const j=yy*gw+xx,cj=cost[j];if(!cj)continue;
if(track&&rst[j]!==gen){rst[j]=gen;rd.push(j);}
const cv=covered[j];
if((hard?cv:joined[j])&&!nearEnd(xx,yy,p,q))continue;
if(dx&&dy&&(!cost[y*gw+xx]||!cost[yy*gw+x]))continue;
const ng=gi+cj*(cv?overM:1)*(dx&&dy?1.414:1);
if(stamp[j]!==gen||ng<g[j]){stamp[j]=gen;g[j]=ng;from[j]=i;hpush(ng+H(xx,yy),j);}
}
}
}
if(stamp[t]!==gen){if(WALL.why)WALL.why.push("nopath");return null;}
const cells=[];for(let i=t;i>=0;i=from[i])cells.push(i);
cells.reverse();
const pts=[p,...cells.slice(1,-1).map(i=>({x:(i%gw+0.5)*cell,y:(((i / gw)|0)+0.5)*cell})),q];
if(!walls)return simplify(pts,cell*0.6,anyJoined?(A,B)=>{
const n=Math.max(1,Math.ceil(dist(A,B) / (cell*0.5)));
for(let k=1;k<n;k++){const x=Math.floor((A.x+(B.x-A.x)*k / n) / cell),y=Math.floor((A.y+(B.y-A.y)*k / n) / cell);if(x>=0&&y>=0&&x<gw&&y<gh&&joined[y*gw+x]&&!nearEnd(x,y,p,q))return false;}
return true;
}:undefined);
const onPath=new Set(cells);
const segOk=(A,B)=>{
const n=Math.max(1,Math.ceil(dist(A,B) / (cell*0.5)));
for(let k=1;k<n;k++){
const x=Math.floor((A.x+(B.x-A.x)*k / n) / cell),y=Math.floor((A.y+(B.y-A.y)*k / n) / cell);
if(x<0||y<0||x>=gw||y>=gh)return false;
const j=y*gw+x;
if(onPath.has(j))continue;
if(rd&&cost[j])seen1(j);
if(!cost[j]||(covered[j]&&!nearEnd(x,y,p,q)))return false;
}
return true;
};
return simplify(pts,cell*0.6,segOk);
}
const cand=new Uint8Array(gw*gh),seen=new Int32Array(gw*gh);let bgen=0;
for(let i=0;i<cand.length;i++)cand[i]=allowedCount[i]>0?1:0;
function bridge(p,q,maxGap){return bridgeOn(p,q,maxGap,true)||bridgeOn(p,q,maxGap,false);}
function bridgeOn(p,q,maxGap,strict){
const inner=j=>{const x=j%gw,y=(j / gw)|0;return x>0&&y>0&&x<gw-1&&y<gh-1&&cost[j-1]>0&&cost[j+1]>0&&cost[j-gw]>0&&cost[j+gw]>0;};
const ok=j=>(strict?cost[j]>0&&inner(j):cand[j]===1)&&!covered[j];
const qx=Math.floor(q.x / cell),qy=Math.floor(q.y / cell);
let t=-1;
for(let r=0;r<=2&&t<0;r++)for(let dy=-r;dy<=r&&t<0;dy++)for(let dx=-r;dx<=r;dx++){
const xx=qx+dx,yy=qy+dy;if(xx<0||yy<0||xx>=gw||yy>=gh)continue;
const j=yy*gw+xx;if(ok(j)){t=j;break;}
}
if(t<0)return null;
bgen++;const back=new Map();const queue=[t];seen[t]=bgen;back.set(t,-1);
const px=p.x / cell,py=p.y / cell;
let best=-1,bd=Infinity;
for(let h=0;h<queue.length;h++){
const i=queue[h],x=i%gw,y=(i / gw)|0;
const d=Math.hypot(x+0.5-px,y+0.5-py);if(d<bd){bd=d;best=i;}
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
if(!dx&&!dy)continue;
const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=gw||yy>=gh)continue;
const j=yy*gw+xx;if(!ok(j)||seen[j]===bgen)continue;
if(dx&&dy&&(!ok(y*gw+xx)||!ok(yy*gw+x)))continue;
seen[j]=bgen;back.set(j,i);queue.push(j);
}
}
if(best<0||bd*cell>maxGap)return null;
const cells=[];for(let i=best;i>=0;i=back.get(i))cells.push(i);
const pts=cells.map(i=>({x:(i%gw+0.5)*cell,y:(((i / gw)|0)+0.5)*cell}));
return[p,...simplify([...pts,q],cell*0.3)];
}
const over=path=>{let L=0;for(let i=1;i<path.length;i++){const p=path[i-1],q=path[i],d=dist(p,q),n=Math.max(1,Math.ceil(d / (cell*0.5)));for(let k=0;k<n;k++){const x=Math.floor((p.x+(q.x-p.x)*(k+0.5) / n) / cell),y=Math.floor((p.y+(q.y-p.y)*(k+0.5) / n) / cell);if(x>=0&&y>=0&&x<gw&&y<gh&&covered[y*gw+x])L+=d / n;}}return L;};
function connectPath(p,q){
if(over([p,q])<=HIDE.max)return[p,q];
const sx=Math.max(0,Math.min(gw-1,Math.floor(p.x / cell))),sy=Math.max(0,Math.min(gh-1,Math.floor(p.y / cell)));
const tx=Math.max(0,Math.min(gw-1,Math.floor(q.x / cell))),ty=Math.max(0,Math.min(gh-1,Math.floor(q.y / cell)));
const s=sy*gw+sx,t=ty*gw+tx;
if(s===t)return[p,q];
if(!exG){exG=new Int32Array(gw*gh);exD=new Float64Array(gw*gh);}
const pad=Math.ceil(12 / cell);
const bx0=Math.max(0,Math.min(sx,tx)-pad),bx1=Math.min(gw-1,Math.max(sx,tx)+pad);
const by0=Math.max(0,Math.min(sy,ty)-pad),by1=Math.min(gh-1,Math.max(sy,ty)+pad);
gen++;hn=0;
g[s]=0;stamp[s]=gen;from[s]=-1;hpush(Math.hypot(sx-tx,sy-ty),s);
let pops=0;
while(hn){
const i=hpop();
if(i===t)break;
if(++pops>40000)return[p,q];
const gi=g[i];
if(exG[i]===gen&&exD[i]===gi)continue;
exG[i]=gen;exD[i]=gi;
const x=i%gw,y=(i / gw)|0;
for(let dy=-1;dy<=1;dy++){
const yy=y+dy;if(yy<by0||yy>by1)continue;
for(let dx=-1;dx<=1;dx++){
if(!dx&&!dy)continue;
const xx=x+dx;if(xx<bx0||xx>bx1)continue;
const j=yy*gw+xx;
const step=covered[j]&&!nearEnd(xx,yy,p,q)?200:cost[j]?1:4;
const ng=gi+step*(dx&&dy?1.414:1);
if(stamp[j]!==gen||ng<g[j]){stamp[j]=gen;g[j]=ng;from[j]=i;hpush(ng+Math.hypot(xx-tx,yy-ty),j);}
}
}
}
if(stamp[t]!==gen)return[p,q];
const cells=[];for(let i=t;i>=0;i=from[i])cells.push(i);
cells.reverse();
let pts=[p,...cells.slice(1,-1).map(i=>({x:(i%gw+0.5)*cell,y:(((i / gw)|0)+0.5)*cell})),q];
const segOv=(A,B)=>{
const d=dist(A,B),n=Math.max(1,Math.ceil(d / (cell*0.5)));let L=0;
for(let k=0;k<n;k++){
const x=Math.floor((A.x+(B.x-A.x)*(k+0.5) / n) / cell),y=Math.floor((A.y+(B.y-A.y)*(k+0.5) / n) / cell);
if(x>=0&&y>=0&&x<gw&&y<gh&&covered[y*gw+x]&&!nearEnd(x,y,p,q))L+=d / n;
}
return L;
};
pts=simplify(pts,cell*0.6,(A,B)=>segOv(A,B)<=0.1);
for(let i=1;i+1<pts.length;){
if(segOv(pts[i-1],pts[i+1])<=segOv(pts[i-1],pts[i])+segOv(pts[i],pts[i+1])+0.1)pts.splice(i,1);
else i++;
}
return pts;
}
return{over,connectPath,route,regionOf,markLine,unmark,cellsOf,cellList,markCells,bridge,straight,dump,work:()=>work,grid:()=>[cost,cutCell]};
}
function simplify(pts,tol,ok){
if(pts.length<3)return pts;
const keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;
const st=[[0,pts.length-1]];
while(st.length){
const[a,b]=st.pop();let md=0,mi=-1;
const A=pts[a],B=pts[b],L=dist(A,B)||1e-9;
for(let i=a+1;i<b;i++){const P=pts[i];const d=Math.abs((B.x-A.x)*(A.y-P.y)-(A.x-P.x)*(B.y-A.y)) / L;if(d>md){md=d;mi=i;}}
if(mi<0&&b-a>1)mi=(a+b)>>1;
if(mi>=0&&(md>tol||(ok&&!ok(A,B)))){keep[mi]=1;st.push([a,mi],[mi,b]);}
}
return pts.filter((p,i)=>keep[i]);
}
function orderReachable(runSets,pos,router){
const left=runSets.slice(),out=[];
while(left.length){
const curReg=pos?router.regionOf(pos):-1;
let best=null,bd=Infinity,bi=-1;
left.forEach((set,i)=>{
for(const v of set){
const cands=[v];
if(!v.noReverse){const r=v.slice().reverse();r.maxLen=v.maxLen;cands.push(r);}
for(const cand of cands){
let d=pos?dist(pos,cand[0]):0;
if(pos&&d>1.5&&(curReg<0||router.regionOf(cand[0])!==curReg))d+=1e6;
if(d<bd){bd=d;best=cand;bi=i;}
}
}
});
out.push(best);pos=best[best.length-1];left.splice(bi,1);
}
return out;
}
function fillSplits(set,exitPts){
const A=set[0],B=set[1],n=A.rows.length;if(!B||!B.rows||B.rows.length!==n||n<3)return[];
const near=p=>{let m=Infinity;for(const q of exitPts){const d=dist(p,q);if(d<m)m=d;}return m;};
const sub=(P,j0,j1)=>P.slice(P.rows[j0],j1+1<n?P.rows[j1+1]:P.length);
const ends=[];for(let j=0;j<n;j++){const r=sub(A,j,j),f=r[0],l=r[r.length-1];ends.push(j%2?[l,f]:[f,l]);}
let k=-1,bd=Infinity;for(let j=0;j<n;j++)for(const p of ends[j]){const d=near(p);if(d<bd){bd=d;k=j;}}
if(k<=0||k>=n-1)return[];
const inset=(p,q)=>{const l=dist(p,q)||1,t=Math.min(0.4,l / 2) / l;return{x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};};
const along=(P,L)=>{const o=[P[0]];for(let i=1;i<P.length;i++){const a=o[o.length-1],b=P[i],d=dist(a,b);if(d<0.05)continue;const m=Math.ceil(d / L);for(let t=1;t<=m;t++)o.push({x:a.x+(b.x-a.x)*t / m,y:a.y+(b.y-a.y)*t / m});}return o;};
const thin=(P,L)=>{const o=[P[0]];for(let i=1;i<P.length-1;i++)if(dist(P[i],o[o.length-1])>=L)o.push(P[i]);o.push(P[P.length-1]);return o;};
const out=[];
for(const[lo,hi]of[[0,k],[k,n-1]]){
const f0=lo===0?k+1:0,f1=lo===0?n-1:k-1,far=lo===0?0:n-1;
for(const P of[A,B])for(const Q of[A,B]){
let last=sub(P,lo,hi),first=sub(Q,f0,f1);if(lo===k)last=last.slice().reverse();if(f0===k+1)first=first.slice().reverse();
const fe=first[first.length-1],ls=last[0],side=dist(fe,ends[k][0])<=dist(fe,ends[k][1])?0:1,way=[fe];
for(let j=k,st=far<k?-1:1;;j+=st){way.push(inset(ends[j][side],ends[j][1-side]));if(j===far)break;}
way.push(ls);
const run=thin(along(way,0.25),2.2);let cost=0;for(let i=1;i<run.length;i++)cost+=dist(run[i-1],run[i]);
const c=first.concat(run.slice(1,-1),last);c.cost=cost;if(A.maxLen)c.maxLen=A.maxLen;out.push(c);
}
}
return out;
}
const PIN_CUT=8;
function cutCost(segs){let c=0;for(let i=1;i<segs.length;i++){const a=segs[i-1],d=dist(a[a.length-1],segs[i][0]);if(d>1.5)c+=PIN_CUT+d;}return c;}
function pinPlan(uls,tops,E,X,split){
const top0=planSeq(tops,uls.length?null:E,X,12,12,split);let best=null;
for(const wa of uls.length&&top0.length?[1,12]:[12]){
const a=planSeq(uls,E,top0.length?[top0[0][0]]:X,12,top0.length?wa:12).map(q=>(q.under=true,q));
const ae=a.length?a[a.length-1][a[a.length-1].length-1]:E;
for(const wb of a.length?[1,12,40]:[12]){
const b=planSeq(tops,ae,X,a.length?wb:12,12,split);
const segs=a.concat(b).filter(q=>q.length>1);if(!segs.length)continue;
const f=segs[0][0],l=segs[segs.length-1],e=l[l.length-1];
const score=(E?dist(f,E):0)+(X&&X.length?3*dist(e,X[0]):0)+cutCost(segs);
if(!best||score<best.score-1e-6)best={segs,score};
}
}
return best;
}
function planSeq(sets,E,exitPts,wE=6,wX=6,split=false){
const V=[];
for(const set of sets){
const vs=[];
for(const v of set){
const k=vs.length;
vs.push({pts:v,s:v[0],e:v[v.length-1],rev:-1});
if(!v.noReverse){
const r=v.slice().reverse();r.maxLen=v.maxLen;if(v.under)r.under=true;if(v.walk)r.walk=v.walk;
vs.push({pts:r,s:r[0],e:r[r.length-1],rev:k});vs[k].rev=k+1;
}
}
V.push(vs);
}
const n=V.length;if(!n)return[];
const near=(P,list)=>{let m=Infinity;for(const q of list){const d=dist(P,q);if(d<m)m=d;}return m;};
const thin2=pts=>{const o=[pts[0]];for(const p of pts)if(dist(p,o[o.length-1])>=2)o.push(p);const l=pts[pts.length-1];if(dist(l,o[o.length-1])>0.2)o.push(l);return o;};
sets.forEach((set,si)=>{
const v=set[0];
if(v.col&&exitPts&&exitPts.length){
const{rails,satinPass}=v.col,m=rails.length;
let ix=-1,bd=Infinity;
rails.forEach((r,i)=>{const d=Math.min(near(r.L,exitPts),near(r.R,exitPts));if(d<bd){bd=d;ix=i;}});
if(ix>3&&ix<m-4){
const toA=thin2(rails.slice(0,ix+1).reverse().map(r=>r.p)),toB=thin2(rails.slice(ix).map(r=>r.p));
const c1=satinPass(rails.slice(ix).reverse()).concat(toA,satinPass(rails.slice(0,ix+1)));
const c2=satinPass(rails.slice(0,ix+1)).concat(toB,satinPass(rails.slice(ix).reverse()));
for(const c of[c1,c2]){c.maxLen=v.maxLen;V[si].push({pts:c,s:c[0],e:c[c.length-1],rev:-1});}
}
}
if(split&&v.rows&&exitPts&&exitPts.length)for(const c of fillSplits(set,exitPts))V[si].push({pts:c,s:c[0],e:c[c.length-1],rev:-1,c:c.cost});
if(v.walk&&E){
const m=v.length;let ix=0,bd=Infinity;
v.forEach((p,i)=>{const d=dist(p,E);if(d<bd){bd=d;ix=i;}});
if(ix>0&&ix<m-1){
const cs=v.walk.loop
?[v.slice(ix).concat(v.slice(1,ix+1))]
:[v.slice(0,ix+1).reverse().concat(v.slice(1)),v.slice(ix).concat(v.slice(0,m-1).reverse())];
for(const c of cs){c.under=true;V[si].push({pts:c,s:c[0],e:c[c.length-1],rev:-1});}
}
}
});
const exitC=p=>{if(!exitPts||!exitPts.length)return 0;let m=Infinity;for(const q of exitPts){const d=dist(p,q);if(d<m)m=d;}return m;};
const link=(a,b)=>(a&&b?dist(a.e,b.s):!a&&b?(E?wE*dist(E,b.s):0):a&&!b?wX*exitC(a.e):0)+(b&&b.c||0);
const total=seq=>{let c=link(null,seq[0]);for(let i=1;i<seq.length;i++)c+=link(seq[i-1],seq[i]);return c+link(seq[seq.length-1],null);};
const item=(si,k)=>({si,k,s:V[si][k].s,e:V[si][k].e,c:V[si][k].c||0});
const fwd=()=>{
const used=new Uint8Array(n),seq=[];let p=E;
for(let c=0;c<n;c++){
let best=null,bd=Infinity;
for(let si=0;si<n;si++)if(!used[si])V[si].forEach((v,k)=>{const d=p?dist(p,v.s):0;if(d<bd){bd=d;best=item(si,k);}});
used[best.si]=1;seq.push(best);p=best.e;
}
return seq;
};
const bwd=()=>{
const used=new Uint8Array(n),seq=[];
for(let c=0;c<n;c++){
let best=null,bd=Infinity;
for(let si=0;si<n;si++)if(!used[si])V[si].forEach((v,k)=>{const d=seq.length?dist(v.e,seq[0].s):exitC(v.e);if(d<bd){bd=d;best=item(si,k);}});
used[best.si]=1;seq.unshift(best);
}
return seq;
};
let seq=fwd();const alt=bwd();if(total(alt)<total(seq))seq=alt;
if(n>1&&n<=300){
for(let pass=0,improved=true;improved&&pass<40;pass++){
improved=false;
for(let i=0;i<seq.length;i++){
const cur=seq[i],A=seq[i-1]||null,B=seq[i+1]||null;
const gain=link(A,cur)+link(cur,B)-link(A,B);
const rest=seq.slice(0,i).concat(seq.slice(i+1));
let bestAdd=gain-1e-6,bestPos=-1,bestK=-1;
for(let g=0;g<=rest.length;g++){
const P=rest[g-1]||null,Q=rest[g]||null,base=link(P,Q);
V[cur.si].forEach((v,k)=>{const it=item(cur.si,k),add=link(P,it)+link(it,Q)-base;if(add<bestAdd){bestAdd=add;bestPos=g;bestK=k;}});
}
if(bestPos>=0){rest.splice(bestPos,0,item(cur.si,bestK));seq=rest;improved=true;}
}
for(let i=0;i<seq.length-1;i++)for(let j=i+1;j<seq.length;j++){
let ok=true;for(let t=i;t<=j;t++)if(V[seq[t].si][seq[t].k].rev<0){ok=false;break;}
if(!ok)continue;
const P=seq[i-1]||null,Q=seq[j+1]||null;
const ri=item(seq[j].si,V[seq[j].si][seq[j].k].rev),rj=item(seq[i].si,V[seq[i].si][seq[i].k].rev);
if(link(P,ri)+link(rj,Q)<link(P,seq[i])+link(seq[j],Q)-1e-6){
const mid=seq.slice(i,j+1).reverse().map(t=>item(t.si,V[t.si][t.k].rev));
seq=seq.slice(0,i).concat(mid,seq.slice(j+1));improved=true;
}
}
}
}
return seq.map(t=>{const v=V[t.si][t.k].pts,set=sets[t.si];if(set.jo){v.jo=set.jo;v.jT=set.jT;v.jW=set.jW;v.jE=set.jE;}if(set.tg)v.tg=set.tg;if(set.drawn)v.drawn=true;return v;});
}
function tourOrder(gs,start,gap){
const n=gs.length;if(n<2)return gs.slice();
const sample=pts=>pts.length<=48?pts:pts.filter((p,i)=>i%Math.ceil(pts.length / 48)===0);
const S=gs.map(g=>sample(g.all));
const D=Array.from({length:n},()=>new Float32Array(n));
for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)D[i][j]=D[j][i]=gap(S[i],S[j]);
const d0=gs.map((g,i)=>start?gap([start],S[i]):0);
const used=new Uint8Array(n),t=[];
let cur=-1;
for(let c=0;c<n;c++){
let bi=-1,bd=Infinity;
for(let i=0;i<n;i++)if(!used[i]){const d=cur<0?d0[i]:D[cur][i];if(d<bd){bd=d;bi=i;}}
used[bi]=1;t.push(bi);cur=bi;
}
const cost=(a,b)=>a<0?d0[b]:D[a][b];
for(let pass=0,imp=true;imp&&pass<50&&n<=400;pass++){
imp=false;
for(let i=0;i<n-1;i++)for(let j=i+1;j<n;j++){
const a=i?t[i-1]:-1,b=t[i],c=t[j],d=j+1<n?t[j+1]:null;
const before=cost(a,b)+(d!==null?D[c][d]:0),after=cost(a,c)+(d!==null?D[b][d]:0);
if(after<before-1e-6){const seg=t.slice(i,j+1).reverse();t.splice(i,j-i+1,...seg);imp=true;}
}
}
return t.map(i=>gs[i]);
}
function readingOrder(gs){
const box=g=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const set of g.top.concat(g.ul))for(const p of set[0]){if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y;}return{x0,y0,x1,y1,cy:(y0+y1) / 2};};
const items=gs.map(g=>({g,b:box(g)})).sort((a,b)=>a.b.y0-b.b.y0);
const lines=[];
for(const it of items){
let line=lines.find(l=>it.b.cy>=l.y0&&it.b.cy<=l.y1);
if(!line){line={y0:it.b.y0,y1:it.b.y1,items:[]};lines.push(line);}
line.items.push(it);line.y0=Math.min(line.y0,it.b.y0);line.y1=Math.max(line.y1,it.b.y1);
}
lines.sort((a,b)=>a.y0-b.y0);
return lines.flatMap(l=>l.items.sort((a,b)=>(a.b.x0+a.b.x1) / 2-(b.b.x0+b.b.x1) / 2).map(it=>it.g));
}
function capOrder(items,C,byLine){
const lines=[];
if(byLine){
for(const it of items.slice().sort((a,b)=>a.y0-b.y0)){
const cy=(it.y0+it.y1) / 2;
let line=lines.find(l=>cy>=l.y0&&cy<=l.y1);
if(!line){line={y0:it.y0,y1:it.y1,items:[]};lines.push(line);}
line.items.push(it);line.y0=Math.min(line.y0,it.y0);line.y1=Math.max(line.y1,it.y1);
}
lines.sort((a,b)=>b.y1-a.y1);
}else lines.push({items:items.slice()});
const out=[];
for(const l of lines){
const mid=it=>(it.x0+it.x1) / 2,off=it=>it.x1<C?C-it.x1:it.x0>C?it.x0-C:0;
let center=l.items.filter(it=>off(it)===0);
if(!center.length){const m=Math.min(...l.items.map(off));center=l.items.filter(it=>off(it)===m);}
const cs=new Set(center);
const left=l.items.filter(it=>!cs.has(it)&&mid(it)<C),right=l.items.filter(it=>!cs.has(it)&&mid(it)>=C);
const near=(a,b)=>off(a)-off(b)||b.y1-a.y1;
out.push(...center.sort((a,b)=>b.y1-a.y1),...left.sort(near),...right.sort(near));
}
return out;
}
function capBands(items,C){return bandsOf(items).flatMap(l=>capOrder(l,C,false));}
function textMask(m,w,h,pxmm){
const comps=components8(m,w,h).filter(c=>c.idx.length*pxmm*pxmm>=0.3);
const D=distanceMap(m,w,h);
const items=comps.map(c=>{let dm=0;for(const i of c.idx)if(D[i]>dm)dm=D[i];return{c,stroke:2*dm*pxmm,x0:c.x0*pxmm,x1:(c.x1+1)*pxmm,y0:c.y0*pxmm,y1:(c.y1+1)*pxmm};});
const letter=it=>{const ht=it.y1-it.y0;return ht>=3&&ht<=30&&it.x1-it.x0<=1.6*ht&&it.stroke<=0.45*ht;};
const text=new Uint8Array(w*h);let any=false;
for(const band of bandsOf(items)){
const big=band.filter(letter);
if(big.length<3||big.length<0.6*band.length)continue;
const hts=big.map(it=>it.y1-it.y0).sort((a,b)=>a-b),hm=hts[hts.length>>1];
for(const it of band)if(letter(it)||Math.max(it.x1-it.x0,it.y1-it.y0)<=0.6*hm)for(const i of it.c.idx)text[i]=1;
any=true;
}
if(!any)return null;
const rest=new Uint8Array(w*h);for(let i=0;i<rest.length;i++)rest[i]=m[i]&&!text[i]?1:0;
return{text,rest};
}
function bandsOf(items){
const n=items.length,par=items.map((_,i)=>i),find=i=>par[i]===i?i:(par[i]=find(par[i]));
const hh=it=>Math.max(0.5,it.y1-it.y0);
for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
const A=items[i],B=items[j],ha=hh(A),hb=hh(B);
const gx=Math.max(A.x0,B.x0)-Math.min(A.x1,B.x1),gy=Math.max(A.y0,B.y0)-Math.min(A.y1,B.y1);
if(Math.max(ha,hb)>2*Math.min(ha,hb))continue;
const ov=Math.min(A.y1,B.y1)-Math.max(A.y0,B.y0),hm=Math.min(ha,hb);
if(ov>=0.3*hm||(ov>-0.1*hm&&gx<=0.35*hm))par[find(i)]=find(j);
}
const size=new Map();for(let i=0;i<n;i++)size.set(find(i),(size.get(find(i))||0)+1);
for(let i=0;i<n;i++){
if(size.get(find(i))!==1)continue;
const A=items[i],sd=Math.max(A.x1-A.x0,A.y1-A.y0,0.5);
let best=-1,bd=Infinity;
for(let j=0;j<n;j++){
if(j===i||size.get(find(j))<2)continue;
const B=items[j],g=Math.max(Math.max(A.x0,B.x0)-Math.min(A.x1,B.x1),Math.max(A.y0,B.y0)-Math.min(A.y1,B.y1));
if(sd<=0.6*hh(B)&&g>=-0.5*sd&&g<=Math.max(1.5,sd)&&g<bd){bd=g;best=j;}
}
if(best>=0)par[find(i)]=find(best);
}
const by=new Map();items.forEach((it,i)=>{const k=find(i);if(!by.has(k))by.set(k,[]);by.get(k).push(it);});
const bands=[...by.values()].map(list=>({list,y1:Math.max(...list.map(it=>it.y1))}));
bands.sort((a,b)=>b.y1-a.y1);
return bands.map(b=>b.list);
}
function capDirect(sets,cx){
return sets.map(set=>{
const all=[];
for(const v of set){all.push(v);const r=v.slice().reverse();r.maxLen=v.maxLen;if(v.under)r.under=true;all.push(r);}
const score=v=>cx==null?v[v.length-1].y-v[0].y:Math.abs(v[0].x-cx)-Math.abs(v[v.length-1].x-cx);
let keep=all.filter(v=>score(v)<=0.01);
if(!keep.length)keep=all;
keep.forEach(v=>{v.noReverse=true;});
return keep;
}).filter(set=>set.length);
}
function layerMasks(input){
const{labels,w,h,pxmm,layers}=input;
const active=layers.filter(L=>L.enabled);
let cut=null,seam=null;
{let any=false;const cm=new Uint8Array(w*h);for(let i=0;i<cm.length;i++)if(labels[i]===-3){cm[i]=1;any=true;}if(any)cut={m:cm,w,h,pxmm};}
{let any=false;const sm=new Uint8Array(w*h);for(let i=0;i<sm.length;i++)if(labels[i]===-4){sm[i]=1;any=true;}if(any)seam={m:sm,w,h,pxmm};}
if(seam){const lb=seam.lb=new Int32Array(w*h).fill(-1);for(let i=0;i<lb.length;i++)if(seam.m[i]){const x=i%w;for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w,x>0?i-w-1:-1,x<w-1?i-w+1:-1,x>0?i+w-1:-1,x<w-1?i+w+1:-1])if(j>=0&&j<lb.length&&labels[j]>=0){lb[i]=labels[j];break;}}}
const masks=active.map(L=>despeckle(maskFor(labels,L.label),w,h,Math.max(4,Math.round(1.5 / (pxmm*pxmm))),
!cut&&!L.vector&&!L.isText?{labels,minPx:Math.max(3,Math.round(0.5 / (pxmm*pxmm)))}:null));
if(input.settings&&input.settings.lines)active.forEach((L,li)=>{if(!L.vector&&!L.isText&&shapeBase(L)===null)lineSpecks(maskFor(labels,L.label),masks[li],w,h,pxmm);});
return{active,cut,seam,masks};
}
const shapeOpts=(layer,cap)=>({wide:6,wideFrac:0.12,strokeUpTo:cap?6.3:7,bandUpTo:6.3,satinUpTo:8,spanUpTo:6.5,satinLayer:layer.type==="satin"});
function shapeBase(layer){
if(WALL.mix&&!layer.touched&&(layer.angle==="auto"||layer.angle==="best"))return null;
return layer.type==="satin"?(layer.angle==="auto"?"stroke":"angled"):"fill";
}
const typeOfKind=k=>k==="fill"?"fill":k==="bean"?"bean":"satin";
function shapePixel(m,w,h,pxmm,o){
if(!o||!isFinite(o.x)||!isFinite(o.y))return-1;
const X=Math.min(w-1,Math.max(0,Math.floor(o.x*w))),Y=Math.min(h-1,Math.max(0,Math.floor(o.y*h)));
const R=Math.max(4,Math.round(0.8 / pxmm));
for(let r=0;r<=R;r++){
let best=-1,bd=Infinity;
for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
const x=X+dx,y=Y+dy;if(x<0||y<0||x>=w||y>=h||!m[y*w+x])continue;
const d=dx*dx+dy*dy;if(d<bd){bd=d;best=y*w+x;}
}
if(best>=0)return best;
}
return-1;
}
const shapeRows=(shapes,label,w,h,pxmm,type)=>shapes.map(s=>({
label,x:(s.pt%w+0.5) / w,y:(((s.pt / w)|0)+0.5) / h,
bbox:[s.comp.x0 / w,s.comp.y0 / h,(s.comp.x1+1) / w,(s.comp.y1+1) / h],
area:+(s.n*pxmm*pxmm).toFixed(2),auto:typeOfKind(s.auto),type:type||typeOfKind(s.kind)}));
const tunedOf=o=>!!o&&(o.angle!=null||o.dens!=null||o.pull!=null||o.ul!=null||!!o.start||!!o.end||Array.isArray(o.mg)&&o.mg.length>0);
const mgKind=(G,o)=>o.type==="fill"?"fill":o.type==="satin"?"stroke":G.some(q=>q.kind==="fill")?"fill":"stroke";
function shapeOverrides(input,active,masks,cap){
const{w,h,pxmm}=input,st=input.settings||{},list=Array.isArray(st.shapeTypes)?st.shapeTypes:[],appAll=!!st.appliqueAll;
const force=masks.map(()=>[]),skipped=[],report=[],skippedIdx=[],bean=masks.map(()=>[]),tuned=masks.map(()=>[]),app=masks.map(()=>[]),pend=[],every=[];
const lineM=st.lines?masks.map(()=>null):null,lineC=st.lines?masks.map(()=>null):null,autoLines=[];
if(!list.length&&!appAll&&!st.lines&&!active.some(L=>L.appAll))return{force,skipped,report,skippedIdx,bean,tuned,app,lineM,lineC};
active.forEach((L,li)=>{
if(L.appAll){
if(L.appBorderOf!=null)return;
const m=masks[li],F=letterFabric(m,w,h,pxmm,L.appW>0?+L.appW:0);L.appW=F.W;L.appLetter=F.m.slice();for(let i=0;i<m.length;i++)m[i]=F.G[i]?1:0;
const pick=m=>components(m,w,h).filter(c=>c.idx.length*pxmm*pxmm>=APP_MIN).map(c=>({comp:c,pt:c.idx[c.idx.length>>1],n:c.idx.length,kind:"fill",auto:"fill"}));
const bi=active.findIndex(B=>B.appAll&&B.appBorderOf===L.label);
if(bi>=0){
const B=active[bi],G2=fabricGrow(m,w,h,pxmm,1.5*F.W-APP.letOut+Math.max(1,+B.band||3),undefined,F.W+1),mb=masks[bi];B.appW=F.W;
for(let i=0;i<mb.length;i++)mb[i]=G2[i];
const pb=pick(mb);if(pb.length)pend.push({li:bi,L:B,m:mb,picked:pb,autos:[]});
}
const picked=pick(m);
if(picked.length)pend.push({li,L,m,picked,autos:[]});
return;
}
if(L.vector||L.isText)return;
let mine=list.filter(o=>o&&o.label===L.label&&(o.type==="fill"||o.type==="satin"||o.type==="skip"||o.type==="bean"||o.type==="run"||o.type==="app"||o.aw>0||tunedOf(o)));
const m=masks[li];
const useTraced=st.lines&&shapeBase(L)===null&&st.traced&&!mine.length&&L.label===1&&!(st.edits&&st.edits.some(e=>e&&e.add))
&&Math.abs((st.traced.wmm||0)-w*pxmm)<=Math.max(1.5,w*pxmm*0.02)&&Math.abs((st.traced.hmm||0)-h*pxmm)<=Math.max(1.5,h*pxmm*0.02);
if(useTraced){
const run=st.lines==="run",comps=components8(m,w,h);
if(comps.length){
const lm=lineM[li]||(lineM[li]=new Uint8Array(w*h));
for(let i=0;i<m.length;i++)if(m[i]){lm[i]=1;m[i]=0;}
const allIdx=[];
for(const c of comps){
lineCore(c,w,h,pxmm,lineC[li]||(lineC[li]=new Uint8Array(w*h)));
skipped.push(shapeRows([{comp:c,n:c.idx.length,pt:c.idx[c.idx.length>>1],kind:"bean",auto:"bean"}],L.label,w,h,pxmm,run?"run":"bean")[0]);
skippedIdx.push(c.idx);
for(const i of c.idx)allIdx.push(i);
}
bean[li].push(Object.assign(allIdx,{auto:1,run,traced:st.traced}));
return;
}
}
if(st.lines&&shapeBase(L)===null){
const m0=m.slice(),ls=lineSplit(m,w,h,pxmm,Math.min(LINE.upTo,+st.lineUpTo||LINE.upTo));
if(ls.length){
const pix=new Map();for(const o of mine){const i=shapePixel(m0,w,h,pxmm,o);if(i>=0)pix.set(o,i);}
const used=new Set();
for(const p of ls){
const inP=new Set(p.idx),taps=mine.filter(o=>pix.has(o)&&inP.has(pix.get(o)));
if(taps.some(o=>o.type==="fill"||o.type==="satin"||o.type==="skip"||o.type==="app"||tunedOf(o)))continue;
const t=taps.length?taps[taps.length-1].type:null,run=t?t==="run":st.lines==="run";
for(const o of taps)used.add(o);
const lm=lineM[li]||(lineM[li]=new Uint8Array(w*h));
for(const i of p.idx){m[i]=0;lm[i]=1;}
lineCore(p,w,h,pxmm,lineC[li]||(lineC[li]=new Uint8Array(w*h)));
bean[li].push(Object.assign(p.idx.slice(),{auto:1,run}));
autoLines.push({li,idx:p.idx});
skipped.push(shapeRows([{comp:p,n:p.idx.length,pt:p.idx[p.idx.length>>1],kind:"bean",auto:"bean"}],L.label,w,h,pxmm,run?"run":"bean")[0]);
skippedIdx.push(p.idx);
}
if(used.size)mine=mine.filter(o=>!used.has(o));
}
}
if(!mine.length&&!appAll)return;
const at=t=>mine.filter(o=>o.type===t).map(o=>shapePixel(m,w,h,pxmm,o)).filter(i=>i>=0);
const skips=at("skip"),beans=at("bean").concat(at("run")),runs=new Set(at("run")),apps=at("app");
const tunes=mine.filter(o=>tunedOf(o)&&o.type!=="skip"&&o.type!=="bean"&&o.type!=="run"&&o.type!=="app").map(o=>({o,i:shapePixel(m,w,h,pxmm,o)})).filter(t=>t.i>=0);
if(skips.length||beans.length||apps.length||tunes.length||appAll){
const typed=mine.filter(o=>o.type==="fill"||o.type==="satin").map(o=>({i:shapePixel(m,w,h,pxmm,o),type:o.type})).filter(f=>f.i>=0);
const all=splitPieces(m,w,h,pxmm,{...shapeOpts(L,cap),base:shapeBase(L),force:typed});
const sk=new Set(skips),bn=new Set(beans);
const gone=all.shapes.filter(s=>s.comp.idx.some(i=>sk.has(i)));
const lines=all.shapes.filter(s=>!gone.includes(s)&&s.comp.idx.some(i=>bn.has(i)));
const ap=new Set(apps),ty=new Set(typed.map(f=>f.i)),free=s=>!gone.includes(s)&&!lines.includes(s);
const picked=all.shapes.filter(s=>free(s)&&s.comp.idx.some(i=>ap.has(i)));
const autos=appAll?all.shapes.filter(s=>free(s)&&!picked.includes(s)&&typeOfKind(s.kind)==="fill"&&!s.comp.idx.some(i=>ty.has(i))&&!tunes.some(t=>s.comp.idx.includes(t.i))&&appBig(s,w,pxmm)):[];
const patches=picked.concat(autos);
const held=[],taken=q=>held.some(x=>x.s===q||(x.grp&&x.grp.includes(q)));
const open=q=>!gone.includes(q)&&!lines.includes(q)&&!patches.includes(q)&&!taken(q);
for(const t of tunes){
const s=all.shapes.find(q=>open(q)&&q.comp.idx.includes(t.i));
if(!s)continue;
if(Array.isArray(t.o.mg)&&t.o.mg.length){
const grp=[s];
for(const p of t.o.mg){
const j=Array.isArray(p)?shapePixel(m,w,h,pxmm,{x:+p[0],y:+p[1]}):-1;if(j<0)continue;
const q=all.shapes.find(q2=>!grp.includes(q2)&&open(q2)&&q2.comp.idx.includes(j));if(q)grp.push(q);
}
held.push({s,o:t.o,grp:grp.length>1?grp:null});
}else held.push({s,o:t.o});
}
const isRun=s=>s.comp.idx.some(i=>runs.has(i));
skipped.push(...shapeRows(gone,L.label,w,h,pxmm,"skip"),...lines.map(s=>shapeRows([s],L.label,w,h,pxmm,isRun(s)?"run":"bean")[0]));
skippedIdx.push(...gone.map(s=>s.comp.idx),...lines.map(s=>s.comp.idx));
if(patches.length){const awList=mine.filter(o=>o.aw>0).map(o=>({i:shapePixel(m,w,h,pxmm,o),aw:Math.max(1.5,Math.min(7,+o.aw))})).filter(a=>a.i>=0);pend.push({li,L,m,picked,autos,awList});}
if(appAll)every.push(...all.shapes.filter(free));
for(const{s,o,grp}of held){
const idx=grp?grp.flatMap(q=>q.comp.idx):s.comp.idx,kind=grp?mgKind(grp,o):s.kind;
let comp=s.comp;
if(grp){let x0=w,y0=h,x1=0,y1=0;for(const i of idx){const x=i%w,y=(i / w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}comp={idx,x0,y0,x1,y1};}
const row=shapeRows([grp?{...s,comp,n:idx.length,kind}:s],L.label,w,h,pxmm)[0];row.tuned=true;if(grp)row.merged=grp.length;
skipped.push(row);skippedIdx.push(idx);
tuned[li].push({idx,kind,o});
}
bean[li]=bean[li].concat(lines.map(s=>isRun(s)?Object.assign(s.comp.idx.slice(),{run:true}):s.comp.idx));
if(lineM)for(const s of lines){const lm=lineM[li]||(lineM[li]=new Uint8Array(w*h));for(const i of s.comp.idx)lm[i]=1;}
for(const s of gone.concat(lines,held.flatMap(x=>x.grp||[x.s])))for(const i of s.comp.idx)m[i]=0;
}
for(const o of mine)if(o.type!=="skip"&&o.type!=="bean"&&o.type!=="run"&&o.type!=="app"&&!tunedOf(o)&&o.type){const i=shapePixel(m,w,h,pxmm,o);if(i>=0)force[li].push({i,type:o.type});}
});
if(appAll){
const hulls=new Map();
const hull=s=>{let H=hulls.get(s);if(H)return H;const c=s.comp,bw=c.x1-c.x0+3,bh=c.y1-c.y0+3,B=new Uint8Array(bw*bh);
for(const i of c.idx)B[(((i / w)|0)-c.y0+1)*bw+(i%w)-c.x0+1]=1;
const out=new Uint8Array(bw*bh),st=[0];out[0]=1;
while(st.length){const i=st.pop(),x=i%bw;for(const j of[x>0?i-1:-1,x<bw-1?i+1:-1,i-bw,i+bw])if(j>=0&&j<B.length&&!B[j]&&!out[j]){out[j]=1;st.push(j);}}
let a=0;for(let i=0;i<out.length;i++)if(!out[i])a++;
hulls.set(s,H={c,bw,out,solid:s.comp.idx.length>=0.5*a});return H;};
const inside=(d,s)=>{const H=hull(s),c=H.c;let n=0;if(!H.solid)return false;
for(const i of d.comp.idx){const x=i%w,y=(i / w)|0;if(x>c.x0&&x<c.x1&&y>c.y0&&y<c.y1&&!H.out[(y-c.y0+1)*H.bw+x-c.x0+1])n++;}
return n>=0.9*d.comp.idx.length;};
for(const P of pend)P.autos=P.autos.filter(d=>!every.some(s=>s!==d&&s.n>d.n&&inside(d,s)));
}
for(const{li,L,m,picked,autos,awList}of pend){
const patches=picked.concat(autos);if(!patches.length)continue;
const U=new Uint8Array(w*h);for(const s of patches)for(const i of s.comp.idx){U[i]=1;m[i]=0;}
for(const c of components(U,w,h)){
const inC=new Set(c.idx),first=patches.find(s=>inC.has(s.pt))||patches.find(s=>s.comp.idx.some(i=>inC.has(i)));
const aw=(awList&&awList.find(a=>inC.has(a.i))||{}).aw||(!L.appAll&&st.appW>0?Math.max(1.5,Math.min(7,+st.appW)):0);
app[li].push({idx:c.idx,j:skipped.length,...(aw>0?{W:aw}:{})});skipped.push(shapeRows([{...first,comp:c,n:c.idx.length}],L.label,w,h,pxmm,"app")[0]);skippedIdx.push(c.idx);
}
}
for(const{li,idx}of autoLines){
const inP=new Uint8Array(w*h);for(const i of idx)inP[i]=1;
const ring=new Set();
for(const i of idx){const x=i%w;for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w,x>0?i-w-1:-1,x<w-1?i-w+1:-1,x>0?i+w-1:-1,x<w-1?i+w+1:-1])if(j>=0&&j<inP.length&&!inP[j])ring.add(j);}
const n=new Map();let N=0;
for(const j of ring){
const l=input.labels[j];if(l===-3||l===-4||l===active[li].label||(lineM[li]&&lineM[li][j]))continue;
N++;let k=-1;for(let lj=0;lj<li;lj++)if(masks[lj][j]){k=lj;break;}
if(k>=0)n.set(k,(n.get(k)||0)+1);
}
let lj=-1,bn=0;for(const[k,c]of n)if(c>bn){bn=c;lj=k;}
if(lj<0||!N||bn<LINE.underFrac*N||active[lj].vector||active[lj].isText)continue;
const grow=dilate(inP,w,h,1),M=masks[lj];
for(let i=0;i<grow.length;i++)if(grow[i])M[i]=1;
}
return{force,skipped,report,skippedIdx,bean,tuned,app,lineM,lineC};
}
function lineCore(p,w,h,pxmm,o){
const cw=p.x1-p.x0+5,ch=p.y1-p.y0+5,cm=new Uint8Array(cw*ch);
for(const i of p.idx)cm[((i / w|0)-p.y0+2)*cw+(i%w)-p.x0+2]=1;
const sk=thin(cm,cw,ch),r=Math.max(1,Math.round(0.2 / pxmm));
for(let j=0;j<sk.length;j++)if(sk[j]){const X=(j%cw)+p.x0-2,Y=((j / cw)|0)+p.y0-2;
for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const x=X+dx,y=Y+dy;if(x>=0&&y>=0&&x<w&&y<h&&dx*dx+dy*dy<=r*r+0.5)o[y*w+x]=1;}}
}
function beanLines(idxs,w,h,pxmm,o){
const sl=(o&&o.stitchLen)||2.2,out=[],N8=[-w-1,-w,-w+1,-1,1,w-1,w,w+1];
for(const idx of idxs){
if(idx.length*pxmm*pxmm<0.3)continue;
const one=new Uint8Array(w*h);for(const i of idx)one[i]=1;
const D=distanceMap(one,w,h);let dmax=0;for(const i of idx)if(D[i]>dmax)dmax=D[i];
const W=2*dmax*pxmm;
let path;
if(W<=3.2)path=one;
else{
const r=Math.max(1,Math.round(0.4 / pxmm)),er=erode(one,w,h,r),edge=new Uint8Array(w*h);
let any=0;for(let i=0;i<er.length;i++)if(er[i]){const x=i%w;if(x===0||x===w-1||i<w||i>=er.length-w||!er[i-1]||!er[i+1]||!er[i-w]||!er[i+w]){edge[i]=1;any++;}}
path=any?edge:one;
}
const sk=thin(path,w,h);
const deg=new Uint8Array(w*h),px=[];
for(let i=0;i<sk.length;i++)if(sk[i]){px.push(i);for(const d of N8)if(sk[i+d])deg[i]++;}
if(!px.length)continue;
const used=new Uint8Array(w*h),lines=[],edges=new Set();
const walk=(a,b)=>{
const line=[a,b];let prev=a,cur=b;
while(deg[cur]===2&&!used[cur]){
used[cur]=1;let nx=-1;
for(const d of N8){const j=cur+d;if(sk[j]&&j!==prev&&!(line.length>2&&j===line[line.length-3])){if(nx<0||(Math.abs(d)===1||Math.abs(d)===w))nx=j;}}
if(nx<0||nx===line[0]&&deg[nx]===2){if(nx===line[0])line.push(nx);break;}
line.push(nx);prev=cur;cur=nx;
}
return line;
};
for(const i of px)if(deg[i]!==2)for(const d of N8){
const j=i+d;if(!sk[j])continue;
const key=Math.min(i,j)+":"+Math.max(i,j);if(edges.has(key))continue;
if(deg[j]===2&&used[j])continue;
edges.add(key);const line=walk(i,j);
const e=line[line.length-1];edges.add(Math.min(e,line[line.length-2])+":"+Math.max(e,line[line.length-2]));
lines.push(line);
}
for(const i of px)if(deg[i]===2&&!used[i]){
used[i]=1;let j=-1;for(const d of N8)if(sk[i+d]){j=i+d;break;}
if(j>=0){const line=walk(i,j);if(line[line.length-1]!==i)line.push(i);lines.push(line);}
}
const mm=i=>({x:(i%w+0.5)*pxmm,y:(((i / w)|0)+0.5)*pxmm});
const lenOf=l=>{let t=0;for(let k=1;k<l.length;k++)t+=dist(mm(l[k-1]),mm(l[k]));return t;};
const keep=lines.filter(l=>l.length>1&&!(lines.length>1&&(deg[l[0]]===1||deg[l[l.length-1]]===1)&&deg[l[0]]+deg[l[l.length-1]]>2&&lenOf(l)<Math.max(1,0.8*W)));
for(const l of keep){
if(lenOf(l)<0.6)continue;
const pts=smoothLine(l.map(mm),0.5);
const run=runPath(pts,idx.run?0:1,idx.run?RUN.len:sl);
if(!run||run.length<2)continue;
run.maxLen=(idx.run?RUN.len:sl)+0.6;const rv=run.slice().reverse();rv.maxLen=run.maxLen;
out.push([run,rv]);
}
}
return out;
}
function runLines(idxs,w,h,pxmm,cap){
const out=[];
for(const idx of idxs){
if(!idx.length)continue;
const bean=!idx.run,sl=bean?LINE.beanLen:LINE.runLen,minStep=bean?LINE.beanMin:LINE.runMin;
let x0=w,y0=h,x1=0,y1=0;for(const i of idx){const x=i%w,y=(i / w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
const cw=x1-x0+5,ch=y1-y0+5,cm=new Uint8Array(cw*ch);
for(const i of idx)cm[((i / w|0)-y0+2)*cw+(i%w)-x0+2]=1;
const gap=[];for(let y=1;y<ch-1;y++)for(let x=1;x<cw-1;x++){const j=y*cw+x;if(!cm[j]&&((cm[j-1]&&cm[j+1])||(cm[j-cw]&&cm[j+cw])))gap.push(j);}
for(const j of gap)cm[j]=1;
{const inv=new Uint8Array(cw*ch);for(let j=0;j<inv.length;j++)inv[j]=cm[j]?0:1;
const Dh=distanceMap(inv,cw,ch);
for(const c of components(inv,cw,ch)){
if(c.x0===0||c.y0===0||c.x1===cw-1||c.y1===ch-1)continue;
let dm=0;for(const j of c.idx)if(Dh[j]>dm)dm=Dh[j];
if(c.idx.length*pxmm*pxmm<=1.0||(2*dm-0.5)*pxmm<=0.5)for(const j of c.idx)cm[j]=1;
}}
const sk=thin(cm,cw,ch),D=distanceMap(cm,cw,ch);
const{branches,isEnd}=skeletonBranches(sk,cw,ch,D,pxmm);
const lines=branches.filter(b=>b.px.length>1).map(b=>({px:b.px.slice(),closed:!!b.closed,tipA:!b.closed&&b.a>=0&&!!isEnd[b.a],tipB:!b.closed&&b.b>=0&&!!isEnd[b.b],jA:!b.closed&&b.a>=0&&!isEnd[b.a],jB:!b.closed&&b.b>=0&&!isEnd[b.b]}));
if(!lines.length)continue;
const own=new Int32Array(cw*ch).fill(-1),at=new Int32Array(cw*ch);
lines.forEach((l,k)=>l.px.forEach((j,n)=>{if(own[j]<0){own[j]=k;at[j]=n;}}));
const R=Math.max(2,Math.round(LINE.snap / pxmm)),skip=Math.round(1.0 / pxmm);
for(const[k,l]of lines.entries())for(const atA of[true,false]){
if(!(atA?l.tipA:l.tipB))continue;
const e=atA?l.px[0]:l.px[l.px.length-1],ex=e%cw,ey=(e / cw)|0,n=l.px.length;
let best=-1,bd=Infinity;
for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){
const X=ex+dx,Y=ey+dy;if(X<0||Y<0||X>=cw||Y>=ch)continue;
const j=Y*cw+X,o=own[j];if(o<0)continue;
if(o===k&&(atA?at[j]:n-1-at[j])<=skip)continue;
const d=dx*dx+dy*dy;if(d<=R*R&&d<bd){bd=d;best=j;}
}
if(best>=0&&bd>2){if(atA)l.px.unshift(best);else l.px.push(best);l.snapped=true;l[atA?"snapA":"snapB"]=true;}
}
const links=[];
if(lines.length>1){
const ends=[];lines.forEach((l,k)=>{if(l.closed)return;if(l.jA||l.snapA)ends.push([k,l.px[0]]);if(l.jB||l.snapB)ends.push([k,l.px[l.px.length-1]]);});
const R2=2.5*2.5,keep=Math.max(2,Math.round(1.0 / pxmm)),cutL=[],who=new Map();
lines.forEach((l,k)=>{if(!l.closed)for(const j of l.px){if(!who.has(j))who.set(j,new Set());who.get(j).add(k);}});
const crossAt=(k,j)=>{const x=j%cw,y=(j / cw)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const S=who.get((y+dy)*cw+x+dx);if(S)for(const o of S)if(o!==k)return true;}return false;};
for(const[k,l]of lines.entries()){
if(l.closed){cutL.push(l);continue;}
const n=l.px.length,hit=[];
for(let i=keep;i<n-keep;i++){const x=l.px[i]%cw,y=(l.px[i] / cw)|0;
if(crossAt(k,l.px[i])||ends.some(([o,e])=>o!==k&&((e%cw)-x)**2+(((e / cw)|0)-y)**2<=R2))hit.push(i);}
const at=[];for(let a=0;a<hit.length;){let b=a;while(b+1<hit.length&&hit[b+1]-hit[b]<keep)b++;let c=(hit[a]+hit[b])>>1;if(at.length&&c-at[at.length-1]<keep)c=at[at.length-1];else at.push(c);
for(const[o,e]of ends)if(o!==k)for(let t=a;t<=b;t++){const j=l.px[hit[t]];if(((e%cw)-(j%cw))**2+(((e / cw)|0)-((j / cw)|0))**2<=R2){links.push([e,l.px[c]]);break;}}
a=b+1;}
if(!at.length){cutL.push(l);continue;}
let s0=0;at.push(n-1);
for(const c of at){const last=c===n-1;cutL.push({px:l.px.slice(s0,c+1),closed:false,tipA:!s0&&l.tipA,tipB:last&&l.tipB,snapA:!s0&&l.snapA,snapB:last&&l.snapB,snapped:l.snapped});s0=c;}
}
lines.length=0;lines.push(...cutL);
}
const mm=j=>({x:((j%cw)+x0-2+0.5)*pxmm,y:(((j / cw)|0)+y0-2+0.5)*pxmm});
const k2=Math.max(1,Math.round(0.35 / pxmm)),edges=[];
for(const l of lines){
let P=l.px.map(mm);if(l.closed&&P.length>2)P.pop();
let len=0;for(let i=1;i<P.length;i++)len+=dist(P[i-1],P[i]);
if(!l.closed&&len<LINE.minLen&&l.tipA&&l.tipB&&!l.snapped)continue;
if(len<0.3)continue;
const n=P.length;
for(let pass=0;pass<2;pass++){
const Q=P.map((p,i)=>{
if(!l.closed&&(i===0||i===n-1))return p;
let sx=0,sy=0,c=0;
for(let d=-k2;d<=k2;d++){let j=i+d;if(l.closed)j=((j%n)+n)%n;else if(j<0||j>=n)continue;sx+=P[j].x;sy+=P[j].y;c++;}
return{x:sx / c,y:sy / c};
});
P=Q;
}
if(!l.closed){
let cut=-1;if(cap){let bd=0.3;for(let i=0;i<P.length;i++){const d=Math.abs(P[i].x-cap.cx);if(d<bd&&dist(P[i],P[0])>1&&dist(P[i],P[n-1])>1){bd=d;cut=i;}}}
const parts=cut<0?[[P,l.px[0],l.px[l.px.length-1]]]:[[P.slice(0,cut+1),l.px[0],-(edges.length+1)],[P.slice(cut),-(edges.length+1),l.px[l.px.length-1]]];
for(const[Q,a,b]of parts){const o=runPath(Q,0,sl,LINE.tol,minStep);if(o&&o.length>1)edges.push({o,a,b});}
continue;
}
const starts=n>=8?[0,n>>2,n>>1,(3*n)>>2]:[0],set=[];
for(const s of starts){
const run=runPath(P.slice(s).concat(P.slice(0,s+1)),bean?1:0,sl,LINE.tol,minStep);
if(!run||run.length<2)continue;
const rv=run.slice().reverse();
for(const r of[run,rv]){r.maxLen=sl+0.6;r.line=1;r.noReverse=true;set.push(r);}
}
if(set.length)out.push(set);
}
if(edges.length)out.push(...lineTours(edges,cw,pxmm,bean,sl,cap,links));
}
return out;
}
function lineTours(edges,cw,pxmm,bean,sl,cap,links){
const E=edges;
const keys=[],kid=new Map();for(const e of E)for(const p of[e.a,e.b])if(!kid.has(p)){kid.set(p,keys.length);keys.push(p);}
const par=keys.map((_,i)=>i),find=i=>{while(par[i]!==i)i=par[i]=par[par[i]];return i;};
const R=Math.max(3,Math.round(0.45 / pxmm)),at=p=>p>=0?[p%cw,(p / cw)|0]:null;
for(let i=0;i<keys.length;i++){const A=at(keys[i]);if(!A)continue;for(let j=i+1;j<keys.length;j++){const B=at(keys[j]);if(B&&(A[0]-B[0])**2+(A[1]-B[1])**2<=R*R)par[find(i)]=find(j);}}
for(const[a,b]of links||[])if(kid.has(a)&&kid.has(b))par[find(kid.get(a))]=find(kid.get(b));
const node=p=>find(kid.get(p));
const ed=E.map(e=>({o:e.o,u:node(e.a),v:node(e.b),len:cumLen(e.o)[e.o.length-1]}));
const pos=new Map();for(const e of ed)for(const[n,p]of[[e.u,e.o[0]],[e.v,e.o[e.o.length-1]]])if(!pos.has(n))pos.set(n,p);
const cp=new Map(),cf=n=>{while(cp.get(n)!==n){cp.set(n,cp.get(cp.get(n)));n=cp.get(n);}return n;};
for(const e of ed){if(!cp.has(e.u))cp.set(e.u,e.u);if(!cp.has(e.v))cp.set(e.v,e.v);}
for(const e of ed)cp.set(cf(e.u),cf(e.v));
const groups=new Map();ed.forEach((e,k)=>{const g=cf(e.u);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(k);});
const res=[];
for(const ids of groups.values()){
const adj=new Map(),add=(n,k)=>{if(!adj.has(n))adj.set(n,[]);adj.get(n).push(k);};
for(const k of ids){add(ed[k].u,k);if(ed[k].v!==ed[k].u)add(ed[k].v,k);else add(ed[k].u,k);}
const nodes=[...adj.keys()],deg=n=>adj.get(n).length;
const paths=new Map(),sp=n=>{
if(paths.has(n))return paths.get(n);
const d=new Map([[n,0]]),via=new Map(),todo=new Set([n]);
while(todo.size){let c=null,cd=Infinity;for(const t of todo)if(d.get(t)<cd){cd=d.get(t);c=t;}todo.delete(c);
for(const k of adj.get(c)){const e=ed[k],t=e.u===c?e.v:e.u,nd=cd+e.len;if(nd<(d.has(t)?d.get(t):Infinity)){d.set(t,nd);via.set(t,k);todo.add(t);}}}
const r={d,via};paths.set(n,r);return r;
};
const odd=nodes.filter(n=>deg(n)%2);
let s=null;
if(cap){let bd=Infinity;for(const n of nodes){const p=pos.get(n),d=Math.abs(p.x-cap.cx)-0.01*p.y;if(d<bd){bd=d;s=n;}}}
const pairUp=O=>{const left=new Set(O),pairs=[],all=[];
for(let i=0;i<O.length;i++)for(let j=i+1;j<O.length;j++)all.push([sp(O[i]).d.get(O[j]),O[i],O[j]]);
all.sort((a,b)=>a[0]-b[0]);
for(const[d,a,b]of all)if(left.has(a)&&left.has(b)){pairs.push([d,a,b]);left.delete(a);left.delete(b);}
return pairs;};
let pairs=[];
if(s==null){
if(odd.length){pairs=pairUp(odd);pairs.sort((a,b)=>a[0]-b[0]);s=pairs.pop()[1];}else s=nodes[0];
}else{
const O=deg(s)%2?odd.filter(n=>n!==s):odd.concat([s]);
if(O.length){
const cands=O.length>30?[O.reduce((a,b)=>sp(s).d.get(a)>=sp(s).d.get(b)?a:b)]:O;
let best=null;for(const c of cands){const p=pairUp(O.filter(n=>n!==c)),cost=p.reduce((a,q)=>a+q[0],0);if(!best||cost<best.cost)best={cost,p};}
pairs=best.p;
}
}
const dup=[];
for(const[,a,b]of pairs){const{via}=sp(a);let n=b;while(n!==a){const k=via.get(n);dup.push(k);const e=ed[k];n=e.u===n?e.v:e.u;}}
const all=ids.concat(dup);
const ad=new Map();all.forEach((k,i)=>{const e=ed[k];for(const n of e.u===e.v?[e.u]:[e.u,e.v]){if(!ad.has(n))ad.set(n,[]);ad.get(n).push(i);}});
const used=new Uint8Array(all.length),ptr=new Map(),stack=[{n:s,i:-1,fwd:true}],tour=[];
while(stack.length){
const top=stack[stack.length-1],L=ad.get(top.n)||[];let p=ptr.get(top.n)||0;
while(p<L.length&&used[L[p]])p++;ptr.set(top.n,p);
if(p<L.length){const i=L[p];used[i]=1;const e=ed[all[i]],fwd=e.u===top.n;stack.push({n:fwd?e.v:e.u,i,fwd});}
else{stack.pop();if(top.i>=0)tour.push(top);}
}
tour.reverse();
const seen=new Set();let path=[];
for(const{i,fwd}of tour){
const k=all[i],o=fwd?ed[k].o:ed[k].o.slice().reverse(),first=!seen.has(k);seen.add(k);
const seg=first&&bean?beanOf(o,1):o;
path=path.length&&dist(path[path.length-1],seg[0])<0.05?path.concat(seg.slice(1)):path.concat(seg);
}
if(path.length<2)continue;
const set=[];
for(const r of cap?[path]:[path,path.slice().reverse()]){r.maxLen=sl+0.6;r.line=1;r.noReverse=true;set.push(r);}
res.push(set);
}
return res;
}
function traceCenterlines({m,G,w,h,pxmm}){
const N=w*h;
if(!m||!G||N<64)return null;
const Gs=new Float32Array(N);
for(let y=0;y<h;y++){
const ym=y>0?y-1:0,yp=y<h-1?y+1:h-1;
for(let x=0;x<w;x++){
const xm=x>0?x-1:0,xp=x<w-1?x+1:w-1;
Gs[y*w+x]=(
G[ym*w+xm]+2*G[ym*w+x]+G[ym*w+xp]+
2*G[y*w+xm]+4*G[y*w+x]+2*G[y*w+xp]+
G[yp*w+xm]+2*G[yp*w+x]+G[yp*w+xp]
) / 16;
}
}
const sample=(arr,x,y)=>{
const fx=Math.max(0,Math.min(w-1.001,x-0.5)),fy=Math.max(0,Math.min(h-1.001,y-0.5));
const x0=fx|0,y0=fy|0,tx=fx-x0,ty=fy-y0;
const a=y0*w+x0,b=a+1,c=a+w,d=c+1;
return(arr[a]*(1-tx)+arr[b]*tx)*(1-ty)+(arr[c]*(1-tx)+arr[d]*tx)*ty;
};
const strokeM=new Uint8Array(N),dots=[];
for(const c of components8(m,w,h)){
const bw=(c.x1-c.x0+1)*pxmm,bh=(c.y1-c.y0+1)*pxmm,area=c.idx.length*pxmm*pxmm;
const maxD=Math.max(bw,bh),minD=Math.min(bw,bh);
const cx0=Math.round((c.x0+c.x1) / 2),cy0=Math.round((c.y0+c.y1) / 2);
const solidCenter=m[cy0*w+cx0]===1;
const isTinyDot=maxD<=1.35&&minD>=0.2&&area>=0.06&&c.idx.length>=2;
const isBoldDot=maxD<=3.0&&minD>=0.55*maxD&&area>=0.52*bw*bh&&solidCenter;
if(isTinyDot||isBoldDot){
let sx=0,sy=0,sw=0;
for(const i of c.idx){
const wt=Math.max(0.05,G[i]*G[i]);
sx+=((i%w)+0.5)*wt;sy+=(((i / w)|0)+0.5)*wt;sw+=wt;
}
if(sw>0){
dots.push({x:+(sx / sw*pxmm).toFixed(3),y:+(sy / sw*pxmm).toFixed(3),r:+Math.max(0.22,Math.min(0.85,Math.sqrt(area / Math.PI))).toFixed(3)});
continue;
}
}
for(const i of c.idx)strokeM[i]=1;
}
{
const inv=new Uint8Array(N);for(let i=0;i<N;i++)inv[i]=strokeM[i]?0:1;
const Dh=distanceMap(inv,w,h);
for(const c of components(inv,w,h)){
if(c.x0===0||c.y0===0||c.x1===w-1||c.y1===h-1)continue;
let dm=0;for(const j of c.idx)if(Dh[j]>dm)dm=Dh[j];
if((2*dm-0.5)*pxmm<=0.52||(c.idx.length<=2&&Math.max(c.x1-c.x0+1,c.y1-c.y0+1)*pxmm<=0.35)){
for(const i of c.idx)strokeM[i]=1;
}
}
}
const sk=thin(strokeM,w,h),Dm=distanceMap(strokeM,w,h);
const{branches,isEnd}=skeletonBranches(sk,w,h,Dm,pxmm);
let strokes=[];
for(const b of branches){
if(b.px.length<2){
if(b.px.length===1){
const i=b.px[0],rad=Dm[i]*pxmm;
if(rad>=0.22)dots.push({x:+(((i%w)+0.5)*pxmm).toFixed(3),y:+((((i / w)|0)+0.5)*pxmm).toFixed(3),r:+Math.max(0.22,Math.min(0.85,rad)).toFixed(3)});
}
continue;
}
const pts=b.px.map(i=>({x:(i%w)+0.5,y:((i / w)|0)+0.5}));
if(b.closed&&pts.length>2)pts.pop();
const closed=!!b.closed;
const pinA=!closed&&b.a>=0&&!isEnd[b.a];
const pinB=!closed&&b.b>=0&&!isEnd[b.b];
strokes.push({pts,closed,pinA,pinB});
}
if(!strokes.length&&!dots.length)return null;
strokes=strokes.filter(s=>{
if(s.closed||(s.pinA&&s.pinB)||(!s.pinA&&!s.pinB))return true;
const n=s.pts.length;
let len=0,minY=Infinity,maxY=-Infinity,gSum=0;
for(let i=0;i<n;i++){
const p=s.pts[i];
if(i)len+=Math.hypot(p.x-s.pts[i-1].x,p.y-s.pts[i-1].y)*pxmm;
if(p.y<minY)minY=p.y;if(p.y>maxY)maxY=p.y;
gSum+=sample(G,p.x,p.y);
}
const flat=(maxY-minY)*pxmm<=0.35;
if(flat&&len<=2.2&&(gSum / n)<0.36)return false;
return true;
});
const polyLenPx=pts=>{let t=0;for(let i=1;i<pts.length;i++)t+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);return t;};
const findCorners=(pts,closed)=>{
const n=pts.length,isC=new Uint8Array(n);
const span=Math.max(2,Math.round(0.6 / pxmm));
if(n<2*span+1)return isC;
for(let i=0;i<n;i++){
if(!closed&&(i<span||i>=n-span))continue;
const a=pts[closed?(i-span+n)%n:i-span];
const b=pts[i];
const c=pts[closed?(i+span)%n:i+span];
const ux=b.x-a.x,uy=b.y-a.y,vx=c.x-b.x,vy=c.y-b.y;
const lu=Math.hypot(ux,uy),lv=Math.hypot(vx,vy);
if(lu>0.5&&lv>0.5&&(ux*vx+uy*vy) / (lu*lv)<0.58)isC[i]=1;
}
return isC;
};
for(const s of strokes){
let pts=s.pts;const n=pts.length;
if(n<3)continue;
for(let pass=0;pass<2;pass++){
const next=pts.map(p=>({x:p.x,y:p.y}));
for(let i=0;i<n;i++){
if(!s.closed&&((i===0&&s.pinA)||(i===n-1&&s.pinB)))continue;
const prev=pts[s.closed?(i-1+n)%n:Math.max(0,i-1)];
const nxt=pts[s.closed?(i+1)%n:Math.min(n-1,i+1)];
const tx=nxt.x-prev.x,ty=nxt.y-prev.y,tl=Math.hypot(tx,ty);
if(tl<1e-4)continue;
const nx=-ty / tl,ny=tx / tl;
const px=Math.max(0,Math.min(w-1,pts[i].x|0)),py=Math.max(0,Math.min(h-1,pts[i].y|0));
const rad=Math.min(2.0,Math.max(1.0,Dm[py*w+px]+0.5));
let num=0,den=0;
for(let d=-rad;d<=rad+0.01;d+=0.25){
const g=sample(Gs,pts[i].x+nx*d,pts[i].y+ny*d);
const wt=g*g;
num+=d*wt;den+=wt;
}
if(den>0.015){
const shift=Math.max(-0.7,Math.min(0.7,num / den))*0.65;
next[i].x=Math.max(0.5,Math.min(w-0.5,pts[i].x+nx*shift));
next[i].y=Math.max(0.5,Math.min(h-0.5,pts[i].y+ny*shift));
}
}
pts=next;
}
const isC=findCorners(pts,s.closed);
const taubin=k=>{
const out=pts.map(p=>({x:p.x,y:p.y}));
for(let i=0;i<n;i++){
if(isC[i]||(!s.closed&&(i===0||i===n-1)))continue;
const a=pts[s.closed?(i-1+n)%n:i-1];
const b=pts[s.closed?(i+1)%n:i+1];
const mx=(a.x+b.x) / 2,my=(a.y+b.y) / 2;
out[i].x=pts[i].x+k*(mx-pts[i].x);
out[i].y=pts[i].y+k*(my-pts[i].y);
}
pts=out;
};
for(let pass=0;pass<3;pass++){taubin(0.45);taubin(-0.43);}
s.pts=pts;
}
strokes=strokes.map(s=>({
pts:s.pts.map(p=>({x:p.x*pxmm,y:p.y*pxmm})),
closed:s.closed,pinA:s.pinA,pinB:s.pinB,
})).filter(s=>{
let len=0;for(let i=1;i<s.pts.length;i++)len+=dist(s.pts[i-1],s.pts[i]);
if(s.closed)len+=dist(s.pts[s.pts.length-1],s.pts[0]);
s.len=len;
return len>=0.35;
});
const sampleGmm=(x,y)=>{
const gx=x / pxmm,gy=y / pxmm;
return Math.max(sample(G,gx,gy),sample(G,gx-0.75,gy),sample(G,gx+0.75,gy),sample(G,gx,gy-0.75),sample(G,gx,gy+0.75));
};
const endDir=(pts,atStart)=>{
const n=pts.length,p0=atStart?pts[0]:pts[n-1];
let acc=0,q=atStart?pts[1]:pts[n-2];
const want=1.2;
if(atStart){
for(let i=1;i<n;i++){acc+=dist(pts[i-1],pts[i]);q=pts[i];if(acc>=want)break;}
}else{
for(let i=n-2;i>=0;i--){acc+=dist(pts[i+1],pts[i]);q=pts[i];if(acc>=want)break;}
}
const dx=p0.x-q.x,dy=p0.y-q.y,l=Math.hypot(dx,dy)||1;
return{x:dx / l,y:dy / l};
};
const hermite=(p0,d0,p1,d1,steps)=>{
const L=dist(p0,p1)*0.45;
const m0x=d0.x*L,m0y=d0.y*L,m1x=-d1.x*L,m1y=-d1.y*L;
const out=[];
for(let k=1;k<steps;k++){
const t=k / steps,t2=t*t,t3=t2*t;
const h00=2*t3-3*t2+1,h10=t3-2*t2+t,h01=-2*t3+3*t2,h11=t3-t2;
out.push({x:h00*p0.x+h10*m0x+h01*p1.x+h11*m1x,y:h00*p0.y+h10*m0y+h01*p1.y+h11*m1y});
}
return out;
};
const bridgeDark=(p0,d0,p1,d1)=>{
const mid=hermite(p0,d0,p1,d1,8);
if(!mid.length)return sampleGmm((p0.x+p1.x) / 2,(p0.y+p1.y) / 2);
let s=0;for(const q of mid)s+=sampleGmm(q.x,q.y);
return s / mid.length;
};
{
const tips=[];
strokes.forEach((s,si)=>{
if(s.closed||s.pts.length<2)return;
if(!s.pinA)tips.push({si,atStart:true,p:s.pts[0],dir:endDir(s.pts,true)});
if(!s.pinB)tips.push({si,atStart:false,p:s.pts[s.pts.length-1],dir:endDir(s.pts,false)});
});
const cands=[];
for(let i=0;i<tips.length;i++)for(let j=i+1;j<tips.length;j++){
const a=tips[i],b=tips[j];
if(a.si===b.si&&strokes[a.si].len<2.2)continue;
const d=dist(a.p,b.p);
if(d<0.05||d>3.0)continue;
const ux=(b.p.x-a.p.x) / d,uy=(b.p.y-a.p.y) / d;
const c1=a.dir.x*ux+a.dir.y*uy,c2=-(b.dir.x*ux+b.dir.y*uy);
if(c1<0.12||c2<0.12)continue;
const dk=bridgeDark(a.p,a.dir,b.p,b.dir);
const ok=d<=0.85
?((c1>=0.45&&c2>=0.45)||(dk>=0.06&&c1>=0.18&&c2>=0.18))
:d<=1.75
?((dk>=0.08&&c1>=0.38&&c2>=0.38)||(c1>=0.82&&c2>=0.82&&dk>=0.03))
:(dk>=0.08&&c1>=0.65&&c2>=0.65);
if(!ok)continue;
cands.push({i,j,d,dk,score:d-dk*1.4-(c1+c2)*0.35});
}
cands.sort((x,y)=>x.score-y.score);
const used=new Uint8Array(tips.length);
const bridges=[];
for(const c of cands){
if(used[c.i]||used[c.j])continue;
used[c.i]=used[c.j]=1;
bridges.push(c);
}
for(const c of bridges){
const a=tips[c.i],b=tips[c.j];
const oldA=a.si,oldB=b.si;
const sa=strokes[oldA],sb=strokes[oldB];
if(!sa||!sb||sa.closed||sb.closed)continue;
const mid=hermite(a.p,a.dir,b.p,b.dir,Math.max(3,Math.ceil(c.d / 0.25)));
if(oldA===oldB){
const pts=a.atStart?sa.pts.slice().reverse().concat(mid):sa.pts.concat(mid);
sa.pts=pts;sa.closed=true;sa.pinA=sa.pinB=false;
}else{
const revA=a.atStart,revB=!b.atStart;
const pA=revA?sa.pts.slice().reverse():sa.pts;
const pB=revB?sb.pts.slice().reverse():sb.pts;
const pinA=revA?sa.pinB:sa.pinA;
const pinB=revB?sb.pinA:sb.pinB;
sa.pts=pA.concat(mid,pB);sa.pinA=pinA;sa.pinB=pinB;
sa.len+=sb.len+c.d;
for(const t of tips){
if(t===a||t===b)continue;
if(t.si===oldA){
if(revA)t.atStart=!t.atStart;
t.p=t.atStart?sa.pts[0]:sa.pts[sa.pts.length-1];
t.dir=endDir(sa.pts,t.atStart);
}else if(t.si===oldB){
t.si=oldA;
t.atStart=false;
t.p=sa.pts[sa.pts.length-1];
t.dir=endDir(sa.pts,false);
}
}
strokes[oldB]=null;
}
}
strokes=strokes.filter(Boolean);
}
{
const nearPt=(q,a,b)=>{
const vx=b.x-a.x,vy=b.y-a.y,l2=vx*vx+vy*vy;
const u=l2>1e-12?Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / l2)):0;
const x=a.x+vx*u,y=a.y+vy*u;
return{x,y,d:Math.hypot(x-q.x,y-q.y)};
};
for(let si=0;si<strokes.length;si++){
const s=strokes[si];if(s.closed||s.pts.length<2)continue;
for(const atStart of[true,false]){
if(atStart?s.pinA:s.pinB)continue;
const p=atStart?s.pts[0]:s.pts[s.pts.length-1],dir=endDir(s.pts,atStart);
let best=null,bestSc=Infinity;
for(let oj=0;oj<strokes.length;oj++){
const o=strokes[oj],P=o.pts,n=P.length;
let arc=0;
const total=o.len;
const mSeg=o.closed?n:n-1;
for(let k=0;k<mSeg;k++){
const a=P[k],b=P[(k+1)%n],segL=dist(a,b);
if(oj===si){
const nearTip=atStart?arc<2.2:(total-arc-segL)<2.2;
arc+=segL;
if(nearTip)continue;
}
const r=nearPt(p,a,b);
if(r.d<0.08||r.d>1.55)continue;
const ux=(r.x-p.x) / r.d,uy=(r.y-p.y) / r.d;
const align=dir.x*ux+dir.y*uy;
if(align<0.50)continue;
const dk=r.d>0.7?bridgeDark(p,dir,r,{x:-ux,y:-uy}):1;
if(r.d>0.7&&dk<0.065)continue;
const sc=r.d-align*0.4;
if(sc<bestSc){bestSc=sc;best=r;}
}
}
if(best){
const bridge=hermite(p,dir,best,{x:(p.x-best.x) / (best.d||1),y:(p.y-best.y) / (best.d||1)},Math.max(2,Math.ceil(best.d / 0.3)));
if(atStart){s.pts=[{x:best.x,y:best.y}].concat(bridge.reverse(),s.pts);s.pinA=true;}
else{s.pts=s.pts.concat(bridge,[{x:best.x,y:best.y}]);s.pinB=true;}
s.len+=best.d;
}
}
}
}
const cleanStrokes=strokes.filter(s=>s.closed||s.pinA||s.pinB||s.len>=0.8).map(s=>({
pts:s.pts.map(p=>[+p.x.toFixed(3),+p.y.toFixed(3)]),
closed:s.closed?1:0,
}));
return cleanStrokes.length||dots.length?{strokes:cleanStrokes,dots,wmm:+(w*pxmm).toFixed(3),hmm:+(h*pxmm).toFixed(3)}:null;
}
function tracedLines(traced,bean,cap){
if(!traced)return[];
const sl=bean?2.2:2.0,tol=0.075,minStep=bean?0.75:0.65;
const raw=(traced.strokes||[]).map(s=>({pts:s.pts.map(([x,y])=>({x,y})),closed:!!s.closed})).filter(s=>s.pts.length>=2);
const out=[];
const segs=[];
const nearPt=(q,a,b)=>{
const vx=b.x-a.x,vy=b.y-a.y,l2=vx*vx+vy*vy;
const u=l2>1e-12?Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / l2)):0;
return{x:a.x+vx*u,y:a.y+vy*u,u,d:Math.hypot(a.x+vx*u-q.x,a.y+vy*u-q.y)};
};
const segCross=(a,b,c,d)=>{
const r1x=b.x-a.x,r1y=b.y-a.y,r2x=d.x-c.x,r2y=d.y-c.y;
const den=r1x*r2y-r1y*r2x;if(Math.abs(den)<1e-9)return null;
const dx=c.x-a.x,dy=c.y-a.y;
const t=(dx*r2y-dy*r2x) / den,u=(dx*r1y-dy*r1x) / den;
if(t>0.02&&t<0.98&&u>0.02&&u<0.98)return{t,u,x:a.x+t*r1x,y:a.y+t*r1y};
return null;
};
const splitAt=raw.map(()=>[]);
const allEnds=[];
raw.forEach((s,i)=>{if(!s.closed)allEnds.push([i,s.pts[0]],[i,s.pts[s.pts.length-1]]);});
const meta=raw.map(s=>{
const P=s.closed?s.pts.concat([s.pts[0]]):s.pts,cl=cumLen(P);
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const p of P){if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y;}
return{P,cl,len:cl[cl.length-1],x0,y0,x1,y1};
});
for(const[ei,ep]of allEnds){
for(let j=0;j<raw.length;j++){
const m=meta[j];
if(ep.x<m.x0-0.5||ep.x>m.x1+0.5||ep.y<m.y0-0.5||ep.y>m.y1+0.5)continue;
let bd=0.42,bs=-1;
for(let k=0;k<m.P.length-1;k++){
const r=nearPt(ep,m.P[k],m.P[k+1]);
if(r.d>=bd)continue;
const sPos=m.cl[k]+r.u*(m.cl[k+1]-m.cl[k]);
if(j===ei&&(sPos<1.0||m.len-sPos<1.0))continue;
if(!raw[j].closed&&(sPos<0.6||m.len-sPos<0.6))continue;
bd=r.d;bs=sPos;
}
if(bs>=0)splitAt[j].push(bs);
}
}
for(let i=0;i<raw.length;i++){
const mi=meta[i];
for(let j=i+1;j<raw.length;j++){
const mj=meta[j];
if(mi.x1<mj.x0-0.1||mi.x0>mj.x1+0.1||mi.y1<mj.y0-0.1||mi.y0>mj.y1+0.1)continue;
for(let a=0;a<mi.P.length-1;a++){
const p0=mi.P[a],p1=mi.P[a+1];
const ax0=Math.min(p0.x,p1.x),ax1=Math.max(p0.x,p1.x),ay0=Math.min(p0.y,p1.y),ay1=Math.max(p0.y,p1.y);
for(let b=0;b<mj.P.length-1;b++){
const q0=mj.P[b],q1=mj.P[b+1];
if(ax1<Math.min(q0.x,q1.x)||ax0>Math.max(q0.x,q1.x)||ay1<Math.min(q0.y,q1.y)||ay0>Math.max(q0.y,q1.y))continue;
const hit=segCross(p0,p1,q0,q1);
if(!hit)continue;
const si=mi.cl[a]+hit.t*(mi.cl[a+1]-mi.cl[a]);
const sj=mj.cl[b]+hit.u*(mj.cl[b+1]-mj.cl[b]);
if(raw[i].closed||(si>=0.5&&mi.len-si>=0.5))splitAt[i].push(si);
if(raw[j].closed||(sj>=0.5&&mj.len-sj>=0.5))splitAt[j].push(sj);
}
}
}
}
const sliceAt=(P,cl,a,b)=>{
const ptAt=s=>{
if(s<=0)return{x:P[0].x,y:P[0].y};
const last=cl.length-1;if(s>=cl[last])return{x:P[last].x,y:P[last].y};
let k=0;while(k+1<last&&cl[k+1]<s)k++;
const d=cl[k+1]-cl[k],f=d>1e-9?(s-cl[k]) / d:0;
return{x:P[k].x+(P[k+1].x-P[k].x)*f,y:P[k].y+(P[k+1].y-P[k].y)*f};
};
const outP=[ptAt(a)];
for(let k=1;k<P.length-1;k++)if(cl[k]>a+1e-4&&cl[k]<b-1e-4)outP.push({x:P[k].x,y:P[k].y});
outP.push(ptAt(b));
return outP;
};
for(let i=0;i<raw.length;i++){
const m=meta[i],cuts=splitAt[i].sort((a,b)=>a-b);
const uniq=[];
for(const c of cuts)if(!uniq.length||c-uniq[uniq.length-1]>=0.45)uniq.push(c);
if(raw[i].closed&&!uniq.length){
const P=raw[i].pts,n=P.length;
const starts=n>=8?[0,n>>2,n>>1,(3*n)>>2]:[0],set=[];
for(const s0 of starts){
const run=runPath(P.slice(s0).concat(P.slice(0,s0+1)),bean?1:0,sl,tol,minStep);
if(!run||run.length<2)continue;
const rv=run.slice().reverse();
for(const r of[run,rv]){r.maxLen=sl+0.6;r.line=1;r.noReverse=true;set.push(r);}
}
if(set.length)out.push(set);
continue;
}
if(raw[i].closed){
for(let k=0;k<uniq.length;k++){
const a=uniq[k],b=k+1<uniq.length?uniq[k+1]:uniq[0]+m.len;
const part=b<=m.len?sliceAt(m.P,m.cl,a,b):sliceAt(m.P,m.cl,a,m.len).concat(sliceAt(m.P,m.cl,0,b-m.len).slice(1));
const o=runPath(part,0,sl,tol,minStep);
if(o&&o.length>1)segs.push(o);
}
}else{
let s0=0;uniq.push(m.len);
for(const c of uniq){
if(c-s0>=0.3){
const part=sliceAt(m.P,m.cl,s0,c);
let mid=-1;
if(cap){let bd=0.35;for(let k=1;k<part.length-1;k++){const d=Math.abs(part[k].x-cap.cx);if(d<bd&&dist(part[k],part[0])>1&&dist(part[k],part[part.length-1])>1){bd=d;mid=k;}}}
const pieces=mid<0?[part]:[part.slice(0,mid+1),part.slice(mid)];
for(const q of pieces){const o=runPath(q,0,sl,tol,minStep);if(o&&o.length>1)segs.push(o);}
}
s0=c;
}
}
}
if(segs.length){
const ends=[];segs.forEach((o,k)=>{ends.push({k,at:0,p:o[0]},{k,at:1,p:o[o.length-1]});});
const par=ends.map((_,i)=>i),find=i=>{while(par[i]!==i)i=par[i]=par[par[i]];return i;};
for(let i=0;i<ends.length;i++)for(let j=i+1;j<ends.length;j++)if(dist(ends[i].p,ends[j].p)<=0.45)par[find(i)]=find(j);
const nSum=new Map();
ends.forEach((e,i)=>{const r=find(i),s=nSum.get(r)||{x:0,y:0,n:0};s.x+=e.p.x;s.y+=e.p.y;s.n++;nSum.set(r,s);});
const nPos=new Map();
for(const[r,s]of nSum)nPos.set(r,{x:s.x / s.n,y:s.y / s.n});
const ed=segs.map((o0,k)=>{
const u=find(2*k),v=find(2*k+1);
const o=o0.slice();
o[0]=nPos.get(u);o[o.length-1]=nPos.get(v);
const len=cumLen(o)[o.length-1];
const dA={x:o[1].x-o[0].x,y:o[1].y-o[0].y},lA=Math.hypot(dA.x,dA.y)||1;
const n=o.length,dB={x:o[n-2].x-o[n-1].x,y:o[n-2].y-o[n-1].y},lB=Math.hypot(dB.x,dB.y)||1;
return{o,u,v,len,dirU:{x:dA.x / lA,y:dA.y / lA},dirV:{x:dB.x / lB,y:dB.y / lB}};
});
const pos=new Map();for(const e of ed){if(!pos.has(e.u))pos.set(e.u,e.o[0]);if(!pos.has(e.v))pos.set(e.v,e.o[e.o.length-1]);}
const cp=new Map(),cf=n=>{while(cp.get(n)!==n){cp.set(cp.get(n),cp.get(cp.get(n)));n=cp.get(n);}return n;};
for(const e of ed){if(!cp.has(e.u))cp.set(e.u,e.u);if(!cp.has(e.v))cp.set(e.v,e.v);}
for(const e of ed)cp.set(cf(e.u),cf(e.v));
const groups=new Map();ed.forEach((e,k)=>{const g=cf(e.u);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(k);});
for(const ids of groups.values()){
const adj=new Map(),add=(n,k)=>{if(!adj.has(n))adj.set(n,[]);adj.get(n).push(k);};
for(const k of ids){add(ed[k].u,k);if(ed[k].v!==ed[k].u)add(ed[k].v,k);else add(ed[k].u,k);}
const nodes=[...adj.keys()],deg=n=>adj.get(n).length;
const paths=new Map(),sp=n=>{
if(paths.has(n))return paths.get(n);
const d=new Map([[n,0]]),via=new Map(),todo=new Set([n]);
while(todo.size){
let c=null,cd=Infinity;for(const t of todo)if(d.get(t)<cd){cd=d.get(t);c=t;}todo.delete(c);
for(const k of adj.get(c)){const e=ed[k],t=e.u===c?e.v:e.u,nd=cd+e.len;if(nd<(d.has(t)?d.get(t):Infinity)){d.set(t,nd);via.set(t,k);todo.add(t);}}
}
const r={d,via};paths.set(n,r);return r;
};
const odd=nodes.filter(n=>deg(n)%2);
let s=null;
if(cap){let bd=Infinity;for(const n of nodes){const p=pos.get(n),d=Math.abs(p.x-cap.cx)-0.01*p.y;if(d<bd){bd=d;s=n;}}}
const pairUp=O=>{
const left=new Set(O),pairs=[],all=[];
for(let i=0;i<O.length;i++)for(let j=i+1;j<O.length;j++)all.push([sp(O[i]).d.get(O[j]),O[i],O[j]]);
all.sort((a,b)=>a[0]-b[0]);
for(const[d,a,b]of all)if(left.has(a)&&left.has(b)){pairs.push([d,a,b]);left.delete(a);left.delete(b);}
return pairs;
};
let pairs=[];
if(s==null){
if(odd.length){pairs=pairUp(odd);pairs.sort((a,b)=>a[0]-b[0]);s=pairs.pop()[1];}else s=nodes[0];
}else{
const O=deg(s)%2?odd.filter(n=>n!==s):odd.concat([s]);
if(O.length){
const cands=O.length>30?[O.reduce((a,b)=>sp(s).d.get(a)>=sp(s).d.get(b)?a:b)]:O;
let best=null;for(const c of cands){const p=pairUp(O.filter(n=>n!==c)),cost=p.reduce((a,q)=>a+q[0],0);if(!best||cost<best.cost)best={cost,p};}
pairs=best.p;
}
}
const dup=[];
for(const[,a,b]of pairs){const{via}=sp(a);let n=b;while(n!==a){const k=via.get(n);dup.push(k);const e=ed[k];n=e.u===n?e.v:e.u;}}
const all=ids.concat(dup);
const ad=new Map();all.forEach((k,i)=>{const e=ed[k];for(const n of e.u===e.v?[e.u]:[e.u,e.v]){if(!ad.has(n))ad.set(n,[]);ad.get(n).push(i);}});
const used=new Uint8Array(all.length),stack=[{n:s,i:-1,fwd:true,inDir:null}],tour=[];
while(stack.length){
const top=stack[stack.length-1],L=ad.get(top.n)||[];
let pick=-1,bestDot=-2;
for(let q=0;q<L.length;q++){
const i=L[q];if(used[i])continue;
if(!top.inDir){pick=i;break;}
const e=ed[all[i]],fwd=e.u===top.n,od=fwd?e.dirU:e.dirV;
const dp=top.inDir.x*od.x+top.inDir.y*od.y;
if(dp>bestDot){bestDot=dp;pick=i;}
}
if(pick>=0){
used[pick]=1;
const e=ed[all[pick]],fwd=e.u===top.n;
const exitDir=fwd?{x:-e.dirV.x,y:-e.dirV.y}:{x:-e.dirU.x,y:-e.dirU.y};
stack.push({n:fwd?e.v:e.u,i:pick,fwd,inDir:exitDir});
}else{
stack.pop();if(top.i>=0)tour.push(top);
}
}
tour.reverse();
const seen=new Set();let path=[];
for(const{i,fwd}of tour){
const k=all[i],o=fwd?ed[k].o:ed[k].o.slice().reverse(),first=!seen.has(k);seen.add(k);
const seg=first&&bean?beanOf(o,1):o;
path=path.length&&dist(path[path.length-1],seg[0])<0.5?path.concat(seg.slice(1)):path.concat(seg);
}
if(path.length<2)continue;
const set=[];
for(const r of cap?[path]:[path,path.slice().reverse()]){r.maxLen=sl+0.6;r.line=1;r.noReverse=true;set.push(r);}
out.push(set);
}
}
for(const d of traced.dots||[]){
const r=Math.max(0.28,Math.min(0.8,d.r||0.35));
const pts=r>0.5
?[
{x:d.x-r,y:d.y},
{x:d.x,y:d.y-r},
{x:d.x+r,y:d.y},
{x:d.x,y:d.y+r},
{x:d.x-r,y:d.y},
{x:d.x+r,y:d.y},
]
:[
{x:d.x-r,y:d.y},
{x:d.x+r,y:d.y},
{x:d.x,y:d.y-r},
{x:d.x,y:d.y+r},
];
const run=bean?beanOf(pts,1):pts;
const rv=run.slice().reverse();
for(const q of[run,rv]){q.maxLen=sl+0.6;q.line=1;q.noReverse=true;}
out.push([run,rv]);
}
return out;
}
const APP={letOut:1,gap:1,reach:0.4,thinMax:0.3,minCover:1.2,place:2.5,tackIn:0.5,zigW:1.8,zigStep:0.9,cover:3.5,coverMin:2,coverMax:6.4,coverH:0.064,coverSS:0.28,fan:1.2,capD:2.6,capT:1.1,capO:0.25,
out:0.5,ul:0.4,ulLen:2,zigUl:1};
const loopArea=P=>{let a=0;for(let i=0,j=P.length-1;i<P.length;j=i++)a+=P[j].x*P[i].y-P[i].x*P[j].y;return a / 2;};
function maskLoops(idx,w,h,pxmm){
const M=new Uint8Array(w*h);for(const i of idx)M[i]=1;
const W1=w+1,nxt=new Map(),add=(a,b)=>{const l=nxt.get(a);if(l)l.push(b);else nxt.set(a,[b]);};
for(const i of idx){
const x=i%w,y=(i / w)|0,v=(X,Y)=>Y*W1+X;
if(y===0||!M[i-w])add(v(x,y),v(x+1,y));
if(x===w-1||!M[i+1])add(v(x+1,y),v(x+1,y+1));
if(y===h-1||!M[i+w])add(v(x+1,y+1),v(x,y+1));
if(x===0||!M[i-1])add(v(x,y+1),v(x,y));
}
const out=[];
while(nxt.size){
const s=nxt.keys().next().value,P=[];let c=s;
for(let g=0;g<4*idx.length+8;g++){P.push(c);const l=nxt.get(c);if(!l)break;const n=l.pop();if(!l.length)nxt.delete(c);c=n;if(c===s)break;}
if(P.length>=4)out.push(P.map(v=>({x:(v%W1)*pxmm,y:((v / W1)|0)*pxmm})));
}
return out;
}
function loopResample(P,step){
const Q=P.concat([P[0]]),cl=cumLen(Q),L=cl[cl.length-1],n=Math.max(8,Math.round(L / step)),out=[];
for(let i=0;i<n;i++)out.push(pointAt(Q,cl,L*i / n));
return out;
}
function loopSmooth(P,win,passes){
let Q=P;const n=P.length;
for(let p=0;p<passes;p++){const c=Q;Q=c.map((q,i)=>{let sx=0,sy=0;for(let j=-win;j<=win;j++){const r=c[(i+j+n)%n];sx+=r.x;sy+=r.y;}return{x:sx / (2*win+1),y:sy / (2*win+1)};});}
return Q;
}
const loopNormals=P=>{const n=P.length;return P.map((p,i)=>{const a=P[(i-1+n)%n],c=P[(i+1)%n],dx=c.x-a.x,dy=c.y-a.y,l=Math.hypot(dx,dy)||1;return{x:dy / l,y:-dx / l};});};
const loopOffset=(P,N,d)=>P.map((p,i)=>({x:p.x+N[i].x*d,y:p.y+N[i].y*d}));
const loopMiterIn=(P,d)=>{const n=P.length,en=i=>{const a=P[i],b=P[(i+1)%n],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1;return{x:dy / l,y:-dx / l};};
return P.map((p,i)=>{const n1=en((i-1+n)%n),n2=en(i),dot=n1.x*n2.x+n1.y*n2.y,k=1 / Math.max(1+dot,0.25);return{x:p.x+(n1.x+n2.x)*k*d,y:p.y+(n1.y+n2.y)*k*d};});};
function loopCorners(P){
const n=P.length,L=cumLen(P.concat([P[0]]))[n],k=Math.max(1,Math.round(0.6 / (L / n))),C=new Uint8Array(n);
const T=P.map((b,i)=>{const a=P[(i-k+n)%n],c=P[(i+k)%n];let d=Math.abs(Math.atan2(c.y-b.y,c.x-b.x)-Math.atan2(b.y-a.y,b.x-a.x));if(d>Math.PI)d=2*Math.PI-d;return d;});
for(let i=0;i<n;i++)if(T[i]>0.8&&T[i]>=T[(i+1)%n]&&T[i]>T[(i-1+n)%n])C[i]=1;
return C;
}
function loopRun(P,C,s,step){
const n=P.length,out=[{x:P[s].x,y:P[s].y,pc:C[s]?1:0}];let seg=[P[s]];
for(let j=1;j<=n;j++){
const i=(s+j)%n;seg.push(P[i]);
if(C[i]||j===n){const r=resample(seg,step);for(let t=1;t<r.length;t++)out.push({x:r[t].x,y:r[t].y,pc:t===r.length-1&&C[i]?1:0});seg=[P[i]];}
}
return out;
}
function loopZig(P,C,s,step,hz){
const n=P.length,sides=[];let seg=[P[s]];
for(let j=1;j<=n;j++){const i=(s+j)%n;seg.push(P[i]);if(C[i]||j===n){
let L=0;for(let t=1;t<seg.length;t++)L+=dist(seg[t-1],seg[t]);let m=Math.max(2,Math.round(L / step));if(m%2)m++;sides.push(resample(seg,L / m));seg=[P[i]];}}
const nrm=(a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1;return{x:dy / l,y:-dx / l};};
const out=[],corner=(v,n1,n2)=>{const bx=n1.x+n2.x,by=n1.y+n2.y,bl=Math.hypot(bx,by);
if(bl<0.2){out.push({q:v,p:v,n:n1});return;}const u={x:bx / bl,y:by / bl},k=Math.min(2,1 / Math.max(0.5,u.x*n1.x+u.y*n1.y))*hz;
out.push({q:{x:v.x+u.x*k,y:v.y+u.y*k},p:v,n:u});};
sides.forEach((r,si)=>{
if(r.length<2)return;let side=0;
if(si===0){const prev=sides[sides.length-1];if(C[s]&&prev.length>=2)corner(r[0],nrm(prev[prev.length-2],prev[prev.length-1]),nrm(r[0],r[1]));else out.push({q:r[0],p:r[0],n:nrm(r[0],r[1])});}
for(let t=1;t<r.length-1;t++){const nn=nrm(r[t-1],r[t+1]),d=side?hz:-hz;side^=1;out.push({q:{x:r[t].x+nn.x*d,y:r[t].y+nn.y*d},p:r[t],n:nn});}
const e=r[r.length-1],nx=sides[(si+1)%sides.length];
if(si<sides.length-1&&nx.length>=2)corner(e,nrm(r[r.length-2],e),nrm(nx[0],nx[1]));else out.push({q:out.length?out[0].q:e,p:e,n:nrm(r[r.length-2],e)});
});
return out;
}
function coverRails(P,N,C,W,ss,OUT=W / 2){
const n=P.length,D=W-OUT,L=cumLen(P.concat([P[0]]))[n],st=L / n,K=Math.max(2,Math.round(0.9 / st)),at=i=>P[(i%n+n)%n];
const unit=(a,b)=>{const x=b.x-a.x,y=b.y-a.y,l=Math.hypot(x,y)||1;return{x:x / l,y:y / l};};
const cs=[];for(let i=0;i<n;i++)if(C[i])cs.push(i);
const corner=new Map(),m=Math.max(1,Math.round(0.35 / st));
for(const i of cs){
const prev=cs[(cs.indexOf(i)-1+cs.length)%cs.length],gap=cs.length>1?Math.min((i-prev+n)%n,(cs[(cs.indexOf(i)+1)%cs.length]-i+n)%n):n,k=Math.min(K,Math.max(1,gap>>1));
const u=unit(at(i-2*k),at(i-k)),v=unit(at(i+k),at(i+2*k)),cr=u.x*v.y-u.y*v.x,a=at(i-k),b=at(i+k);
let q=P[i];if(Math.abs(cr)>0.2){const t=((b.x-a.x)*v.y-(b.y-a.y)*v.x) / cr,X={x:a.x+u.x*t,y:a.y+u.y*t};if(dist(X,P[i])<1.2&&t>0)q=X;}
const e=Math.min(m,k);corner.set(i,{q,k:dist(q,P[i])>0.06?k:1,u:unit(at(i-k),q),v:unit(q,at(i+k)),u0:unit(at(i-e),P[i]),v0:unit(P[i],at(i+e))});
const c=corner.get(i);if(c.k===1){c.u=c.u0;c.v=c.v0;}
}
N=N.map((v,i)=>{if(C[i])return v;let x=v.x,y=v.y;for(const d of[-1,1])for(let j=1;j<=m+1;j++){const q=(i+d*j+n)%n;if(C[q]||C[(q+d+n)%n])break;x+=N[q].x;y+=N[q].y;}const l=Math.hypot(x,y)||1;return{x:x / l,y:y / l};});
let s=0;if(cs.length){let best=-1;cs.forEach((c,j)=>{const g=cs.length>1?(cs[(j+1)%cs.length]-c+n)%n:n;if(g>best){best=g;s=(c+(g>>1))%n;}});}
const near=new Uint8Array(n);for(const[i,c]of corner)for(let j=-c.k+1;j<c.k;j++)near[(i+j+n)%n]=1;
const F=[],put=(p,nx,ny,o)=>F.push({x:p.x,y:p.y,nx,ny,...o});
for(let j=0;j<=n;j++){
const i=(s+j)%n,c=corner.get(i);
if(!c){if(!near[i])put(P[i],N[i].x,N[i].y,{i});continue;}
const cr=c.u.x*c.v.y-c.u.y*c.v.x,dot=Math.max(-1,Math.min(1,c.u.x*c.v.x+c.u.y*c.v.y)),turn=Math.atan2(cr,dot),q=c.q;
const n1=[c.u.y,-c.u.x],n2=[c.v.y,-c.v.x];
if(turn>0){
const e=Math.min(OUT*Math.tan(turn / 2),Math.max(0.9,OUT*1.2)),tan=Math.tan((Math.PI-turn) / 2),oTip=Math.min(OUT,e*tan);
put(q,...n1,{i,t:0,tan});put({x:q.x+c.u.x*e,y:q.y+c.u.y*e},...n1,{i,t:-e*tan,oTip,tan});
put({x:q.x-c.v.x*e,y:q.y-c.v.y*e},...n2,{i,t:-e*tan,oTip,tan,cut:1});put(q,...n2,{i,t:0,tan});
}else{
const a0=Math.atan2(n1[1],n1[0]),k=Math.max(1,Math.ceil(-turn*D / 0.2));
for(let f=0;f<=k;f++){const a=a0+turn*f / k;put(q,Math.cos(a),Math.sin(a),{i,fan:1});}
}
}
const O=F.filter(f=>f.t===undefined||f.t===0);
const reach=(f,dir,max)=>{
let t=max;const nx=-f.nx*dir,ny=-f.ny*dir;
for(const o of O){const dx=o.x-f.x,dy=o.y-f.y,d2=dx*dx+dy*dy;if(d2>4*max*max||d2<1e-6)continue;const w=dx*nx+dy*ny;if(w>0.12*Math.sqrt(d2)&&d2<2*w*t)t=d2 / (2*w);}
return t;
};
for(const f of F){f.in=f.t!==undefined?f.t:reach(f,1,D);f.out=f.oTip!==undefined?f.oTip:f.t!==undefined||f.fan?OUT:reach(f,-1,OUT);if(f.fan)f.out=Math.min(OUT,0.25);}
for(const f of F)f.met=f.in<D-0.05;
const win=Math.max(1,Math.round(0.4 / st)),raw=F.map(f=>f.in);
F.forEach((f,i)=>{if(f.t!==undefined||f.fan)return;let a=0,c=0;for(let j=-win;j<=win;j++){const g=F[i+j];if(!g||g.t!==undefined||g.fan)continue;a+=raw[i+j];c++;}f.in=a / c;});
const out=[];let acc=ss,l=null;
const emit=(f)=>{
const over=f.met?Math.min(0.3,Math.max(0,f.in+f.out)):0,len=f.in+f.out+over;if(len<0.45)return;
out.push({L:{x:f.x+f.nx*f.out,y:f.y+f.ny*f.out},R:{x:f.x-f.nx*(f.in+over),y:f.y-f.ny*(f.in+over)},met:f.met});
};
const ends=f=>[f.x+f.nx*f.out,f.y+f.ny*f.out,f.x-f.nx*f.in,f.y-f.ny*f.in];
for(let i=0;i+1<F.length;i++){
const a=F[i],b=F[i+1];if(b.cut){acc=ss;continue;}
const ea=ends(a),eb=ends(b),len=Math.max(Math.hypot(eb[0]-ea[0],eb[1]-ea[1]),(a.met||b.met)&&!(a.fan&&b.fan)?(a.t!==undefined||b.t!==undefined?0:0.7*Math.hypot(eb[2]-ea[2],eb[3]-ea[3])):Math.hypot(eb[2]-ea[2],eb[3]-ea[3])),k=Math.max(1,Math.ceil(len / 0.04));
for(let q=0;q<k;q++){
if(acc>=ss-1e-6){acc=0;const t=q / k,w=key=>a[key]+(b[key]-a[key])*t,nl=Math.hypot(w("nx"),w("ny"))||1;l={x:w("x"),y:w("y"),nx:w("nx") / nl,ny:w("ny") / nl,in:w("in"),out:w("out"),met:a.met&&b.met||(t<0.5?a.met:b.met)};emit(l);}
acc+=len / k;
}
}
if(out.length<4)return null;
out.push(out[0]);return out;
}
function loopTurning(Q){
const n=Q.length,cv=new Float64Array(n+1),K=Math.max(2,Math.min(5,n>>3));
for(let i=0;i<n;i++){
const p0=Q[(i-K+n)%n],p1=Q[i],p2=Q[(i+K)%n],ax=p1.x-p0.x,ay=p1.y-p0.y,bx=p2.x-p1.x,by=p2.y-p1.y,al=Math.hypot(ax,ay)||1,bl=Math.hypot(bx,by)||1;
const turn=Math.acos(Math.max(-1,Math.min(1,(ax*bx+ay*by) / al / bl))),outer=ax*by-ay*bx>0;
cv[i+1]=cv[i]+(outer?turn:-turn) / K;
}
return cv;
}
const turnsOut=(cv,i,j,n)=>{const a=Math.min(i,j),b=Math.max(i,j),inside=cv[b]-cv[a];return(b-a<=n / 2?inside:cv[n]-inside)>0.6;};
function letterObs(loops){
const pts=[];loops.forEach((P,li)=>{
const Q=loopResample(P,0.2),n=Q.length,cv=loopTurning(Q);
Q.forEach((q,i)=>{const A=Q[(i-2+n)%n],B=Q[(i+2)%n],l=Math.hypot(B.x-A.x,B.y-A.y)||1;const ua=Math.hypot(q.x-A.x,q.y-A.y)||1,ub=Math.hypot(B.x-q.x,B.y-q.y)||1;
pts.push({x:q.x,y:q.y,li,s:i,n,cv,tx:(B.x-A.x) / l,ty:(B.y-A.y) / l,ax:(q.x-A.x) / ua,ay:(q.y-A.y) / ua,bx:(B.x-q.x) / ub,by:(B.y-q.y) / ub});});
});
const cell=2,grid=new Map(),key=(x,y)=>x+","+y;
for(const q of pts){const k=key(Math.floor(q.x / cell),Math.floor(q.y / cell));let g=grid.get(k);if(!g)grid.set(k,g=[]);g.push(q);}
return{pts,grid,cell,key};
}
function letterRails(V,W,ss,obs){
{const V0=V,m0=V0.length;let I=V0.map((_,k)=>k);
const maxDev=(ia,ic)=>{
const a=V0[ia],c=V0[ic],ux=c.x-a.x,uy=c.y-a.y,ul=Math.hypot(ux,uy);if(ul<1e-6)return Infinity;
let md=0;for(let k=(ia+1)%m0;k!==ic;k=(k+1)%m0){const p=V0[k],d=Math.abs((p.x-a.x)*uy-(p.y-a.y)*ux) / ul;if(d>md)md=d;}
return md;
};
for(let again=true;again&&I.length>3;){again=false;
for(let i=0;i<I.length&&I.length>3;i++){
const ia=I[(i-1+I.length)%I.length],ib=I[i],ic=I[(i+1)%I.length],a=V0[ia],b=V0[ib],c=V0[ic];
const t1=Math.atan2(b.y-a.y,b.x-a.x),t2=Math.atan2(c.y-b.y,c.x-b.x);let tr=Math.abs(t2-t1);if(tr>Math.PI)tr=2*Math.PI-tr;
if(tr<0.42&&maxDev(ia,ic)<0.15){I.splice(i,1);again=true;i--;}
}
}
V=I.map(k=>V0[k]);}
{const skip=new Set();
for(;;){if(V.length<=3)break;let bi=-1,bl=0.4*W;
for(let i=0;i<V.length;i++){if(skip.has(V[i]))continue;const l=Math.hypot(V[(i+1)%V.length].x-V[i].x,V[(i+1)%V.length].y-V[i].y);if(l<bl){bl=l;bi=i;}}
if(bi<0)break;
const m=V.length,a0=V[(bi-1+m)%m],a1=V[bi],b0=V[(bi+1)%m],b1=V[(bi+2)%m];
const ux=a1.x-a0.x,uy=a1.y-a0.y,vx=b1.x-b0.x,vy=b1.y-b0.y,cr=ux*vy-uy*vx;
let X=null;if(Math.abs(cr)>1e-3*Math.hypot(ux,uy)*Math.hypot(vx,vy)){const t=((b0.x-a0.x)*vy-(b0.y-a0.y)*vx) / cr,s=((b0.x-a0.x)*uy-(b0.y-a0.y)*ux) / cr;if(t>0&&s<1)X={x:a0.x+ux*t,y:a0.y+uy*t};}
const sd=(q,A,B)=>{const ex=B.x-A.x,ey=B.y-A.y,l2=ex*ex+ey*ey||1,t=Math.max(0,Math.min(1,((q.x-A.x)*ex+(q.y-A.y)*ey) / l2));return Math.hypot(q.x-A.x-ex*t,q.y-A.y-ey*t);};
const off=q=>Math.min(sd(q,a0,X),sd(q,X,b1));
if(!X||off(a1)>0.35*W||off(b0)>0.35*W||dist(X,a1)>0.8*W||dist(X,b0)>0.8*W){
if(bl>0.1*W){skip.add(a1);continue;}X={x:(a1.x+b0.x) / 2,y:(a1.y+b0.y) / 2};}
V=bi+1<m?V.slice(0,bi).concat([X],V.slice(bi+2)):[X].concat(V.slice(1,bi));
}}
const n=V.length;if(n<3)return null;
const unit=(a,b)=>{const x=b.x-a.x,y=b.y-a.y,l=Math.hypot(x,y)||1;return{x:x / l,y:y / l,l};};
const D=V.map((v,i)=>unit(v,V[(i+1)%n])),N=D.map(d=>({x:d.y,y:-d.x}));
let hit=null;
const reach=(p,nx,ny,max,c,en)=>{
let t=max;hit=null;const r=Math.ceil(2*max / obs.cell),gx=Math.floor(p.x / obs.cell),gy=Math.floor(p.y / obs.cell);
const c2=c?(p.x-c.x)**2+(p.y-c.y)**2:0;if(!c)c=p;
for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
const g=obs.grid.get(obs.key(gx+a,gy+b));if(!g)continue;
for(const o of g){
const dx=o.x-c.x,dy=o.y-c.y,d2=dx*dx+dy*dy;if(d2<1e-4||d2>4*(max+1)*(max+1))continue;
if(en&&Math.abs((o.x-p.x)*en.x+(o.y-p.y)*en.y)<0.35)continue;
const A=(o.x-p.x)**2+(o.y-p.y)**2-c2,w=dx*nx+dy*ny;
if(c2>0&&A<-0.05){t=0;hit=o;continue;}
if(w>0.05&&w>0.15*Math.sqrt(d2)&&A<2*w*t){t=A / (2*w);hit=o;}
}
}
return Math.max(0,t);
};
const nearest=p=>{let b=null,bd=1;const gx=Math.floor(p.x / obs.cell),gy=Math.floor(p.y / obs.cell);for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++){const g=obs.grid.get(obs.key(gx+a,gy+c));if(g)for(const o of g){const d=Math.hypot(o.x-p.x,o.y-p.y);if(d<bd){bd=d;b=o;}}}return b;};
const far=(p,o)=>{if(!o)return false;const q=nearest(p);if(!q||q.li!==o.li)return true;return Math.min(Math.abs(q.s-o.s),q.n-Math.abs(q.s-o.s))*0.2>W&&turnsOut(q.cv,q.s,o.s,q.n);};
const hw=W / 2,E=APP.gap / 2+0.1,EIN=0.15;
const GENT=0.42,K=V.map((v,i)=>{
const a=D[(i-1+n)%n],b=D[i],n1=N[(i-1+n)%n],n2=N[i],turn=Math.acos(Math.max(-1,Math.min(1,a.x*b.x+a.y*b.y)));
const bx=n1.x+n2.x,by=n1.y+n2.y,bl=Math.hypot(bx,by),outer=a.x*n2.x+a.y*n2.y>0;
const bis=bl>1e-6?{x:bx / bl,y:by / bl}:{x:n2.x,y:n2.y},cosH=bl / 2,mlen=hw / Math.max(cosH,1e-3);
return{turn,outer,gentle:turn<GENT,bis,mlen,cap:mlen>2.2*hw?2.2*hw:0};
});
const nearAt=src=>{const q0=nearest(src);return q0&&hit&&q0.li===hit.li&&Math.min(Math.abs(q0.s-hit.s),q0.n-Math.abs(q0.s-hit.s))*0.2<3*W;};
const slitOf=(o,d,side)=>o.tx*d.x+o.ty*d.y<-0.98||!!(side&&((q=>!q||q.li!==o.li||Math.min(Math.abs(q.s-o.s),q.n-Math.abs(q.s-o.s))*0.2>6*W)(nearest(side)))&&(o.ax*d.x+o.ay*d.y<-0.98||o.bx*d.x+o.by*d.y<-0.98));
const roomOf=li=>{const R=obs.room||(obs.room=new Map()),k=li+":"+W.toFixed(3);if(R.has(k))return R.get(k);
let m=0;for(const o of obs.pts)if(o.li===li&&o.s%3===0){const nn={x:o.ty,y:-o.tx};m=Math.max(m,reach(o,nn.x,nn.y,2*W,null,nn));}
R.set(k,m);return m;};
const inSmall=p=>{const q=nearest(p);if(!(hit&&q&&hit.li===q.li&&q.n*0.2<12*W))return false;const h0=hit,r=roomOf(q.li)<=W;hit=h0;return r;};
const edgeOfPt=(q,prefN)=>{
let best=-1,bd=0.6;
for(let e=0;e<n;e++){
if(prefN&&N[e].x*prefN.x+N[e].y*prefN.y>-0.9)continue;
const u=Math.max(0,Math.min(D[e].l,(q.x-V[e].x)*D[e].x+(q.y-V[e].y)*D[e].y));
const dd=Math.hypot(q.x-V[e].x-D[e].x*u,q.y-V[e].y-D[e].y*u);
if(dd<bd){bd=dd;best=e;}
}
return best;
};
const rawOff=D.map((d,i)=>{
const u0=!K[i].outer&&!K[i].gentle?Math.min(d.l*0.4,hw):0;
const u1=!K[(i+1)%n].outer&&!K[(i+1)%n].gentle?Math.max(d.l*0.6,d.l-hw):d.l;
if(u1-u0<0.4)return{out:hw,in:hw,gp:false,rc:Infinity,other:false,face:-1};
let oMax=hw,rcMin=Infinity,allHit=true,anyOther=false,face=-1;
for(const f of[0.25,0.5,0.75]){
const u=u0+(u1-u0)*f,p={x:V[i].x+d.x*u,y:V[i].y+d.y*u},rc=reach(p,N[i].x,N[i].y,hw+E+0.5,null,N[i]);
const q=hit&&nearest(p),other=!!(hit&&q&&q.li!==hit.li),gapE=other?E:0.15;
if(rc<hw+(other?E:0)-0.05&&hit&&!inSmall(p)&&(!nearAt(p)||slitOf(hit,d))&&(other||far(p,hit)||slitOf(hit,d,p))&&rc-gapE>=0.65*hw){
oMax=Math.min(oMax,rc-gapE);rcMin=Math.min(rcMin,rc);if(other)anyOther=true;
else if(face<0)face=edgeOfPt(hit,N[i]);
}else{allHit=false;break;}
}
if(allHit&&oMax<hw-0.02)return{out:oMax,in:W-oMax,gp:true,rc:rcMin,other:anyOther,face};
return{out:hw,in:hw,gp:false,rc:Infinity,other:false,face:-1};
});
const endOff=rawOff.map(r=>{
if(r.gp&&!r.other&&r.face>=0&&!rawOff[r.face].gp){
const clearOut=2*r.rc-hw-0.25;
if(clearOut>=0.62*hw&&clearOut<r.out){
const adj={out:clearOut,in:W-clearOut,gp:true};
return[adj,adj];
}
}
const res={out:r.out,in:r.in,gp:r.gp};
return[res,res];
});
const mitre=j=>{
const a=(j-1+n)%n,b=j,oa=endOff[a][1],ob=endOff[b][0],c=V[j],k=K[j];
if(!oa.gp&&!ob.gp)return{c,dir:k.bis};
const X=(sa,sb)=>{const p1={x:c.x+N[a].x*sa,y:c.y+N[a].y*sa},p2={x:c.x+N[b].x*sb,y:c.y+N[b].y*sb};
const cr=D[a].x*D[b].y-D[a].y*D[b].x;if(Math.abs(cr)<0.1)return null;
const t=((p2.x-p1.x)*D[b].y-(p2.y-p1.y)*D[b].x) / cr;return{x:p1.x+D[a].x*t,y:p1.y+D[a].y*t};};
const P1=X(oa.out,ob.out),P2=X(-oa.in,-ob.in);if(!P1||!P2)return{c,dir:k.bis};
const dx=P1.x-P2.x,dy=P1.y-P2.y,l=Math.hypot(dx,dy);if(l<1e-6)return{c,dir:k.bis};
return{c:P2,dir:{x:dx / l,y:dy / l}};
};
const Z0=APP.fan*W,lineX=(p1,d1,p2,d2)=>{const cr=d1.x*d2.y-d1.y*d2.x;if(Math.abs(cr)<1e-9*(Math.hypot(d1.x,d1.y)*Math.hypot(d2.x,d2.y)+1e-12))return null;const t=((p2.x-p1.x)*d2.y-(p2.y-p1.y)*d2.x) / cr;return{x:p1.x+d1.x*t,y:p1.y+d1.y*t};};
const mid2=(a,b)=>({x:(a.x+b.x) / 2,y:(a.y+b.y) / 2});
const rail=(e,u,sg)=>{const o0=endOff[e][0],o1=endOff[e][1],f=D[e].l?u / D[e].l:0,t=sg>0?o0.out+(o1.out-o0.out)*f:-(o0.in+(o1.in-o0.in)*f);
return{x:V[e].x+D[e].x*u+N[e].x*t,y:V[e].y+D[e].y*u+N[e].y*t};};
const railDir=(e,sg)=>{const a=rail(e,0,sg),b=rail(e,D[e].l,sg);return{x:b.x-a.x,y:b.y-a.y};};
const cornerX=(j,sg)=>{
const a=(j-1+n)%n,A=rail(a,D[a].l,sg),B=rail(j,0,sg),M=mid2(A,B);
const d1=railDir(a,sg),d2=railDir(j,sg),cr=Math.abs(d1.x*d2.y-d1.y*d2.x),l12=Math.hypot(d1.x,d1.y)*Math.hypot(d2.x,d2.y);
const X=cr>0.08*l12?lineX(A,d1,B,d2):null;
return X&&dist(X,V[j])<=3*W&&(!K[j].gentle||dist(X,M)<=W)?X:M;
};
const CR=V.map((v,j)=>{
const k=K[j];if(k.gentle)return{type:"gentle",o:cornerX(j,1),i:cornerX(j,-1),Z:0};
if(!k.cap)return{type:"mitre",o:cornerX(j,1),i:cornerX(j,-1),Z:Z0};
const sgO=k.outer?1:-1,bo={x:k.bis.x*sgO,y:k.bis.y*sgO},a=(j-1+n)%n,cc={x:v.x+bo.x*APP.capD*hw,y:v.y+bo.y*APP.capD*hw},cd={x:-bo.y,y:bo.x};
const capX=(p,d)=>{const X=lineX(p,d,cc,cd);return X&&dist(X,cc)<=2.5*W?X:cc;};
const Ca=capX(rail(a,D[a].l,sgO),railDir(a,sgO)),Cb=capX(rail(j,0,sgO),railDir(j,sgO));
const M=cornerX(j,-sgO),T={x:v.x+bo.x*APP.capT*hw,y:v.y+bo.y*APP.capT*hw},half=(Math.PI-k.turn) / 2;
const sa=(V[a].x-v.x)*cd.x+(V[a].y-v.y)*cd.y>0?-1:1,ov=APP.capO*hw,sh=(q,f)=>({x:q.x+cd.x*sa*ov*f,y:q.y+cd.y*sa*ov*f});
const long=[Ca,mid2(Ca,Cb),Cb],short=[sh(M,1),T,sh(M,-1)];
return{type:"cap",sgO,o:sgO>0?long:short,i:sgO>0?short:long,Z:Math.max(Z0,Math.min(3*W,hw / Math.max(Math.tan(half),0.05)))};
});
const merged=new Map();
for(let j=0;j<n;j++){
const j2=(j+1)%n;if(CR[j].type!=="mitre"||CR[j2].type!=="mitre"||merged.has((j-1+n)%n)||merged.has(j2))continue;
const inv=sg=>{const A=sg>0?CR[j].o:CR[j].i,B=sg>0?CR[j2].o:CR[j2].i;return(B.x-A.x)*D[j].x+(B.y-A.y)*D[j].y<0.05;};
const io=inv(1),ii=inv(-1);if(!io&&!ii)continue;
const a=(j-1+n)%n,b=j2,vm=mid2(V[j],V[j2]);
const X=sg=>{
const M=mid2(sg>0?CR[j].o:CR[j].i,sg>0?CR[j2].o:CR[j2].i);
const d1=railDir(a,sg),d2=railDir(b,sg),cr=Math.abs(d1.x*d2.y-d1.y*d2.x),l12=Math.hypot(d1.x,d1.y)*Math.hypot(d2.x,d2.y);
if(cr<0.25*l12)return M;
const P=lineX(rail(a,D[a].l,sg),d1,rail(b,0,sg),d2);
return P&&dist(P,M)<=1.5*W&&dist(P,vm)<=2.5*W?P:M;
};
merged.set(j,{o:io?X(1):null,i:ii?X(-1):null});
}
const A0=[];{let s=0;for(let j=0;j<n;j++){A0.push(s);s+=D[j].l;}}
const LT=D.reduce((t,d)=>t+d.l,0),cdist=(s1,s2)=>{const d=Math.abs(s1-s2);return Math.min(d,LT-d);};
const sharp=[];for(let j=0;j<n;j++)if(CR[j].type!=="gentle")sharp.push(j);
const perps=D.map(()=>[]);
const eBounds=e=>{
const uo=q=>(q.x-V[e].x)*D[e].x+(q.y-V[e].y)*D[e].y;
const pm=merged.get((e-1+n)%n),nm=merged.get((e+1)%n),c0=CR[e],c1=CR[(e+1)%n];
let lo=-Infinity,hi=Infinity;
for(const sg of[1,-1]){
const p0=(pm&&(sg>0?pm.o:pm.i))||(sg>0?c0.o:c0.i);
const p1=(nm&&(sg>0?nm.o:nm.i))||(sg>0?c1.o:c1.i);
lo=Math.max(lo,uo(Array.isArray(p0)?p0[2]:p0));hi=Math.min(hi,uo(Array.isArray(p1)?p1[0]:p1));
}
return[lo,hi];
};
const putPerp=(s,j)=>{s=((s%LT)+LT)%LT;let e=0;while(e+1<n&&A0[e+1]<=s)e++;const u=s-A0[e];
const[lo,hi]=eBounds(e);if(!(u>lo+0.05&&u<hi-0.05))return;
if(merged.has(e)||perps[e].some(q=>Math.abs(q-u)<0.3))return;perps[e].push(u);};
sharp.forEach((j,q)=>{
if(sharp.length===1){putPerp(A0[j]-CR[j].Z,j);putPerp(A0[j]+CR[j].Z,j);return;}
const pj=sharp[(q-1+sharp.length)%sharp.length],nj=sharp[(q+1)%sharp.length];
if(cdist(A0[j],A0[pj])>CR[j].Z+CR[pj].Z)putPerp(A0[j]-CR[j].Z,j);
if(cdist(A0[j],A0[nj])>CR[j].Z+CR[nj].Z)putPerp(A0[j]+CR[j].Z,j);
});
for(let e=0;e<n;e++){
if(merged.has(e)||perps[e].length||CR[e].type==="gentle"||CR[(e+1)%n].type==="gentle")continue;
const[lo,hi]=eBounds(e);if(hi-lo>=0.4)perps[e].push((lo+hi) / 2);
}
perps.forEach(p=>p.sort((a,b)=>a-b));
const keepGentle=j=>!sharp.some(k=>cdist(A0[j],A0[k])<CR[k].Z);
const RO=[],RI=[],RP=[],RE=[],ST=[],cap=new Set();
const put=(o,i,p,e,st,cp)=>{RO.push(o);RI.push(i);RP.push(p);RE.push(e);if(st){ST.push(RO.length-1);if(cp)cap.add(RO.length-1);}};
for(let j=0;j<n;j++){
const c=CR[j],pm=merged.get((j-1+n)%n),mg=merged.get(j),e0=(j-1+n)%n;
if(!pm&&!mg){
if(c.type==="cap"){for(let q=0;q<3;q++)put(c.o[q],c.i[q],V[j],q<1?e0:j,q===1,true);}
else put(c.o,c.i,V[j],j,c.type==="mitre"||keepGentle(j));
}
if(mg){const c2=CR[(j+1)%n],vm={x:V[j].x+D[j].x*D[j].l / 2,y:V[j].y+D[j].y*D[j].l / 2};
if(mg.o&&mg.i){put(mg.o,mg.i,V[j],j,false);put(mg.o,mg.i,vm,j,true);put(mg.o,mg.i,V[(j+1)%n],(j+1)%n,false);}
else{put(mg.o||c.o,mg.i||c.i,V[j],j,true);put(mg.o||c2.o,mg.i||c2.i,V[(j+1)%n],(j+1)%n,true);}
continue;}
for(const u of perps[j])put(rail(j,u,1),rail(j,u,-1),{x:V[j].x+D[j].x*u,y:V[j].y+D[j].y*u},j,true);
}
if(ST.length<2)return null;
const NP=RO.length,sub=(L,a,b)=>{const P=[L[a]];for(let q=a;q!==b;){q=(q+1)%NP;P.push(L[q]);}return P;};
const all=[];
for(let k=0;k<ST.length;k++){
const a=ST[k],b=ST[(k+1)%ST.length],Po=sub(RO,a,b),Pi=sub(RI,a,b),Pp=sub(RP,a,b);
const co=cumLen(Po),ci=cumLen(Pi),cp=cumLen(Pp),Lo=co[co.length-1],Li=ci[ci.length-1],Lp=cp[cp.length-1];
const m=Math.max(1,Math.ceil(Math.max(Lo,Li) / ss));
for(let q=0;q<m;q++){
const t=q / m,O=pointAt(Po,co,Lo*t),I=pointAt(Pi,ci,Li*t),p0=pointAt(Pp,cp,Lp*t);
let ei=a;{let acc=0;for(let r=0;r+1<Pp.length;r++){acc+=Math.hypot(Pp[r+1].x-Pp[r].x,Pp[r+1].y-Pp[r].y);if(acc>=Lp*t-1e-9){ei=(a+r)%NP;break;}}}
const e=RE[ei],d=D[e],ux0=O.x-I.x,uy0=O.y-I.y,ul=Math.hypot(ux0,uy0);if(ul<0.08)continue;
const ux=ux0 / ul,uy=uy0 / ul,cr=ux*d.y-uy*d.x,tI=Math.abs(cr)>0.3?((V[e].x-I.x)*d.y-(V[e].y-I.y)*d.x) / cr:(p0.x-I.x)*ux+(p0.y-I.y)*uy,tO=ul-tI;
const p={x:I.x+ux*tI,y:I.y+uy*tI};
let tOut=tO,tIn=tI,outStop=false,inStop=false,gp=false;
if(tO>0.05&&tI>0.05){
const rg=endOff[e][0].gp||endOff[e][1].gp,rc=rg?Infinity:reach(p,ux,uy,tOut+E+0.5,null,N[e]);
if(rc<tOut+E-0.05&&hit&&(!nearAt(p)||slitOf(hit,d))){
const q0=nearest(p),other=!!(q0&&q0.li!==hit.li);
if(other)tOut=Math.min(tOut,Math.max(0,rc-0.2));
else{
const eh=edgeOfPt(hit,N[e]),effRc=eh>=0&&endOff[eh][0].gp?Math.max(rc,2*rc-endOff[eh][0].out-0.12):rc;
if(effRc<tOut)tOut=Math.min(tOut,effRc);
}
outStop=tOut<tO-0.02;
}
if(!rg&&!outStop){const rx=reach(p,ux,uy,tO+hw,null,N[e]);if(inSmall(p)&&rx>tOut+0.05){tOut=rx;outStop=true;}}
const ri=reach(p,-ux,-uy,tIn+EIN+0.5,null,N[e]);
if(ri<tIn+EIN&&hit&&!nearAt(p)){tIn=Math.max(0,ri-EIN);inStop=true;}
}
const pn=Math.max(0.68,Math.abs(ux*N[e].x+uy*N[e].y)),corner=q===0;
if(gp||outStop||inStop){if(tOut+tIn<0.08)continue;all.push({x:p.x-ux*tIn,y:p.y-uy*tIn,ox:p.x+ux*tOut,oy:p.y+uy*tOut,outStop,inStop,gp,pn,corner});}
else{const eg=endOff[e][0].gp||endOff[e][1].gp;all.push({x:I.x,y:I.y,ox:O.x,oy:O.y,outStop:eg,inStop:false,gp:eg,pn,corner});}
}
}
if(all.length<4)return null;
let li=0;for(let i=1;i<n;i++)if(D[i].l>D[li].l)li=i;
const mid={x:V[li].x+D[li].x*D[li].l / 2,y:V[li].y+D[li].y*D[li].l / 2};
let s=0,bd=Infinity;all.forEach((f,i)=>{const e=Math.hypot(f.x-mid.x,f.y-mid.y);if(e<bd){bd=e;s=i;}});
const out=[];
for(const r of all.slice(s).concat(all.slice(0,s))){
const l=Math.hypot(r.ox-r.x,r.oy-r.y);
if(l>0.08)out.push({L:{x:r.ox,y:r.oy},R:{x:r.x,y:r.y},met:r.inStop,gp:r.gp,outMet:r.outStop,inMet:r.inStop,pn:r.pn,corner:r.corner});
}
if(out.length<4)return null;
out.push(out[0]);return out;
}
function appBlocks(loops,o){
const S3={place:[],tack:[],cover:[]},jumps={place:0,tack:0,cover:0};
const tie=(A,p,q,tag)=>{
const d=q?dist(p,q):0,ux=d?(q.x-p.x) / d:1,uy=d?(q.y-p.y) / d:0,L=Math.min(0.7,Math.max(0.3,d*0.6));
for(const f of[0,1,0.5,0])A.push({x:p.x+ux*L*f,y:p.y+uy*L*f,type:"stitch",...tag});
};
const sew=(ap,pts,pl)=>{
const A=S3[ap],tag={pk:o.pk,ap};
if(pts.length<3)return;
const l=A[A.length-1];
if(l&&dist(l,pts[0])>2.5)A.push({x:l.x,y:l.y,type:"trim",...tag,ln:1});
A.push({x:pts[0].x,y:pts[0].y,type:"jump",...tag,ln:1});jumps[ap]++;
tie(A,pts[0],pts[1],{...tag,ln:1});
for(let i=1;i<pts.length;i++){const q=pts[i],s={x:q.x,y:q.y,type:"stitch",...tag};if(pl!=null){s.pl=pl;if(q.pc)s.pc=1;}A.push(s);}
tie(A,pts[pts.length-1],pts[pts.length-2],tag);
};
const clampZig=(cr,pts,pad=0.3)=>{
if(!cr||cr.length<2)return pts.map(z=>z.q);
const Q=[];
for(let k=0;k+1<cr.length;k++){
const ins=r=>{
const dx=r.L.x-r.R.x,dy=r.L.y-r.R.y,l=Math.hypot(dx,dy);
if(l<=2*pad+0.05){const m={x:(r.L.x+r.R.x) / 2,y:(r.L.y+r.R.y) / 2};return[m,m];}
const ux=dx / l*pad,uy=dy / l*pad;
return[{x:r.L.x-ux,y:r.L.y-uy},{x:r.R.x+ux,y:r.R.y+uy}];
};
const[aL,aR]=ins(cr[k]),[bL,bR]=ins(cr[k+1]);
if(dist(aL,aR)<0.05&&dist(bL,bR)<0.05)continue;
Q.push({p:[aL,bL,bR,aR],x0:Math.min(aL.x,aR.x,bL.x,bR.x),x1:Math.max(aL.x,aR.x,bL.x,bR.x),y0:Math.min(aL.y,aR.y,bL.y,bR.y),y1:Math.max(aL.y,aR.y,bL.y,bR.y)});
}
const inQ=(q,P)=>{let pos=0,neg=0;for(let i=0;i<4;i++){const A=P[i],B=P[(i+1)&3],c=(B.x-A.x)*(q.y-A.y)-(B.y-A.y)*(q.x-A.x);if(c>1e-6)pos++;else if(c<-1e-6)neg++;if(pos&&neg)return false;}return true;};
const inside=q=>{for(let i=0;i<Q.length;i++){const g=Q[i];if(q.x>=g.x0&&q.x<=g.x1&&q.y>=g.y0&&q.y<=g.y1&&inQ(q,g.p))return true;}return false;};
return pts.map(z=>{
if(inside(z.q))return z.q;
const dx=z.q.x-z.p.x,dy=z.q.y-z.p.y;
for(let t=0.9;t>0;t-=0.1){const r={x:z.p.x+dx*t,y:z.p.y+dy*t};if(inside(r))return r;}
return z.p;
});
};
const half=Math.max(0,+o.pull||0) / 2,ss=Math.min(o.ss||0.4,APP.coverSS),W=o.W,HZ=(o.zigW!=null?o.zigW:Math.min(APP.zigW,0.5*W)) / 2;
const zigs=[];
loops.forEach((P,k)=>{
const n=P.length,N=loopNormals(P),C=loopCorners(P);
let s0=0;for(let i=0;i<n;i++)if(C[i]){s0=i;break;}
if(o.nCut==null||k<o.nCut)sew("place",loopRun(P,C,s0,APP.place),k);
const off=o.off||(q=>q),inner=(o.rails?loopMiterIn(P,-(o.tackIn||APP.tackIn)):loopOffset(P,N,-(o.tackIn||APP.tackIn))).map((q,i)=>off(q,N[i])),run=loopRun(inner,C,s0,APP.place);
const cr=!o.rails?coverRails(P,N,C,W,ss):null;
const hz=HZ,rawZig=hz?loopZig(P,C,s0,APP.zigStep,hz):[];
const zig=o.rails?rawZig.map(z=>(o.zin||(q=>q))(off(z.q,z.n),z.p)):clampZig(cr,rawZig.map(z=>({q:off(z.q,z.n),p:z.p})));
sew("tack",run);
if(o.rails)zigs.push(zig);else sew("cover",zig);
if(cr)cover(cr);
});
function cover(rails){
if(!rails)return;
const A=[],B=[],ua=[],ub=[];
for(const r of rails){
const ux=r.L.x-r.R.x,uy=r.L.y-r.R.y,l=Math.hypot(ux,uy)||1,nx=ux / l,ny=uy / l,ul=Math.min(APP.ul,l*0.35),ph=half / (r.pn||1),ha=r.outMet?0:ph,hb=(r.inMet!=null?r.inMet:r.met&&!r.outMet)?0:ph;
A.push({x:r.L.x+nx*ha,y:r.L.y+ny*ha});B.push({x:r.R.x-nx*hb,y:r.R.y-ny*hb});
if(l<1.2)continue;
ua.push({x:r.L.x-nx*ul,y:r.L.y-ny*ul});ub.push({x:r.R.x+nx*ul,y:r.R.y+ny*ul});
}
if(ua.length<3)return;
const resC=(P,step)=>{
const Q=[P[0]];for(let i=1;i<P.length;i++)if(dist(P[i],Q[Q.length-1])>0.05)Q.push(P[i]);
if(Q.length<3)return resample(P,step);
const out=[Q[0]];let seg=[Q[0]];
for(let i=1;i<Q.length;i++){
seg.push(Q[i]);
let cut=i===Q.length-1;
if(!cut){
const a=Q[i-1],b=Q[i],c=Q[i+1],l1=dist(a,b),l2=dist(b,c);
if(((b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)) / (l1*l2)<0.85)cut=true;
}
if(cut){const r=resample(seg,step);for(let t=1;t<r.length;t++)out.push(r[t]);seg=[Q[i]];}
}
return out;
};
const pts=o.rails?resC(ua,APP.ulLen).concat(resC(ub.slice().reverse(),APP.ulLen)):resample(ua,APP.ulLen).concat(resample(ub.slice().reverse(),APP.ulLen));
if(o.rails&&!HZ){
let acc=APP.zigUl,side=0;const zz=[];
for(let i=0;i<ua.length;i++){
if(i)acc+=dist({x:(ua[i].x+ub[i].x) / 2,y:(ua[i].y+ub[i].y) / 2},{x:(ua[i-1].x+ub[i-1].x) / 2,y:(ua[i-1].y+ub[i-1].y) / 2});
if(acc>=APP.zigUl){acc=0;zz.push(side?ua[i]:ub[i]);side^=1;}
}
if(zz.length>=3){zz.push(ub[0]);pts.push(...zz);}
}
let la=null,lb=null,sa=0,sb=0;const SH=0.6,SQ=0.75;
const shPt=(p,m,k)=>{const f=k===1?SH:0.78;return{x:m.x+(p.x-m.x)*f,y:m.y+(p.y-m.y)*f};};
rails.forEach((r,i)=>{
let a=A[i],b=B[i];const m={x:(r.L.x+r.R.x) / 2,y:(r.L.y+r.R.y) / 2},long=dist(r.L,r.R)>1.5;
const da=la?dist(a,la):99,db=lb?dist(b,lb):99;
if(long&&!r.corner&&da<ss*SQ&&(sa===0||(o.rails&&sa<3&&da<ss*0.35))){sa++;a=shPt(a,m,sa);}else{sa=0;la=a;}
if(long&&!r.corner&&db<ss*SQ&&(sb===0||(o.rails&&sb<3&&db<ss*0.35))){sb++;b=shPt(b,m,sb);}else{sb=0;lb=b;}
pts.push(b,a);
});
sew("cover",pts);
}
for(const z of zigs)sew("cover",z);
if(o.rails)for(const r of o.rails)cover(r);
return["place","tack","cover"].filter(ap=>S3[ap].length).map(ap=>{
const A=S3[ap],l=A[A.length-1];A.push({x:l.x,y:l.y,type:"trim",pk:o.pk,ap,ln:1});
return{color:o.color||[0,0,0],label:o.label,type:"satin",stitches:A,jumps:jumps[ap],travel:0,app:ap};
});
}
const appWidth=(minDim,thick)=>Math.max(APP.coverMin,Math.min(APP.cover,0.12*minDim,0.35*thick));
function appLoops(raw,smooth){
let L=raw.map(P=>{const Q=loopResample(P,0.25);return smooth==="light"?loopSmooth(Q,1,1):smooth?loopSmooth(Q,2,3):Q;}).filter(P=>Math.abs(loopArea(P))>=1.5);
if(!L.length)return L;
L.sort((a,b)=>Math.abs(loopArea(b))-Math.abs(loopArea(a)));
if(loopArea(L[0])<0)L=L.map(P=>P.slice().reverse());
return L;
}
const loopsBox=L=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const P of L)for(const p of P){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}return{x0,y0,x1,y1};};
function appAcross(c,w,pxmm){
const bw=c.x1-c.x0+3,bh=c.y1-c.y0+3,one=new Uint8Array(bw*bh);
for(const i of c.idx)one[(((i / w)|0)-c.y0+1)*bw+(i%w)-c.x0+1]=1;
const D=distanceMap(one,bw,bh);let dm=0;for(let i=0;i<D.length;i++)if(D[i]>dm)dm=D[i];
return 2*dm*pxmm;
}
const APP_BIG={across:12,wide:3*3.5},APP_MIN=12;
function appBig(s,w,pxmm){
const c=s.comp;if(Math.min(c.x1-c.x0+1,c.y1-c.y0+1)*pxmm<APP_BIG.across)return false;
return appAcross(c,w,pxmm)>=APP_BIG.wide;
}
function appFabric(idx,w,h,pxmm,sewn){
let x0=w,y0=h,x1=0,y1=0;for(const i of idx){const x=i%w,y=(i / w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
const bw=x1-x0+3,bh=y1-y0+3,B=new Uint8Array(bw*bh),toB=i=>(((i / w)|0)-y0+1)*bw+(i%w)-x0+1;
for(const i of idx)B[toB(i)]=1;
const seen=new Uint8Array(bw*bh),st=[0];seen[0]=1;
while(st.length){const i=st.pop(),x=i%bw;for(const j of[x>0?i-1:-1,x<bw-1?i+1:-1,i-bw,i+bw])if(j>=0&&j<B.length&&!B[j]&&!seen[j]){seen[j]=1;st.push(j);}}
const hole=new Uint8Array(bw*bh);let any=false;for(let i=0;i<hole.length;i++)if(!B[i]&&!seen[i]){hole[i]=1;any=true;}
if(!any)return idx;
const out=idx.slice(),toP=j=>((j / bw|0)+y0-1)*w+(j%bw)+x0-1;
for(const c of components(hole,bw,bh)){
let n=0;for(const j of c.idx)if(sewn[toP(j)])n++;
if(n>=0.85*c.idx.length||c.idx.length*pxmm*pxmm<2)for(const j of c.idx)out.push(toP(j));
}
return out;
}
function appStages(ps){
const left=P=>{let m=Infinity;for(const b of P)for(const q of b.stitches)if(q.type==="stitch"&&q.x<m)m=q.x;return m;};
ps=ps.filter(P=>P.length).sort((a,b)=>left(a)-left(b));
return["place","tack","cover"].map(ap=>{const B=ps.map(P=>P.find(b=>b.app===ap)).filter(Boolean);return B.length?{...B[0],stitches:B.flatMap(b=>b.stitches),jumps:B.reduce((s,b)=>s+(b.jumps||0),0)}:null;}).filter(Boolean);
}
function loopCleanSimplify(P,tol,pxmm){
const R=[];
for(let i=0;i<P.length;i++){
const a=P[i],b=P[(i+1)%P.length];
const dx=Math.round((b.x-a.x) / pxmm),dy=Math.round((b.y-a.y) / pxmm),len=Math.abs(dx)+Math.abs(dy);
if(!len)continue;
const ux=dx / len,uy=dy / len;
if(R.length&&R[R.length-1].ux===ux&&R[R.length-1].uy===uy)R[R.length-1].len+=len;
else R.push({x:Math.round(a.x / pxmm),y:Math.round(a.y / pxmm),ux,uy,len});
}
if(R.length>1&&R[0].ux===R[R.length-1].ux&&R[0].uy===R[R.length-1].uy){
R[0].x=R[R.length-1].x;R[0].y=R[R.length-1].y;R[0].len+=R[R.length-1].len;R.pop();
}
if(R.length<4)return P;
const isStair=k=>{
const m=R.length,g=j=>R[(j%m+m)%m],r=g(k),pm1=g(k-1),pm2=g(k-2),pp1=g(k+1),pp2=g(k+2);
if(pm1.len===1&&pm2.ux===r.ux&&pm2.uy===r.uy&&(pm2.len>=2||r.len<=2))return true;
if(pp1.len===1&&pp2.ux===r.ux&&pp2.uy===r.uy&&(pp2.len>=2||r.len<=2))return true;
return false;
};
for(let pass=0,changed=true;pass<3&&changed;pass++){
changed=false;
for(let i=0;i<R.length&&R.length>=6;i++){
const m=R.length,g=k=>R[(k%m+m)%m];
const r0=g(i-1),r1=g(i),r2=g(i+1),r3=g(i+2);
if(r1.len!==1||r2.len!==1||r0.len<4||r3.len<4)continue;
if(r2.ux!==r0.ux||r2.uy!==r0.uy||r1.ux!==r3.ux||r1.uy!==r3.uy)continue;
const rm2=g(i-2),rm3=g(i-3),rp3=g(i+3),rp4=g(i+4);
if(rm2.len===1&&rm2.ux===r1.ux&&rm2.uy===r1.uy&&rm3.ux===r0.ux&&rm3.uy===r0.uy)continue;
if(rp3.len===1&&rp3.ux===r2.ux&&rp3.uy===r2.uy&&rp4.ux===r3.ux&&rp4.uy===r3.uy)continue;
r0.len+=r2.len;r3.x-=r1.ux*r1.len;r3.y-=r1.uy*r1.len;r3.len+=r1.len;
const idx1=i,idx2=(i+1)%m;
if(idx2>idx1){R.splice(idx2,1);R.splice(idx1,1);}else{R.splice(idx1,1);R.splice(idx2,1);}
changed=true;i=Math.max(-1,i-2);
}
}
const Q=R.map(r=>({x:r.x*pxmm,y:r.y*pxmm})),n=Q.length;if(n<4)return Q;
const pin=new Uint8Array(n);let pinCnt=0;
for(let i=0;i<n;i++)if(R[i].len>=4&&!isStair(i)){pin[i]=1;pin[(i+1)%n]=1;pinCnt++;}
if(!pinCnt)return loopSimplify(Q,tol);
const keep=pin.slice(),pinnedIdx=[];for(let i=0;i<n;i++)if(pin[i])pinnedIdx.push(i);
const run=(a,b)=>{
const st=[[a,b]];
while(st.length){
const[i,j]=st.pop(),A=Q[i%n],B=Q[j%n],dx=B.x-A.x,dy=B.y-A.y,l=Math.hypot(dx,dy)||1;
let bi=-1,bd=tol;
for(let k=i+1;k<j;k++){const q=Q[k%n],d=Math.abs((q.x-A.x)*dy-(q.y-A.y)*dx) / l;if(d>bd){bd=d;bi=k;}}
if(bi>=0){keep[bi%n]=1;st.push([i,bi],[bi,j]);}
}
};
for(let k=0;k<pinnedIdx.length;k++){
const a=pinnedIdx[k],b=k+1<pinnedIdx.length?pinnedIdx[k+1]:pinnedIdx[0]+n;
if(b-a>1)run(a,b);
}
return Q.filter((_,i)=>keep[i]);
}
function loopSimplify(P,tol){
const n=P.length;if(n<4)return P;
let far=0,fd=-1;for(let i=1;i<n;i++){const d=dist(P[0],P[i]);if(d>fd){fd=d;far=i;}}
const keep=new Uint8Array(n);keep[0]=keep[far]=1;
const run=(a,b)=>{
const st=[[a,b]];
while(st.length){
const[i,j]=st.pop(),A=P[i%n],B=P[j%n],dx=B.x-A.x,dy=B.y-A.y,l=Math.hypot(dx,dy)||1;
let bi=-1,bd=tol;
for(let k=i+1;k<j;k++){const q=P[k%n],d=Math.abs((q.x-A.x)*dy-(q.y-A.y)*dx) / l;if(d>bd){bd=d;bi=k;}}
if(bi>=0){keep[bi%n]=1;st.push([i,bi],[bi,j]);}
}
};
run(0,far);run(far,n);
return P.filter((_,i)=>keep[i]);
}
function loopSharpen(P,short=0.8,long=1.5){
let V=P.slice();
for(let pass=0;pass<3;pass++){
const n=V.length;if(n<5)break;let done=false;const out=[];
const len=i=>Math.hypot(V[(i+1)%n].x-V[i%n].x,V[(i+1)%n].y-V[i%n].y);
const skip=new Uint8Array(n),rep=new Map();
for(let i=0;i<n;i++){
const a=V[(i-1+n)%n],b=V[i],c=V[(i+1)%n],d=V[(i+2)%n];
if(skip[i]||skip[(i+1)%n]||len(i)>=short||len((i-1+n)%n)<long||len((i+1)%n)<long)continue;
const ux=b.x-a.x,uy=b.y-a.y,vx=d.x-c.x,vy=d.y-c.y,cr=ux*vy-uy*vx;
const c1=ux*(c.y-b.y)-uy*(c.x-b.x),c2=(c.x-b.x)*vy-(c.y-b.y)*vx;
if(Math.abs(cr)<1e-9||c1*c2<=0||c1*cr<=0)continue;
const t=((c.x-a.x)*vy-(c.y-a.y)*vx) / cr,X={x:a.x+ux*t,y:a.y+uy*t};
if(Math.hypot(X.x-b.x,X.y-b.y)>1.2||Math.hypot(X.x-c.x,X.y-c.y)>1.2)continue;
rep.set(i,X);skip[i]=skip[(i+1)%n]=1;done=true;
}
for(let i=0;i<n;i++){if(rep.has(i))out.push(rep.get(i));else if(!skip[i])out.push(V[i]);}
V=out;if(!done)break;
}
return loopCornerUp(V);
}
function loopCornerUp(V,run=2.2,minLong=1.6){
const n=V.length;if(n<5)return V;
const L=i=>Math.hypot(V[(i+1)%n].x-V[i%n].x,V[(i+1)%n].y-V[i%n].y),longE=[];for(let i=0;i<n;i++)if(L(i)>=minLong)longE.push(i);
if(longE.length<2)return V;
const drop=new Uint8Array(n),put=new Map();
for(let k=0;k<longE.length;k++){
const e1=longE[k],e2=longE[(k+1)%longE.length],gap=(e2-e1-1+n)%n;
if(gap<1||gap>6)continue;
let tot=0;for(let j=1;j<=gap;j++)tot+=L(e1+j);if(tot>run)continue;
const a=V[e1],b=V[(e1+1)%n],c=V[e2],d=V[(e2+1)%n],ux=b.x-a.x,uy=b.y-a.y,vx=d.x-c.x,vy=d.y-c.y,cr=ux*vy-uy*vx;
const turn=Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy) / (Math.hypot(ux,uy)*Math.hypot(vx,vy)))));
if(turn<0.6||Math.abs(cr)<1e-9)continue;
let same=true;for(let j=0;j<=gap;j++){const p0=V[(e1+j)%n],p1=V[(e1+j+1)%n],p2=V[(e1+j+2)%n],t=(p1.x-p0.x)*(p2.y-p1.y)-(p1.y-p0.y)*(p2.x-p1.x);if(t*cr<-1e-6)same=false;}
if(!same)continue;
const t=((c.x-a.x)*vy-(c.y-a.y)*vx) / cr,X={x:a.x+ux*t,y:a.y+uy*t};
if(Math.hypot(X.x-b.x,X.y-b.y)>run||Math.hypot(X.x-c.x,X.y-c.y)>run)continue;
for(let j=1;j<=gap;j++)drop[(e1+j)%n]=1;put.set((e1+1)%n,X);
}
const out=[];for(let i=0;i<n;i++){if(put.has(i))out.push(put.get(i));else if(!drop[i])out.push(V[i]);}
return out.length>=3?out:V;
}
function loopMiter(P,d,lim){
const n=P.length,nrm=(a,b)=>{const x=b.x-a.x,y=b.y-a.y,l=Math.hypot(x,y)||1;return{x:y / l,y:-x / l};};
return P.map((p,i)=>{
const n1=nrm(P[(i-1+n)%n],p),n2=nrm(p,P[(i+1)%n]);let bx=n1.x+n2.x,by=n1.y+n2.y;const bl=Math.hypot(bx,by);
if(bl<1e-6)return{x:p.x+n1.x*d,y:p.y+n1.y*d};
bx /=bl;by /=bl;const c=bx*n1.x+by*n1.y,len=Math.min(lim*d,d / Math.max(c,1e-3));
return{x:p.x+bx*len,y:p.y+by*len};
});
}
function letterRedraw(m,w,h,pxmm,W){
const T=W+2*0.2+APP.gap,out=m.slice(),comps=components(m,w,h),tol=Math.max(0.06,1.6*pxmm),sp=0.15;
const inM=(x,y)=>{const i=Math.floor(x / pxmm),j=Math.floor(y / pxmm);return i>=0&&j>=0&&i<w&&j<h&&m[j*w+i]===1;};
let changed=0;
for(const c of comps){
const loops=maskLoops(c.idx,w,h,pxmm).map(P=>loopSharpen(loopCleanSimplify(P,tol,pxmm))).filter(P=>P.length>=3&&Math.abs(loopArea(P))>=0.3);
const S=[];
for(const P of loops){
const n=P.length,Q=[];
for(let e=0;e<n;e++){
const a=P[e],b=P[(e+1)%n],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);if(l<1e-6)continue;
const k=Math.max(1,Math.round(l / sp));for(let t=0;t<k;t++)Q.push({x:a.x+dx*(t+0.5) / k,y:a.y+dy*(t+0.5) / k,nx:dy / l,ny:-dx / l,tx:dx / l,ty:dy / l,sl:l / k});
}
let ins=0;for(const q of Q)if(inM(q.x+q.nx*0.6*pxmm+q.nx*0.05,q.y+q.ny*0.6*pxmm+q.ny*0.05))ins++;
if(ins*2>Q.length)for(const q of Q){q.nx=-q.nx;q.ny=-q.ny;}
const cv=loopTurning(Q);Q.forEach((q,i)=>{q.Q=Q;q.i=i;q.cv=cv;});S.push(...Q);
}
const cell=2,grid=new Map(),key=(x,y)=>x+","+y;
for(const q of S){const k=key(Math.floor(q.x / cell),Math.floor(q.y / cell));let g=grid.get(k);if(!g)grid.set(k,g=[]);g.push(q);}
const ray=(q,dir,lim)=>{
let best=lim,hit=null;const ex=q.x+q.nx*dir*lim,ey=q.y+q.ny*dir*lim;
const gx0=Math.floor((Math.min(q.x,ex)-0.3) / cell),gx1=Math.floor((Math.max(q.x,ex)+0.3) / cell),gy0=Math.floor((Math.min(q.y,ey)-0.3) / cell),gy1=Math.floor((Math.max(q.y,ey)+0.3) / cell);
for(let gx=gx0;gx<=gx1;gx++)for(let gy=gy0;gy<=gy1;gy++){const g=grid.get(key(gx,gy));if(g)for(const o of g){
if(o.nx*q.nx+o.ny*q.ny>-0.7)continue;const vx=o.x-q.x,vy=o.y-q.y,t=(vx*q.nx+vy*q.ny)*dir;
if(t<0.1||t>=best||Math.abs(vx*q.ny-vy*q.nx)>0.2)continue;best=t;hit=o;}}
ray.hit=hit;return best;
};
for(const q of S){q.L=ray(q,1,T);const o=ray.hit;if(o&&!(o.Q===q.Q&&turnsOut(q.cv,q.i,o.i,q.Q.length)))q.L=T;}
const K=Math.round(1 / sp),steady=q=>{const a=q.Q[(q.i-K+q.Q.length)%q.Q.length].L,b=q.Q[(q.i+K)%q.Q.length].L;return Math.abs(a-b)<0.5&&Math.abs(a-q.L)<0.4&&Math.abs(b-q.L)<0.4||(a>=T)!==(b>=T);};
for(const q of S){
const L=q.L;if(L>=T||L<0.5*W||!steady(q))continue;
const th=ray(q,-1,40);let s=Math.min((T-L) / 2,APP.thinMax*th);if(s<pxmm*0.5)continue;
const hw=q.sl / 2+0.6*pxmm;
for(let d=-0.5*pxmm;d<=s;d+=0.4*pxmm)for(let u=-hw;u<=hw;u+=0.4*pxmm){
const x=q.x-q.nx*d+q.tx*u,y=q.y-q.ny*d+q.ty*u,i=Math.floor(x / pxmm),j=Math.floor(y / pxmm);
if(i>=0&&j>=0&&i<w&&j<h&&out[j*w+i]){out[j*w+i]=0;changed++;}
}
}
}
return changed?out:m;
}
function letterFabric(m,w,h,pxmm,customW){
let comps=components(m,w,h);if(!comps.length)return{G:m,W:customW||APP.coverMin,m};
let W=customW>0?Math.max(1.5,Math.min(7,+customW)):0;
if(!W){
const D=distanceMap(m,w,h),Ws=comps.map(c=>{
let x0=w,x1=0,y0=h,y1=0,dm=0;
for(const i of c.idx){const x=i%w,y=(i / w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(D[i]>dm)dm=D[i];}
const ht=(y1-y0+1)*pxmm,md=Math.min(x1-x0+1,y1-y0+1)*pxmm,th=2*dm*pxmm;
return{W:Math.max(APP.coverMin,Math.min(APP.coverMax,APP.coverH*ht,0.25*md,0.5*th)),n:c.idx.length};
}).sort((a,b)=>a.W-b.W);
const tot=Ws.reduce((s,c)=>s+c.n,0);let acc=0;W=Ws[Ws.length-1].W;for(const c of Ws){acc+=c.n;if(acc>=tot / 2){W=c.W;break;}}
}
m=letterRedraw(m,w,h,pxmm,W);comps=components(m,w,h);
return{G:m,W,m};
}
function fabricGrow(m,w,h,pxmm,g,comps=components(m,w,h),minHole=0,letters=false){
const chamfer=set=>{
const d=new Float32Array(w*h),INF=1e9;for(let i=0;i<d.length;i++)d[i]=set[i]?0:INF;
const at=(x,y)=>(x<0||y<0||x>=w||y>=h)?INF:d[y*w+x];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(d[i])d[i]=Math.min(d[i],at(x-1,y)+1,at(x,y-1)+1,at(x-1,y-1)+1.414,at(x+1,y-1)+1.414);}
for(let y=h-1;y>=0;y--)for(let x=w-1;x>=0;x--){const i=y*w+x;if(d[i])d[i]=Math.min(d[i],at(x+1,y)+1,at(x,y+1)+1,at(x+1,y+1)+1.414,at(x-1,y+1)+1.414);}
return d;
};
const far=chamfer(m),bg=new Uint8Array(w*h);for(let i=0;i<bg.length;i++)bg[i]=m[i]?0:1;
const G=m.slice();
const fillNZ=P=>{
const xs=P.map(p=>p.x / pxmm),ys=P.map(p=>p.y / pxmm),n=P.length;
const y0=Math.max(0,Math.floor(Math.min(...ys))),y1=Math.min(h-1,Math.ceil(Math.max(...ys)));
for(let y=y0;y<=y1;y++){
const yc=y+0.5,X=[];
for(let i=0,j=n-1;i<n;j=i++)if((ys[i]>yc)!==(ys[j]>yc))X.push([xs[j]+(yc-ys[j])*(xs[i]-xs[j]) / (ys[i]-ys[j]),ys[i]>ys[j]?1:-1]);
X.sort((a,b)=>a[0]-b[0]);let wind=0;
for(let k=0;k+1<X.length;k++){wind+=X[k][1];if(!wind)continue;const a=Math.max(0,Math.ceil(X[k][0]-0.5)),b=Math.min(w-1,Math.floor(X[k+1][0]-0.5));for(let x=a;x<=b;x++)G[y*w+x]=1;}
}
};
if(g>0)for(const c of comps){
const L=maskLoops(c.idx,w,h,pxmm);if(!L.length)continue;
let P=L.reduce((a,b)=>Math.abs(loopArea(b))>Math.abs(loopArea(a))?b:a);if(loopArea(P)<0)P=P.slice().reverse();
P=loopSimplify(P,Math.max(0.06,1.4*pxmm));if(P.length>=3)fillNZ(loopMiter(P,g,3));
}
const hole=letters?new Uint8Array(w*h):null;
for(const c of components(bg,w,h)){
let edge=false,r=0;
for(const i of c.idx){const x=i%w,y=(i / w)|0;if(x===0||y===0||x===w-1||y===h-1)edge=true;if(far[i]>r)r=far[i];}
const gc=edge||letters?g:Math.max(0,Math.min(g,r*pxmm-1));
if(!edge&&hole)for(const i of c.idx)hole[i]=1;
if(!edge&&r*pxmm-gc<(letters?0.5:minHole)){for(const i of c.idx)G[i]=1;continue;}
for(const i of c.idx)G[i]=!edge&&(far[i]-0.5)*pxmm>gc?0:G[i]||((far[i]-0.5)*pxmm<=gc?1:0);
}
if(g>0){
const c0=(APP.out+0.3) / pxmm,gp=g / pxmm,K=6,keep=new Uint8Array(w*h);
for(let k=0;k<=K;k++){
const r=c0+gp*k / K,core=new Uint8Array(w*h);
for(let i=0;i<core.length;i++)core[i]=bg[i]&&far[i]>r?1:0;
const dc=chamfer(core);
for(let i=0;i<keep.length;i++)if(bg[i]&&G[i]&&!keep[i]&&Math.min(K,Math.ceil(far[i] / gp*K-1e-6))<=k&&dc[i]<=r)keep[i]=1;
}
for(let i=0;i<G.length;i++)if(bg[i]&&G[i]&&!keep[i]&&!(hole&&hole[i]))G[i]=0;
}
if(letters&&g>0){
const r=(g+APP.letOut-0.3) / pxmm,R=Math.ceil(r)+2;
for(const c of comps){
let x0=w,y0=h,x1=0,y1=0;for(const i of c.idx){const x=i%w,y=(i / w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
x0=Math.max(0,x0-R);y0=Math.max(0,y0-R);x1=Math.min(w-1,x1+R);y1=Math.min(h-1,y1+R);
const bw=x1-x0+1,bh=y1-y0+1,M=new Uint8Array(bw*bh);for(const i of c.idx)M[(((i / w)|0)-y0)*bw+(i%w)-x0]=1;
const dOwn=distanceMap(M.map(v=>1-v),bw,bh),grown=dOwn.map(d=>d<=r?1:0),dIn=distanceMap(grown,bw,bh);
for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const j=y*bw+x,i=(y+y0)*w+x+x0;if(M[j]||dIn[j]<=r||!bg[i]||far[i]<dOwn[j]-1.5)continue;G[i]=1;}
}
}
return G;
}
function polyFill(M,P,w,h){
const n=P.length,y0=Math.max(0,Math.floor(Math.min(...P.map(p=>p.y)))),y1=Math.min(h-1,Math.ceil(Math.max(...P.map(p=>p.y))));
for(let y=y0;y<=y1;y++){
const yc=y+0.5,X=[];
for(let i=0,j=n-1;i<n;j=i++)if((P[i].y>yc)!==(P[j].y>yc))X.push(P[j].x+(yc-P[j].y)*(P[i].x-P[j].x) / (P[i].y-P[j].y));
X.sort((a,b)=>a-b);
for(let k=0;k+1<X.length;k+=2){const a=Math.max(0,Math.round(X[k]-0.5)),b=Math.min(w-1,Math.round(X[k+1]-0.5));for(let x=a;x<=b;x++)M[y*w+x]=1;}
}
}
const letterObsCache=new WeakMap();
function appliquePart(idx,w,h,pxmm,cx,cy,o){
if(!idx||idx.length*pxmm*pxmm<4)return[];
if(o.sewn)idx=appFabric(idx,w,h,pxmm,o.sewn);
const L=appLoops(o.sharp?maskLoops(idx,w,h,pxmm).map(P=>loopSimplify(P,Math.max(0.06,1.4*pxmm))):maskLoops(idx,w,h,pxmm),!o.sharp).map(P=>P.map(p=>({x:p.x-cx,y:p.y-cy})));
if(!L.length)return[];
const one=new Uint8Array(w*h);for(const i of idx)one[i]=1;
const D=distanceMap(one,w,h);let dmax=0;for(const i of idx)if(D[i]>dmax)dmax=D[i];
const B=loopsBox([L[0]]),W=o.W||appWidth(Math.min(B.x1-B.x0,B.y1-B.y0),2*dmax*pxmm);
if(o.letter){
const tol=Math.max(0.06,1.6*pxmm);
let ob=letterObsCache.get(o.letter);if(!ob||ob.cx!==cx||ob.cy!==cy){
const all=[];for(let i=0;i<o.letter.length;i++)if(o.letter[i])all.push(i);
let AL=maskLoops(all,w,h,pxmm).map(P=>loopSharpen(loopCleanSimplify(P,tol,pxmm))).filter(P=>P.length>=3&&Math.abs(loopArea(P))>=0.5);
if(AL.length){const big=AL.reduce((a,b)=>Math.abs(loopArea(b))>Math.abs(loopArea(a))?b:a);if(loopArea(big)<0)AL=AL.map(P=>P.slice().reverse());}
const bgm=new Uint8Array(o.letter.length);for(let i=0;i<bgm.length;i++)bgm[i]=o.letter[i]?0:1;
letterObsCache.set(o.letter,ob={AL,...letterObs(AL.map(P=>P.map(p=>({x:p.x-cx,y:p.y-cy})))),cx,cy,far:distanceMap(bgm,w,h)});
}
const here=new Uint8Array(w*h);for(const i of idx)here[i]=1;
const LL=ob.AL.filter(P=>{
let yes=0,all=0;const n=P.length,k=Math.max(1,Math.floor(n / 9));
for(let e=0;e<n;e+=k){const a=P[e],b=P[(e+1)%n],l=Math.hypot(b.x-a.x,b.y-a.y);if(l<3*pxmm)continue;const x=Math.floor(((a.x+b.x) / 2-(b.y-a.y) / l*1.5*pxmm) / pxmm),y=Math.floor(((a.y+b.y) / 2+(b.x-a.x) / l*1.5*pxmm) / pxmm);if(x<0||y<0||x>=w||y>=h||!o.letter[y*w+x])continue;all++;if(here[y*w+x])yes++;}
return all&&yes*2>all;})
.map(P=>P.map(p=>({x:p.x-cx,y:p.y-cy})));
if(!LL.length)return[];
const ss=Math.min(o.ss||0.4,APP.coverSS);
const rails=LL.map(P=>letterRails(P,W,ss,ob)).filter(Boolean);
const ok=new Uint8Array(w*h),px=q=>({x:(q.x+cx) / pxmm,y:(q.y+cy) / pxmm}),closed=new Uint8Array(w*h);let nClosed=0;
for(const i of idx)if(o.letter[i])ok[i]=1;
const idx0=[];for(let i=0;i<ok.length;i++)if(ok[i])idx0.push(i);
{
const seen=new Uint8Array(w*h),st=[],sat=new Uint8Array(w*h),Lp=r=>px(r.L);
for(const rr of rails)for(let k=0;k+1<rr.length;k++)polyFill(sat,[px(rr[k].R),px(rr[k+1].R),Lp(rr[k+1]),Lp(rr[k])],w,h);
for(let i0=0;i0<ok.length;i0++){
if(ok[i0]||seen[i0])continue;
const comp=[];let open=false;seen[i0]=1;st.push(i0);
while(st.length){const i=st.pop(),x=i%w,y=(i-x) / w;comp.push(i);if(x===0||y===0||x===w-1||y===h-1)open=true;
for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,y>0?i-w:-1,y<h-1?i+w:-1])if(j>=0&&!ok[j]&&!seen[j]){seen[j]=1;st.push(j);}}
if(!open&&(comp.length*pxmm*pxmm<4||(comp.length-comp.filter(i=>sat[i]).length)*pxmm*pxmm<1))for(const i of comp){ok[i]=1;closed[i]=1;nClosed++;}
}
}
const idx2=[];for(let i=0;i<ok.length;i++)if(ok[i])idx2.push(i);
const L2=appLoops(maskLoops(idx2,w,h,pxmm).map(P=>loopSharpen(loopCleanSimplify(P,tol,pxmm))),false).map(P=>P.map(p=>({x:p.x-cx,y:p.y-cy})));
if(!L2.length)return[];
const nCut=L2.length;
if(nClosed){
const near=q=>{const x=Math.floor((q.x+cx) / pxmm),y=Math.floor((q.y+cy) / pxmm);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&closed[Y*w+X])return true;}return false;};
const L0=appLoops(maskLoops(idx0,w,h,pxmm).map(P=>loopSharpen(loopCleanSimplify(P,tol,pxmm))),false).map(P=>P.map(p=>({x:p.x-cx,y:p.y-cy})));
for(const P of L0.slice(1)){let n=0;for(const q of P)if(near(q))n++;if(n*2>P.length)L2.push(P);}
}
const cov=new Uint8Array(w*h);for(const rr of rails)for(let k=0;k+1<rr.length;k++)polyFill(cov,[px(rr[k].R),px(rr[k+1].R),px(rr[k+1].L),px(rr[k].L)],w,h);
const inCov=q=>{const x=Math.floor((q.x+cx) / pxmm),y=Math.floor((q.y+cy) / pxmm);return x>=0&&y>=0&&x<w&&y<h&&cov[y*w+x]===1;};
const zin=(q,b)=>{const dx=q.x-b.x,dy=q.y-b.y,l=Math.hypot(dx,dy);if(l<1e-6)return q;
for(let t=1;t>0;t-=0.1){const r={x:b.x+dx*t,y:b.y+dy*t};if(inCov(r)&&inCov({x:r.x+dx / l*0.3,y:r.y+dy / l*0.3}))return r;}return b;};
return appBlocks(L2,{...o,W,zigW:0.5*W,tackIn:0.35,rails,zin,nCut});
}
return appBlocks(L,{...o,W});
}
function appliqueShape(sh,st,color){
if(sh.cut||shapeHoles(sh).length)return null;
const kind=SHAPES.includes(sh.kind)?sh.kind:"circle",mm=Math.max(2,Math.min(400,+sh.mm||20)),O=shapeOutline(kind,sh,mm);
if(!O)return null;
const P=splitRun(O.map(p=>({x:p.x*mm,y:p.y*mm})).concat([{x:O[0].x*mm,y:O[0].y*mm}]),0.25);P.pop();
const L=appLoops([P],false);if(!L.length)return null;
const M=shapeMask(kind,Math.min(mm,120),sh),one=new Uint8Array(M.w*M.h);for(let i=0;i<one.length;i++)if(M.labels[i]===1)one[i]=1;
const D=distanceMap(one,M.w,M.h);let dmax=0;for(let i=0;i<one.length;i++)if(one[i]&&D[i]>dmax)dmax=D[i];
const thick=2*dmax*M.pxmm*(mm / Math.min(mm,120)),B=loopsBox(L);
const W=sh.aw>0?Math.max(1.5,Math.min(7,+sh.aw)):appWidth(Math.min(B.x1-B.x0,B.y1-B.y0),thick);
return appBlocks(L,{pull:st.pullComp??0.2,ss:st.satinSpacing||0.4,color,label:0,W});
}
const stageOf=b=>{for(const q of b.stitches)if(q.type==="stitch"&&!q.ln)return q.ap||null;return null;};
function appJoin(blocks){
if(!blocks||!blocks.some(b=>b.app||b.stitches.some(q=>q.ap)))return blocks;
const out=[];
for(const b of blocks){
const p=out[out.length-1],sp=p&&stageOf(p),sb=stageOf(b);
if(p&&p.label===b.label&&String(p.color)===String(b.color)&&sp!=="place"&&sp!=="tack"&&sb!=="tack"&&sb!=="cover"&&!b.trimFirst&&(p.stitches.some(q=>q.ap)||b.stitches.some(q=>q.ap))){
const l=p.stitches[p.stitches.length-1];
out[out.length-1]={...p,stitches:p.stitches.concat(l&&l.type!=="trim"?[{x:l.x,y:l.y,type:"trim"}]:[],b.stitches),jumps:(p.jumps||0)+(b.jumps||0)+1,travel:(p.travel||0)+(b.travel||0)};
continue;
}
out.push(b);
}
for(const b of out){const a=stageOf(b);if(a)b.app=a;else delete b.app;}
for(const k of Object.keys(blocks))if(!/^\d+$/.test(k))out[k]=blocks[k];
return out;
}
function appliqueSVG(blocks,o={}){
const loops=new Map();
for(const b of blocks||[])for(const q of b.stitches)if(q.pl!=null&&q.type==="stitch"&&!q.ln){const k=q.pk+"|"+q.pl;let L=loops.get(k);if(!L)loops.set(k,L=[]);const l=L[L.length-1];if(!l||Math.hypot(l.x-q.x,l.y-q.y)>0.01)L.push(q);}
const byPk=new Map();
for(const[k,L]of loops){if(L.length>2&&Math.hypot(L[0].x-L[L.length-1].x,L[0].y-L[L.length-1].y)<0.05)L.pop();if(L.length<3)continue;const pk=k.slice(0,k.lastIndexOf("|"));if(!byPk.has(pk))byPk.set(pk,[]);byPk.get(pk).push(L);}
if(!byPk.size)return null;
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const LL of byPk.values())for(const L of LL)for(const p of L){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
const m=o.margin??2,f=v=>(Math.round(v*1000) / 1000).toString();
x0-=m;y0-=m;x1+=m;y1+=m;
const path=L=>{
const n=L.length,P=i=>L[(i+n)%n];
let d="M"+f(L[0].x)+" "+f(L[0].y);
for(let i=0;i<n;i++){
const a=P(i),b=P(i+1),c1=a.pc?a:{x:a.x+(b.x-P(i-1).x) / 6,y:a.y+(b.y-P(i-1).y) / 6},c2=b.pc?b:{x:b.x-(P(i+2).x-a.x) / 6,y:b.y-(P(i+2).y-a.y) / 6};
d+="C"+[c1.x,c1.y,c2.x,c2.y,b.x,b.y].map(f).join(" ");
}
return d+"Z";
};
const W=x1-x0,H=y1-y0,body=[...byPk.values()].map(LL=>`<path d="${LL.map(path).join("")}" fill="none" fill-rule="evenodd" stroke="#000" stroke-width="0.25"/>`).join("\n");
return`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}mm" height="${f(H)}mm" viewBox="${f(x0)} ${f(y0)} ${f(W)} ${f(H)}">\n${body}\n</svg>\n`;
}
function shapesOf(input){
const{w,h,pxmm}=input,st=input.settings||{};
const inp={...input,settings:st};
const{active,masks}=layerMasks(inp);
const orig=masks.map(m=>m.slice());
const sh=shapeOverrides(inp,active,masks,!!st.cap);
const rows=[],id=new Int32Array(w*h).fill(-1);
active.forEach((L,li)=>{
if(L.vector||L.isText)return;
const parts=splitPieces(masks[li],w,h,pxmm,{...shapeOpts(L,!!st.cap),base:shapeBase(L),force:sh.force[li]});
for(const s of parts.shapes){const k=rows.length;rows.push(shapeRows([s],L.label,w,h,pxmm)[0]);for(const i of s.comp.idx)id[i]=k;}
});
sh.skipped.forEach((r,j)=>{const k=rows.length;rows.push(r);for(const i of sh.skippedIdx[j])id[i]=k;});
return{shapes:rows,id};
}
function importPieces(blocks,o={}){
const far=o.jump??3;let n=-1;
const out=(blocks||[]).map(b=>{
const st=[],src=b.stitches||[];let cur=null,cut=true,hop=0,from=null,pend=[];
for(const q of src){
if(q.type==="trim"){cut=true;pend.push(q);continue;}
if(q.type==="jump"){if(!from)from=st.length?st[st.length-1]:q;hop=Math.max(hop,Math.hypot(q.x-from.x,q.y-from.y));pend.push(q);continue;}
if(q.type!=="stitch")continue;
if(cur==null||cut||hop>far)cur="i"+ ++n;
for(const p of pend)st.push({x:p.x,y:p.y,type:p.type,pk:cur,ln:1});
st.push({x:q.x,y:q.y,type:"stitch",pk:cur});pend=[];cut=false;hop=0;from=null;
}
for(const p of pend)st.push({x:p.x,y:p.y,type:p.type,pk:cur,ln:1});
const{stitches,...rest}=b;return{...rest,stitches:st};
}).filter(b=>b.stitches.some(q=>q.type==="stitch"));
out.pieces=n+1;
return out;
}
function pinRuns(segs,start,end){
const L=segs.filter(q=>q&&q.length);if(!L.length||!start&&!end)return{open:null,close:null};
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const g of L)for(const q of g){x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);}
const r=Math.max(0.25,Math.max(x1-x0,y1-y0) / 700),w=Math.ceil((x1-x0) / r)+5,h=Math.ceil((y1-y0) / r)+5,M0=new Uint8Array(w*h),N=w*h;
const at=q=>(Math.round((q.y-y0) / r)+2)*w+Math.round((q.x-x0) / r)+2;
for(const g of L)for(let i=0;i<g.length;i++){const a=g[i],b=g[i+1]||a,n=Math.max(1,Math.ceil(dist(a,b) / (r*0.7)));for(let k=0;k<=n;k++)M0[at({x:a.x+(b.x-a.x)*k / n,y:a.y+(b.y-a.y)*k / n})]=1;}
const M=dilate(M0,w,h,1),D=distanceMap(M,w,h);
const first=L[0][0],lg=L[L.length-1],last=lg[lg.length-1],P=i=>({x:x0+(i%w-2)*r,y:y0+(((i / w)|0)-2)*r});
const way=(from,to)=>{
const s=at(from),cost=new Float32Array(N).fill(Infinity),prev=new Int32Array(N).fill(-1),B=[];
const put=(i,c)=>{const k=Math.round(c*10);(B[k]||(B[k]=[])).push(i);};
cost[s]=0;put(s,0);let goal=s,gd=Infinity;
for(let k=0;k<B.length;k++){const b=B[k];if(!b)continue;
for(let z=0;z<b.length;z++){const i=b[z];if(Math.round(cost[i]*10)!==k)continue;
const d=dist(P(i),to)+(D[i]<2?0.15:0);if(d<gd-1e-9){gd=d;goal=i;}
for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const j=i+dy*w+dx;if(j<0||j>=N||!M[j])continue;const c=cost[i]+(dx&&dy?1.414:1)*(1+(D[j]<3?2:0));if(c<cost[j]-0.05){cost[j]=c;prev[j]=i;put(j,c);}}}
B[k]=null;}
if(dist(P(goal),from)<0.7)return null;
const path=[];for(let i=goal;i>=0;i=prev[i])path.push(P(i));path.reverse();path[0]={x:from.x,y:from.y};
const ds=[0];for(let i=1;i<path.length;i++)ds.push(ds[i-1]+dist(path[i],path[i-1]));
const T=ds[ds.length-1],n=Math.max(1,Math.ceil(T / 2.5)),out=[];let j=0;
for(let k=0;k<=n;k++){const t=T*k / n;while(j<path.length-2&&ds[j+1]<t)j++;const a=path[j],b=path[j+1],f=ds[j+1]>ds[j]?Math.max(0,Math.min(1,(t-ds[j]) / (ds[j+1]-ds[j]))):0;out.push({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f});}
return out;
};
const a=start?way(first,start):null;
return{open:a?a.reverse():null,close:null};
}
function pinBlocks(bl,start,end,line){
const R=bl.filter(b=>b.stitches.some(q=>q.type==="stitch"));if(!R.length)return bl;
const lines=b=>{const o=[];let c=null;for(const q of b.stitches){if(q.type==="stitch")(c||(o.push(c=[]),c)).push(q);else c=null;}return o;};
const A=R[0],Z=R[R.length-1];
const one=R.length===1&&lines(A).length===1?lines(A)[0]:null;
if(one&&one.length>3&&dist(one[0],one[one.length-1])<0.6){
const p=start||end,q=one.slice(0,-1);let k=0,bd=Infinity;q.forEach((v,i)=>{const d=dist(v,p);if(d<bd){bd=d;k=i;}});
const rot=q.slice(k).concat(q.slice(0,k+1)).map(v=>({...v})),i=A.stitches.findIndex(v=>v.type==="stitch");
A.stitches=A.stitches.slice(0,i).map(v=>({...v,x:rot[0].x,y:rot[0].y})).concat(rot,A.stitches.slice(i+one.length).map(v=>({...v,x:rot[rot.length-1].x,y:rot[rot.length-1].y})));
return bl;
}
if(line&&one){
const q=lines(A)[0],a=q[0],z=q[q.length-1],d=(u,v)=>(start?dist(u,start):0)+(end?dist(v,end):0);
if(d(z,a)<d(a,z)-0.5){const rv=q.slice().reverse().map(p=>({...p})),i=A.stitches.findIndex(p=>p.type==="stitch");A.stitches=A.stitches.slice(0,i).map(p=>({...p,x:rv[0].x,y:rv[0].y})).concat(rv,A.stitches.slice(i+q.length).map(p=>({...p,x:rv[rv.length-1].x,y:rv[rv.length-1].y})));}
}
const pa=start?pinRuns(lines(A),start,null).open:null,pb=end?pinRuns(lines(Z),null,end).close:null;
const knot=(p,q)=>{const l=dist(p,q)||1,e={x:p.x+(q.x-p.x) / l*0.8,y:p.y+(q.y-p.y) / l*0.8};return[p,e,p];};
if(pa){const i=A.stitches.findIndex(q=>q.type==="stitch"),{x,y,ln,...t}=A.stitches[i];A.stitches=A.stitches.slice(0,i).map(q=>({...q,x:pa[0].x,y:pa[0].y})).concat([...knot(pa[0],pa[1]),...pa.slice(1,-1)].map(q=>({...t,x:q.x,y:q.y})),A.stitches.slice(i));}
if(pb){let i=Z.stitches.length-1;while(Z.stitches[i].type!=="stitch")i--;const{x,y,ln,...t}=Z.stitches[i],e=pb[pb.length-1],k=knot(e,pb[pb.length-2]);Z.stitches=Z.stitches.slice(0,i+1).concat([...pb.slice(1),...k.slice(1)].map(q=>({...t,x:q.x,y:q.y})),Z.stitches.slice(i+1).map(q=>({...q,x:e.x,y:e.y})));}
return bl;
}
const pinLen=(bl,start,end)=>{const S=bl.flatMap(b=>b.stitches.filter(q=>q.type==="stitch"));return S.length?(start?dist(S[0],start):0)+(end?3*dist(S[S.length-1],end):0):Infinity;};
function pinShape(wd,r,st){
const sh=wd.shape,spin=deg=>spinFn(deg?r.flatMap(b=>b.stitches.filter(q=>q.type==="stitch")):[],deg),mm=Math.max(2,Math.min(400,+sh.mm||20));
const P=q=>{if(!q||!isFinite(q.x)||!isFinite(q.y))return null;const p={x:q.x*mm,y:q.y*mm},a=+q.r||0;if(!a)return p;
const f=spin(a),o=f({x:0,y:0}),dx=p.x-o[0],dy=p.y-o[1],c=Math.cos(a*Math.PI / 180),s=Math.sin(a*Math.PI / 180);return{x:dx*c+dy*s,y:-dx*s+dy*c};};
const start=P(sh.start),end=P(sh.end);if(!start&&!end)return r;
if((!sh.open||sh.col)&&sh.line!=="run"&&sh.line!=="bean"){
const t=digitizeShape({...sh,pin:{start,end}},st,wd.color);if(pinLen(t,start,end)<pinLen(r,start,end)-0.5)r=t;}
return pinBlocks(r,start,end,sh.line==="run"||sh.line==="bean");
}
const pinOnly=one=>input=>{
const full=one(input),st=input.settings||{},T=Array.isArray(st.shapeTypes)?st.shapeTypes:[],M=full.shapeMap;
const pin=T.filter(o=>o&&(o.start||o.end));if(!pin.length||!M||!M.id)return full;
const bare=T.map(o=>{if(!o||!(o.start||o.end))return o;const{start,end,...r}=o;return Object.keys(r).some(k=>k!=="label"&&k!=="x"&&k!=="y"&&r[k]!=null)?r:null;}).filter(Boolean);
const base=one({...input,settings:{...st,shapeTypes:bare.length?bare:undefined}}),B=base.shapeMap;
if(!B||!B.id||B.id.length!==M.id.length)return full;
const keys=[];
for(const o of pin){const x=Math.max(0,Math.min(M.w-1,Math.floor(o.x*M.w))),y=Math.max(0,Math.min(M.h-1,Math.floor(o.y*M.h))),i=y*M.w+x,a=M.id[i],b=B.id[i];if(a<0||b<0)return full;keys.push(["s"+a,"s"+b]);}
const S=q=>q.type==="stitch",tie=st.tie||0.8;
const ends=c=>{const p=c.filter(S);return p.length?[p[0],p[1]||p[0],p[p.length-2]||p[0],p[p.length-1]]:null;};
const knot=(p,q)=>{const l=dist(p,q)||1,d=Math.min(tie,l) / l;return[{...p,x:p.x+(q.x-p.x)*d,y:p.y+(q.y-p.y)*d,tie:1},{...p,tie:1}];};
const join=L=>{
let out=[];for(const c of L){const e=ends(c);if(!e)continue;const f=ends(out);
if(f&&dist(f[3],e[0])>1){const{x,y}=f[3],rest=c.slice(c.findIndex(S));out=out.slice(0,out.lastIndexOf(f[3])+1).concat(knot(f[3],f[2]),[{x,y,type:"trim"},{x:e[0].x,y:e[0].y,type:"jump"},{...rest[0]}],knot(rest[0],e[1]),rest.slice(1));}
else out=out.concat(f?c.slice(c.findIndex(S)):c);}
return out;};
const tidy=c=>{let a=0;while(a<c.length&&!(S(c[a])&&!c[a].ln))a++;return c.slice(a);};
const cut=(bl,pk)=>{const mine=[],rest=[[]];let on=false,at=-1;
const st=bl.stitches,own=new Uint8Array(st.length);let z=-1;
for(let i=0;i<st.length;i++){const q=st[i];if(!S(q)||q.ln)continue;if(q.pk!==pk){z=-1;continue;}if(z>=0)own.fill(1,z,i);own[z=i]=1;}
for(let i=0;i<st.length;i++){const q=st[i],m=!!own[i];
if(m){if(!on){mine.push([]);if(at<0)at=rest.length;rest.push([]);}mine[mine.length-1].push(q);}else rest[rest.length-1].push(q);
on=m;}
return{mine:mine.map(tidy).filter(c=>c.some(S)),rest:rest.map((c,i)=>{if(i+1<rest.length){let z=c.length;while(z&&!(S(c[z-1])&&!c[z-1].ln))z--;c=c.slice(0,z);}return i?tidy(c):c;}),at};};
for(const[ka,kb]of keys){
const fb=full.find(b=>b.stitches.some(q=>S(q)&&q.pk===ka&&!q.ln)),bb=base.find(b=>fb&&b.label===fb.label&&b.stitches.some(q=>S(q)&&q.pk===kb&&!q.ln));
if(!fb||!bb)return full;
const a=cut(fb,ka),b=cut(bb,kb);if(!a.mine.length||b.at<0)return full;
const own=join(a.mine).map(q=>S(q)?{...q,pk:kb}:q),tail=bb.stitches.slice();let z=tail.length;while(z&&!S(tail[z-1]))z--;
const L=[...b.rest.slice(0,b.at),own,...b.rest.slice(b.at)],done=join(L);let y=done.length;while(y&&!S(done[y-1]))y--;
const lead=bb.stitches.slice(0,bb.stitches.findIndex(S)),f=done.find(S),l=done[y-1],e=ends(done);
const head=b.rest.slice(0,b.at).some(c=>c.some(S))?[]:[{...f},...knot(f,e[1])],foot=b.rest.slice(b.at).some(c=>c.some(S))?[]:knot(l,e[2]);
const body=done.slice(done.findIndex(S),y);
bb.stitches=[...lead.map(q=>({...q,x:f.x,y:f.y})),...head,...body,...foot,...tail.slice(z).map(q=>({...q,x:l.x,y:l.y}))];
}
for(const k of Object.keys(full))if(!/^[0-9]+$/.test(k)&&k!=="shapeMap"&&k!=="shapes")base[k]=full[k];
return base;
};
function spinFn(pts,deg){
const a=(+deg||0)*Math.PI / 180;if(!a||!pts.length)return q=>[q.x,q.y];
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const q of pts){x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);}
const cx=(x0+x1) / 2,cy=(y0+y1) / 2,c=Math.cos(a),s=Math.sin(a),f=q=>[cx+(q.x-cx)*c-(q.y-cy)*s,cy+(q.x-cx)*s+(q.y-cy)*c];
let u0=Infinity,v0=Infinity,u1=-Infinity,v1=-Infinity;for(const q of pts){const[u,v]=f(q);u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);}
const sx=cx-(u0+u1) / 2,sy=cy-(v0+v1) / 2;return q=>{const[u,v]=f(q);return[u+sx,v+sy];};
}
function withStitched(main,SB){
const out=SB.map(b=>({...b,stitches:b.stitches.slice()})),at=new Map(out.map((b,i)=>[b.label,i]));
for(const b of main){
const i=at.get(b.label);
if(i==null){out.push(b);continue;}
const A=out[i].stitches,l=A[A.length-1];
if(l&&l.type!=="trim")A.push({x:l.x,y:l.y,type:"trim",pk:l.pk,ln:1});
out[i].stitches=A.concat(b.stitches);
}
for(const k of Object.keys(main))if(!/^\d+$/.test(k))out[k]=main[k];
return out;
}
const SVGU={"":1,px:1,pt:4 / 3,pc:16,mm:96 / 25.4,cm:96 / 2.54,in:96};
function xmlTree(s){
const root={n:"#root",a:{},k:[],t:""},st=[root],L=s.length;
const ent=v=>v.indexOf("&")<0?v:v.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(m,e)=>e[0]==="#"?String.fromCodePoint(/x/i.test(e[1])?parseInt(e.slice(2),16):+e.slice(1)):{amp:"&",lt:"<",gt:">",quot:'"',apos:"'"}[e.toLowerCase()]);
let i=0;
while(i<L){
const top=st[st.length-1],j=s.indexOf("<",i);
if(j<0){top.t+=ent(s.slice(i));break;}
if(j>i)top.t+=ent(s.slice(i,j));
if(s.startsWith("<!--",j)){const e=s.indexOf("-->",j+4);i=e<0?L:e+3;continue;}
if(s.startsWith("<![CDATA[",j)){const e=s.indexOf("]]>",j);top.t+=s.slice(j+9,e<0?L:e);i=e<0?L:e+3;continue;}
if(s[j+1]==="?"){const e=s.indexOf("?>",j);i=e<0?L:e+2;continue;}
if(s[j+1]==="!"){let k=j+2,d=0;for(;k<L;k++){const c=s[k];if(c==="[")d++;else if(c==="]")d--;else if(c===">"&&d<=0)break;}i=k+1;continue;}
let k=j+1,q=null;for(;k<L;k++){const c=s[k];if(q){if(c===q)q=null;}else if(c==='"'||c==="'")q=c;else if(c===">")break;}
const body=s.slice(j+1,k);i=k+1;
if(body[0]==="/"){const nm=body.slice(1).trim().replace(/^.*:/,"").toLowerCase();for(let m=st.length-1;m>0;m--)if(st[m].n===nm){st.length=m;break;}continue;}
const mm= /^[^\s/>]+/.exec(body);if(!mm)continue;
const el={n:mm[0].replace(/^.*:/,"").toLowerCase(),a:{},k:[],t:""},re= /([^\s=\/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,rest=body.slice(mm[0].length);
let m;while((m=re.exec(rest))){const an=m[1],v=ent(m[2]!=null?m[2]:m[3]);el.a[an]=v;if(/^xlink:href$/i.test(an)&&el.a.href==null)el.a.href=v;}
top.k.push(el);if(!/\/\s*$/.test(body))st.push(el);
}
return root;
}
const SVGNAMED={black:[0,0,0],white:[255,255,255],red:[255,0,0],lime:[0,255,0],green:[0,128,0],blue:[0,0,255],yellow:[255,255,0],cyan:[0,255,255],aqua:[0,255,255],magenta:[255,0,255],fuchsia:[255,0,255],gray:[128,128,128],grey:[128,128,128],silver:[192,192,192],maroon:[128,0,0],olive:[128,128,0],purple:[128,0,128],teal:[0,128,128],navy:[0,0,128],orange:[255,165,0],pink:[255,192,203],brown:[165,42,42],gold:[255,215,0]};
function svgColor(v,more){
const s=String(v||"").trim().toLowerCase();let m;
if((m= /^#([\da-f]{3,8})$/.exec(s))){let h=m[1];if(h.length===3||h.length===4)h=h.split("").map(c=>c+c).join("");if(h.length!==6&&h.length!==8)return null;
return[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6,8),16) / 255:1];}
if((m= /^rgba?\(([^)]*)\)$/.exec(s))){const p=m[1].split(/[\s,\/]+/).filter(Boolean);if(p.length<3)return null;
const c=p.slice(0,3).map(x=> /%$/.test(x)?parseFloat(x)*2.55:parseFloat(x)),a=p[3]==null?1: /%$/.test(p[3])?parseFloat(p[3]) / 100:parseFloat(p[3]);
return c.every(isFinite)&&isFinite(a)?[...c.map(x=>Math.max(0,Math.min(255,Math.round(x)))),a]:null;}
if(SVGNAMED[s])return[...SVGNAMED[s],1];
const o=more?more(s):null;return o&&o.length>=3?[o[0],o[1],o[2],o[3]==null?1:o[3]]:null;
}
function svgPathSubs(d){
const out=[],n=d.length;let i=0,cmd=null,cx=0,cy=0,sx=0,sy=0,sub=null,pc=null,pq=null;
const ws=()=>{while(i<n&& /[\s,]/.test(d[i]))i++;};
const num=()=>{ws();const m= /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(d.slice(i,i+40));if(!m)return null;i+=m[0].length;return+m[0];};
const flag=()=>{ws();const c=d[i];if(c==="0"||c==="1"){i++;return+c;}return null;};
const open=()=>{if(!sub){sub={segs:[],closed:false};out.push(sub);}};
const L=(x,y)=>{open();sub.segs.push({t:"L",p:[cx,cy,x,y]});cx=x;cy=y;};
const C=(a,b,c,e,x,y)=>{open();sub.segs.push({t:"C",p:[cx,cy,a,b,c,e,x,y]});cx=x;cy=y;};
while(i<n){
ws();if(i>=n)break;
const ch=d[i];
if(/[a-z]/i.test(ch)){if(!/[mzlhvcsqta]/i.test(ch))break;cmd=ch;i++;}
else if(!cmd|| /z/i.test(cmd))break;
const rel=cmd===cmd.toLowerCase(),U=cmd.toUpperCase(),ox=rel?cx:0,oy=rel?cy:0;
let lc=null,lq=null;
if(U==="Z"){if(sub){sub.closed=true;if(Math.hypot(cx-sx,cy-sy)>1e-9)sub.segs.push({t:"L",p:[cx,cy,sx,sy]});}cx=sx;cy=sy;sub=null;pc=pq=null;continue;}
if(U==="M"){const x=num(),y=num();if(x==null||y==null)break;cx=sx=ox+x;cy=sy=oy+y;sub=null;cmd=rel?"l":"L";pc=pq=null;continue;}
if(!sub){sx=cx;sy=cy;}
if(U==="L"){const x=num(),y=num();if(x==null||y==null)break;L(ox+x,oy+y);}
else if(U==="H"){const x=num();if(x==null)break;L(ox+x,cy);}
else if(U==="V"){const y=num();if(y==null)break;L(cx,oy+y);}
else if(U==="C"||U==="S"){
let a,b;if(U==="C"){a=num();b=num();}else{a=pc?2*cx-pc[0]:cx;b=pc?2*cy-pc[1]:cy;}
const c=num(),e=num(),x=num(),y=num();if([a,b,c,e,x,y].some(v=>v==null))break;
const A=U==="C"?ox+a:a,B=U==="C"?oy+b:b;lc=[ox+c,oy+e];C(A,B,ox+c,oy+e,ox+x,oy+y);
}
else if(U==="Q"||U==="T"){
let qx,qy;if(U==="Q"){const a=num(),b=num();if(a==null||b==null)break;qx=ox+a;qy=oy+b;}else{qx=pq?2*cx-pq[0]:cx;qy=pq?2*cy-pq[1]:cy;}
const x=num(),y=num();if(x==null||y==null)break;const X=ox+x,Y=oy+y;
lq=[qx,qy];C(cx+2 / 3*(qx-cx),cy+2 / 3*(qy-cy),X+2 / 3*(qx-X),Y+2 / 3*(qy-Y),X,Y);
}
else if(U==="A"){
const rx=num(),ry=num(),ph=num(),fa=flag(),fs=flag(),x=num(),y=num();if([rx,ry,ph,fa,fs,x,y].some(v=>v==null))break;
const X=ox+x,Y=oy+y;
for(const c of svgArc(cx,cy,Math.abs(rx),Math.abs(ry),ph,fa,fs,X,Y))if(c.length===2)L(c[0],c[1]);else C(...c);
cx=X;cy=Y;
}
pc=lc;pq=lq;
}
return out.filter(s=>s.segs.length);
}
function svgArc(x1,y1,rx,ry,phi,fa,fs,x2,y2){
if(Math.hypot(x2-x1,y2-y1)<1e-12)return[];
if(!(rx>0&&ry>0))return[[x2,y2]];
const f=phi*Math.PI / 180,co=Math.cos(f),si=Math.sin(f),dx=(x1-x2) / 2,dy=(y1-y2) / 2;
const xp=co*dx+si*dy,yp=-si*dx+co*dy,lam=xp*xp / (rx*rx)+yp*yp / (ry*ry);
if(lam>1){const s=Math.sqrt(lam);rx*=s;ry*=s;}
const num=rx*rx*ry*ry-rx*rx*yp*yp-ry*ry*xp*xp,den=rx*rx*yp*yp+ry*ry*xp*xp;
let k=Math.sqrt(Math.max(0,num / den));if(fa===fs)k=-k;
const cxp=k*rx*yp / ry,cyp=-k*ry*xp / rx,cx=co*cxp-si*cyp+(x1+x2) / 2,cy=si*cxp+co*cyp+(y1+y2) / 2;
const ang=(ux,uy,vx,vy)=>Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy);
const t1=ang(1,0,(xp-cxp) / rx,(yp-cyp) / ry);let dt=ang((xp-cxp) / rx,(yp-cyp) / ry,(-xp-cxp) / rx,(-yp-cyp) / ry);
if(!fs&&dt>0)dt-=2*Math.PI;else if(fs&&dt<0)dt+=2*Math.PI;
const N=Math.max(1,Math.ceil(Math.abs(dt) / (Math.PI / 2)-1e-9)),h=dt / N,a=4 / 3*Math.tan(h / 4),out=[];
const P=t=>[cx+rx*Math.cos(t)*co-ry*Math.sin(t)*si,cy+rx*Math.cos(t)*si+ry*Math.sin(t)*co];
const D=t=>[-rx*Math.sin(t)*co-ry*Math.cos(t)*si,-rx*Math.sin(t)*si+ry*Math.cos(t)*co];
for(let j=0;j<N;j++){
const ta=t1+j*h,tb=ta+h,A=P(ta),B=j===N-1?[x2,y2]:P(tb),da=D(ta),db=D(tb);
out.push([A[0]+a*da[0],A[1]+a*da[1],B[0]-a*db[0],B[1]-a*db[1],B[0],B[1]]);
}
return out;
}
const svgMul=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
function svgTransform(s){
let M=[1,0,0,1,0,0];const re= /(matrix|translate|scale|rotate|skewx|skewy)\s*\(([^)]*)\)/gi;let m;
while((m=re.exec(String(s||"")))){
const v=(m[2].match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[]).map(Number),t=m[1].toLowerCase();let T=null;
if(t==="matrix"&&v.length>=6)T=v.slice(0,6);
else if(t==="translate"&&v.length)T=[1,0,0,1,v[0],v[1]||0];
else if(t==="scale"&&v.length)T=[v[0],0,0,v[1]==null?v[0]:v[1],0,0];
else if(t==="rotate"&&v.length){const a=v[0]*Math.PI / 180,c=Math.cos(a),s2=Math.sin(a),R=[c,s2,-s2,c,0,0];T=v.length>=3?svgMul(svgMul([1,0,0,1,v[1],v[2]],R),[1,0,0,1,-v[1],-v[2]]):R;}
else if(t==="skewx"&&v.length)T=[1,0,Math.tan(v[0]*Math.PI / 180),1,0,0];
else if(t==="skewy"&&v.length)T=[1,Math.tan(v[0]*Math.PI / 180),0,1,0,0];
if(T&&T.every(isFinite))M=svgMul(M,T);
}
return M;
}
function svgCss(css){
css=String(css||"").replace(/\/\*[\s\S]*?\*\//g,"");const out=[];let i=0,ord=0;
while(i<css.length){
const o=css.indexOf("{",i);if(o<0)break;
const sel=css.slice(i,o).trim();let d=1,k=o+1;for(;k<css.length&&d;k++){if(css[k]==="{")d++;else if(css[k]==="}")d--;}
const body=css.slice(o+1,k-1);i=k;if(sel.startsWith("@")||sel.includes("}"))continue;
const decl=svgDecl(body);
for(const s1 of sel.split(",")){const s=s1.trim(),m= /^(\*|[a-z][\w-]*)?((?:[.#][\w-]+)*)$/i.exec(s);if(!s||!m)continue;
const parts=m[2].match(/[.#][\w-]+/g)||[],cls=parts.filter(p=>p[0]===".").map(p=>p.slice(1)),ids=parts.filter(p=>p[0]==="#").map(p=>p.slice(1));
const tag=m[1]&&m[1]!=="*"?m[1].toLowerCase():null;out.push({tag,cls,ids,sp:ids.length*100+cls.length*10+(tag?1:0),ord:ord++,decl});}
}
return out.sort((a,b)=>a.sp-b.sp||a.ord-b.ord);
}
const svgDecl=s=>{const o={};for(const p of String(s||"").split(";")){const c=p.indexOf(":");if(c>0)o[p.slice(0,c).trim().toLowerCase()]=p.slice(c+1).replace(/!important/i,"").trim();}return o;};
const SVGP=["fill","stroke","stroke-width","fill-rule","display","visibility","opacity","fill-opacity","stroke-opacity","color","clip-path","mask"];
const SVGINH=["fill","stroke","stroke-width","fill-rule","visibility","fill-opacity","stroke-opacity","color"];
function svgRead(text,opts={}){
const T=xmlTree(String(text||"")),root=T.k.find(e=>e.n==="svg");if(!root)return{why:"not an svg"};
const ids=new Map(),styles=[];
(function idx(e){if(e.a.id!=null&&!ids.has(e.a.id))ids.set(e.a.id,e);if(e.n==="style")styles.push(e.t);e.k.forEach(idx);})(root);
const rules=svgCss(styles.join("\n"));
const vb=String(root.a.viewBox||"").trim().split(/[\s,]+/).map(Number),hasVb=vb.length===4&&vb.every(isFinite)&&vb[2]>0&&vb[3]>0;
const lenU=v=>{const m= /^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*(px|pt|pc|mm|cm|in)?\s*$/i.exec(v==null?"":String(v));return m?{v:+m[1]*SVGU[(m[2]||"").toLowerCase()],u:(m[2]||"").toLowerCase()}:null;};
const W=lenU(root.a.width),H=lenU(root.a.height),refW=hasVb?vb[2]:W?W.v:300,refH=hasVb?vb[3]:H?H.v:150;
const len=(v,ref)=>{if(v==null||v==="")return null;const s=String(v).trim();if(/%$/.test(s)){const p=parseFloat(s);return isFinite(p)?p / 100*ref:null;}const l=lenU(s);return l?l.v:null;};
let M0=[1,0,0,1,0,0],sU=1;
if(hasVb){
const par=String(root.a.preserveAspectRatio||"").trim(),sx=W?W.v / vb[2]:H?H.v / vb[3]:1,sy=H?H.v / vb[3]:sx;
if(/^none/i.test(par)&&W&&H)M0=[sx,0,0,sy,-vb[0]*sx,-vb[1]*sy];else{sU=W&&H?Math.min(sx,sy):sx;M0=[sU,0,0,sU,-vb[0]*sU,-vb[1]*sU];}
}
const phys=W&& /^(mm|cm|in)$/.test(W.u)||H&& /^(mm|cm|in)$/.test(H.u),items=[];
let why=null,hasShape=0;
const paint=(v,sty,op)=>{
const s=String(v==null?"":v).trim();if(!s||s==="none"||s==="transparent")return null;
const u= /^url\(\s*['"]?#([^'")\s]+)['"]?\s*\)\s*(.*)$/i.exec(s);
if(u){const g=ids.get(u[1]);
if(g&& /gradient$/.test(g.n)){
let G=g,stops=[];for(let k=0;k<5&&G&&!stops.length;k++){stops=G.k.filter(e=>e.n==="stop");G=G.a.href?ids.get(String(G.a.href).replace(/^#/,"")):null;}
const cs=stops.map(e=>{const d={...svgDecl(e.a.style)};return svgColor(d["stop-color"]||e.a["stop-color"]||"black",opts.color);}).filter(Boolean);
if(!cs.length)return null;
let spread=0;for(const a of cs)for(const b of cs)spread=Math.max(spread,Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]));
if(spread>120){why=why||"gradient";return null;}
return[0,1,2].map(j=>Math.round(cs.reduce((t,c)=>t+c[j],0) / cs.length));}
if(g){why=why||"pattern";return null;}
return u[2]?paint(u[2],sty,op):null;}
const c=s==="currentcolor"||s==="currentColor"?svgColor(sty.color||"black",opts.color):svgColor(s,opts.color);
if(!c)return null;return c[3]*op>0.02?c.slice(0,3):null;
};
const props=(e,inh)=>{
const o={};for(const k of SVGINH)if(inh[k]!=null)o[k]=inh[k];
for(const k of SVGP)if(e.a[k]!=null)o[k]=e.a[k];
const cl=String(e.a.class||"").split(/\s+/).filter(Boolean);
for(const r of rules)if((!r.tag||r.tag===e.n)&&r.cls.every(c=>cl.includes(c))&&r.ids.every(x=>x===e.a.id))Object.assign(o,r.decl);
Object.assign(o,svgDecl(e.a.style));return o;
};
const det=M=>Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2]));
const add=(subs,M,st,op)=>{
hasShape++;if(st.visibility==="hidden"||st.visibility==="collapse")return;
const fop=op*(isFinite(parseFloat(st["fill-opacity"]))?parseFloat(st["fill-opacity"]):1),sop=op*(isFinite(parseFloat(st["stroke-opacity"]))?parseFloat(st["stroke-opacity"]):1);
const fill=paint(st.fill==null?"black":st.fill,st,fop),sw0=st["stroke-width"]==null?1:len(st["stroke-width"],Math.hypot(refW,refH) / Math.SQRT2);
const stroke=sw0>0?paint(st.stroke,st,sop):null;if(!fill&&!stroke)return;
const tp=(x,y)=>[M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]];
const S=subs.map(s=>({closed:s.closed,segs:s.segs.map(g=>{const p=[];for(let j=0;j<g.p.length;j+=2)p.push(...tp(g.p[j],g.p[j+1]));return{t:g.t,p};})})).filter(s=>s.segs.length);
if(S.length)items.push({fill,stroke,sw:stroke?sw0*det(M):0,rule: /evenodd/i.test(st["fill-rule"]||"")?"evenodd":"nonzero",subs:S});
};
const shapeD=(e,rw,rh)=>{
const g=(k,r)=>len(e.a[k],r)||0,n=e.n,rr=Math.hypot(rw,rh) / Math.SQRT2;
if(n==="rect"){const x=g("x",rw),y=g("y",rh),w=g("width",rw),h=g("height",rh);if(!(w>0&&h>0))return"";
let rx=len(e.a.rx,rw),ry=len(e.a.ry,rh);if(rx==null&&ry==null)rx=ry=0;else if(rx==null)rx=ry;else if(ry==null)ry=rx;
rx=Math.min(Math.max(0,rx),w / 2);ry=Math.min(Math.max(0,ry),h / 2);
if(!(rx>0&&ry>0))return`M${x},${y}H${x+w}V${y+h}H${x}Z`;
return`M${x+rx},${y}H${x+w-rx}A${rx},${ry} 0 0 1 ${x+w},${y+ry}V${y+h-ry}A${rx},${ry} 0 0 1 ${x+w-rx},${y+h}H${x+rx}A${rx},${ry} 0 0 1 ${x},${y+h-ry}V${y+ry}A${rx},${ry} 0 0 1 ${x+rx},${y}Z`;}
if(n==="circle"||n==="ellipse"){const cx=g("cx",rw),cy=g("cy",rh),rx=n==="circle"?g("r",rr):len(e.a.rx,rw)!=null?len(e.a.rx,rw):len(e.a.ry,rh)||0,ry=n==="circle"?rx:len(e.a.ry,rh)!=null?len(e.a.ry,rh):rx;
if(!(rx>0&&ry>0))return"";return`M${cx+rx},${cy}A${rx},${ry} 0 0 1 ${cx},${cy+ry}A${rx},${ry} 0 0 1 ${cx-rx},${cy}A${rx},${ry} 0 0 1 ${cx},${cy-ry}A${rx},${ry} 0 0 1 ${cx+rx},${cy}Z`;}
if(n==="line")return`M${g("x1",rw)},${g("y1",rh)}L${g("x2",rw)},${g("y2",rh)}`;
if(n==="polyline"||n==="polygon"){const v=(String(e.a.points||"").match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[]).map(Number);if(v.length<4)return"";
let s=`M${v[0]},${v[1]}`;for(let j=2;j+1<v.length;j+=2)s+=`L${v[j]},${v[j+1]}`;return s+(n==="polygon"?"Z":"");}
return e.a.d||"";
};
const SKIP=new Set(["defs","clippath","mask","pattern","marker","lineargradient","radialgradient","symbol","style","title","desc","metadata","filter","script","font","font-face","namedview","sodipodi:namedview","cursor","view"]);
const walk=(e,M,inh,op,rw,rh,depth)=>{
if(depth>40||why)return;
const n=e.n,st=props(e,inh);
if(String(st.display||"").trim()==="none")return;
if(SKIP.has(n))return;
if(n==="switch"){
const c=e.k.find(k=>!/^(title|desc)$/.test(k.n)&&!(k.a.requiredExtensions!=null&&String(k.a.requiredExtensions).trim()));
if(c){const m2=e.a.transform?svgMul(M,svgTransform(e.a.transform)):M;walk(c,m2,st,op*(isFinite(parseFloat(st.opacity))?Math.max(0,Math.min(1,parseFloat(st.opacity))):1),rw,rh,depth+1);}
return;}
if(n==="text"||n==="image"||n==="foreignobject"||n==="video"||n==="canvas"||n==="iframe"){why=n;return;}
if(st.mask&&st.mask!=="none"){why="mask";return;}
if(st["clip-path"]&&st["clip-path"]!=="none"){
const u= /url\(\s*['"]?#([^'")\s]+)/.exec(st["clip-path"]),c=u&&ids.get(u[1]),ks=c?c.k.filter(k=>!/^(title|desc)$/.test(k.n)):[];
const k0=ks[0]&&ks[0].n==="use"?ids.get(String(ks[0].a.href||"").replace(/^#/,"")):ks[0];
if(!c||ks.length>1||ks.length&&(!k0||k0.n!=="rect")){why="clip";return;}}
const o=isFinite(parseFloat(st.opacity))?Math.max(0,Math.min(1,parseFloat(st.opacity))):1;op*=o;if(op<=0.02)return;
let m=e.a.transform?svgMul(M,svgTransform(e.a.transform)):M;
if(n==="svg"&&e!==root){
const x=len(e.a.x,rw)||0,y=len(e.a.y,rh)||0,w=len(e.a.width,rw),h=len(e.a.height,rh),v=String(e.a.viewBox||"").trim().split(/[\s,]+/).map(Number);
m=svgMul(m,[1,0,0,1,x,y]);
if(v.length===4&&v.every(isFinite)&&v[2]>0&&v[3]>0){const sx=w?w / v[2]:1,sy=h?h / v[3]:sx,s= /^none/i.test(e.a.preserveAspectRatio||"")?null:Math.min(sx,sy);
m=svgMul(m,s==null?[sx,0,0,sy,-v[0]*sx,-v[1]*sy]:[s,0,0,s,-v[0]*s,-v[1]*s]);rw=v[2];rh=v[3];}
}
if(n==="use"){
const id=String(e.a.href||"").replace(/^#/,""),r=ids.get(id);if(!r||depth>20)return;
m=svgMul(m,[1,0,0,1,len(e.a.x,rw)||0,len(e.a.y,rh)||0]);
if(r.n==="symbol"){const v=String(r.a.viewBox||"").trim().split(/[\s,]+/).map(Number),w=len(e.a.width,rw),h=len(e.a.height,rh);
if(v.length===4&&v.every(isFinite)&&v[2]>0&&v[3]>0&&w&&h){const s=Math.min(w / v[2],h / v[3]);m=svgMul(m,[s,0,0,s,-v[0]*s,-v[1]*s]);}
const s2=props(r,st);for(const k of r.k)walk(k,m,s2,op,rw,rh,depth+1);return;}
walk(r,m,st,op,rw,rh,depth+1);return;
}
if(/^(path|rect|circle|ellipse|line|polyline|polygon)$/.test(n)){
const d=shapeD(e,rw,rh),subs=d?svgPathSubs(d):[];
if(n==="line"||n==="polyline")subs.forEach(s=>{s.open=1;});
add(subs,m,st,op);return;
}
for(const k of e.k)walk(k,m,st,op,rw,rh,depth+1);
};
try{walk(root,M0,{},1,refW,refH,0);}catch(err){return{why:"error"};}
if(why)return{why};
const boxOf=its=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const it of its)for(const s of it.subs)for(const g of s.segs)for(let j=0;j<g.p.length;j+=2){x0=Math.min(x0,g.p[j]);x1=Math.max(x1,g.p[j]);y0=Math.min(y0,g.p[j+1]);y1=Math.max(y1,g.p[j+1]);}return{x0,y0,x1,y1};};
while(items.length>1){
const it=items[0];if(!it.fill||it.stroke||it.subs.length!==1)break;
const P=svgFlat(it.subs[0]),b=boxOf([it]),r=boxOf(items.slice(1)),ba=(b.x1-b.x0)*(b.y1-b.y0),e=1e-6*Math.max(1,ba);
const rectish=ba>0&&Math.abs(svgArea(P))>=0.97*ba,inside=r.x0>=b.x0-e&&r.y0>=b.y0-e&&r.x1<=b.x1+e&&r.y1<=b.y1+e;
if(rectish&&inside&&Math.min(...it.fill)>=235)items.shift();else break;
}
if(!items.length)return{why:hasShape?"empty":"nothing"};
const box=boxOf(items);if(!isFinite(box.x0))return{why:"empty"};
return{items,box,mmU:phys?25.4 / 96:null};
}
function svgFlat(sub,n0){
const P=[];
for(const g of sub.segs){const p=g.p;if(!P.length)P.push({x:p[0],y:p[1]});
if(g.t==="C"){const n=n0||12;for(let j=1;j<=n;j++){const q=svgBez(p,j / n);P.push(q);}}else P.push({x:p[2],y:p[3]});}
return P;
}
const svgBez=(p,t)=>{const u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,d=t*t*t;return{x:a*p[0]+b*p[2]+c*p[4]+d*p[6],y:a*p[1]+b*p[3]+c*p[5]+d*p[7]};};
const svgArea=P=>{let A=0;for(let i=0,j=P.length-1;i<P.length;j=i++)A+=(P[j].x*P[i].y-P[i].x*P[j].y);return A / 2;};
const svgWind=(q,P)=>{let w=0;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[j],b=P[i];
if(a.y<=q.y){if(b.y>q.y&&(b.x-a.x)*(q.y-a.y)-(q.x-a.x)*(b.y-a.y)>0)w++;}else if(b.y<=q.y&&(b.x-a.x)*(q.y-a.y)-(q.x-a.x)*(b.y-a.y)<0)w--;}return w;};
function svgNodes(sub,closed,tol=0.25){
const segs=[],d2=(ax,ay,bx,by)=>Math.hypot(bx-ax,by-ay);
for(const g of sub.segs){const p=g.p,n=p.length;
if(g.t==="C"){if(d2(p[0],p[1],p[2],p[3])+d2(p[2],p[3],p[4],p[5])+d2(p[4],p[5],p[6],p[7])<1e-4)continue;
const ch=d2(p[0],p[1],p[6],p[7]),off=(x,y)=>ch>1e-9?Math.abs((p[6]-p[0])*(y-p[1])-(p[7]-p[1])*(x-p[0])) / ch:d2(p[0],p[1],x,y);
const along=(x,y)=>ch>1e-9?((x-p[0])*(p[6]-p[0])+(y-p[1])*(p[7]-p[1])) / (ch*ch):-1;
if(ch>1e-4&&off(p[2],p[3])<0.01&&off(p[4],p[5])<0.01&&[along(p[2],p[3]),along(p[4],p[5])].every(u=>u>=-1e-6&&u<=1+1e-6))segs.push({t:"L",p:[p[0],p[1],p[6],p[7]]});
else segs.push(g);}
else if(d2(p[0],p[1],p[n-2],p[n-1])>1e-4)segs.push(g);}
if(!segs.length)return[];
if(closed){const a=segs[0].p,z=segs[segs.length-1].p;if(d2(z[z.length-2],z[z.length-1],a[0],a[1])>1e-4)segs.push({t:"L",p:[z[z.length-2],z[z.length-1],a[0],a[1]]});}
const dir=(ax,ay,bx,by)=>{const l=d2(ax,ay,bx,by);return l>1e-9?{x:(bx-ax) / l,y:(by-ay) / l}:null;};
const tS=g=>{const p=g.p;for(let j=2;j<p.length;j+=2){const v=dir(p[0],p[1],p[j],p[j+1]);if(v)return v;}return null;};
const tE=g=>{const p=g.p,n=p.length;for(let j=n-4;j>=0;j-=2){const v=dir(p[j],p[j+1],p[n-2],p[n-1]);if(v)return v;}return null;};
const at=(s,t)=>{const g=segs[s],p=g.p;return g.t==="C"?svgBez(p,t):{x:p[0]+(p[2]-p[0])*t,y:p[1]+(p[3]-p[1])*t};};
let N=segs.map((g,j)=>{const pv=j?segs[j-1]:closed?segs[segs.length-1]:null;let c=1;
if(pv&&pv.t==="C"&&g.t==="C"&&pv!==g){const a=tE(pv),b=tS(g);if(a&&b&&a.x*b.x+a.y*b.y>Math.cos(Math.PI / 18))c=0;}
return{x:g.p[0],y:g.p[1],c,s:j,t:0};});
if(!closed){const z=segs[segs.length-1].p;N.push({x:z[z.length-2],y:z[z.length-1],c:1,s:segs.length-1,t:1});}
const dist2=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const tan=(P,i)=>{const n=P.length;if(P[i].c)return null;let a,b;
if(closed){if(n<3)return null;a=P[(i-1+n)%n];b=P[(i+1)%n];}else{if(!i||i===n-1)return null;a=P[i-1];b=P[i+1];}
const l=dist2(a,P[i])+dist2(P[i],b);return l>1e-9?{x:(b.x-a.x) / l,y:(b.y-a.y) / l}:null;};
const edges=P=>{const E=[],n=P.length;for(let i=0;i<(closed?n:n-1);i++){const a=P[i],b=P[(i+1)%n];E.push({i,a,b,s:a.s,t0:a.t,t1:b.s===a.s&&b.t>a.t?b.t:1});}return E;};
const bad=(P,T,e)=>{
if(segs[e.s].t!=="C")return 0;
const A=e.a,B=e.b,L=dist2(A,B),ta=T[e.i],tb=T[(e.i+1)%P.length];
let ma=ta?{x:ta.x*L,y:ta.y*L}:null,mb=tb?{x:tb.x*L,y:tb.y*L}:null;
if(!ma&&!mb)ma=mb={x:B.x-A.x,y:B.y-A.y};else if(!ma)ma={x:2*(B.x-A.x)-mb.x,y:2*(B.y-A.y)-mb.y};else if(!mb)mb={x:2*(B.x-A.x)-ma.x,y:2*(B.y-A.y)-ma.y};
const tr=[];for(let j=0;j<=16;j++)tr.push(at(e.s,e.t0+(e.t1-e.t0)*j / 16));
let w=0;
for(let j=1;j<8;j++){const u=j / 8,u2=u*u,u3=u2*u,h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
const q={x:h00*A.x+h10*ma.x+h01*B.x+h11*mb.x,y:h00*A.y+h10*ma.y+h01*B.y+h11*mb.y};let b=Infinity;
for(let k=1;k<tr.length;k++){const a=tr[k-1],c=tr[k],vx=c.x-a.x,vy=c.y-a.y,l2=vx*vx+vy*vy||1e-12,f=Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / l2));b=Math.min(b,Math.hypot(a.x+vx*f-q.x,a.y+vy*f-q.y));}
w=Math.max(w,b);}
return w;
};
for(let round=0;round<8&&N.length<200;round++){
const T=N.map((q,i)=>tan(N,i)),E=edges(N),add=new Map();
for(const e of E)if(bad(N,T,e)>tol)add.set(e.i,e);
if(!add.size)break;
const M=[];N.forEach((q,i)=>{M.push(q);const e=add.get(i);if(e){const t=(e.t0+e.t1) / 2,p=at(e.s,t);M.push({x:p.x,y:p.y,c:0,s:e.s,t});}});
N=M;
}
while(N.length>200){
let bi=-1,bv=Infinity;const n=N.length;
for(let i=closed?0:1;i<(closed?n:n-1);i++){const a=N[(i-1+n)%n],b=N[i],c=N[(i+1)%n],v=Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y));if(v<bv){bv=v;bi=i;}}
if(bi<0)break;N.splice(bi,1);
}
return N.map(q=>[q.x,q.y,q.c?1:0]);
}
function svgBuild(R,k){
const out=[],sc=s=>({closed:s.closed,open:s.open,segs:s.segs.map(g=>({t:g.t,p:g.p.map(v=>v*k)}))});
for(const it of R.items){
const subs=it.subs.map(sc);
if(it.fill){
const polys=subs.map(s=>{const P=svgFlat(s,16);if(P.length>1&&Math.hypot(P[0].x-P[P.length-1].x,P[0].y-P[P.length-1].y)<1e-9)P.pop();return P;});
const on=q=>{let w=0;for(const P of polys)if(P.length>=3)w+=svgWind(q,P);return it.rule==="evenodd"?w%2!==0:w!==0;};
const role=polys.map(P=>{
if(P.length<3||Math.abs(svgArea(P))<1e-6)return null;
let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const q of P){x0=Math.min(x0,q.x);x1=Math.max(x1,q.x);y0=Math.min(y0,q.y);y1=Math.max(y1,q.y);}
const eps=Math.max(1e-4,1e-3*Math.max(x1-x0,y1-y0)),E=[];
for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],l=Math.hypot(b.x-a.x,b.y-a.y);if(l>4*eps)E.push({a,b,l});}
E.sort((p,q)=>q.l-p.l);let vo=0,vh=0;
for(const e of E.slice(0,7)){const m={x:(e.a.x+e.b.x) / 2,y:(e.a.y+e.b.y) / 2},nx=-(e.b.y-e.a.y) / e.l*eps,ny=(e.b.x-e.a.x) / e.l*eps;
let pin={x:m.x+nx,y:m.y+ny},pout={x:m.x-nx,y:m.y-ny};if(svgWind(pin,P)===0)[pin,pout]=[pout,pin];
const fi=on(pin),fo=on(pout);if(fi&&!fo)vo++;else if(!fi&&fo)vh++;}
return vo>vh?"o":vh>vo?"h":null;
});
const outers=polys.map((P,i)=>role[i]==="o"?i:-1).filter(i=>i>=0),holes=new Map(outers.map(i=>[i,[]]));
polys.forEach((P,i)=>{if(role[i]!=="h")return;let best=-1,ba=Infinity;
for(const o of outers){const A=Math.abs(svgArea(polys[o]));if(A<ba&&A>Math.abs(svgArea(P))&&P.every((q,j)=>j%3||svgWind(q,polys[o])!==0)){best=o;ba=A;}}
if(best>=0)holes.get(best).push(i);});
for(const o of outers){const nodes=svgNodes(subs[o],true);if(nodes.length<3)continue;
out.push({kind:"fill",color:it.fill,nodes,holes:holes.get(o).map(h=>svgNodes(subs[h],true)).filter(H=>H.length>=3)});}
}
if(it.stroke)for(const s of subs){const cl=!!(s.closed&&!s.open),nodes=svgNodes(s,cl);if(nodes.length>=(cl?3:2))out.push({kind:"line",color:it.stroke,closed:cl,nodes,lw:it.sw*k});}
}
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const s of out)for(const q of s.nodes){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1]);}
return{shapes:out,box:{x0,y0,x1,y1}};
}
const SHAPES=["heart","star","circle","square","triangle","smiley","path"];
function pathCurve(sh,mm){
const k=+mm>0?+mm:1,P=[];
for(const q of(sh&&Array.isArray(sh.pts)?sh.pts:[])){
if(!Array.isArray(q)||!isFinite(q[0])||!isFinite(q[1]))continue;
const p={x:+q[0]*k,y:+q[1]*k,c:q[2]?1:0},l=P[P.length-1];
if(l&&Math.hypot(p.x-l.x,p.y-l.y)<1e-6){l.c=l.c||p.c;continue;}P.push(p);
}
const open=!!(sh&&sh.open);
if(!open&&P.length>1&&Math.hypot(P[0].x-P[P.length-1].x,P[0].y-P[P.length-1].y)<1e-6)P.pop();
const n=P.length;if(n<(open?2:3))return null;
const d=[0];for(let i=1;i<n;i++)d.push(d[i-1]+dist(P[i],P[i-1]));
const tot=d[n-1]+(open?0:dist(P[0],P[n-1]));if(!(tot>1e-6))return null;
const C=nodeCurve(P.map((q,i)=>[d[i] / tot,q.x,q.y,q.c]),!open);if(!C)return null;
const all=C.pts(),out=[all[0]],step=0.25;
for(const q of all){const l=out[out.length-1];if(Math.hypot(q.x-l.x,q.y-l.y)>=step)out.push(q);}
const e=all[all.length-1];if(out[out.length-1]!==e)out.push(e);
let res=out.map(q=>({x:q.x,y:q.y}));
if(!open){const a=res[0],b=res[res.length-1];if(res.length>1&&Math.hypot(a.x-b.x,a.y-b.y)<step)res.pop();
let A=0;for(let i=2;i<res.length;i++)A+=Math.abs((res[i-1].x-res[0].x)*(res[i].y-res[0].y)-(res[i].x-res[0].x)*(res[i-1].y-res[0].y));
if(res.length<3||A / 2<Math.max(0.05,1e-5*tot*tot))return null;}
return res;
}
function shapeOutline(kind,sh,mm){
if(kind==="path"){const k=+mm>0?+mm:100,C=sh&&!sh.open?pathCurve(sh,k):null;return C?C.map(p=>({x:p.x / k,y:p.y / k})):null;}
const P=[];
if(kind==="heart"){for(let i=0;i<120;i++){const t=i / 120*2*Math.PI;P.push({x:16*Math.sin(t)**3,y:-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))});}}
else if(kind==="star"){for(let i=0;i<10;i++){const a=-Math.PI / 2+i*Math.PI / 5,r=i%2?0.2:0.5;P.push({x:r*Math.cos(a),y:r*Math.sin(a)});}}
else if(kind==="circle"){for(let i=0;i<96;i++){const a=i / 96*2*Math.PI;P.push({x:0.5*Math.cos(a),y:0.5*Math.sin(a)});}}
else if(kind==="square")P.push({x:-0.5,y:-0.5},{x:0.5,y:-0.5},{x:0.5,y:0.5},{x:-0.5,y:0.5});
else if(kind==="triangle")P.push({x:0,y:-0.433},{x:0.5,y:0.433},{x:-0.5,y:0.433});
else return null;
let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const p of P){x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
const k=1 / Math.max(x1-x0,y1-y0),cx=(x0+x1) / 2,cy=(y0+y1) / 2;
const sx=+(sh&&sh.sx)>0?+sh.sx:1,sy=+(sh&&sh.sy)>0?+sh.sy:1;
return P.map(p=>({x:(p.x-cx)*k*sx,y:(p.y-cy)*k*sy}));
}
const pathLW=sh=>Math.max(1,Math.min(7,+(sh&&sh.lw)||3));
function openMask(sh,mm){
const C=pathCurve(sh,mm),lw=pathLW(sh),pxmm=Math.min(0.1,Math.max(0.04,mm / 500)),pad=lw / 2+1;
if(!C)return{labels:new Int16Array(4).fill(-1),w:2,h:2,pxmm,C:null};
let ex=0,ey=0;for(const p of C){ex=Math.max(ex,Math.abs(p.x));ey=Math.max(ey,Math.abs(p.y));}
const w=Math.max(2,Math.ceil((2*ex+2*pad) / pxmm)),h=Math.max(2,Math.ceil((2*ey+2*pad) / pxmm)),labels=new Int16Array(w*h).fill(-1),cx=w*pxmm / 2,cy=h*pxmm / 2,r=0.3*lw;
for(let i=0;i+1<C.length||i===0&&C.length===1;i++){
const a={x:C[i].x+cx,y:C[i].y+cy},b=C[i+1]?{x:C[i+1].x+cx,y:C[i+1].y+cy}:a,vx=b.x-a.x,vy=b.y-a.y,L2=vx*vx+vy*vy;
const X0=Math.max(0,Math.floor((Math.min(a.x,b.x)-r) / pxmm)),X1=Math.min(w-1,Math.ceil((Math.max(a.x,b.x)+r) / pxmm)),Y0=Math.max(0,Math.floor((Math.min(a.y,b.y)-r) / pxmm)),Y1=Math.min(h-1,Math.ceil((Math.max(a.y,b.y)+r) / pxmm));
const e=L2?1.5*pxmm / Math.sqrt(L2):0;
for(let y=Y0;y<=Y1;y++)for(let x=X0;x<=X1;x++){const px=(x+0.5)*pxmm,py=(y+0.5)*pxmm,t0=L2?((px-a.x)*vx+(py-a.y)*vy) / L2:0;if(L2&&(t0<-e||t0>1+e))continue;const t=Math.max(0,Math.min(1,t0));if(Math.hypot(a.x+vx*t-px,a.y+vy*t-py)<=r)labels[y*w+x]=1;}
}
const n=C.length;if(n>=2)for(const[e,f]of[[C[0],C[Math.min(4,n-1)]],[C[n-1],C[Math.max(0,n-5)]]]){
const l=Math.hypot(e.x-f.x,e.y-f.y)||1,ux=(e.x-f.x) / l,uy=(e.y-f.y) / l,ex2=e.x+cx,ey2=e.y+cy,R2=2.5*r;
for(let y=Math.max(0,Math.floor((ey2-R2) / pxmm));y<=Math.min(h-1,Math.ceil((ey2+R2) / pxmm));y++)for(let x=Math.max(0,Math.floor((ex2-R2) / pxmm));x<=Math.min(w-1,Math.ceil((ex2+R2) / pxmm));x++){
const dx=(x+0.5)*pxmm-ex2,dy=(y+0.5)*pxmm-ey2;if(dx*ux+dy*uy>-0.05&&Math.hypot(dx,dy)<=R2)labels[y*w+x]=-1;}
}
return{labels,w,h,pxmm,C};
}
function digitizeOpen(sh,st,color){
const mm=Math.max(2,Math.min(400,+sh.mm||20)),d=+sh.d>0?+sh.d:1,lw=pathLW(sh),M=openMask(sh,mm),C=M.C;if(!C||C.length<2)return[];
const col=color||[0,0,0];
if(sh.line==="run"||sh.line==="bean"){
let pts=C;
if(sh.pin&&(sh.pin.start||sh.pin.end)){
const a=C[0],b=C[C.length-1],score=(u,v)=>(sh.pin.start?dist(u,sh.pin.start):0)+(sh.pin.end?3*dist(v,sh.pin.end):0);
if(score(b,a)<score(a,b)-0.1)pts=C.slice().reverse();
}
const r=runPath(pts,sh.line==="bean");return r?assemble([{color:col,label:1,type:"run",sets:[r]}],{...st,maxConnect:0}):[];
}
const cx=M.w*M.pxmm / 2,cy=M.h*M.pxmm / 2,cl=cumLen(C);if(!(cl[cl.length-1]>0.5))return[];
const sh2=q=>({x:q.x+cx,y:q.y+cy});
const P=[];for(const q of sh.pts||[]){if(!Array.isArray(q)||!isFinite(q[0])||!isFinite(q[1]))continue;const p={x:+q[0]*mm,y:+q[1]*mm,c:q[2]?1:0},l=P[P.length-1];if(l&&Math.hypot(p.x-l.x,p.y-l.y)<1e-6){l.c=l.c||p.c;continue;}P.push(p);}
const oc=P.slice(1,-1).filter(p=>p.c).map(sh2);
const r=digitizeOne({...M,C:undefined,layers:[{label:1,color:col,enabled:true,type:"satin",angle:"auto",drawnOnly:true}],
settings:{...st,satinSpacing:(st.satinSpacing||0.4) / d,knockdown:null,lines:null,shapeTypes:undefined,shapeMap:false,order:undefined,
...(sh.pin?{pin:{start:sh.pin.start?sh2(sh.pin.start):null,end:sh.pin.end?sh2(sh.pin.end):null}}:{}),
edits:[{add:true,label:1,pts:C.map(sh2),W:lw,a:0,b:0,w:1,oc}]}});
if(r.some(b=>b.stitches.some(q=>q.type==="stitch")))return r;
const segs=satinLine(C,{width:lw,spacing:(st.satinSpacing||0.4) / d,pull:st.pullComp,maxSatin:st.maxSatin||7,underlay:st.underlay!==false});
return segs.length?assemble([{color:col,label:1,type:"satin",sets:segs}],{...st,maxConnect:0}):[];
}
function shapeMask(kind,mm,sh){
if(kind==="path"&&sh&&sh.open){const M=openMask(sh,mm);return{labels:M.labels,w:M.w,h:M.h,pxmm:M.pxmm};}
const pxmm=Math.min(0.15,Math.max(0.05,mm / 300)),pad=1,O=shapeOutline(kind,sh,mm);
const stretch=kind==="path"||!!(O&&sh&&((+sh.sx>0&&+sh.sx!==1)||(+sh.sy>0&&+sh.sy!==1)));
let ex=0.5,ey=0.5;
if(stretch){ex=ey=0;for(const p of O||[]){ex=Math.max(ex,Math.abs(p.x));ey=Math.max(ey,Math.abs(p.y));}}
const w=Math.max(2,Math.ceil((2*ex*mm+2*pad) / pxmm)),h=stretch?Math.max(2,Math.ceil((2*ey*mm+2*pad) / pxmm)):w,labels=new Int16Array(w*h).fill(-1),c=w*pxmm / 2,cy=h*pxmm / 2;
if(O)polyEach(O.map(p=>({x:c+p.x*mm,y:cy+p.y*mm})),w,h,pxmm,i=>{labels[i]=1;});
else if(kind==="path")return{labels,w,h,pxmm};
else{
const t=Math.max(1.2,Math.min(3.5,mm*0.07)),R=mm / 2-t / 2,eye=Math.max(0.9,mm*0.065),sr=mm*0.27;
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
const X=(x+0.5)*pxmm-c,Y=(y+0.5)*pxmm-c,r=Math.hypot(X,Y);
let on=Math.abs(r-R)<=t / 2||Math.hypot(Math.abs(X)-mm*0.17,Y+mm*0.13)<=eye;
if(!on){const a=Math.atan2(Y,X);
if(a>Math.PI*0.2&&a<Math.PI*0.8)on=Math.abs(r-sr)<=t / 2;
else for(const e of[0.2,0.8])if(Math.hypot(X-sr*Math.cos(Math.PI*e),Y-sr*Math.sin(Math.PI*e))<=t / 2)on=true;}
if(on)labels[y*w+x]=1;
}
}
if(Array.isArray(sh&&sh.cut))for(const k of sh.cut){
if(!Array.isArray(k)||k.length<4||!k.every(v=>isFinite(v)))continue;
const ax=c+k[0]*mm,ay=cy+k[1]*mm,vx=(k[2]-k[0])*mm,vy=(k[3]-k[1])*mm;if(!(vx*vx+vy*vy>1e-12))continue;
for(let y=0;y<h;y++){const py=(y+0.5)*pxmm-ay;for(let x=0;x<w;x++)if(vx*py-vy*((x+0.5)*pxmm-ax)<0)labels[y*w+x]=-1;}
}
for(const H of shapeHoles(sh)){
const C=pathCurve({pts:H},mm);if(!C)continue;
polyEach(C.map(p=>({x:c+p.x,y:cy+p.y})),w,h,pxmm,i=>{labels[i]=-1;});
}
return{labels,w,h,pxmm};
}
const shapeHoles=sh=>sh&&!sh.open&&Array.isArray(sh.holes)?sh.holes.filter(H=>Array.isArray(H)&&H.length>=3):[];
const outlineW=sh=>Math.max(1,Math.min(7,+(sh&&sh.ow)||2));
function shapeCorners(kind,sh,mm,O){
if(kind==="path")return(sh.pts||[]).filter(q=>Array.isArray(q)&&q[2]&&isFinite(q[0])&&isFinite(q[1])).map(q=>({x:+q[0]*mm,y:+q[1]*mm}));
if(kind==="heart")return[O[0],O[60]];
if(kind==="circle")return[];
return O.slice();
}
function digitizeOutline(kind,sh,st,color,mm,d,M){
const O0=shapeOutline(kind,sh,mm);if(!O0)return null;
const O=O0.map(p=>({x:p.x*mm,y:p.y*mm})),ow=outlineW(sh),cx=M.w*M.pxmm / 2,cy=M.h*M.pxmm / 2,sh2=p=>({x:p.x+cx,y:p.y+cy});
const one=new Uint8Array(M.w*M.h);for(let i=0;i<one.length;i++)if(M.labels[i]===1)one[i]=1;
const D=distanceMap(one,M.w,M.h),pm=M.pxmm,lab=new Int16Array(M.w*M.h).fill(-1);
let dMax=0;for(let i=0;i<D.length;i++)if(one[i]&&D[i]>dMax)dMax=D[i];
const W=Math.max(1,Math.min(ow,0.8*dMax*pm));
for(let i=0;i<one.length;i++)if(one[i]){const r=D[i]*pm;if(r>=0.2*W&&r<=0.8*W)lab[i]=1;}
const Dat=(x,y)=>{const X=Math.floor(x / pm),Y=Math.floor(y / pm);return X<0||Y<0||X>=M.w||Y>=M.h?0:D[Y*M.w+X]*pm;};
const clip=(o,q)=>{
const L=dist(o,q);if(!(L>0))return q;const ux=(q.x-o.x) / L,uy=(q.y-o.y) / L,step=pm / 2;
let best=0,bt=0;
for(let t=step;t<=L;t+=step){const v=Dat(o.x+ux*t,o.y+uy*t);if(v>best){best=v;bt=t;}else if(t>0.3&&v<best-0.2){const tt=Math.min(L,bt+0.15);return{x:o.x+ux*tt,y:o.y+uy*tt};}}
return q;
};
const ring=(pts,oc,hole)=>({add:true,label:1,ring:1,hole:hole?1:0,pts,oc,W,a:0,b:0,w:1,clip});
const holes=shapeHoles(sh).map(H=>({H,C:pathCurve({pts:H},mm)})).filter(o=>o.C);
let messy=Array.isArray(sh.cut)&&sh.cut.length>0;
if(holes.length&&!messy){
const full=new Uint8Array(M.w*M.h),cnt=new Uint8Array(M.w*M.h);polyEach(O.map(sh2),M.w,M.h,pm,i=>{full[i]=1;});
for(const o of holes)polyEach(o.C.map(sh2),M.w,M.h,pm,i=>{if(!full[i]||cnt[i])messy=true;cnt[i]=1;});
}
let edits;
if(!messy){
edits=[ring(O.map(sh2),shapeCorners(kind,sh,mm,O).map(sh2),false)];
for(const o of holes)edits.push(ring(o.C.map(sh2),o.H.filter(q=>Array.isArray(q)&&q[2]).map(q=>sh2({x:+q[0]*mm,y:+q[1]*mm})),true));
}else{
edits=[];const idx=[];for(let i=0;i<one.length;i++)if(one[i])idx.push(i);
for(const P of maskLoops(idx,M.w,M.h,pm)){
const a=loopArea(P);if(Math.abs(a)<0.5)continue;
const Q=loopSmooth(loopResample(P,0.1),2,2),C=loopCorners(Q);
edits.push(ring(Q,Q.filter((_,i)=>C[i]),a<0));
}
if(!edits.length)return null;
}
return digitizeOne({labels:lab,w:M.w,h:M.h,pxmm:M.pxmm,layers:[{label:1,color:color||[0,0,0],enabled:true,type:"satin",angle:"auto",drawnOnly:true}],
settings:{...st,satinSpacing:(st.satinSpacing||0.4) / d,underlay:st.underlay!==false,knockdown:null,lines:null,shapeTypes:undefined,shapeMap:false,order:undefined,edits,
...(sh.pin?{pin:{start:sh.pin.start?sh2(sh.pin.start):null,end:sh.pin.end?sh2(sh.pin.end):null}}:{})}});
}
function columnRails(sh,mm){
const k=Math.max(2,Math.min(400,+mm||20)),A=[],B=[],a=Array.isArray(sh&&sh.pts)?sh.pts:[],b=Array.isArray(sh&&sh.p2)?sh.p2:[];
for(let i=0;i<Math.min(a.length,b.length);i++){const p=a[i],q=b[i];if(!Array.isArray(p)||!Array.isArray(q)||![p[0],p[1],q[0],q[1]].every(v=>isFinite(v)))continue;A.push([+p[0],+p[1],p[2]?1:0]);B.push([+q[0],+q[1],q[2]?1:0]);}
if(A.length<2)return null;
const ca=pathCurve({pts:A,open:1},k),cb=pathCurve({pts:B,open:1},k);if(!ca||!cb||ca.length<2||cb.length<2)return null;
return{A:ca,B:cb,rungs:A.map((p,i)=>[{x:p[0]*k,y:p[1]*k},{x:B[i][0]*k,y:B[i][1]*k}])};
}
function digitizeColumn(sh,st,color){
const mm=Math.max(2,Math.min(400,+sh.mm||20)),d=+sh.d>0?+sh.d:1,CR=columnRails(sh,mm);if(!CR)return[];
const col=color||[0,0,0],pairs=railPairs(CR.A,CR.B,CR.rungs,0.2),mid=pairs.map(([a,b])=>({x:(a.x+b.x) / 2,y:(a.y+b.y) / 2}));
if(mid.length<2)return[];
if(sh.line==="run"||sh.line==="bean"){
let pts=mid;
if(sh.pin&&(sh.pin.start||sh.pin.end)){
const a=mid[0],b=mid[mid.length-1],score=(u,v)=>(sh.pin.start?dist(u,sh.pin.start):0)+(sh.pin.end?3*dist(v,sh.pin.end):0);
if(score(b,a)<score(a,b)-0.1)pts=mid.slice().reverse();
}
const r=runPath(pts,sh.line==="bean");return r?assemble([{color:col,label:1,type:"run",sets:[r]}],{...st,maxConnect:0}):[];
}
let ex=0,ey=0;for(const[a,b]of pairs)for(const q of[a,b]){ex=Math.max(ex,Math.abs(q.x));ey=Math.max(ey,Math.abs(q.y));}
const pxmm=Math.min(0.1,Math.max(0.04,mm / 500)),w=Math.max(2,Math.ceil((2*ex+2) / pxmm)),h=Math.max(2,Math.ceil((2*ey+2) / pxmm)),cx=w*pxmm / 2,cy=h*pxmm / 2,labels=new Int16Array(w*h).fill(-1);
const sh2=q=>({x:q.x+cx,y:q.y+cy}),ins=([a,b])=>{const m={x:(a.x+b.x) / 2,y:(a.y+b.y) / 2};return[{x:m.x+(a.x-m.x)*0.6,y:m.y+(a.y-m.y)*0.6},{x:m.x+(b.x-m.x)*0.6,y:m.y+(b.y-m.y)*0.6}];};
for(let i=0;i+1<pairs.length;i++){const p=ins(pairs[i]),q=ins(pairs[i+1]);polyEach([p[0],q[0],q[1],p[1]].map(sh2),w,h,pxmm,j=>{labels[j]=1;});}
let W=0;for(const[a,b]of pairs)W+=dist(a,b);W /=pairs.length;
return digitizeOne({labels,w,h,pxmm,layers:[{label:1,color:col,enabled:true,type:"satin",angle:"auto",drawnOnly:true}],
settings:{...st,satinSpacing:(st.satinSpacing||0.4) / d,knockdown:null,lines:null,shapeTypes:undefined,shapeMap:false,order:undefined,
...(sh.pin?{pin:{start:sh.pin.start?sh2(sh.pin.start):null,end:sh.pin.end?sh2(sh.pin.end):null}}:{}),
edits:[{add:true,label:1,pts:mid.map(sh2),ra:CR.A.map(sh2),rb:CR.B.map(sh2),rr:CR.rungs.map(r=>r.map(sh2)),W,a:0,b:0,w:1}]}});
}
function digitizeShape(sh,st,color){
if(sh.kind==="path"&&sh.col)return digitizeColumn(sh,st,color);
if(sh.kind==="path"&&sh.open)return digitizeOpen(sh,st,color);
const kind=SHAPES.includes(sh.kind)?sh.kind:"circle",mm=Math.max(2,Math.min(400,+sh.mm||20)),d=+sh.d>0?+sh.d:1,M=shapeMask(kind,mm,sh),sat=kind==="smiley"||sh.line==="satin";
if(!M.labels.some(v=>v===1))return[];
if(sh.line==="outline"&&kind!=="smiley"){const r=digitizeOutline(kind,sh,st,color,mm,d,M);if(r&&r.some(b=>b.stitches.some(q=>q.type==="stitch")))return r;}
if(sh.line==="run"||sh.line==="bean"){
const idxs=components(M.labels.map(v=>v===1?1:0),M.w,M.h).map(c=>sh.line==="run"?Object.assign(c.idx.slice(),{run:true}):c.idx);
const cx=M.w*M.pxmm / 2,cy=M.h*M.pxmm / 2,sets=beanLines(idxs,M.w,M.h,M.pxmm,{}).map(v=>v[0].map(q=>({x:q.x-cx,y:q.y-cy})));
return assemble([{color:color||[0,0,0],label:1,type:"run",sets}],{...st,maxConnect:0});
}
let touched=false,ang=sat?"auto":"best";
if(kind==="path"||(kind!=="smiley"&&sh.line==="satin")){touched=true;
if(sat){const one=new Uint8Array(M.w*M.h);for(let i=0;i<one.length;i++)if(M.labels[i]===1)one[i]=1;
const D=distanceMap(one,M.w,M.h);let dm=0;for(let i=0;i<one.length;i++)if(one[i]&&D[i]>dm)dm=D[i];
if(2*dm*M.pxmm>8){let n=0,sx=0,sy=0,xx=0,yy=0,xy=0;
for(let y=0;y<M.h;y++)for(let x=0;x<M.w;x++)if(one[y*M.w+x]){n++;sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y;}
const mx=sx / n,my=sy / n,a=0.5*Math.atan2(2*(xy / n-mx*my),xx / n-mx*mx-(yy / n-my*my));
ang=((Math.round(a*180 / Math.PI+90)%180)+180)%180;}}}
if(sh.ang!=null&&isFinite(sh.ang)&&kind!=="smiley"){touched=true;ang=((Math.round(sh.ang)%180)+180)%180;}
let pins;
if(sh.pin){const c=components(M.labels.map(v=>v===1?1:0),M.w,M.h).sort((a,b)=>b.idx.length-a.idx.length)[0],i=c.idx[c.idx.length>>1],f=q=>q?{x:q.x / (M.w*M.pxmm)+0.5,y:q.y / (M.h*M.pxmm)+0.5}:undefined;
pins=[{label:1,x:(i%M.w+0.5) / M.w,y:(Math.floor(i / M.w)+0.5) / M.h,start:f(sh.pin.start),end:f(sh.pin.end),...(typeof ang==="number"?{angle:ang}:{})}];}
return digitizeOne({...M,layers:[{label:1,color:color||[0,0,0],enabled:true,type:sat?"satin":"fill",angle:ang,...(touched?{touched:true}:{})}],
settings:{...st,spacing:(st.spacing||0.25) / d,satinSpacing:(st.satinSpacing||0.4) / d,knockdown:null,lines:null,edits:undefined,shapeTypes:pins,shapeMap:false,order:undefined}});
}
function touching(pieces,runsOf,wi){
const near=new Map(),CELL=1,cellOf=(x,y)=>Math.floor(x / CELL)*65536+Math.floor(y / CELL);
const cellsOf=k=>{const out=new Set();for(const r of runsOf.get(k)){let a=null;for(const q of r.st){if(q.type!=="stitch"||q.ln){a=null;continue;}if(a){const n=Math.max(1,Math.ceil(Math.hypot(q.x-a.x,q.y-a.y) / 0.5));for(let j=0;j<=n;j++)out.add(cellOf(a.x+(q.x-a.x)*j / n,a.y+(q.y-a.y)*j / n));}else out.add(cellOf(q.x,q.y));a=q;}}return out;};
const free=pieces.filter(k=>!wi.has(k)&&k[0]!=="?");if(!free.length)return near;
const byLabel=new Map();
for(const k of pieces)if(wi.has(k)){const lb=runsOf.get(k)[0].b.label;let G=byLabel.get(lb);if(!G)byLabel.set(lb,G=new Map());for(const c of cellsOf(k)){let m=G.get(c);if(!m)G.set(c,m=new Set());m.add(k);}}
for(const k of free){
const G=byLabel.get(runsOf.get(k)[0].b.label);if(!G)continue;
const tally=new Map();
for(const c of cellsOf(k))for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const m=G.get(c+dx*65536+dy);if(m)for(const n of m)tally.set(n,(tally.get(n)||0)+1);}
let best=null,bn=2;for(const[n,v]of tally)if(v>bn){bn=v;best=n;}
if(best)near.set(k,best);
}
return near;
}
function tagPieceKeys(map,bands){
if(!map||!Array.isArray(map.shapes)||!map.shapes.length)return;
const by=new Map(),W=map.w||1,H=map.h||1,hm=H*(map.pxmm||0);
const bandOf=y=>{
if(!Array.isArray(bands)||bands.length<2||!(hm>0))return 0;
const yMM=y*hm;let best=0,bd=Infinity;
bands.forEach((b,i)=>{
if(!b)return;
const d=yMM<b[0]?b[0]-yMM:yMM>b[1]?yMM-b[1]:-1 / (1+Math.abs(yMM-(b[0]+b[1]) / 2));
if(d<bd){bd=d;best=i;}
});
return best;
};
map.shapes.forEach((r,i)=>{
if(!r||!r.bbox)return;
const lb=r.label??0,[bx0,by0,bx1,by1]=r.bbox;
const row=r._row!=null?r._row:bandOf((by0+by1) / 2);
if(r._row!=null)delete r._row;
const x0=bx0*W,y0=by0*H,x1=bx1*W,y1=by1*H;
if(!by.has(lb))by.set(lb,[]);
by.get(lb).push({i,r,x0,y0,x1,y1,cx:(x0+x1) / 2,cy:(y0+y1) / 2,bw:Math.max(1e-6,x1-x0),bh:Math.max(1e-6,y1-y0),row});
});
for(const[lb,list]of by){
const rows=new Map();
for(const it of list){if(!rows.has(it.row))rows.set(it.row,[]);rows.get(it.row).push(it);}
let pos=0;
for(const rIdx of[...rows.keys()].sort((a,b)=>a-b)){
const items=rows.get(rIdx).sort((a,b)=>a.cx-b.cx||a.cy-b.cy),n=items.length;
const rowH=Math.max(...items.map(it=>it.bh));
const par=items.map((_,k)=>k),find=k=>par[k]===k?k:(par[k]=find(par[k]));
for(let a=0;a<n;a++){
const p=items[a];let best=-1,bd=Infinity;
for(let b=0;b<n;b++){
if(a===b)continue;
const q=items[b];
const smallMark=p.bh<=0.55*q.bh&&(p.r.area||0)<=(q.r.area||0);
const equalPair=p.bh<=0.45*rowH&&q.bh<=0.45*rowH;
if(!smallMark&&!equalPair)continue;
const ovY=Math.min(p.y1,q.y1)-Math.max(p.y0,q.y0);
if(ovY>0.15*Math.min(p.bh,q.bh))continue;
const ovX=Math.min(p.x1,q.x1)-Math.max(p.x0,q.x0);
const maxH=Math.max(p.bh,q.bh);
const gapY=Math.max(0,Math.max(p.y0,q.y0)-Math.min(p.y1,q.y1));
if(ovX<=0||gapY>0.6*maxH)continue;
const dx=Math.abs(p.cx-q.cx);
if(dx>0.7*Math.max(p.bw,q.bw))continue;
if(dx<bd){bd=dx;best=b;}
}
if(best>=0)par[find(a)]=find(best);
}
const groups=new Map();
for(let k=0;k<n;k++){const g=find(k);if(!groups.has(g))groups.set(g,[]);groups.get(g).push(items[k]);}
const cols=[...groups.values()].map(col=>{
col.sort((a,b)=>a.cy-b.cy||a.cx-b.cx);
const tall=col.reduce((a,b)=>b.bh>a.bh?b:a,col[0]);
return{x:tall.cx,col};
}).sort((a,b)=>a.x-b.x);
for(const{col}of cols)for(const p of col)p.r.k="L"+lb+":"+pos++;
}
}
}
function qKeyAt(map,key){
const m= /^q([\d.]+),([\d.]+)$/.exec(key);if(!m||!map||!map.id)return null;
const w=map.w,h=map.h,X=Math.min(w-1,Math.floor(+m[1]*w)),Y=Math.min(h-1,Math.floor(+m[2]*h));
let best=-1,bd=Infinity;
for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
const x=X+dx,y=Y+dy;if(x<0||y<0||x>=w||y>=h)continue;
const id=map.id[y*w+x],d=dx*dx+dy*dy;if(id>=0&&d<bd){bd=d;best=id;}
}
return best>=0?"s"+best:null;
}
const runKey=q=>q.pk==null?null:q.rk?q.pk+"~"+q.rk:q.pk;
function tagRuns(blocks){
const n=new Map();
for(const b of blocks||[]){
const S=b.stitches||[],real=[];let last=null,cut=true,apK=null,apS=null;
S.forEach((q,i)=>{
if(q.type==="trim"||q.type==="jump"){cut=true;return;}
if(q.type!=="stitch"||q.ln||q.pk==null)return;
const k=q.pk;
if(!n.has(k))n.set(k,0);else if((cut||k!==last)&&!(q.ap&&apK===k&&apS===q.ap))n.set(k,n.get(k)+1);
q.rk=n.get(k);real.push(i);last=k;cut=false;apK=q.ap?k:null;apS=q.ap||null;
});
let ri=0,sawCut=false;
S.forEach((q,i)=>{
while(ri<real.length&&real[ri]<i){ri++;sawCut=false;}
if(q.type==="trim"||q.type==="jump")sawCut=true;
if(q.pk==null||(q.type==="stitch"&&!q.ln))return;
const nx=ri<real.length?S[real[ri]]:null,pv=ri>0?S[real[ri-1]]:null;
q.rk=!sawCut&&pv&&pv.pk===q.pk?pv.rk:nx&&nx.pk===q.pk?nx.rk:pv&&pv.pk===q.pk?pv.rk:n.get(q.pk)||0;
});
}
return blocks;
}
function orderPieces(blocks,order,o={}){
const map=o.map,want=[],seen=new Set();
for(const k of order||[]){
let key=typeof k==="string"?k:null;
const sm=key&& /~\d+$/.exec(key),suf=sm?sm[0]:"";if(sm)key=key.slice(0,-suf.length);
if(key&& /^p\d+$/.test(key)){const i=+key.slice(1),id=map&&map.id&&i<map.id.length?map.id[i]:-1;key=id>=0?"s"+id:null;}
else if(key&&key[0]==="L"){const i=map&&map.shapes?map.shapes.findIndex(r=>r&&r.k===key):-1;key=i>=0?"s"+i:null;}
else if(key&&key[0]==="q")key=qKeyAt(map,key);
if(key&&suf)key+=suf;
if(key&&!seen.has(key)){seen.add(key);want.push(key);}
}
if(!want.length||!blocks||!blocks.length)return blocks;
const runs=[],lastOf=new Map();
blocks.forEach((b,bi)=>{
const S=b.stitches;let end=S.length;if(end&&S[end-1].type==="trim")end--;
let r=null;
for(let i=0;i<end;i++){
const q=S[i];
const rk=runKey(q);
if(!r||(rk!=null&&rk!==r.key&&r.key!=null)){if(r&&rk!=null&&(xs=>xs.length&&xs[xs.length-1].ln)(r.st.filter(x=>x.type==="stitch"))&&(q.type==="trim"||(r.st.length&&r.st[r.st.length-1].type==="trim")))r.tied=true;r={bi,b,pk:q.pk!=null?q.pk:null,key:rk,st:[],idx:runs.length};runs.push(r);}
if(r.key==null&&rk!=null){r.key=rk;r.pk=q.pk;}
r.st.push(q);
}
if(r)lastOf.set(bi,r.idx);
});
if(runs.length<2)return blocks;
const pieces=[],runsOf=new Map();
for(const r of runs){const k=r.key==null?"?"+r.bi:r.key;r.key=k;if(!runsOf.has(k)){runsOf.set(k,[]);pieces.push(k);}runsOf.get(k).push(r);}
const wi=new Map(want.map((k,i)=>[k,i])),rank=new Map();let last=-1;
const near=touching(pieces,runsOf,wi);
const baseOf=k=>k.replace(/~\d+$/,"");
pieces.forEach((k,i)=>{if(wi.has(k)){last=Math.max(last,wi.get(k));rank.set(k,[wi.get(k),i]);}else if(k!==baseOf(k)&&wi.has(baseOf(k)))rank.set(k,[wi.get(baseOf(k))+0.25,i]);else rank.set(k,[Math.max(last,near.has(k)?wi.get(near.get(k)):-1)+0.5,i]);});
const seq=pieces.slice().sort((a,b)=>rank.get(a)[0]-rank.get(b)[0]||rank.get(a)[1]-rank.get(b)[1]);
const nseq=seq.flatMap(k=>runsOf.get(k));
if(nseq.every((r,i)=>r.idx===i))return blocks;
const OP=new Map(pieces.map((k,i)=>[k,i])),NP=new Map(seq.map((k,i)=>[k,i]));
const trimLong=o.trimLong??4,tieLen=o.tie||0.8;
const lock=(out,p,q,pk,line)=>{
const d=q?Math.hypot(q.x-p.x,q.y-p.y):0,ux=d?(q.x-p.x) / d:1,uy=d?(q.y-p.y) / d:0,L=Math.min(tieLen,Math.max(0.7,d)),jog=line?0:0.4;
const at=(x,y)=>out.push({x,y,type:"stitch",pk,ln:1,rk:p.rk});
const l=out[out.length-1];if(!(l&&l.type==="stitch"&&Math.abs(l.x-p.x)<1e-3&&Math.abs(l.y-p.y)<1e-3))at(p.x,p.y);
for(let i=0;i<2;i++){at(p.x+ux*L-uy*jog,p.y+uy*L+ux*jog);at(p.x+ux*L+uy*jog,p.y+uy*L-ux*jog);at(p.x,p.y);}
};
const lastSt=(A,from=A.length-1)=>{for(let i=from;i>=0;i--)if(A[i].type==="stitch")return i;return-1;};
const tieOffEnd=(out,pk)=>{const i=lastSt(out);if(i<0)return;let j=lastSt(out,i-1);while(j>=0&&Math.hypot(out[j].x-out[i].x,out[j].y-out[i].y)<0.05)j=lastSt(out,j-1);const k=j>=0?lastSt(out,j-1):-1;lock(out,out[i],j>=0?out[j]:null,pk,lineish(out.slice(Math.max(0,i-12),i+1).filter(q=>q.type==="stitch")));};
const hopTo=(out,E,N,pk,fresh,N2)=>{
const i=lastSt(out),P=i>=0?out[i]:null;
if(P&&!fresh&&(o.trimJumps||Math.hypot(E.x-P.x,E.y-P.y)>trimLong))out.push({x:P.x,y:P.y,type:"trim",pk,ln:1,rk:E.rk});
out.push({x:E.x,y:E.y,type:"jump",pk,ln:1,rk:E.rk});lock(out,E,N,pk,!N2||lineish([E,...N2]));
};
const CELL=0.25,gridFor=new Map(),cellOf=(x,y)=>Math.round(x / CELL)*65536+Math.round(y / CELL);
const cells=(list,G)=>{
for(const p of list)for(const r of runsOf.get(p)){
let a=null;
for(const q of r.st){
if(q.type!=="stitch"||q.ln){a=null;continue;}
if(a){const n=Math.max(1,Math.ceil(Math.hypot(q.x-a.x,q.y-a.y) / 0.2));for(let j=0;j<=n;j++)G.add(cellOf(a.x+(q.x-a.x)*j / n,a.y+(q.y-a.y)*j / n));}
a=q;
}
}
return G;
};
const crossGrid=k=>{
if(gridFor.has(k))return gridFor.get(k);
const ahead=seq.filter(p=>NP.get(p)<NP.get(k)&&OP.get(p)>OP.get(k));
let G=null;
if(ahead.length){const o0=cells([k],new Set()),own=new Set();for(const c of o0)for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++)own.add(c+dx*65536+dy);G={on:cells(ahead,new Set()),own};}
gridFor.set(k,G);return G;
};
const hits=(G,A,a,b)=>{
if(!G)return false;
const over=c=>G.on.has(c)&&!G.own.has(c);
for(let i=a;i<b;i++){
const q=A[i];if(q.type!=="stitch"||!q.travel)continue;
const p=i>0?A[i-1]:q,n=Math.max(1,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y) / 0.3));
for(let j=0;j<=n;j++)if(over(cellOf(p.x+(q.x-p.x)*j / n,p.y+(q.y-p.y)*j / n)))return true;
}
return false;
};
const lnRanges=A=>{const R=[];for(let i=0;i<A.length;i++)if(A[i].ln){let j=i;while(j<A.length&&A[j].ln)j++;R.push([i,j]);i=j;}return R;};
const res=[];let cur=null,prev=null,prevSg=null;
const close=()=>{
if(!cur)return;
if(prev&&lastOf.get(prev.bi)!==prev.idx&&!prev.tied&&!prevSg)tieOffEnd(cur.stitches,prev.pk);
const l=cur.stitches[cur.stitches.length-1];if(l)cur.stitches.push({x:l.x,y:l.y,type:"trim"});
if(cur.stitches.length)res.push(cur);cur=null;
};
const stage=r=>{for(const q of r.st)if(q.ap)return q.ap;return null;};
for(const r of nseq){
const sg=stage(r),fresh=!cur||cur.label!==r.b.label||(sg!==prevSg&&(sg==="tack"||sg==="cover"||prevSg==="place"||prevSg==="tack"))||(!!r.b.trimFirst&&(!prev||prev.bi!==r.bi));
if(fresh){close();const{stitches,knock,app,...rest}=r.b;cur={...rest,...(sg?{app:sg}:{}),stitches:[]};}
const A=r.st,G=crossGrid(r.key),R=lnRanges(A),lead=R.length&&R[0][0]===0?R[0]:null;
let keep=!fresh&&!!prev&&prev.idx+1===r.idx&&prev.bi===r.bi;
if(keep&&lead&&hits(G,A,lead[0],lead[1]))keep=false;
let from=0;
if(fresh&&sg){keep=true;from=A[0]&&A[0].type==="trim"?1:0;}
if(!keep){
const out=cur.stitches;
if(!fresh&&prev&&lastOf.get(prev.bi)!==prev.idx&&!prev.tied&&!prevSg)tieOffEnd(out,prev.pk);
from=lead?lead[1]:0;
const ei=lead?lastSt(A,lead[1]-1):-1,E=ei>=0?A[ei]:A.find(q=>q.type==="stitch");
if(!E){prev=r;prevSg=sg;continue;}
const ni=A.findIndex((q,i)=>i>=from&&q.type==="stitch"&&Math.hypot(q.x-E.x,q.y-E.y)>0.05);
hopTo(out,E,ni>=0?A[ni]:null,r.pk,!out.length,ni>=0?A.slice(ni,ni+12).filter(q=>q.type==="stitch"):null);
}
for(let i=from;i<A.length;i++){
const rg=G&&A[i].ln&&i>0?R.find(x=>x[0]===i):null;
if(rg&&hits(G,A,rg[0],rg[1])){
const ei=lastSt(A,rg[1]-1),ni=A.findIndex((q,k)=>k>=rg[1]&&q.type==="stitch");
if(ei>=rg[0]){tieOffEnd(cur.stitches,r.pk);hopTo(cur.stitches,A[ei],ni>=0?A[ni]:null,r.pk,false,ni>=0?A.slice(ni,ni+12).filter(q=>q.type==="stitch"):null);i=rg[1]-1;continue;}
}
cur.stitches.push(A[i]);
}
prev=r;prevSg=sg;
}
close();
for(const k of Object.keys(blocks))if(!/^\d+$/.test(k))res[k]=blocks[k];
return res;
}
function startEnd(blocks,o){
if(!o||!blocks||!blocks.length||(o.start!=="center"&&o.end!=="center"))return blocks;
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const b of blocks)for(const q of b.stitches)if(q.type==="stitch"){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y;}
if(!isFinite(x0))return blocks;
const dx=o.start==="center"?-(x0+x1) / 2:0,dy=o.start==="center"?-(y0+y1) / 2:0;
const out=blocks.map(b=>({...b,stitches:dx||dy?b.stitches.map(q=>({...q,x:q.x+dx,y:q.y+dy})):b.stitches.slice()}));
if(o.end==="center"){
const b=out[out.length-1],st=b.stitches,l=st[st.length-1];
if(l){if(l.type!=="trim")st.push({x:l.x,y:l.y,type:"trim"});if(Math.hypot(l.x,l.y)>0.05)st.push({x:0,y:0,type:"jump"});}
}
for(const k of Object.keys(blocks))if(!/^\d+$/.test(k))out[k]=blocks[k];
return out;
}
function drawnLayerOf({active,pxmm,w,h,labels}){
const drawnLayer=e=>{
const li0=active.findIndex(L=>L.label===e.label&&!L.vector),at=new Map(active.map((L,i)=>[L.label,i])),n=new Map();let N=0;
for(const q of Array.isArray(e.pts)?e.pts:[]){if(!q)continue;const x=Math.floor(+q.x / pxmm),y=Math.floor(+q.y / pxmm);if(!(x>=0&&y>=0&&x<w&&y<h))continue;N++;const i=at.get(labels[y*w+x]);if(i!=null&&!active[i].vector)n.set(i,(n.get(i)||0)+1);}
if(li0>=0&&(n.get(li0)||0)>=0.4*N)return li0;
let best=-1,bn=0;for(const[i,k]of n)if(k>bn){bn=k;best=i;}
return best>=0&&bn>=0.3*N?best:li0;
};
return drawnLayer;
}
function drawnLines({masks,w,h,active,pxmm,labels,st,cap,columns,editsUsed}){
const drawnBy=new Map(),drawnCut=masks.map(()=>null);
const cutAdd=(lj,M)=>{const D=drawnCut[lj]||(drawnCut[lj]=new Uint8Array(w*h));for(let i=0;i<M.length;i++)if(M[i])D[i]=1;};
const drawnLayer=drawnLayerOf({active,pxmm,w,h,labels});
if(!st._probe)(st.edits||[]).forEach((e,ei)=>{
if(!e||!e.add)return;
const li=drawnLayer(e);if(li<0)return;
const sp=cap?Math.min(st.satinSpacing||0.4,0.38):st.satinSpacing||0.4,maxS=cap?st.capSatin||Math.min(st.maxSatin||7,5.9):st.maxSatin||7;
const RG=e.ring?ringRails(e.pts,e.oc,e.W,sp / 2,maxS,!!e.hole,typeof e.clip==="function"?e.clip:null):null;if(e.ring&&!RG)return;
const LN=RG?{loop:RG.loop}:e.cl?(nodeList(e.nodes).length>=3?loopFromNodes(e.nodes,e.pts):null)||{pts:e.pts,loop:+e.cl===2?2:1}:null;
const r0=Array.isArray(e.rr)?rungRails(e.ra,e.rb,e.rr,sp / 2):RG?RG:LN?loopRails(LN.pts,e.W,sp / 2,maxS,LN.loop):Array.isArray(e.oc)?openRails(e.pts,e.oc,e.W,sp / 2,maxS):drawnRails(e.pts,e.W,sp / 2,maxS);if(!r0)return;
const cl=railLens(r0),len=cl[cl.length-1]||1;
const fit=LN||nodeList(e.nodes).length?{K:[],kf:1}:fitKnots(r0.map((r,i)=>({x:r.p.x,y:r.p.y,t:cl[i] / len,hw:r.tl*Math.max(0.3,Math.min(3,+e.w||1))})),knotList(e.knots));
const n0=columns.length;
const rails=editColumn(r0,false,{cols:{out:columns,edits:st.edits,used:editsUsed,label:active[li].label,moved:null},spacing:sp},null,{ed:LN?loopEd(e):e,ei,K:fit.K,kf:fit.kf,loop:LN?r0.loop:0});
if(rails.length<2)return;
if(LN)rails.loop=r0.loop;
rails.drawn=true;
for(let k=n0;k<columns.length;k++)columns[k].drawn=true;
const fp=new Uint8Array(w*h);
for(let i=0;i+1<rails.length;i++)polyEach([rails[i].L,rails[i+1].L,rails[i+1].R,rails[i].R],w,h,pxmm,j=>{fp[j]=1;});
if(e.st==="run"||e.st==="bean"){if(!drawnBy.has(li))drawnBy.set(li,[]);drawnBy.get(li).push({rails,fp,ei,cap,run:e.st});return;}
const inner=erode(fp,w,h,Math.max(1,Math.round(Math.max(0.3,(st.underlap??0.3)+0.1) / pxmm)));
let hwMax=0;for(const r of rails)hwMax=Math.max(hwMax,r.tl,r.tr);
const keep=new Uint8Array(w*h);let anyKeep=false;
for(const k of["a","b"]){
const T=e.to&&e.to[k];if(!T||!(+T.w>0)||!isFinite(+T.x)||!isFinite(+T.y))continue;
anyKeep=true;const R=Math.max(+T.w / 2,hwMax)+0.6,ring=[];for(let j=0;j<16;j++)ring.push({x:+T.x+R*Math.cos(j*Math.PI / 8),y:+T.y+R*Math.sin(j*Math.PI / 8)});
polyEach(ring,w,h,pxmm,j=>{keep[j]=1;});
}
masks.forEach((M,lj)=>{if(lj===li||active[lj].vector)return;const c=(lj>li?fp:inner).slice();if(anyKeep)for(let i=0;i<c.length;i++)if(keep[i])c[i]=0;for(let i=0;i<c.length;i++)if(c[i])M[i]=0;cutAdd(lj,c);});
cutAdd(li,fp);
if(!drawnBy.has(li))drawnBy.set(li,[]);
drawnBy.get(li).push({rails,fp,ei,cap});
});
return{drawnBy,drawnCut};
}
function travelGround(D,{mt,gone,layer,li,m}){
const{gw,gh,seam,h,w,f,masks,active,cut,pxmm,cell}=D,lat=D.laterOf[li].m;
const same=new Float32Array(gw*gh),allowed=new Float32Array(gw*gh),seamLb=seam&&seam.lb;
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
const i=y*w+x,c=((y / f)|0)*gw+((x / f)|0);
if(mt[i]&&!(gone&&gone[i])){same[c]++;allowed[c]++;continue;}
if(seamLb&&seamLb[i]>=0){if(seamLb[i]===layer.label){same[c]++;allowed[c]++;continue;}let later=false;for(let lj=li+1;lj<masks.length&&!later;lj++)later=active[lj].label===seamLb[i];if(later){allowed[c]++;continue;}}
if(lat[i])allowed[c]++;
}
const tu=D.sh&&D.sh.tuned&&D.sh.tuned[li];
if(tu)for(const t of tu)for(const i of t.idx){if(mt[i]||(gone&&gone[i]))continue;const c=(((i / w)|0) / f|0)*gw+((i%w) / f|0);same[c]++;allowed[c]++;}
const pic=!layer.vector&&!layer.isText;
const walls=pic&&(WALL.on===true||(WALL.on==="cut"&&!!cut));
let cutCell=null;
if(cut&&walls){
cutCell=new Uint8Array(gw*gh);
const usable=j=>!!(mt[j]||lat[j]);
const reach=Math.max(3,Math.ceil(1.0 / pxmm));
const cutOk=i=>{const x=i%w;let a=0,b=0;
for(let k=1;k<=reach&&!(a&1&&b&1);k++){if(x-k>=0&&usable(i-k))a|=1;if(x+k<w&&usable(i+k))b|=1;}
for(let k=1;k<=reach&&!(a&2&&b&2);k++){if(i-k*w>=0&&usable(i-k*w))a|=2;if(i+k*w<m.length&&usable(i+k*w))b|=2;}
return(a&b)!==0;};
for(let i=0;i<cut.m.length;i++)if(cut.m[i]){const c=(((i / w)|0) / f|0)*gw+((i%w) / f|0);cutCell[c]=1;if(cutOk(i))allowed[c]++;}
}else if(cut)for(let i=0;i<cut.m.length;i++)if(cut.m[i]){const c=(((i / w)|0) / f|0)*gw+((i%w) / f|0);allowed[c]=0;same[c]=0;}
const unitsMode=walls&&WALL.units;
const router=makeRouter(allowed,same,gw,gh,cell,f*f,walls,cutCell,walls&&!cut?WALL.minCover:0.45);
return{pic,unitsMode,router,walls};
}
function unitPhaser(D,{mt,li}){
const{w,h,pxmm,cut,laterOf,cap,cx}=D;
const layer=D.active&&D.active[li];
const cnM=layer?connectMask(D,layer):null;
const bx=w*pxmm,by=h*pxmm;
const inCn=cnM?p=>{
if(p.x<-1.5||p.y<-1.5||p.x>bx+1.5||p.y>by+1.5)return false;
const x=Math.max(0,Math.min(w-1,Math.floor(p.x / pxmm))),y=Math.max(0,Math.min(h-1,Math.floor(p.y / pxmm)));
return!!cnM[y*w+x];
}:null;
const cnMids=us=>{
const a=[];
for(const u of us)for(const sg of u.variants[0].segs){
const step=Math.max(1,Math.floor(sg.length / 24));
for(let k=0;k<sg.length;k+=step){
const p=sg[k];a.push(k+1<sg.length?{x:(p.x+sg[k+1].x) / 2,y:(p.y+sg[k+1].y) / 2}:p);
}
}
return a;
};
const unitPhases=(ul,pre,top,pos)=>{
const toUnit=(set,under)=>{
if(set.unit)return set;
const vs=[];
for(const v of set){
if(under)v.under=true;
vs.push({segs:[v]});
if(!v.noReverse){const r=v.slice().reverse();r.maxLen=v.maxLen;if(v.under)r.under=true;if(v.patch)r.patch=true;vs.push({segs:[r]});}
}
return{variants:vs,jo:set.jo,jT:set.jT,jW:set.jW,jE:set.jE,tg:set.tg,gk:set.gk};
};
const units=[];
for(const set of ul)units.push({u:toUnit(set,true),kind:"ul"});
for(const set of pre){const patch=set.unit||set.some(v=>v.patch);units.push({u:toUnit(set,!patch),kind:patch?"top":"ul"});}
for(const set of top)units.push({u:toUnit(set,false),kind:"top"});
for(const{u}of units)for(const v of u.variants){v.s=v.segs[0][0];const l=v.segs[v.segs.length-1];v.e=l[l.length-1];}
const compId=new Int32Array(w*h).fill(-1);
components(mt,w,h).forEach((c,ci)=>{for(const i of c.idx)compId[i]=ci;});
const near=(id,p,R=3)=>{
const x=Math.floor(p.x / pxmm),y=Math.floor(p.y / pxmm);
for(let r=0;r<=R;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h&&id[yy*w+xx]>=0)return id[yy*w+xx];
}
return-1;
};
const compOf=u=>{
if(u.jT)return near(compId,u.jT);
const votes=new Map();
const add=p=>{
const x=Math.floor(p.x / pxmm),y=Math.floor(p.y / pxmm);
if(x>=0&&y>=0&&x<w&&y<h){const id=compId[y*w+x];if(id>=0)votes.set(id,(votes.get(id)||0)+1);}
};
if(u.rails&&u.rails.length){
const step=Math.max(1,Math.floor(u.rails.length / 16));
for(let i=0;i<u.rails.length;i+=step)add(u.rails[i].p);
}else{
for(const sg of u.variants[0].segs){
if(sg.length===1){add(sg[0]);continue;}
const step=Math.max(1,Math.floor((sg.length-1) / 16));
for(let i=0;i+1<sg.length;i+=step)add({x:(sg[i].x+sg[i+1].x) / 2,y:(sg[i].y+sg[i+1].y) / 2});
}
}
if(votes.size){let best=-1,bn=0;for(const[id,n]of votes)if(n>bn){bn=n;best=id;}return best;}
let r=near(compId,u.variants[0].s);
if(r<0)r=near(compId,u.variants[0].s,Math.max(3,Math.ceil(1.5 / pxmm)));
return r;
};
const groups=new Map();let lone=0;
for(const it of units){
const r=it.u.gk!=null?-1:compOf(it.u);
const k=it.u.gk!=null?it.u.gk:r<0?"lone"+lone++:r;
if(!groups.has(k))groups.set(k,{ul:[],top:[],all:[]});
const g=groups.get(k);g[it.kind].push(it.u);
for(const v of it.u.variants)g.all.push(v.s,v.e);
if(!g.pts)g.pts=[];for(const sg of it.u.variants[0].segs)for(let q=0;q<sg.length;q+=4)g.pts.push(sg[q]);
}
const gs=[...groups.values()];
for(const g of gs){
const us=g.ul.concat(g.top);
for(const u of us){
if(!u.split)continue;
const R=u.rails,n=R.length,got=[];
for(const o2 of us){
if(o2===u)continue;
for(const v of o2.variants)for(const q of[v.s,v.e]){
let ix=-1,bd=Infinity;
for(let i=0;i<n;i++){const d=dist(R[i].p,q);if(d<bd){bd=d;ix=i;}}
const r=R[ix];
if(ix>3&&ix<n-4&&bd<=Math.max(r.tl,r.tr)+1.5&&!got.some(k=>Math.abs(k-ix)<6))got.push(ix);
}
}
got.sort((a,b)=>a-b);
for(const ix of got.slice(0,2))for(const v of u.split(ix)){v.s=v.segs[0][0];const l=v.segs[v.segs.length-1];v.e=l[l.length-1];u.variants.push(v);}
}
}
const gap=(P,Q)=>{let mn=Infinity;for(const a of P)for(const b of Q){const d=dist(a,b);if(d<mn)mn=d;}return mn;};
const box=g=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const p of g.all.concat(g.pts||[])){if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y;}return{g,x0,x1,y0,y1};};
if(inCn)for(const g of gs){const pts=cnMids(g.top.concat(g.ul));let k=0;for(const p of pts)if(inCn(p))k++;g.cn=pts.length>0&&k*2>=pts.length;}
const cnGs=inCn?gs.filter(g=>g.cn):[];
let clusters=null;
if(cut&&gs.length>2){
const cl=new Uint8Array(w*h),lm=laterOf[li].m;
for(let i=0;i<cl.length;i++)if(mt[i]||lm[i]||cut.m[i])cl[i]=1;
const cid=new Int32Array(w*h).fill(-1);
components(cl,w,h).forEach((c,ci)=>{for(const i of c.idx)cid[i]=ci;});
const byId=new Map();let solo=0;
for(const g of gs){let k=-1;for(const p of g.all){k=near(cid,p);if(k>=0)break;}const key=cnGs.length>=2&&g.cn?"cn":k<0?"s"+solo++:k;if(!byId.has(key))byId.set(key,[]);byId.get(key).push(g);}
if(byId.size<gs.length)clusters=[...byId.values()].map(list=>({list,all:list.flatMap(g=>g.all)}));
}
const out=[];
if(clusters){
const co=cap?capOrder(clusters.map(box),cx,false).map(b=>b.g):tourOrder(clusters,pos,gap);
for(const c of co)out.push(c.list.flatMap(g=>g.ul),c.list.flatMap(g=>g.top));
}else{
if(cap&&!cut){
const ubox=u=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,sy=0,n=0;for(const sg of u.variants[0].segs)for(let k=0;k<sg.length;k+=3){const p=sg[k];if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y;sy+=p.y;n++;}return{x0,y0,x1,y1,my:n?sy / n:(y0+y1) / 2};};
const items=[];
for(const g of gs){
const b=box(g),n=g.ul.length+g.top.length;
const cols=g.top.filter(u=>u.rails).length;
if(n<3||cols<3||b.x1-b.x0<30||b.x0>=cx-8||b.x1<=cx+8){items.push({...b,cn:!!g.cn,ul:g.ul,top:g.top});continue;}
const us=g.ul.map(u=>({u,k:"ul",...ubox(u)})).concat(g.top.map(u=>({u,k:"top",...ubox(u)})));
const outSeg=sg=>!sg.under&&sg.length>1?Math.abs(sg[0].x-cx)<=Math.abs(sg[sg.length-1].x-cx)+0.5:true;
const outward=u=>{if(!u.rails)return u;const keep=u.variants.filter(v=>Math.abs(v.s.x-cx)<=Math.abs(v.e.x-cx)+0.5&&v.segs.every(outSeg));return keep.length?{...u,variants:keep}:u;};
const side=it=>it.x0<cx-1&&it.x1>cx+1?0:(it.x0+it.x1) / 2<cx?1:2;
const sideOf=new Map(us.map(it=>[it,side(it)]));
for(const it of us)if(it.u.jo){const t=us.find(o=>o!==it&&o.k==="top"&&o.u.tg&&o.u.tg.some(id=>it.u.jo.includes(id)));if(t)sideOf.set(it,sideOf.get(t));}
const groupsOf=[[],[],[]];for(const it of us)groupsOf[sideOf.get(it)].push(it);
const seq=[];
for(const list of groupsOf)seq.push(list.filter(i=>i.k==="ul").map(i=>i.u),list.filter(i=>i.k==="top").map(i=>outward(i.u)));
items.push({...b,grp:g,cn:!!g.cn,seq});
}
const cnItems=inCn?items.filter(it=>it.cn):[];
const bandSeq=cnItems.length>=2&&cnItems.length<items.length
?capBands(items.filter(it=>!it.cn).concat([{x0:Math.min(...cnItems.map(i=>i.x0)),x1:Math.max(...cnItems.map(i=>i.x1)),y0:Math.min(...cnItems.map(i=>i.y0)),y1:Math.max(...cnItems.map(i=>i.y1)),cnSeq:capBands(cnItems,cx)}]),cx).flatMap(it=>it.cnSeq||[it])
:capBands(items,cx);
for(const it of bandSeq){
if(it.seq)out.push(...it.seq);
else out.push(it.ul,it.top);
}
}else{
let order;
if(cnGs.length>=2&&cnGs.length<gs.length){
const other=gs.filter(g=>!g.cn);
const cnWrap={cnList:cnGs,all:cnGs.flatMap(g=>g.all),pts:cnGs.flatMap(g=>g.pts||[])};
const topOrd=cap?capOrder(other.concat([cnWrap]).map(box),cx,false).map(b=>b.g):tourOrder(other.concat([cnWrap]),pos,gap);
order=[];
for(const item of topOrd){
if(item!==cnWrap){order.push(item);continue;}
const prev=order.length?order[order.length-1]:null;
const anch=prev&&prev.all.length?prev.all[prev.all.length-1]:pos;
order.push(...(cap?capOrder(cnGs.map(box),cx,false).map(b=>b.g):tourOrder(cnGs,anch,gap)));
}
}else{
order=cap?capOrder(gs.map(box),cx,false).map(b=>b.g):tourOrder(gs,pos,gap);
}
for(const g of order)out.push(g.ul,g.top);
}
}
const isLine=u=>u.variants.some(v=>v.segs.some(sg=>sg.line));
const res=out.flatMap(ph=>{const ln=ph.filter(isLine);return ln.length&&ln.length<ph.length?[ph.filter(u=>!isLine(u)),ln]:[ph];}).filter(ph=>ph.length);
if(inCn&&res.length>1){
const samplePts=pts=>pts.length<=48?pts:pts.filter((p,i)=>i%Math.ceil(pts.length / 48)===0);
const phPts=ph=>{const a=[];for(const u of ph)for(const sg of u.variants[0].segs)for(let k=0;k<sg.length;k+=4)a.push(sg[k]);return samplePts(a.length?a:ph.flatMap(u=>u.variants.flatMap(v=>[v.s,v.e])));};
const phCn=ph=>{const pts=cnMids(ph);let k=0;for(const p of pts)if(inCn(p))k++;return pts.length>0&&k*2>=pts.length;};
const isUl=ph=>ph.every(u=>u.variants.every(v=>v.segs.every(sg=>sg.under)));
const nearPt=(pts,p)=>{let bd=Infinity,ep=null;for(const q of pts){const d=dist(p,q);if(d<bd){bd=d;ep=q;}}return ep;};
const faceEnd=(v,ep)=>{
if(!ep||!v||!v.segs||!v.segs.length)return v;
const li=v.segs.length-1,s=v.segs[li];
if(!s||!s.rs||!s.satinPass||s.length<2||dist(s[s.length-2],ep)+0.3>=dist(s[s.length-1],ep))return v;
const s2=s.satinPass(s.rs,1);s2.col=s.col;
const segs=v.segs.slice();segs[li]=s2;
if(li>0&&segs[li-1]&&segs[li-1].under&&segs[li-1].length){
const pr=segs[li-1].slice();pr.under=true;pr.maxLen=segs[li-1].maxLen;pr[pr.length-1]=s2[0];segs[li-1]=pr;
}
return{...v,segs,s:segs[0][0],e:s2[s2.length-1]};
};
const orientUnits=(ph,target,isExit)=>{
if(!target.length)return;
for(const u of ph){
if(!u.variants||!u.variants.length)continue;
if(u.loopAt&&u.loopRails&&u.loopRails.length){
let ix=-1,bd=Infinity,ep=null;
u.loopRails.forEach((r,i)=>{for(const q of target){const d=dist(r.p,q);if(d<bd){bd=d;ix=i;ep=q;}}});
if(ix>=0){
const v=u.loopAt(ix);
const add=v.variants.map(w=>{w.s=w.segs[0][0];const l=w.segs[w.segs.length-1];w.e=l[l.length-1];return isExit?faceEnd(w,ep):w;});
u.variants=u.variants.concat(add);
}
}
if(u.split&&u.rails&&u.rails.length>6){
let ix=-1,bd=Infinity,ep=null;
u.rails.forEach((r,i)=>{for(const q of target){const d=dist(r.p,q);if(d<bd){bd=d;ix=i;ep=q;}}});
if(ix>2&&ix<u.rails.length-3&&ep){
const dEnd=Math.min(dist(u.rails[0].p,ep),dist(u.rails[u.rails.length-1].p,ep));
if(bd+1.5<dEnd){
const vs=u.split(ix,isExit?ep:null);
for(const k of(isExit?[0,1]:[2,3])){
const v=vs[k];if(!v)continue;
const i0=v.segs.findIndex(q=>!q.under),m=i0<0?[]:v.segs.slice(i0).flat();
if(m.length){m.maxLen=Math.max(...v.segs.slice(i0).map(q=>q.maxLen||0))||undefined;v.segs=v.segs.slice(0,i0).concat([m]);}
v.s=v.segs[0][0];const l=v.segs[v.segs.length-1];v.e=l[l.length-1];
u.variants.push(v);
}
}
}
}
if(isExit)u.variants=u.variants.map(v=>faceEnd(v,nearPt(target,v.e)));
}
};
const flags=res.map(phCn),pts=res.map(phPts);
for(let i=0;i+1<res.length;i++){
if(!flags[i]||!flags[i+1]||isUl(res[i]))continue;
orientUnits(res[i],pts[i+1],true);
orientUnits(res[i+1],pts[i],false);
res[i].cnNext=pts[i+1];
}
}
return res;
};
return unitPhases;
}
function capLetters(D,{layer,segs}){
const{cx}=D;
const letters=layer.vector.letters;
const box=list=>{let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const l of list)for(const sg of l.segs)for(const q of sg){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y;}return{x0,x1,y0,y1};};
const sample=l=>{const o=[];for(const sg of l.segs)for(let k=0;k<sg.length;k+=2)o.push(sg[k]);return o;};
const touch=(A,B)=>{const a=sample(A),bb=sample(B),ba=box([B]);let n=0;for(const p of a){if(p.x<ba.x0-1||p.x>ba.x1+1||p.y<ba.y0-1||p.y>ba.y1+1)continue;for(const q of bb)if(Math.abs(p.x-q.x)<0.6&&Math.abs(p.y-q.y)<0.6&&++n>=3)return true;}return false;};
const words=[];
letters.forEach((l,i)=>{if(l.word||!words.length)words.push([]);if(l.segs.length)words[words.length-1].push({l,i});});
for(let k=words.length-1;k>=0;k--)if(!words[k].length)words.splice(k,1);
const items=[];
for(const wd of words){
let pairs=0,joins=0;wd.forEach((it,k)=>{if(k){pairs++;if(touch(wd[k-1].l,it.l))joins++;}});
const joined=layer.script!==undefined?!!layer.script&&wd.length>1:pairs>0&&joins>=Math.max(1,Math.ceil(pairs*0.5));
if(joined){
const bx=wd.map(it=>box([it.l])),off=b=>b.x1<cx?cx-b.x1:b.x0>cx?b.x0-cx:0;
let k=0;bx.forEach((b,j)=>{if(off(b)<off(bx[k]))k=j;});
items.push({list:wd.slice(k).concat(wd.slice(0,k).reverse().map(it=>({...it,cut:true}))),...box(wd.map(it=>it.l))});
}
else for(const it of wd)items.push({list:[it],...box([it.l])});
}
segs=[];
let prev=null;
for(const item of capOrder(items,cx,true))item.list.forEach((it,j)=>{
const l=it.l,adjacent=prev&&((it.i===prev.i+1&&!l.word)||(it.i===prev.i-1&&!prev.l.word));
l.segs.forEach(q=>{q.letterStart=false;q.wordStart=false;});
l.segs.forEach(q=>{q.cut=false;});
if(l.segs[0]){l.segs[0].letterStart=true;l.segs[0].wordStart=it.cut||(item.list.length>1?j===0&&!adjacent:!adjacent);l.segs[0].cut=!!it.cut;}
segs.push(...l.segs);prev=it;
});
joinFirst(segs,true);
return segs;
}
function tunedParts(D,{li,m,picSatin,unitsMode}){
const{sh,w,h,drawnCut,st,cut,seam,laterOf,earlierOf,underlap,pxmm,cap}=D;
const tunedSets=[];
for(const t of(sh.tuned&&sh.tuned[li])||[]){
const one=new Uint8Array(w*h);for(const i of t.idx)one[i]=1;
if(drawnCut[li]){const D=drawnCut[li];let k=0;for(const i of t.idx)if(D[i])one[i]=0;else k++;if(!k)continue;}
const o=t.o,dens=Math.max(0.5,Math.min(2,+o.dens||1)),ulOn=o.ul!=null?!!o.ul:!!st.underlay,pl=o.pull!=null&&isFinite(+o.pull)?Math.max(0,Math.min(1,+o.pull)):null;
const ang=o.angle!=null&&isFinite(+o.angle)?(((+o.angle)%180)+180)%180:null;
let tul=[],ttop=[],alt=null;
if(t.kind==="fill"){
const ear=earlierOf&&earlierOf[li];
const dc=drawnCut[li];
const sewGuard=i=>!!((dc&&dc[i])||(seam&&seam.m[i])||(ear&&(ear.seen&&(ear.seen[i]=1),ear.m[i])));
const pinGuard=i=>!!(sewGuard(i)||(cut&&cut.m[i]));
const fillOne=closeFillPinholes(one,w,h,pxmm,{guard:pinGuard,sewGuard,later:laterOf&&laterOf[li]});
const sp=Math.max(FILL.minSpacing,st.spacing / dens),fo={spacing:sp,stitchLen:st.stitchLen,pull:pl!=null?pl:st.pullComp,cut,seam,later:laterOf[li],underlap,self:{m,w,h,pxmm}};
const um=ulOn?ulErode(fillOne,w,h,pxmm):null;
const ulAt=a=>um?fillStitches(um,w,h,pxmm,{angle:a,spacing:ulSpacing(sp),stitchLen:ULK.len,pull:0}):[];
let a=ang==null?90:ang,ua=a+90;
const useTree=!!(unitsMode&&!cap&&!o.start&&!o.end&&!st.pin&&WALL.tree);
if(ang==null&&!cap){const b=bestFill(fillOne,w,h,pxmm,{...fo,underlay:ulOn,prefer:45,tree:useTree});ttop=b.top;tul=b.under;if(b.chosen.length===1){a=b.chosen[0];ua=null;}else a=null;}
else if(useTree){ttop=treeFill(fillOne,w,h,pxmm,{...fo,angle:a,underlay:ulOn});tul=[];}
else{ttop=seamFill(fillOne,w,h,pxmm,{...fo,angle:a});tul=ulAt(ua);}
if((o.start||o.end)&&a!=null)alt={top:fillStitches(fillOne,w,h,pxmm,{...fo,angle:a+180}),uls:ulOn?[ua==null?ulAt(a+90):null,ulAt((ua==null?a+90:ua)+180),ulAt(a+45),ulAt(a+225),ulAt(a+135),ulAt(a+315)]:[]};
}else if(t.kind==="stroke"&&ang==null){
const r=strokeSatin(one,w,h,pxmm,{...picSatin,spacing:picSatin.spacing / dens,underlay:ulOn,...(pl!=null?{pull:pl}:{})});
ttop=r.top;tul=r.pre;
}else{
let dmax=0;const Db=distanceMap(one,w,h);for(const i of t.idx)if(Db[i]>dmax)dmax=Db[i];
const W=2*dmax*pxmm;
ttop=satinStitches(one,w,h,pxmm,{angle:ang==null?"auto":ang,spacing:picSatin.spacing / dens,pull:pl!=null?pl:picPull(W,cap,picSatin.pull),cut,seam,width:Math.max(1,W),underlay:ulOn,maxSatin:picSatin.maxSatin,pic:true});
}
const P=q=>q&&isFinite(q.x)&&isFinite(q.y)?{x:q.x*w*pxmm,y:q.y*h*pxmm}:null;
if(ttop.length||tul.length)tunedSets.push({ul:tul,top:ttop,start:P(o.start),end:P(o.end),alt});
}
return tunedSets;
}
function pinnedParts(){
const tul=[],ttop=[],whole=[];
const isU=q=>q&&!Array.isArray(q)&&q.unit&&q.variants;
const plan=(t,uls0,tops0)=>{
const X=t.end?[t.end]:null;
const uls=uls0.filter(q=>!isU(q)),tops=tops0.filter(q=>!isU(q)),units=uls0.concat(tops0).filter(isU);
if(units.length){
const out=planSeq(uls.concat(tops),t.start,null,12,1).filter(q=>q.length>1);
let at=out.length?out[out.length-1][out[out.length-1].length-1]:t.start,left=units.slice();
while(left.length){
let bi=0,bv=null,bd=Infinity;
left.forEach((u,i)=>u.variants.forEach(v=>{const f=v.segs[0]&&v.segs[0][0],l=v.segs[v.segs.length-1],e=l&&l[l.length-1];if(!f)return;
const d=(at?dist(at,f):0)+(left.length===1&&t.end&&e?3*dist(e,t.end):0);if(d<bd){bd=d;bi=i;bv=v;}}));
if(!bv)break;out.push(...bv.segs);const l=bv.segs[bv.segs.length-1];at=l[l.length-1];left.splice(bi,1);
}
const segs=out.filter(q=>q&&q.length>1);if(!segs.length)return null;
const e=segs[segs.length-1][segs[segs.length-1].length-1];
return{segs,score:(t.start?dist(segs[0][0],t.start):0)+(t.end?3*dist(e,t.end):0)};
}
return pinPlan(uls,tops,t.start,X,!!t.end);
};
return{tul,ttop,plan,whole};
}
function strokeColumns(D,{sm,pic,drawn,picSatin,cols,unitsMode}){
const{cut,w,h,pxmm,st,seam,cap}=D;
const words=sm&&pic&&!cut?textMask(sm,w,h,pxmm):null;
let dRest=drawn,dText=[];
if(words&&drawn){dRest=[];for(const d of drawn){let a=0,b=0;for(let i=0;i<d.fp.length;i++)if(d.fp[i]){if(words.text[i])a++;else if(words.rest[i])b++;}(a>b?dText:dRest).push(d);}}
let stroke=sm||drawn
?strokeSatin(words?words.rest:sm||new Uint8Array(w*h),w,h,pxmm,{...(pic?picSatin:{cols,spacing:st.satinSpacing||0.4,pull:st.pullComp,cut,seam,units:unitsMode,underlay:st.underlay,maxSatin:st.maxSatin||7,shapeMax:7,fillSpacing:st.spacing}),drawn,drawnSew:dRest})
:null;
if(words){
const lt=strokeSatin(words.text,w,h,pxmm,{cols,spacing:st.satinSpacing||0.4,pull:st.pullComp,cut,seam,units:false,underlay:st.underlay,maxSatin:cap?st.capSatin||Math.min(st.maxSatin||7,5.9):st.maxSatin||7,shapeMax:cap?5.9:7,fillSpacing:st.spacing,drawn,drawnSew:dText});
stroke={top:stroke.top.concat(lt.top),pre:stroke.pre.concat(lt.pre)};
}
return stroke;
}
function fillPieces(D,{fm,li,self,best,fillAngle,stroke,drawnRun,am,layer,bm,picSatin,unitsMode}){
const{cap,cx,pxmm,w,h,st,cut,seam,laterOf,underlap,sh,drawnCut,labels,lkey}=D;
const capFill=cap&&!!fm;
const halves=(mm,ov)=>{
const C=Math.round(cx / pxmm),e=Math.round(ov / pxmm),A=new Uint8Array(w*h),B=new Uint8Array(w*h);
for(let i=0;i<mm.length;i++)if(mm[i]){const x=i%w;if(x<C+e)A[i]=1;if(x>=C-e)B[i]=1;}
return[A,B];
};
const capSp=st.spacing;
const fixedTree=!!fm&&!capFill&&!best&&unitsMode&&!st.pin&&!st._probe&&WALL.tree;
const fillTop=!fm?[]:capFill?capDirect(halves(fm,Math.max(0.5,1.5*capSp)).flatMap(hm=>seamFill(hm,w,h,pxmm,{angle:90,spacing:capSp,stitchLen:st.stitchLen,pull:st.pullComp,cut,seam,later:laterOf[li],underlap,phase:-cx,self})),cx)
:best?best.top:fixedTree?treeFill(fm,w,h,pxmm,{angle:fillAngle,spacing:st.spacing,stitchLen:st.stitchLen,pull:st.pullComp,cut,seam,underlay:st.underlay,later:laterOf[li],underlap,self})
:seamFill(fm,w,h,pxmm,{angle:fillAngle,spacing:st.spacing,stitchLen:st.stitchLen,pull:st.pullComp,cut,seam,later:laterOf[li],underlap,self});
const top=fillTop.concat(stroke?stroke.top:[]);
for(const d of drawnRun){const M=d.rails.map(r=>r.p),r=runPath(rails2line(M,d.rails),d.run==="bean"?1:0);if(r&&r.length>1){const rv=r.slice().reverse();r.maxLen=rv.maxLen=RUN.len+0.6;r.drawn=rv.drawn=true;top.push(d.rails.loop?[r]:[r,rv]);}}
if(sh.bean&&sh.bean[li]&&sh.bean[li].length){
const tracedItem=!drawnCut[li]?sh.bean[li].find(idx=>idx&&idx.traced):null;
if(tracedItem)top.push(...tracedLines(tracedItem.traced,!tracedItem.run,cap?{cx}:null));
else{
const bl=drawnCut[li]?sh.bean[li].map(idx=>Object.assign(idx.filter(i=>!drawnCut[li][i]),{run:idx.run,auto:idx.auto})):sh.bean[li];
const hand=bl.filter(idx=>!idx.auto),auto=bl.filter(idx=>idx.auto);
if(hand.length)top.push(...beanLines(hand,w,h,pxmm,{}));
if(auto.length)top.push(...runLines(auto,w,h,pxmm,cap?{cx}:null));
}
}
if(am)top.push(...satinStitches(am,w,h,pxmm,{angle:+layer.angle,spacing:st.satinSpacing||0.4,pull:st.pullComp,cut,seam,width:Math.max(1,typicalWidth(labels,w,h,layer.label,pxmm,lkey())),underlay:st.underlay,maxSatin:st.maxSatin||7}));
let ul=[];
if(capFill){
if(st.underlay){const um=ulErode(fm,w,h,pxmm),us=ulSpacing(capSp);ul=capDirect(halves(um,0).flatMap(hm=>fillStitches(hm,w,h,pxmm,{angle:0,spacing:us,stitchLen:ULK.len,pull:0,phase:0})),cx);}
}
else if(best)ul=best.under;
else if(fixedTree)ul=[];
else if(st.underlay&&fm){
const um=ulErode(fm,w,h,pxmm);
ul=fillStitches(um,w,h,pxmm,{angle:fillAngle+90,spacing:ulSpacing(st.spacing),stitchLen:ULK.len,pull:0});
}
if(bm){
for(const comp of components(bm,w,h)){
const one=new Uint8Array(w*h);for(const i of comp.idx)one[i]=1;
let dmax=0;const Db=distanceMap(one,w,h);for(const i of comp.idx)if(Db[i]>dmax)dmax=Db[i];
const W=2*dmax*pxmm,wideUl=st.underlay&&W>=3.5;
top.push(...satinStitches(one,w,h,pxmm,{angle:"auto",spacing:picSatin.spacing,pull:picPull(W,cap,picSatin.pull),cut,seam,width:Math.max(1,W),underlay:st.underlay&&!wideUl,maxSatin:picSatin.maxSatin,pic:true}));
if(wideUl){
const um=erode(one,w,h,Math.max(1,Math.round(0.5 / pxmm)));
ul.push(...fillStitches(um,w,h,pxmm,{angle:longAxis(comp,w),spacing:ULK.blob,stitchLen:3,pull:0}));
}
}
}
return{top,ul};
}
function shapeClusters(D,{pic,gs,li,mt,clusters}){
const{cut,w,h,laterOf,pxmm}=D;
if(pic&&cut&&gs.length>2){
const cl=new Uint8Array(w*h),lm=laterOf[li].m;
for(let i=0;i<cl.length;i++)if(mt[i]||lm[i]||(cut&&cut.m[i]))cl[i]=1;
const cid=new Int32Array(w*h).fill(-1);
components(cl,w,h).forEach((c,ci)=>{for(const i of c.idx)cid[i]=ci;});
const idOf=g=>{for(const p of g.all){const x=Math.floor(p.x / pxmm),y=Math.floor(p.y / pxmm);for(let r=0;r<=3;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h&&cid[yy*w+xx]>=0)return cid[yy*w+xx];}}return-1;};
const byId=new Map();let solo=0;
for(const g of gs){const k=idOf(g),key=k<0?"s"+solo++:k;if(!byId.has(key))byId.set(key,[]);byId.get(key).push(g);}
if(byId.size>1&&byId.size<gs.length)clusters=[...byId.values()].map(list=>({list,entry:list.flatMap(g=>g.entry),all:list.flatMap(g=>g.all)}));
}
return clusters;
}
function areaSegs(D,{layer,mt,router,ul,pre,top,segs,tunedSets,pic,li,pos}){
const{w,h,pxmm,cap,cx,areaPts}=D;
const groups=new Map();
let lone=0;
const compId=new Int32Array(w*h).fill(-1);
if(!layer.reading)components(mt,w,h).forEach((c,ci)=>{for(const i of c.idx)compId[i]=ci;});
const shapeOf=p=>{
const x=Math.floor(p.x / pxmm),y=Math.floor(p.y / pxmm);
for(let r=0;r<=3;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h&&compId[yy*w+xx]>=0)return compId[yy*w+xx];
}
return-1;
};
const add=(set,kind)=>{
const at=set.dAt||set[0][0],r=layer.reading?router.regionOf(at):shapeOf(at),k=r<0?"lone"+lone++:r;
if(!groups.has(k))groups.set(k,{ul:[],top:[]});
groups.get(k)[kind].push(set);
};
ul.forEach(s=>add(s,"ul"));pre.forEach(s=>add(s,"ul"));top.forEach(s=>add(s,"top"));
const gs=[...groups.values()];segs=[];
for(const t of tunedSets)gs.push({ul:t.ul,top:t.top,start:t.start,end:t.end});
const ends=sets=>{const e=[];for(const set of sets)for(const v of set)e.push(v[0],v[v.length-1]);return e;};
const entries=sets=>{const e=[];for(const set of sets){const v=set[0];if(v.walk)e.push(...v);else for(const x of set)e.push(x[0],x[x.length-1]);}return e;};
gs.forEach(g=>{g.entry=g.start?[g.start]:entries(g.ul.length?g.ul:g.top);g.all=ends(g.ul.concat(g.top));if(g.end)g.all.push(g.end);});
const gap=(P,Q)=>{let m=Infinity;for(const p of P)for(const q of Q){const d=dist(p,q);if(d<m)m=d;}return m;};
let order=[];
const box=g=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const p of g.all){if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y;}return{g,x0,x1,y0,y1};};
let clusters=null;
clusters=shapeClusters(D,{pic,gs,li,mt,clusters});
if(clusters){
const co=cap?capOrder(clusters.map(box),cx,false).map(b=>b.g):tourOrder(clusters,pos,gap);
let from=pos;
for(const c of co){const inner=tourOrder(c.list,from,gap);order.push(...inner);const lg=inner[inner.length-1];from=lg.all[lg.all.length-1]||from;}
}
else if(cap){
order=capOrder(gs.map(box),cx,!!layer.reading).map(b=>b.g);
}
else if(layer.reading)order=readingOrder(gs);
else order=tourOrder(gs,pos,gap);
const pin=D.st&&D.st.pin;
if(pin&&order.length){if(pin.start&&!order[0].start)order[0].start=pin.start;if(pin.end&&!order[order.length-1].end)order[order.length-1].end=pin.end;}
let at=pos;
order.forEach((g,gi)=>{
const next=order[gi+1],exitPts=g.end?[g.end]:next?next.entry:(areaPts[li+1]&&areaPts[li+1].length?areaPts[li+1]:null);
const wOut=g.end?12:next?6:0.3;
const from=g.start||at,wIn=g.start?12:6;
const top0=planSeq(g.top,g.ul.length?null:g.start||null,exitPts,wIn,wOut,!!g.end);
const a=planSeq(g.ul,from,top0.length?[top0[0][0]]:exitPts,wIn,top0.length?1:6).map(s=>(s.under=true,s));
const ulEnd=a.length?a[a.length-1][a[a.length-1].length-1]:from;
const b=planSeq(g.top,ulEnd,exitPts,a.length?1:wIn,wOut,!!g.end);
const pr=g.start||g.end?pinRuns(a.concat(b),g.start,g.end):null;if(pr&&pr.open){pr.open.under=true;segs.push(pr.open);}
segs.push(...a,...b);if(pr&&pr.close)segs.push(pr.close);
const last=segs[segs.length-1];if(last)at=last[last.length-1];
});
joinFirst(segs);
return segs;
}
function planLayer(D,{layer,m,pic,li,unitsMode,pos,unitPhases,mt,router}){
const{textId,w,h,textRows,pxmm,cap,sh,give,split,shapeId,drawnBy,st,cut,seam,laterOf,earlierOf,underlap,columns,editsUsed,moved,cx}=D;
let segs,phases=null;
if(layer.vector){let first=0;layer.vector.letters.forEach((l,i)=>{if(l.word||!i)first=i;const t=(layer.vector.t0||0)+(layer.script?first:i);for(const q of l.segs)q.lt=t;});}
if(textId&&layer.isText&&!layer.vector)components8(m,w,h).forEach(c=>{const k=textRows.length;let x0=w,y0=h,x1=0,y1=0;for(const i of c.idx){textId[i]=k;const x=i%w,y=(i / w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}const mi=c.idx[c.idx.length>>1];textRows.push({label:layer.label,area:c.idx.length*pxmm*pxmm,bbox:[x0 / w,y0 / h,(x1+1) / w,(y1+1) / h],x:(mi%w+0.5) / w,y:(((mi / w)|0)+0.5) / h});});
if(layer.vector&&cap){
segs=capLetters(D,{layer,segs});
}
else if(layer.vector)segs=joinFirst((wd=>layer.vector.letters.flatMap(l=>{wd=wd||!!l.word;if(l.segs[0]){l.segs[0].letterStart=true;l.segs[0].wordStart=wd;wd=false;}return l.segs;}))(false),true);
else{
const satin=layer.type==="satin";
const base=pic?shapeBase(layer):undefined,force=sh.force[li];
const kept=pic&&give&&give.split?give.split.find(e=>e.label===layer.label&&sameMask(e.m,m)):null;
const parts=!layer.drawnOnly&&pic&&(base===null||force.length)?(kept?copyParts(kept.parts):splitPieces(m,w,h,pxmm,{...shapeOpts(layer,cap),base,force})):null;
if(split&&parts)split.push({label:layer.label,m:m.slice(),parts:copyParts(parts)});
if(!layer.drawnOnly&&(parts||(shapeId&&pic))){
const list=parts?parts.shapes:components8(m,w,h).map(c=>({comp:c,pt:c.idx[c.idx.length>>1],n:c.idx.length,kind:base,auto:base}));
if(shapeId)list.forEach((s,j)=>{const k=sh.report.length+j;for(const i of s.comp.idx)shapeId[i]=k;});
sh.report.push(...shapeRows(list,layer.label,w,h,pxmm));
}
const sm=layer.drawnOnly?null:parts?parts.stroke:satin&&layer.angle==="auto"?m:null;
let fm=layer.drawnOnly?null:parts?parts.fill:satin?null:m;
let bm=layer.drawnOnly?null:parts?parts.sat:null;
let am=layer.drawnOnly?null:parts?parts.angled:satin&&!sm?m:null;
const drawn=(drawnBy.get(li)||[]).filter(d=>!d.run).length?drawnBy.get(li).filter(d=>!d.run):null;
const drawnRun=(drawnBy.get(li)||[]).filter(d=>d.run);
if(drawn){const off=M=>{if(!M)return M;const c=M.slice();for(const d of drawn)for(let i=0;i<c.length;i++)if(d.fp[i])c[i]=0;return c;};fm=off(fm);bm=off(bm);am=off(am);}
if(fm&&pic&&!st._probe){
const ear=earlierOf&&earlierOf[li];
const sewGuard=i=>!!(m[i]||(drawn&&drawn.some(d=>d.fp[i]))||(seam&&seam.m[i])||(ear&&(ear.seen&&(ear.seen[i]=1),ear.m[i])));
const pinGuard=i=>!!(sewGuard(i)||(cut&&cut.m[i]));
fm=closeFillPinholes(fm,w,h,pxmm,{guard:pinGuard,sewGuard,later:laterOf&&laterOf[li]});
}
const fillAngle=layer.angle==="auto"||layer.angle==="best"?45:+layer.angle;
const bestAngle=layer.angle==="best"||base===null;
const self=pic?{m,w,h,pxmm}:null;
const best=fm&&!cap&&bestAngle&&!st._probe?bestFill(fm,w,h,pxmm,{spacing:st.spacing,stitchLen:st.stitchLen,pull:st.pullComp,cut,seam,underlay:st.underlay,prefer:45,later:laterOf[li],underlap,self,tree:unitsMode&&!st.pin&&WALL.tree}):null;
let pre=[];
const cols={out:columns,edits:st.edits,used:editsUsed,label:layer.label,moved};
const picSatin={cols,spacing:cap?Math.min(st.satinSpacing||0.4,0.38):st.satinSpacing||0.4,pull:cap?Math.max(st.pullComp,0.40):st.pullComp,cut,seam,units:unitsMode,underlay:st.underlay,maxSatin:cap?st.capSatin||Math.min(st.maxSatin||7,5.9):st.maxSatin||7,fillSpacing:st.spacing,shapeMax:cap?5.9:7,pic:true,cap,later:laterOf[li],underlap,capCx:cap&&!cut?cx:null};
const tunedSets=tunedParts(D,{li,m,picSatin,unitsMode});
const stroke=strokeColumns(D,{sm,pic,drawn,picSatin,cols,unitsMode});
if(stroke)pre=stroke.pre;
if(st._probe)return null;
const{top,ul}=fillPieces(D,{fm,li,self,best,fillAngle,stroke,drawnRun,am,layer,bm,picSatin,unitsMode});
if(!top.length&&!pre.length&&!tunedSets.length)return null;
if(unitsMode&&cap&&!cut)pos={x:cx,y:h*pxmm};
if(unitsMode){
const{tul,ttop,plan,whole}=pinnedParts();
for(const t of tunedSets){
const gk="t"+tunedSets.indexOf(t);for(const s of t.ul)s.gk=gk;for(const s of t.top)s.gk=gk;
if(!t.start&&!t.end){tul.push(...t.ul);ttop.push(...t.top);continue;}
let best=null;
const tryOne=(uls,tops)=>{const r=plan(t,uls,tops);if(r&&(!best||r.score<best.score-1e-6))best=r;};
try{tryOne(t.ul,t.top);
if(t.alt){tryOne(t.ul,t.alt.top);for(const u of t.alt.uls)if(u){tryOne(u,t.top);tryOne(u,t.alt.top);}}
}catch(err){best=null;}
if(!best){tul.push(...t.ul);ttop.push(...t.top);continue;}
if(best){const pr=pinRuns(best.segs,t.start,t.end);
if(pr.open){pr.open.under=true;best.segs.unshift(pr.open);}if(pr.close)best.segs.push(pr.close);
const u=[best.segs[0]];u.unit=true;u.variants=[{segs:best.segs}];whole.push(u);}
}
const pin=st.pin;
if(pin&&(pin.start||pin.end)){
const near=(u,p)=>{let ix=-1,bd=Infinity;u.rails.forEach((r,i)=>{const d=dist(r.p,p);if(d<bd){bd=d;ix=i;}});return ix;};
const faceEnd=(v,ep)=>{
if(!ep||!v||!v.segs||!v.segs.length)return v;
const li=v.segs.length-1,s=v.segs[li];
if(!s||!s.rs||!s.satinPass||s.length<2||dist(s[s.length-2],ep)+0.3>=dist(s[s.length-1],ep))return v;
const s2=s.satinPass(s.rs,1);s2.col=s.col;
const segs=v.segs.slice();segs[li]=s2;
if(li>0&&segs[li-1]&&segs[li-1].under&&segs[li-1].length){const pr=segs[li-1].slice();pr.under=true;pr.maxLen=segs[li-1].maxLen;pr[pr.length-1]=s2[0];segs[li-1]=pr;}
return{...v,segs,s:segs[0][0],e:s2[s2.length-1]};
};
for(const u of pre.concat(top))if(u&&u.unit&&u.split&&u.rails)for(const[p,ks,ep]of[[pin.end,[0,1],pin.end],[pin.start,[2,3],null]]){
const ix=p?near(u,p):-1;if(ix<2||ix>u.rails.length-3)continue;
const vs=u.split(ix,ep);for(const k of ks){const v=vs[k];if(!v)continue;
const i0=v.segs.findIndex(q=>!q.under),m=i0<0?[]:v.segs.slice(i0).flat();
if(m.length){m.maxLen=Math.max(...v.segs.slice(i0).map(q=>q.maxLen||0))||undefined;v.segs=v.segs.slice(0,i0).concat([m]);}
v.s=v.segs[0][0];const l=v.segs[v.segs.length-1];v.e=l[l.length-1];u.variants.push(v);}}
for(const u of pre.concat(top))if(u&&u.unit&&u.loopAt&&(pin.start||pin.end)){
const p=pin.start||pin.end;let ix=0,bd=Infinity;u.loopRails.forEach((r,i)=>{const d=dist(r.p,p);if(d<bd){bd=d;ix=i;}});
const v=u.loopAt(ix);u.variants=v.variants.map(w=>{w.s=w.segs[0][0];const l=w.segs[w.segs.length-1];w.e=l[l.length-1];return w;});}
if(pin.end)for(const u of pre.concat(top))if(u&&u.unit&&u.variants)u.variants=u.variants.map(v=>faceEnd(v,pin.end));
const t={start:pin.start||null,end:pin.end||null},r=plan(t,ul.concat(tul),pre.concat(whole,top,ttop));
if(r){const pr=pinRuns(r.segs,t.start,t.end);if(pr.open){pr.open.under=true;r.segs.unshift(pr.open);}if(pr.close)r.segs.push(pr.close);
const u=[r.segs[0]];u.unit=true;u.variants=[{segs:r.segs}];phases=unitPhases([],[u],[],pos);}
}
if(!phases)phases=unitPhases(ul.concat(tul),pre.concat(whole),top.concat(ttop),pos);
}
else{
segs=areaSegs(D,{layer,mt,router,ul,pre,top,segs,tunedSets,pic,li,pos});
}
}
return{segs,phases,pos};
}
function pieceTagger(D,{layer,li}){
const{textId,shapeId,drawnBy,textRows,sh,pxmm,w,h,seam,skipId}=D;
const pid=layer.vector?null:layer.isText?textId:shapeId,dLines=drawnBy.get(li)||null;
const mine=id=>{const r=layer.isText?textRows[id]:sh.report[id];return!!r&&r.label===layer.label;};
const pkOf=seg=>{
if(layer.vector)return seg.lt!=null?"t"+seg.lt:null;
const n=seg.length,step=Math.max(1,Math.floor(n / 24)),at=q=>{const x=Math.floor(q.x / pxmm),y=Math.floor(q.y / pxmm);return x>=0&&y>=0&&x<w&&y<h?y*w+x:-1;};
if(dLines)for(const d of dLines){let k=0,N=0;for(let i=0;i<n;i+=step){N++;const j=at(seg[i]);if(j>=0?d.fp[j]:(d.rails||[]).some(r=>dist(r.p,seg[i])<2))k++;}if(k*2>=N)return"e"+d.ei;}
if(!pid)return null;
const v=new Map();for(let i=0;i<n;i+=step){const j=seam&&i+1<n?at({x:(seg[i].x+seg[i+1].x) / 2,y:(seg[i].y+seg[i+1].y) / 2}):at(seg[i]);const id=j>=0?pid[j]:-1;if(id>=0&&mine(id))v.set(id,(v.get(id)||0)+1);else if(pid===shapeId&&skipId&&j>=0&&skipId[j]>=0&&sh.skipped[skipId[j]].label===layer.label){const x=-2-skipId[j];v.set(x,(v.get(x)||0)+1);}}
if(!v.size){const q=seg[n>>1],x0=Math.floor(q.x / pxmm),y0=Math.floor(q.y / pxmm);for(let r=1;r<=4&&!v.size;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const x=x0+dx,y=y0+dy;if(x>=0&&y>=0&&x<w&&y<h&&pid[y*w+x]>=0&&mine(pid[y*w+x]))v.set(pid[y*w+x],1);}}
let best=null,bn=0;for(const[id,c]of v)if(c>bn){bn=c;best=id;}
return best==null?null:best<-1?"x"+(-2-best):"s"+best;
};
return pkOf;
}
function needle(D,{pic,layer}){
const{cx,cy,st}=D;
const out=[];
const push=(p,type)=>out.push({x:p.x-cx,y:p.y-cy,type});
const tieLen=st.tie||0.8,tieLegs=st.tieLegs||2;
const ndl={cur:null,jog:0.4,key:null,jumps:0,travel:0};
const lock=(p,q)=>{
const d=dist(p,q)||1,ux=(q.x-p.x) / d,uy=(q.y-p.y) / d;
const nx=-uy,ny=ux,L=Math.min(tieLen,Math.max(0.7,d)),jog=ndl.jog;
const last=out[out.length-1];
const atP=last&&last.type==="stitch"&&Math.abs(last.x+cx-p.x)<1e-3&&Math.abs(last.y+cy-p.y)<1e-3;
if(!atP)push(p,"stitch");
const t0=out.length-1;
for(let i=0;i<tieLegs;i++){
push({x:p.x+ux*L+nx*jog,y:p.y+uy*L+ny*jog},"stitch");
push({x:p.x+ux*L-nx*jog,y:p.y+uy*L-ny*jog},"stitch");
push(p,"stitch");
}
if(pic)for(let i=t0;i<out.length;i++)out[i].tie=true;
};
const lastDir=()=>{const a=out[out.length-2];return a?{x:a.x+cx,y:a.y+cy}:null;};
const inward=(p,q)=>{const d=dist(p,q);if(!pic||ndl.jog===0||d<1.2)return p;const t=0.6 / d;return{x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};};
const tieIn=(first,q,how)=>{if(!q)q={x:first.x+1,y:first.y};const a=inward(first,q);push(a,how);lock(a,q);if(a!==first)push(first,"stitch");};
const backAlong=(p,want)=>{
let at=p,left=want;
for(let i=out.length-2;i>=0&&out[i].type==="stitch";i--){
const q={x:out[i].x+cx,y:out[i].y+cy},d=dist(at,q);
if(d>=left){const t=left / d;return{x:at.x+(q.x-at.x)*t,y:at.y+(q.y-at.y)*t};}
left-=d;at=q;
}
return null;
};
const tieOff=(p,q)=>{
if(ndl.jog===0){lock(p,q);return;}
let a=inward(p,q),dir=q;
if(pic&&a===p){const b=backAlong(p,0.6),c=b&&backAlong(p,1.8);if(b&&c&&dist(b,c)>0.5){a=b;dir=c;}}
if(a!==p)push(a,"stitch");lock(a,dir);
};
const eps=layer.vector?0:1e-3;
const runTo=(pts,maxLen,isTravel)=>{
for(let i=1;i<pts.length;i++){
const p=pts[i-1],q=pts[i],n=Math.max(1,Math.ceil(dist(p,q) / maxLen-eps));
for(let j=1;j<=n;j++){push({x:p.x+(q.x-p.x)*j / n,y:p.y+(q.y-p.y)*j / n},"stitch");if(isTravel)out[out.length-1].travel=true;else if(pts.line)out[out.length-1].rl=1;}
if(q.edge&&!isTravel)out[out.length-1].edge=true;
}
};
return{out,ndl,tieIn,tieOff,lastDir,runTo};
}
function linker({router}){
const plen=pts=>{let L=0;for(let i=1;i<pts.length;i++)L+=dist(pts[i-1],pts[i]);return L;};
const linkTo=(p,q)=>{
const d=dist(p,q);
if(d<1e-6)return{cost:0,path:[p,q],direct:true};
if(d<=1&&router.straight(p,q))return{cost:d,path:[p,q],direct:true};
const r=router.route(p,q);
if(r)return{cost:plen(r),path:r};
if(WALL.softFallback&&d>WALL.soft){const r2=router.route(p,q,true);if(r2)return{cost:WALL.trim*0.5+plen(r2),path:r2};}
return{cost:WALL.trim+d,path:null};
};
return linkTo;
}
function unitChooser(D,{router,linkTo}){
const{cap,cut}=D;
const vCells=new WeakMap();
const markV=(v,log)=>{
let c=vCells.get(v);
if(!c){
const all=[];for(const sg of v.segs)if(!sg.under||sg.patch)for(let i=1;i<sg.length;i++)router.cellsOf(sg[i-1],sg[i],all);
c=router.cellList(all);vCells.set(v,c);
}
router.markCells(c,log);
};
const pickNext=(rest,at,from0,exitFn)=>{
const cands=[];
for(const u of rest)for(const v of u.variants){
const d0=at?dist(at,v.s):(from0?dist(from0,v.s)*(exitFn&&!(cap&&!cut)?0.01:1):0);
const ex=exitFn&&rest.length===1?exitFn(v):0;
cands.push({u,v,d0,ex,lb:d0+ex});
}
cands.sort((x,y)=>x.lb-y.lb);
let best=null;
for(const c of cands){
if(best&&c.lb>=best.total)break;
const lk=at?linkTo(at,c.v.s):{cost:c.d0,path:null};
const total=lk.cost+c.ex;
if(!best||total<best.total-1e-9)best={...c,lk,total};
}
return best;
};
const rollout=(rest,at,exitFn)=>{
const log=[],r=rest.slice();let total=0;
while(r.length){const pk=pickNext(r,at,null,r.length===1?exitFn:null);total+=pk.total;if(r.length>1)markV(pk.v,log);at=pk.v.e;r.splice(r.indexOf(pk.u),1);}
router.unmark(log);
return total;
};
const deadEnd=(v,rest)=>{
const log=[];markV(v,log);
const starts=[];
for(const u of rest)for(const w2 of u.variants)starts.push({q:w2.s,d:dist(v.e,w2.s)});
starts.sort((a,b)=>a.d-b.d);
let dead=true;
for(let k=0;k<starts.length&&k<4&&dead;k++)if(linkTo(v.e,starts[k].q).path)dead=false;
router.unmark(log);
return dead;
};
const pickLook=(rest,cur,pos)=>{
const cands=[];
for(const u of rest)for(const v of u.variants)cands.push({u,v,lb:cur?dist(cur,v.s):(pos?dist(pos,v.s):0)});
cands.sort((x,y)=>x.lb-y.lb);
let best=null;
for(const c of cands){
if(best&&c.lb>=best.total)break;
const lk=cur?linkTo(cur,c.v.s):{cost:c.lb,path:null};
if(best&&lk.cost>=best.total)continue;
const total=lk.cost+(deadEnd(c.v,rest.filter(u=>u!==c.u))?WALL.trim:0);
if(!best||total<best.total-1e-9)best={...c,lk,total};
}
return best;
};
const choose=(rest,cur,pos,exitFn)=>{
if(rest.length===1)return pickNext(rest,cur,pos,exitFn);
if(D.redo?rest.length>WALL.redoPilot||D.tried>D.redo+WALL.redoMost:rest.length>WALL.pilot||D.tried>WALL.most)return pickLook(rest,cur,pos);
const cands=[],w0=router.work();
for(const u of rest)for(const v of u.variants)cands.push({u,v,lb:cur?dist(cur,v.s):(pos?dist(pos,v.s):0)});
cands.sort((x,y)=>x.lb-y.lb);
let best=null;
for(const c of cands){
if(best&&c.lb>=best.total)break;
const lk=cur?linkTo(cur,c.v.s):{cost:c.lb*(cap&&!cut?1:0.01),path:null};
if(best&&lk.cost>=best.total)continue;
const log=[];markV(c.v,log);
const total=lk.cost+rollout(rest.filter(u=>u!==c.u),c.v.e,exitFn);
router.unmark(log);
if(!best||total<best.total-1e-9)best={...c,lk,total};
}
D.tried=(D.tried||0)+router.work()-w0;
return best;
};
choose.next=pickNext;choose.look=(rest,cur,pos,exitFn)=>rest.length===1?pickNext(rest,cur,pos,exitFn):pickLook(rest,cur,pos);choose.markV=markV;
return choose;
}
function connectMask(D,layer){
const list=D.st&&Array.isArray(D.st.shapeTypes)?D.st.shapeTypes.filter(o=>o&&o.cn&&o.label===layer.label):[];
if(!list.length||layer.vector||layer.isText||!D.labels)return null;
const{w,h,labels}=D,N=w*h,M=new Uint8Array(N),lb=layer.label;let any=false;
for(const o of list){
const pts=[o,...(Array.isArray(o.mg)?o.mg.map(m=>({x:m[0],y:m[1]})):[])];
for(const pt of pts){
let s0=-1;const x0=Math.floor(+pt.x*w),y0=Math.floor(+pt.y*h);
for(let r=0;r<=3&&s0<0;r++)for(let dy=-r;dy<=r&&s0<0;dy++)for(let dx=-r;dx<=r;dx++){const x=x0+dx,y=y0+dy;if(x>=0&&y>=0&&x<w&&y<h&&labels[y*w+x]===lb){s0=y*w+x;break;}}
if(s0<0||M[s0])continue;
const q=[s0];M[s0]=1;any=true;
while(q.length){const i=q.pop(),x=i%w;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const j=i+dy*w+dx;if(x+dx<0||x+dx>=w||j<0||j>=N||M[j]||labels[j]!==lb)continue;M[j]=1;q.push(j);}}
}
}
if(!any)return null;
let G=M;for(let r=Math.max(1,Math.ceil(0.8 / D.pxmm));r>0;r--){const P=G.slice();for(let i=0;i<G.length;i++)if(G[i]){const x=i%w;if(x>0&&labels[i-1]!==lb)P[i-1]=1;if(x<w-1&&labels[i+1]!==lb)P[i+1]=1;if(i>=w&&labels[i-w]!==lb)P[i-w]=1;if(i+w<G.length&&labels[i+w]!==lb)P[i+w]=1;}G=P;}
return G;
}
function linkedSewer(D,{out,ndl,tieIn,runTo,layer,router,lastDir,tieOff,tagSeg,jnOf,cnM}){
const{st,travelLen,cx,cy}=D;
const bx=D.w*D.pxmm,by=D.h*D.pxmm;
const inCn=q=>{
if(!cnM||q.x<-1.5||q.y<-1.5||q.x>bx+1.5||q.y>by+1.5)return false;
const x=Math.max(0,Math.min(D.w-1,Math.floor(q.x / D.pxmm))),y=Math.max(0,Math.min(D.h-1,Math.floor(q.y / D.pxmm)));
return!!cnM[y*D.w+x];
};
const cnSeg=seg=>{
if(!cnM||!seg||!seg.length)return false;
const n=seg.length,step=Math.max(1,Math.floor(n / 24));let k=0,N=0;
for(let i=0;i<n;i+=step){
const p=seg[i],m=i+1<n?{x:(p.x+seg[i+1].x) / 2,y:(p.y+seg[i+1].y) / 2}:p;
N++;if(inCn(m)||inCn(p))k++;
}
return k*2>=N;
};
let lastCn=false;
const sewLinked=(seg,lk,next)=>{
if(!seg||!seg.length)return;
const first=seg[0],l0=out.length;
const q1=seg.length>1?seg[1]:(next&&dist(first,next)>1e-3?next:{x:first.x+1,y:first.y});
if(!ndl.cur){ndl.jog=segJogOf(seg);tieIn(first,q1,"move");}
else if(lk.path){const tr=!lk.direct;runTo(lk.path,lk.direct?st.stitchLen:travelLen,tr);if(tr)ndl.travel+=dist(ndl.cur,first);}
else if(lastCn&&cnSeg(seg))runTo(router.connectPath(ndl.cur,first),st.stitchLen||3);
else{
if(WALL.dbg)WALL.dbg.push({L:layer.label,from:[+(ndl.cur.x-cx).toFixed(1),+(ndl.cur.y-cy).toFixed(1)],to:[+(first.x-cx).toFixed(1),+(first.y-cy).toFixed(1)],d:+dist(ndl.cur,first).toFixed(1),why:(WALL.why=[],router.route(ndl.cur,first),WALL.why.join()),soft:(r=>r?+r.reduce((L,q,i)=>i?L+dist(r[i-1],q):0,0).toFixed(1):null)(router.route(ndl.cur,first,true)),grid:WALL.dumpGrid?router.dump(ndl.cur,first):undefined});WALL.why=null;
const prev=lastDir();if(prev)tieOff(ndl.cur,prev);
out.push({x:ndl.cur.x-cx,y:ndl.cur.y-cy,type:"trim"});
ndl.jog=segJogOf(seg);tieIn(first,q1,"jump");ndl.jumps++;
}
const l1=out.length;
runTo(seg,seg.maxLen||(seg.under&&ULK.len>st.stitchLen?ULK.len:st.stitchLen),!!seg.travel);
if(seg.travel)for(let i=1;i<seg.length;i++)ndl.travel+=dist(seg[i-1],seg[i]);
tagSeg(seg,l0,l1);ndl.jog=segJogOf(seg,true);
if(!seg.under||seg.patch)for(let i=1;i<seg.length;i++)router.markLine(seg[i-1],seg[i],null,jnOf(seg));
ndl.cur=seg[seg.length-1];lastCn=cnSeg(seg);
};
return sewLinked;
}
function sewLayer(D,{layer,li,pic,router,jnOf,phases,pos,m,segs,walls}){
const{st,cx,cy,pxmm,w,h,travelLen}=D;
const maxConnect=st.maxConnect;
const pkOf=pieceTagger(D,{layer,li});
const{out,ndl,tieIn,tieOff,lastDir,runTo}=needle(D,{pic,layer});
const tagSeg=(seg,l0,l1)=>{const k=pkOf(seg);if(k!=null)ndl.key=k;for(let i=l0;i<out.length;i++){out[i].pk=ndl.key;if(i<l1)out[i].ln=1;}};
const linkTo=linker({router});
const cnM=connectMask(D,layer);
const sewLinked=linkedSewer(D,{out,ndl,tieIn,runTo,layer,router,lastDir,tieOff,tagSeg,jnOf,cnM});
const choose=unitChooser(D,{router,linkTo});
const inUnit=(p,q)=>{const L=linkTo(p,q);if(L.path)return L;const d=dist(p,q);
if(d<=Math.max(st.maxConnect||0,1.5))return{cost:d,path:[p,q],direct:true};
const r=router.route(p,q,false,2.5)||router.route(p,q,true,2.5);return r?{cost:d,path:r}:L;};
const pkKey=li+":"+layer.label,picks=[];
const uKey=u=>u.variants.map(v=>Math.round(v.s.x*50)+","+Math.round(v.s.y*50)+","+Math.round(v.e.x*50)+","+Math.round(v.e.y*50)+":"+v.segs.reduce((n,sg)=>n+sg.length,0)).join(";");
let hintL=phases&&!D.noHint&&!cnM&&st._hint&&st._hint[pkKey]?[].concat(...st._hint[pkKey].seq):null;const keys=new Map(),goneK=new Set();
if(hintL){
for(const ph of phases)for(const u of ph)keys.set(u,uKey(u));
const now=new Set(keys.values()),known=new Set(hintL.map(q=>q[0])),fresh=[...keys.keys()].filter(u=>!known.has(keys.get(u)));
const old=hintL.filter(q=>!now.has(q[0])).map(q=>({k:q[0],p:q[0].split(";").map(t=>t.split(":")[0].split(",").map(Number))})),pairs=[];
for(const u of fresh)for(const o of old)if(o.p.length===u.variants.length){let d=0;u.variants.forEach((v,i)=>{d+=Math.hypot(v.s.x*50-o.p[i][0],v.s.y*50-o.p[i][1])+Math.hypot(v.e.x*50-o.p[i][2],v.e.y*50-o.p[i][3]);});d /=50*u.variants.length;if(d<=4)pairs.push({u,o,d});}
pairs.sort((x,y)=>x.d-y.d);const usedU=new Set(),usedO=new Set(),alias=new Map();
for(const pr of pairs)if(!usedU.has(pr.u)&&!usedO.has(pr.o)){usedU.add(pr.u);usedO.add(pr.o);alias.set(pr.o.k,keys.get(pr.u));}
hintL=hintL.map(q=>alias.has(q[0])?[alias.get(q[0]),q[1]]:q);
for(const q of hintL)if(!now.has(q[0]))goneK.add(q[0]);
}
if(phases)phases.forEach((phase,pi)=>{
const rest=phase.slice(),seq=[];picks.push(seq);
if(!hintL)for(const u of phase)keys.set(u,uKey(u));
const mine=hintL&&new Set(phase.map(u=>keys.get(u))),queue=hintL?hintL.filter(q=>mine.has(q[0])||goneK.has(q[0])):null;
const fresh=hintL?(()=>{const kn=new Set(queue.map(q=>q[0]));return phase.filter(u=>!kn.has(keys.get(u)));})():null;
const exitFn=phase.cnNext?v=>{
let bd=Infinity,ep=null;
for(const q of phase.cnNext){const d=dist(v.e,q);if(d<bd){bd=d;ep=q;}}
if(!ep)return 0;
const log=[];choose.markV(v,log);
const ov=router.over([v.e,ep]);
router.unmark(log);
return bd+(ov>HIDE.max?WALL.trim+ov*10:ov*5);
}:null;
if(WALL.dbg)WALL.dbg.push({phase:phase.length,units:phase.map(u=>u.variants.map(v=>[+(v.s.x-cx).toFixed(1),+(v.s.y-cy).toFixed(1),+(v.e.x-cx).toFixed(1),+(v.e.y-cy).toFixed(1),v.segs.length]).join(" "))});
while(rest.length){
const open=new Set();for(const u of rest)if(u.jo)for(const id of u.jo)open.add(id);
const free=open.size?rest.filter(u=>!(u.tg&&u.tg.some(id=>open.has(id)&&!(u.jo&&u.jo.includes(id))))):rest;
const pool=free.length?free:rest;
let best=null;
if(queue){
const link=(u,v)=>({u,v,lk:ndl.cur?linkTo(ndl.cur,v.s):{cost:0,path:null},total:0});
for(let i=0;i<queue.length&&!best;i++){
const h=queue[i],u=pool.find(x=>keys.get(x)===h[0]);
if(u){best=u.variants[h[1]]?link(u,u.variants[h[1]]):choose.next([u],ndl.cur,pos);queue.splice(i,1);
if(ndl.cur&&!best.lk.path&&u.variants.length>1){const o=choose.next([u],ndl.cur,pos);if(o.lk.path)best=o;}}
else if(goneK.has(h[0])){
const fp=fresh.filter(x=>pool.includes(x));
if(fp.length){best=choose.look(fp,ndl.cur,pos);fresh.splice(fresh.indexOf(best.u),1);}else if(!fresh.length){queue.splice(i,1);i--;}
}
}
if(!best){const fp=fresh.filter(x=>pool.includes(x));best=choose.look(fp.length?fp:pool,ndl.cur,pos);if(fresh.includes(best.u))fresh.splice(fresh.indexOf(best.u),1);}
D.quick=true;
}else best=choose(pool,ndl.cur,pos,exitFn);
seq.push([keys.get(best.u),best.u.variants.indexOf(best.v)]);
rest.splice(rest.indexOf(best.u),1);
if(WALL.dbg)WALL.dbg.push({pick:layer.label,vi:best.u.variants.indexOf(best.v),nv:best.u.variants.length,s:[+(best.v.s.x-cx).toFixed(1),+(best.v.s.y-cy).toFixed(1)],e:[+(best.v.e.x-cx).toFixed(1),+(best.v.e.y-cy).toFixed(1)],link:+best.lk.cost.toFixed(1),tot:+best.total.toFixed(1),left:rest.length});
if(best.u.jo)for(const sg of best.v.segs)if(!sg.under){sg.jo=best.u.jo;sg.jT=best.u.jT;sg.jW=best.u.jW;sg.jE=best.u.jE;}
let firstSeg=true;
best.v.segs.forEach((sg,k)=>{
if(!sg||!sg.length)return;
let nx=null;
if(sg.length<2)for(let j=k+1;j<best.v.segs.length&&!nx;j++)for(const p of best.v.segs[j])if(dist(sg[0],p)>1e-3){nx=p;break;}
sewLinked(sg,firstSeg?best.lk:inUnit(ndl.cur,sg[0]),nx);
firstSeg=false;
});
}
});
if(phases&&D.picks)D.picks[pkKey]={seq:picks};
const hopBare=(p,q)=>{const n=Math.max(2,Math.ceil(dist(p,q) / 0.15));for(let k=1;k<n;k++){const X=Math.floor((p.x+(q.x-p.x)*k / n) / pxmm),Y=Math.floor((p.y+(q.y-p.y)*k / n) / pxmm);if(X<0||Y<0||X>=w||Y>=h||!m[Y*w+X])return true;}return false;};
if(!phases)for(const seg of segs){
if(seg.length<2)continue;
const first=seg[0],l0=out.length;
if(!ndl.cur){ndl.jog=segJogOf(seg);tieIn(first,seg[1],"move");}
else{
const d=dist(ndl.cur,first);
const gapIn=layer.vector&&seg.gapIn&&d>0.5&&hopBare(ndl.cur,first);
const direct=!seg.cut&&!gapIn&&(walls?d<=1&&router.straight(ndl.cur,first):d<=maxConnect);
let path=direct?[ndl.cur,first]:seg.cut?null:router.route(ndl.cur,first);
if(!path&&walls&&d>WALL.soft)path=router.route(ndl.cur,first,true);
if(path&&!direct&&st.connectLetters&&layer.isText&&!seg.wordStart&&!gapIn&&!seg.cut&&router.over(path)>HIDE.max)path=router.bridge(ndl.cur,first,layer.vector?st.connectGap??3:Math.min(st.connectGap??3,2.5))||path;
if(!path&&layer.vector&&!seg.letterStart&&!gapIn&&d<=3)path=[ndl.cur,first];
if(!path&&seg.via&&!seg.cut&&dist(ndl.cur,seg.via)<=Math.max(maxConnect,1.5)){const r=router.route(seg.via,first);if(r)path=[ndl.cur,...r];}
if(!path&&st.connectLetters&&layer.isText&&!seg.wordStart&&!gapIn)path=router.bridge(ndl.cur,first,layer.vector?st.connectGap??3:Math.min(st.connectGap??3,2.5));
if(path){const tr=!direct&&path.length>1&&d>(walls?1:maxConnect);runTo(path,direct?st.stitchLen:travelLen,tr);if(tr)ndl.travel+=d;}
else{
const prev=lastDir();if(prev)tieOff(ndl.cur,prev);
if(st.trimJumps||seg.cut||gapIn||d>(st.trimLongJump??4))out.push({x:ndl.cur.x-cx,y:ndl.cur.y-cy,type:"trim"});
ndl.jog=segJogOf(seg);tieIn(first,seg[1],"jump");ndl.jumps++;
}
}
const l1=out.length;
runTo(seg,seg.maxLen||(seg.under&&ULK.len>st.stitchLen?ULK.len:st.stitchLen),!!seg.travel);
if(seg.travel)for(let i=1;i<seg.length;i++)ndl.travel+=dist(seg[i-1],seg[i]);
tagSeg(seg,l0,l1);ndl.jog=segJogOf(seg,true);
if(!seg.under||(pic&&seg.patch))for(let i=1;i<seg.length;i++)router.markLine(seg[i-1],seg[i],null,jnOf(seg));
ndl.cur=seg[seg.length-1];
}
if(ndl.cur){const prev=lastDir(),l0=out.length;if(prev)tieOff(ndl.cur,prev);for(let i=l0;i<out.length;i++)out[i].pk=ndl.key;}
return{ndl,out};
}
function cleanStitches(D,{layer,out}){
const{st}=D;
const maxS=(st.maxSatin||7)+0.05,minLen=st.minStitch??0.4,tol=0.2,maxPen=st.maxPen??Infinity,cs=0.8,sameHole=0.15;
const pen=new Map(),key=(x,y)=>Math.round(x / cs)+","+Math.round(y / cs);
const perp=(a,b,p)=>{const L=dist(a,b);if(L<1e-6)return dist(a,p);return Math.abs((b.x-a.x)*(a.y-p.y)-(a.x-p.x)*(b.y-a.y)) / L;};
const allowSpike=!layer.vector;
const clean=[];let kept=null;
for(let i=0;i<out.length;i++){
const s=out[i];
if(s.type!=="stitch"){clean.push(s);kept=null;continue;}
const rl=!!s.rl;if(rl)delete s.rl;
if(s.tie){delete s.tie;if(kept&&Math.hypot(s.x-kept.x,s.y-kept.y)<sameHole)continue;clean.push(s);kept=s;pen.set(key(s.x,s.y),(pen.get(key(s.x,s.y))||0)+1);continue;}
if(!kept){clean.push(s);kept=s;pen.set(key(s.x,s.y),(pen.get(key(s.x,s.y))||0)+1);continue;}
let nxt=null;for(let j=i+1;j<out.length;j++){if(out[j].type==="stitch"){nxt=out[j];break;}break;}
const d=Math.hypot(s.x-kept.x,s.y-kept.y),k=key(s.x,s.y),over=(pen.get(k)||0)>=maxPen;
const back=nxt&&(s.x-kept.x)*(nxt.x-s.x)+(s.y-kept.y)*(nxt.y-s.y)<0;
const spike=allowSpike&&!rl&&back&&d<0.7&&Math.hypot(nxt.x-s.x,nxt.y-s.y)<1.2;
const gentleShort=allowSpike&&!rl&&!s.edge&&!!nxt&&d<0.5&&perp(kept,nxt,s)<0.4;
if(nxt&&(d<sameHole||spike||gentleShort||((d<minLen||over)&&perp(kept,nxt,s)<tol))&&Math.hypot(nxt.x-kept.x,nxt.y-kept.y)<=maxS)continue;
clean.push(s);kept=s;pen.set(k,(pen.get(k)||0)+1);
}
return clean;
}
function digitizeOneRaw(input){
const st=input.settings||{};
const E=(st.edits||[]).filter(e=>e&&!e.add&&(knotList(e.knots).length||nodeList(e.nodes).length||+e.a<0||+e.b<0));
if(st._probe||!E.length||!input.layers)return digitizeRun(input,null);
const labs=new Set(E.map(e=>e.label)),all=labs.has(undefined)||labs.has(null);
const layers=input.layers.map(L=>({...L,enabled:!!L.enabled&&!L.vector&&!L.isText&&(all||labs.has(L.label))}));
if(!layers.some(L=>L.enabled))return digitizeRun(input,null);
let pr=null;
try{pr=digitizeRun({...input,layers,settings:{...st,_probe:true,shapeMap:false,knockdown:null}},null);}catch(e){pr=null;}
return digitizeRun(input,pr&&pr.moved&&pr.moved.length?pr:null);
}
function polyEach(poly,w,h,pxmm,fn){
let y0=Infinity,y1=-Infinity;for(const p of poly){y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
const ya=Math.max(0,Math.floor(y0 / pxmm)),yb=Math.min(h-1,Math.ceil(y1 / pxmm));
for(let y=ya;y<=yb;y++){
const yc=(y+0.5)*pxmm,xi=[];
for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>yc)!==(b.y>yc))xi.push((a.x+(yc-a.y)*(b.x-a.x) / (b.y-a.y)) / pxmm-0.5);}
xi.sort((p,q)=>p-q);
for(let k=0;k+1<xi.length;k+=2)for(let x=Math.max(0,Math.ceil(xi[k]));x<=Math.min(w-1,Math.floor(xi[k+1]));x++)fn(y*w+x);
}
}
const copyParts=P=>({...P,stroke:P.stroke&&P.stroke.slice(),sat:P.sat&&P.sat.slice(),fill:P.fill&&P.fill.slice(),angled:P.angled&&P.angled.slice()});
const sameMask=(a,b)=>{if(a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;};
function giveGround(moved,active,masks,w,h,pxmm,underlap){
const left=new Map();
const N=w*h,quads=(list,f)=>{for(let i=0;i+1<list.length;i++)polyEach([list[i][0],list[i+1][0],list[i+1][1],list[i][1]],w,h,pxmm,f);};
const by=new Map();for(const mv of moved){if(!by.has(mv.label))by.set(mv.label,[]);by.get(mv.label).push(mv);}
for(const[label,list]of by){
const si=active.findIndex(L=>L.label===label);if(si<0)continue;
const sm=masks[si],was=new Uint8Array(N),now=new Uint8Array(N);
for(const mv of list){quads(mv.was,i=>{was[i]=1;});for(const t of mv.tips||[])polyEach(t,w,h,pxmm,i=>{was[i]=1;});quads(mv.now,i=>{now[i]=1;});}
const vac=new Uint8Array(N);
for(let i=0;i<N;i++){if(!sm[i]||now[i])continue;const x=i%w;if(was[i]||(x>0&&was[i-1])||(x<w-1&&was[i+1])||(i>=w&&was[i-w])||(i+w<N&&was[i+w]))vac[i]=1;}
left.set(label,vac);
const ownerOf=j=>{if(sm[j]&&!vac[j])return-3;for(let lj=0;lj<masks.length;lj++)if(lj!==si&&masks[lj][j])return lj;return-1;};
const at=(x,y)=>{const X=Math.floor(x / pxmm),Y=Math.floor(y / pxmm);return X>=0&&Y>=0&&X<w&&Y<h?Y*w+X:-1;};
const own=new Int16Array(N).fill(-9);
for(const mv of list){
const W=mv.was,Nw=mv.now;if(!Nw.length)continue;
const nowAt=t=>{
for(let k=0;k+1<Nw.length;k++){
const a=Nw[k][3],b=Nw[k+1][3];if(a==null||b==null||(a-t)*(b-t)>0||Math.abs(b-a)>0.25)continue;
const u=b!==a?(t-a) / (b-a):0;return{x:Nw[k][2].x+(Nw[k+1][2].x-Nw[k][2].x)*u,y:Nw[k][2].y+(Nw[k+1][2].y-Nw[k][2].y)*u};
}
return null;
};
const side=(c,ux,uy,hw)=>{for(let r=hw+0.6;r<=hw+3;r+=0.4){const j=at(c.x+ux*r,c.y+uy*r);if(j<0)return-1;if(sm[j])continue;return ownerOf(j);}return-1;};
const S=W.map(r=>{const c=r[2],n=r[3]!=null?nowAt(r[3]):null;if(!n)return null;const d=Math.hypot(n.x-c.x,n.y-c.y);if(d<0.25)return{c,n,still:true};const ux=(n.x-c.x) / d,uy=(n.y-c.y) / d;return{c,n,lead:side(c,ux,uy,r[4]),trail:side(c,-ux,-uy,r[4])};});
for(let i=0;i+1<S.length;i++){
const A=S[i],B=S[i+1];if(!A||!B||(A.still&&B.still))continue;
const M=A.still?B:A,lead=M.lead,trail=M.trail;
polyEach([A.c,B.c,B.n,A.n],w,h,pxmm,j=>{if(vac[j]){own[j]=trail;return;}if(lead!==trail&&own[j]===-9&&ownerOf(j)===lead)own[j]=trail;});
}
}
const q=[],nb=i=>{const x=i%w;return[x>0?i-1:-1,x<w-1?i+1:-1,i>=w?i-w:-1,i+w<N?i+w:-1];};
for(let i=0;i<N;i++)if(vac[i]&&own[i]===-9)for(const j of nb(i)){if(j<0||(vac[j]&&own[j]===-9))continue;const o=vac[j]?own[j]:ownerOf(j);if(o>=-1){own[i]=o;q.push(i);break;}}
for(let k=0;k<q.length;k++)for(const j of nb(q[k]))if(j>=0&&vac[j]&&own[j]===-9){own[j]=own[q[k]];q.push(j);}
for(let i=0;i<N;i++)if(own[i]!==-9&&own[i]>=-1)for(let lj=0;lj<masks.length;lj++)if(lj!==si)masks[lj][i]=lj===own[i]?1:0;
const inner=erode(now,w,h,Math.max(1,Math.round(Math.max(0.3,underlap+0.1) / pxmm)));
for(let lj=0;lj<masks.length;lj++){if(lj===si)continue;const M=masks[lj],cut=lj>si?now:inner;for(let i=0;i<N;i++)if(cut[i])M[i]=0;}
}
return left;
}
function digitizeRun(input,give){
const jnOf=seg=>!seg.under&&seg.jo?{ends:(seg.jE||[]).filter(q=>q.ok&&q.T).map(q=>({T:q.T,r:(q.w||0) / 2+0.2}))}:null;
const{labels,w,h,pxmm,layers,settings:st}=input;
const blocks=[];
const cx=(w*pxmm) / 2,cy=(h*pxmm) / 2;
const f=Math.max(1,Math.round(0.4 / pxmm)),gw=Math.ceil(w / f),gh=Math.ceil(h / f),cell=f*pxmm;
const travelLen=st.travelLen||2.5;
let lk=null;const lkey=()=>lk||(lk=labelsKey(labels,w,h));
const{active,cut,seam,masks}=layerMasks(input);
const leftBy=give?giveGround(give.moved,active,masks,w,h,pxmm,st.underlap??0.3):null;
const split=st._probe?[]:null;
const cap=!!st.cap;
const columns=[],editsUsed=new Set(),moved=[];
const sh=shapeOverrides(input,active,masks,cap);
const{drawnBy,drawnCut}=drawnLines({masks,w,h,active,pxmm,labels,st,cap,columns,editsUsed});
const shapeId=st.shapeMap?new Int32Array(w*h).fill(-1):null;
const skipId=shapeId&&sh.skipped.length?new Int32Array(w*h).fill(-1):null;
if(skipId)sh.skippedIdx.forEach((idx,j)=>{for(const i of idx)skipId[i]=j;});
const textId=!st._probe&&active.some(L=>L.isText&&!L.vector||L.appText)?new Int32Array(w*h).fill(-1):null,textRows=[];
const underlap=st.underlap??0.3;
const goneOf=active.map(L=>(leftBy&&leftBy.get(L.label))||null);
const mT=masks.map((mk,li)=>{const lm=sh.lineM&&sh.lineM[li];if(!lm)return mk;const o=mk.slice();for(let i=0;i<o.length;i++)if(lm[i])o[i]=1;return o;});
const mL=masks.map((mk,li)=>{const lc=sh.lineC&&sh.lineC[li];if(!lc)return mk;const o=mk.slice();for(let i=0;i<o.length;i++)if(lc[i])o[i]=1;return o;});
const laterOf=masks.map(()=>null);
for(let li=masks.length-1;li>=0;li--){const L=li+1<masks.length?laterOf[li+1].m.slice():new Uint8Array(w*h);if(li+1<masks.length){const o=mL[li+1],g=goneOf[li+1];for(let i=0;i<L.length;i++)if(o[i]&&!(g&&g[i]))L[i]=1;}laterOf[li]={m:L,w,h,pxmm};}
const earlierOf=masks.map(()=>null);
for(let li=1;li<masks.length;li++){const E=li>1?earlierOf[li-1].m.slice():new Uint8Array(w*h);const o=mT[li-1],g=goneOf[li-1];for(let i=0;i<E.length;i++)if(o[i]&&!(g&&g[i]))E[i]=1;earlierOf[li]={m:E,w,h,pxmm};}
let pos=cap?{x:cx,y:h*pxmm}:{x:0,y:(h*pxmm) / 2};
const areaPts=mT.map(mk=>{const pts=[];let n=0;for(let i=0;i<mk.length;i++)if(mk[i])n++;const step=Math.max(1,Math.floor(n / 400));let k=0;
for(let i=0;i<mk.length;i++)if(mk[i]&&k++%step===0)pts.push({x:(i%w+0.5)*pxmm,y:(((i / w)|0)+0.5)*pxmm});return pts;});
const D={give,labels,w,h,pxmm,st,cx,cy,f,gw,gh,cell,travelLen,lkey,active,cut,seam,masks,leftBy,split,cap,columns,editsUsed,moved,sh,drawnBy,drawnCut,shapeId,skipId,textId,textRows,underlap,goneOf,mT,mL,laterOf,earlierOf,areaPts,picks:{},quick:false};
const memo=layerMemo(D);
active.forEach((layer,li)=>{
const m=masks[li],mt=mT[li],gone=leftBy&&leftBy.get(layer.label);
let plan=null;
const sewIt=()=>{
const{pic,unitsMode,router,walls}=travelGround(D,{mt,gone,layer,li,m});
if(!plan){const unitPhases=unitPhaser(D,{mt,li});plan=planLayer(D,{layer,m,pic,li,unitsMode,pos,unitPhases,mt,router});}
if(!plan)return null;
const{ndl,out}=sewLayer(D,{layer,li,pic,router,jnOf,phases:plan.phases,pos:plan.pos,m,segs:plan.segs,walls});
const clean=cleanStitches(D,{layer,out});
return{ndl,clean,trims:clean.reduce((n,q)=>n+(q.type==="trim"?1:0),0)};
};
const pk=li+":"+layer.label,was=st._hint&&st._hint[pk];
const lk=memo?memo.key(layer,li,m,mt,pos):null;let ent=null,base=0,gfp=null,spare=null;
const ground=()=>{const g=spare||travelGround(D,{mt,gone,layer,li,m});spare=null;return g;};
const keptSew=()=>{
if(!ent){
base=sh.report.length;
if((ent=layerFind(lk,laterOf[li].m,earlierOf[li]&&earlierOf[li].m))){for(let k=0;k<ent.px.length;k++)shapeId[ent.px[k]]=base+ent.pj[k];sh.report.push(...ent.rows.map(r=>({...r})));columns.push(...ent.cols.map(c=>({...c})));}
else{
const c0=columns.length,id0=shapeId.slice(),lat=laterOf[li],ear=earlierOf[li];let p;
spare=travelGround(D,{mt,gone,layer,li,m});lat.seen=new Uint8Array(w*h);if(ear)ear.seen=new Uint8Array(w*h);BF_KEPT.rec=[];
try{p=planLayer(D,{layer,m,pic:spare.pic,li,unitsMode:spare.unitsMode,pos,unitPhases:unitPhaser(D,{mt,li}),mt,router:spare.router});
ent=layerKeep(lk,{plan:p,base,rows:sh.report.slice(base).map(r=>({...r})),cols:columns.slice(c0).map(c=>({...c})),bf:BF_KEPT.rec},shapeId,id0,lat,ear);}finally{delete lat.seen;if(ear)delete ear.seen;BF_KEPT.rec=null;}
}
}
if(!ent.plan)return null;
if(gfp==null)gfp=memo.grid(li,mt,()=>(spare=spare||travelGround(D,{mt,gone,layer,li,m})).router);
const hint=!D.noHint&&was?[].concat(...was.seq):null,sk=gfp+(hint?"h"+fpOf(hint):(D.redo?"r":"n")+(D.tried||0)),s=ent.sews.get(sk);
if(s){
ent.sews.delete(sk);ent.sews.set(sk,s);REUSE.part.sews++;D.picks[pk]={seq:s.seq.map(ph=>ph.map(q=>q.slice()))};if(s.quick)D.quick=true;if(s.tried)D.tried=(D.tried||0)+s.tried;
return{ndl:{cur:s.cur&&{...s.cur},jumps:s.jumps,travel:s.travel},clean:layerStitches(s,base),trims:s.trims};
}
const{pic,router,walls}=ground(),q0=D.quick,t0=D.tried||0;D.quick=false;
const{ndl,out}=sewLayer(D,{layer,li,pic,router,jnOf,phases:ent.plan.phases,pos:ent.plan.pos,m,segs:ent.plan.segs,walls});
const clean=cleanStitches(D,{layer,out}),trims=clean.reduce((n,q)=>n+(q.type==="trim"?1:0),0);
layerSewn(ent,sk,{st:clean.map(q=>({...q})),base,cur:ndl.cur&&{...ndl.cur},jumps:ndl.jumps,travel:ndl.travel,trims,seq:D.picks[pk].seq.map(ph=>ph.map(q=>q.slice())),quick:D.quick,tried:(D.tried||0)-t0});
D.quick=q0||D.quick;
return{ndl,clean,trims};
};
const sewOne=lk?keptSew:sewIt;
let got=sewOne();if(!got)return;
if(was&&D.picks[pk]&&st._hintFast&&was.trims!=null&&got.trims>was.trims)D.worse=true;
else if(was&&D.picks[pk]&&(st._redoAll||was.trims!=null&&got.trims>was.trims)){
const kept=D.picks[pk];D.noHint=true;D.redo=st._hint&&!st._redoAll?(D.tried||0)+1e-9:0;const again=sewOne();D.noHint=false;D.redo=0;
if(again&&(st._redoAll||again.trims<got.trims))got=again;else D.picks[pk]=kept;
}
if(D.picks[pk])D.picks[pk].trims=got.trims;
const{ndl,clean}=got;
pos=ndl.cur;
blocks.push({color:layer.color,label:layer.label,type:layer.type||"fill",stitches:clean,jumps:ndl.jumps,travel:ndl.travel});
});
if(st._probe)return{moved,split};
const appB=[],stg=[];let sewnPx=null;
if(sh.app&&sh.app.some(a=>a.length)){sewnPx=new Uint8Array(w*h);for(const m of mT)if(m)for(let i=0;i<m.length;i++)if(m[i])sewnPx[i]=1;for(const a of sh.app)for(const p of a)for(const i of p.idx)sewnPx[i]=1;}
const appKey=new Map();
if(textId&&sh.app){
const row=(label,idx)=>{const k=textRows.length;let x0=w,y0=h,x1=0,y1=0,mine=[];for(const i of idx){if(textId[i]<0){textId[i]=k;mine.push(i);}const x=i%w,y=(i / w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
const mi=(mine.length?mine:idx)[(mine.length||idx.length)>>1];textRows.push({label,area:idx.length*pxmm*pxmm,bbox:[x0 / w,y0 / h,(x1+1) / w,(y1+1) / h],x:(mi%w+0.5) / w,y:(((mi / w)|0)+0.5) / h});return"s"+k;};
const isTxt=L=>L.appText&&L.appAll,lets=[],bords=[];
active.forEach((L,li)=>{if(isTxt(L))((sh.app[li]||[]).length&&L.appBorderOf!=null?bords:lets).push(li);});
for(const li of lets)for(const p of sh.app[li])appKey.set(p,row(active[li].label,p.idx));
for(const li of bords)for(const p of sh.app[li]){const ks=new Set();for(const i of p.idx){const k=textId[i];if(k>=0&&textRows[k].label!==active[li].label)ks.add(k);}
appKey.set(p,ks.size===1?"s"+[...ks][0]:row(active[li].label,p.idx));}
}
active.forEach((layer,li)=>{const ps=[];for(const p of(sh.app&&sh.app[li])||[])ps.push(appliquePart(p.idx,w,h,pxmm,cx,cy,{sewn:layer.appAll?null:sewnPx,pull:cap?Math.max(st.pullComp||0,0.35):st.pullComp,ss:cap?Math.min(st.satinSpacing||0.4,0.38):st.satinSpacing||0.4,pk:appKey.get(p)||"s"+(sh.report.length+p.j),color:layer.color,label:layer.label,W:p.W||(layer.appAll?layer.appW:undefined),sharp:!!layer.appAll,letter:layer.appAll&&layer.appBorderOf==null?layer.appLetter:undefined}));(layer.appAll?stg:appB).push(...(layer.appAll?appStages(ps).map(b=>({...b,_li:li})):ps.flat()));});
for(const L of active)if(L.appAll&&L.appBorderOf==null){
const mine=stg.filter(b=>active[b._li]===L),bi=active.findIndex(B=>B.appAll&&B.appBorderOf===L.label),bord=bi>=0?stg.filter(b=>b._li===bi):[];
const at=(A,ap)=>A.filter(b=>b.app===ap);
if(!bord.length){appB.push(...mine);continue;}
const lp=at(mine,"place").map(b=>({...b,trimFirst:1}));
appB.push(...at(bord,"place"),...at(bord,"tack"),...lp,...at(mine,"tack"),...at(mine,"cover"),...at(bord,"cover"));
}
for(const b of appB)delete b._li;
blocks.forEach(b=>{const l=b.stitches[b.stitches.length-1];if(l&&l.type!=="trim")b.stitches.push({x:l.x,y:l.y,type:"trim"});});
const sewn=appB.length?appJoin(appB.concat(blocks.filter(b=>b.stitches.some(q=>q.type==="stitch")))):blocks;
if(skipId){const R=sh.report.length;for(const b of sewn)for(const q of b.stitches)if(typeof q.pk==="string"&&q.pk[0]==="x")q.pk="s"+(R+ +q.pk.slice(1));}
const res=st.knockdown&&sewn.length?addKnockdown(sewn,st.knockdown):sewn;
if(sh.report.length||sh.skipped.length)res.shapes=sh.report.concat(sh.skipped);
for(const L of active)if(L.vector&&L.vector.columns)columns.push(...L.vector.columns.map(c=>({...c,label:L.label})));
if(columns.length)res.columns=columns.map(c=>({...c,pts:c.pts.map(q=>q.map((v,k)=>Math.round((v-(k%2?cy:cx))*1000) / 1000))}));
if(shapeId){
sh.skippedIdx.forEach((idx,j)=>{const k=sh.report.length+j;for(const i of idx)shapeId[i]=k;});
res.shapes=res.shapes||[];res.shapeMap={w,h,pxmm,id:shapeId};
}
if(textId&&textRows.length){res.pieceMap={w,h,pxmm,id:textId,shapes:textRows};tagPieceKeys(res.pieceMap,st.textBands);}
if(Object.keys(D.picks).length)res.picks=D.picks;
if(D.quick)res.quick=true;if(D.worse)res.worse=true;
return res;
}
const CN={base:30000};
function connectFirst(input){
const st=input.settings||{},T=Array.isArray(st.shapeTypes)?st.shapeTypes:null;
if(!T||st._probe||!input.labels||!Array.isArray(input.layers))return null;
const cn=T.filter(o=>o&&o.cn);if(!cn.length)return null;
const{w,h,labels}=input,N=w*h;if(!(N>0)||labels.length!==N)return null;
const pic=L=>L&&L.enabled&&!L.vector&&!L.isText&&!L.appAll&&!L.appText&&!L.rows;
const seed=(o,lb)=>{const x0=Math.floor(+o.x*w),y0=Math.floor(+o.y*h);
for(let r=0;r<=3;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const x=x0+dx,y=y0+dy;if(x>=0&&y>=0&&x<w&&y<h&&labels[y*w+x]===lb)return y*w+x;}
return-1;};
const cnLabels=new Set(cn.map(o=>o.label));
let split=[];
try{const pr=digitizeRun({...input,layers:input.layers.map(L=>L?{...L,enabled:!!pic(L)&&cnLabels.has(L.label)}:L),settings:{...st,_probe:true,shapeMap:false,knockdown:null}},null);split=(pr&&pr.split)||[];}catch(e){split=[];}
const flood8=(P,s0,lb)=>{if(s0<0||P[s0])return 0;const q=[s0];P[s0]=1;let n=1;
while(q.length){const i=q.pop(),x=i%w;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const j=i+dy*w+dx;if(x+dx<0||x+dx>=w||j<0||j>=N||P[j]||labels[j]!==lb)continue;P[j]=1;n++;q.push(j);}}
return n;};
const add=(P,o,lb)=>{
const pts=[o,...(Array.isArray(o.mg)?o.mg.map(m=>({x:m[0],y:m[1]})):[])];let n=0;
const sp=split.find(e=>e.label===lb),pieces=sp&&sp.parts&&sp.parts.shapes?sp.parts.shapes:null;
for(const pt of pts){const s0=seed(pt,lb);if(s0<0||P[s0])continue;
const pc=pieces&&pieces.find(s=>s.comp&&s.comp.idx&&s.comp.idx.includes(s0));
if(pc){for(const i of pc.comp.idx)if(!P[i]){P[i]=1;n++;}}else n+=flood8(P,s0,lb);}
return n;};
let lab=null,layers=input.layers.slice(),types=T,next=CN.base,edits=st.edits;
const back=new Map(),used=new Set(input.layers.map(L=>L&&L.label));
for(const L of input.layers){
if(!pic(L))continue;
const mine=cn.filter(o=>o.label===L.label);if(!mine.length)continue;
const P=new Uint8Array(N);let n=0;
for(const o of mine)n+=add(P,o,L.label);
for(const o of T)if(o&&o.label===L.label&&!o.cn&&Array.isArray(o.mg)&&[o,...o.mg.map(m=>({x:m[0],y:m[1]}))].some(q=>{const s=seed(q,L.label);return s>=0&&P[s];}))n+=add(P,o,L.label);
if(!n)continue;
const cnt=new Map();
for(let i=0;i<N;i++)if(P[i]){const x=i%w,y=(i / w)|0;
for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){let xx=x+dx,yy=y+dy,b=xx<0||yy<0||xx>=w||yy>=h?-1:labels[yy*w+xx];
for(let t=0;t<4&&b===-3;t++){xx+=dx;yy+=dy;b=xx<0||yy<0||xx>=w||yy>=h?-1:labels[yy*w+xx];}
if(b>=0&&b!==L.label)cnt.set(b,(cnt.get(b)||0)+1);}}
let S=null,best=0;for(const[b,c]of cnt){const Lb=layers.find(x=>x&&x.enabled&&x.label===b);if(Lb&&c>best){best=c;S=Lb;}}
if(!S||layers.indexOf(S)>layers.indexOf(L))continue;
while(used.has(next))next++;
const V=next++;used.add(V);back.set(V,L.label);
if(!lab)lab=labels instanceof Int32Array||labels instanceof Int16Array||labels instanceof Float64Array||Array.isArray(labels)?labels.slice():Int32Array.from(labels);
let rest=0;for(let i=0;i<N;i++)if(P[i])lab[i]=V;else if(lab[i]===L.label)rest++;
layers.splice(layers.indexOf(S),0,{...L,label:V});
const inP=q=>{if(!q)return false;const x=Math.floor(+q.x / input.pxmm),y=Math.floor(+q.y / input.pxmm);for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&P[Y*w+X])return true;}return false;};
if(Array.isArray(edits))edits=edits.map(e=>e&&!e.add&&e.label===L.label&&(inP(e.at)||inP(e.bat))?{...e,label:V}:e);
if(!rest&&!(Array.isArray(edits)&&edits.some(e=>e&&e.add&&e.label===L.label)))layers.splice(layers.indexOf(L),1);
types=types.map(o=>{if(!o||o.label!==L.label)return o;const s=seed(o,L.label);return s>=0&&P[s]?{...o,label:V}:o;});
}
if(!lab)return null;
return{input:{...input,labels:lab,layers,settings:{...st,shapeTypes:types,...(edits!==st.edits?{edits}:{})}},back};
}
function connectBack(res,back){
const b=l=>back.has(l)?back.get(l):l;
for(const x of res)if(x)x.label=b(x.label);
for(const k of["shapes","columns"])if(Array.isArray(res[k]))for(const r of res[k])if(r&&r.label!=null)r.label=b(r.label);
if(res.pieceMap&&Array.isArray(res.pieceMap.shapes))for(const r of res.pieceMap.shapes)if(r&&r.label!=null)r.label=b(r.label);
return res;
}
function digitizeOne(input){
const sp=connectFirst(input);
return sp?connectBack(digitizeOneRaw(sp.input),sp.back):digitizeOneRaw(input);
}
const HIDE={cell:0.5,sewn:1.5,buried:1,max:1.5};
function shownTravel(blocks){
const C=HIDE.cell,runs=[];
let cap=0;for(const b of blocks)if(b.label!==-2)cap+=b.stitches.length;
const PX=new Float64Array(cap),PY=new Float64Array(cap),QX=new Float64Array(cap),QY=new Float64Array(cap),SR=new Int32Array(cap);
let ns=0,x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(let bi=0;bi<blocks.length;bi++){
const b=blocks[bi];if(b.label===-2)continue;
const S=b.stitches,kn=b.knock;let p=null,open=-1;
for(let i=0;i<S.length;i++){
if(kn&&i<kn)continue;
const q=S[i];
if(q.type!=="stitch"){if(q.type!=="trim")p=q;open=-1;continue;}
if(p){
if(q.travel&&i>0&&S[i-1].type==="stitch"){if(open<0){open=runs.length;runs.push({bi,a:i-1,b:i,mm:0});}runs[open].b=i;}else open=-1;
PX[ns]=p.x;PY[ns]=p.y;QX[ns]=q.x;QY[ns]=q.y;SR[ns++]=open;
if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y;
if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y;
}
p=q;
}
}
if(!runs.length)return[];
const W=Math.floor((x1-x0) / C)+3,H=Math.floor((y1-y0) / C)+3;if(!(W*H<5e7))return[];
const SN=new Int32Array(ns),SL=new Float64Array(ns),OFF=new Int32Array(ns);
const count=s=>{const d=Math.hypot(PX[s]-QX[s],PY[s]-QY[s]),n=Math.max(1,Math.ceil(d / 0.25));SN[s]=n;SL[s]=d / n;return n;};
const sample=(s,into,k)=>{
const px=PX[s],py=PY[s],qx=QX[s],qy=QY[s],n=SN[s];OFF[s]=k;
for(let j=0;j<n;j++)into[k++]=Math.floor((py+(qy-py)*(j+0.5) / n-y0) / C+1)*W+Math.floor((px+(qx-px)*(j+0.5) / n-x0) / C+1);
return k;
};
let nr=0;for(let s=0;s<ns;s++)if(SR[s]>=0)nr+=count(s);
const RC=new Int32Array(nr),SW=W+1,sat=new Int32Array(SW*(H+1));
for(let s=0,k=0;s<ns;s++)if(SR[s]>=0)k=sample(s,RC,k);
for(let i=0;i<nr;i++){const c=RC[i],cy=(c / W)|0;sat[(cy+1)*SW+c-cy*W+1]=1;}
for(let y=1;y<=H;y++)for(let x=1,row=0;x<=W;x++){row+=sat[y*SW+x];sat[y*SW+x]=row+sat[(y-1)*SW+x];}
const cell=(v,o)=>Math.floor((v-o) / C+1);
const near=s=>{
const ax=cell(Math.min(PX[s],QX[s]),x0)-2,bx=cell(Math.max(PX[s],QX[s]),x0)+2,ay=cell(Math.min(PY[s],QY[s]),y0)-2,by=cell(Math.max(PY[s],QY[s]),y0)+2;
if(!(ax>-Infinity&&bx<Infinity&&ay>-Infinity&&by<Infinity))return true;
const xa=Math.max(0,ax),xb=Math.min(W-1,bx),ya=Math.max(0,ay),yb=Math.min(H-1,by);
return xa<=xb&&ya<=yb&&sat[(yb+1)*SW+xb+1]-sat[ya*SW+xb+1]-sat[(yb+1)*SW+xa]+sat[ya*SW+xa]>0;
};
const kept=new Int32Array(ns);let nk=0,nn=0;
for(let s=0;s<ns;s++)if(SR[s]>=0)kept[nk++]=s;else if(near(s)){nn+=count(s);kept[nk++]=s;}
const NC=new Int32Array(nn);
for(let i=0,k=0;i<nk;i++)if(SR[kept[i]]<0)k=sample(kept[i],NC,k);
const left=new Float32Array(W*H),done=new Float32Array(W*H);
const area=9*C*C,dens=(M,c)=>(M[c-W-1]+M[c-W]+M[c-W+1]+M[c-1]+M[c]+M[c+1]+M[c+W-1]+M[c+W]+M[c+W+1]) / area;
for(let i=0;i<nk;i++){const s=kept[i];if(SR[s]<0){const l=SL[s],e=OFF[s]+SN[s];for(let j=OFF[s];j<e;j++)left[NC[j]]+=l;}}
for(let i=0;i<nk;i++){
const s=kept[i],l=SL[s],e=OFF[s]+SN[s];
if(SR[s]>=0){const r=runs[SR[s]];for(let j=OFF[s];j<e;j++){const c=RC[j];if(dens(done,c)>HIDE.sewn&&dens(left,c)<HIDE.buried)r.mm+=l;}}
else for(let j=OFF[s];j<e;j++){const c=NC[j];left[c]-=l;done[c]+=l;}
}
return runs.filter(r=>r.mm>HIDE.max);
}
function hideTravel(blocks,st){
if(!Array.isArray(blocks)||!blocks.length)return blocks;
const L0=st.tie||0.8,legs=st.tieLegs||2;
for(let k=0,bad;k<12&&(bad=shownTravel(blocks)).length;k++)for(const r of bad.sort((p,q)=>q.bi-p.bi||q.a-p.a)){
const B=blocks[r.bi],S=B.stitches,A=S[r.a],Z=S[r.b];
const lock=(p,q)=>{
const d=dist(p,q)||1,ux=(q.x-p.x) / d,uy=(q.y-p.y) / d,L=Math.min(L0,Math.max(0.7,d)),jog=p.rl?0:0.4,o=[];
const k=(x,y)=>o.push({x,y,type:"stitch",...(p.pk!=null?{pk:p.pk}:{}),...(p.rl?{rl:1}:{}),tie:true});
for(let i=0;i<legs;i++){k(p.x+ux*L-uy*jog,p.y+uy*L+ux*jog);k(p.x+ux*L+uy*jog,p.y+uy*L-ux*jog);k(p.x,p.y);}
return o;
};
const prev=S[r.a-1],next=S[r.b+1],pk=Z.pk!=null?{pk:Z.pk}:{};
const add=[...(prev&&prev.type!=="trim"?lock(A,prev):[]),{x:A.x,y:A.y,type:"trim",ln:1,...pk},{x:Z.x,y:Z.y,type:"jump",ln:1,...pk}];
const z={...Z};delete z.travel;add.push(z);if(next&&next.type==="stitch")add.push(...lock(z,next));
S.splice(r.a+1,r.b-r.a,...add);
if(B.jumps!=null)B.jumps++;
}
return blocks;
}
const JOIN={near:3,cell:0.5,show:1.35,gap:3.5,close:4.5,cover:1.0,bare:60,over:200,maxLen:80,stitch:2,bridge:4.2,pad:12};
const keyOfBlock=b=>{const q=b.stitches.find(s=>s.pk!=null);return q?String(q.pk).split(":")[0].replace(/~\d+$/,""):null;};
const realSt=q=>q.type==="stitch"&&!q.travel;
const samplePts=(S,maxN=48)=>{
if(S.length<=maxN)return S;
const out=[],step=(S.length-1) / (maxN-1);
for(let i=0;i<maxN;i++)out.push(S[Math.round(i*step)]);
return out;
};
function shapeEnds(sh){
if(!sh||sh.kind!=="path"||(!sh.open&&!sh.col))return null;
const mm=Math.max(2,Math.min(400,+sh.mm||20));
if(sh.col){
const CR=columnRails(sh,mm);if(!CR||CR.A.length<2||CR.B.length<2)return null;
const a0=CR.A[0],b0=CR.B[0],a1=CR.A[CR.A.length-1],b1=CR.B[CR.B.length-1];
return[{x:a0.x,y:a0.y,e:0},{x:b0.x,y:b0.y,e:0},{x:a1.x,y:a1.y,e:1},{x:b1.x,y:b1.y,e:1}];
}
const C=pathCurve(sh,mm);if(!C||C.length<2)return null;
const hw=sh.line==="run"||sh.line==="bean"?0:Math.max(0.5,Math.min(12,+sh.lw||2.5)) / 2;
if(!hw)return[{x:C[0].x,y:C[0].y,e:0},{x:C[C.length-1].x,y:C[C.length-1].y,e:1}];
const corners=(p,q,e)=>{const d=dist(p,q)||1,nx=-(q.y-p.y) / d*hw,ny=(q.x-p.x) / d*hw;return[{x:p.x+nx,y:p.y+ny,e},{x:p.x-nx,y:p.y-ny,e}];};
return[...corners(C[0],C[1],0),...corners(C[C.length-1],C[C.length-2],1)];
}
function addedItems(blocks,n0,meta){
const items=[],by=new Map();
for(let i=n0;i<blocks.length;i++){const b=blocks[i],k=keyOfBlock(b)||"?"+i;let it=by.get(k);
if(!it||items[items.length-1]!==it){it={k,bs:[],at:items.length};by.set(k,it);items.push(it);}it.bs.push(b);}
for(const it of items){const S=it.bs.flatMap(b=>b.stitches.filter(realSt));it.a=S[0]||null;it.z=S[S.length-1]||null;
it.orient=!!(meta&&meta.has(it.k)&&!meta.get(it.k).forcedOnly);
it.pts=it.orient&&S.length?samplePts(S,24):it.a?[it.a]:[];
it.c0=it.bs[0].color?it.bs[0].color.join():"";it.c1=it.bs[it.bs.length-1].color?it.bs[it.bs.length-1].color.join():"";it.fixed=it.bs.some(b=>b.file);}
return items;
}
function sequenceAdded(blocks,n0,meta){
const items=addedItems(blocks,n0,meta);if(items.length<2||items.some(it=>!it.a))return blocks;
const cellsOf=it=>{const s=new Set();for(const b of it.bs){let p=null;for(const q of b.stitches){if(q.type!=="stitch"){p=null;continue;}
if(p){const n=Math.max(1,Math.ceil(dist(p,q)));for(let j=0;j<=n;j++){const x=Math.floor(p.x+(q.x-p.x)*j / n),y=Math.floor(p.y+(q.y-p.y)*j / n);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)s.add((x+dx)*100003+(y+dy));}}p=q;}}return s;};
const C=items.map(cellsOf),over=(i,j)=>{const[a,b]=C[i].size<C[j].size?[C[i],C[j]]:[C[j],C[i]];for(const v of a)if(b.has(v))return true;return false;};
const before=items.map((it,j)=>items.slice(0,j).map((x,i)=>i).filter(i=>items[j].fixed||items[i].fixed||over(i,j)));
const done=new Set(),seq=[];
const minD=(P,Q)=>{let m=Infinity;for(const p of P)for(const q of Q){const d=dist(p,q);if(d<m)m=d;}return m;};
let cur=n0>0?(q=>q&&{x:q.x,y:q.y})(blocks.slice(0,n0).flatMap(b=>b.stitches.filter(realSt)).pop()):null,curPts=cur?[cur]:null,col=n0>0&&blocks[n0-1].color?blocks[n0-1].color.join():null;
const hopTo=it=>!curPts?0:minD(curPts,it.pts);
while(seq.length<items.length){
const ready=items.filter((it,j)=>!done.has(j)&&before[j].every(i=>done.has(i)));
const same=ready.filter(it=>it.c0===col);
let pick;
if(same.length)pick=same.reduce((a,b)=>curPts&&hopTo(b)<hopTo(a)-0.05?b:a);
else{const first=ready[0],pool=ready.filter(it=>it.c0===first.c0);pick=curPts?pool.reduce((a,b)=>hopTo(b)<hopTo(a)-0.05?b:a):first;}
done.add(pick.at);seq.push(pick);cur=pick.z;curPts=pick.orient?pick.pts:cur?[cur]:null;col=pick.c1;
}
if(seq.every((it,j)=>it.at===j))return blocks;
return blocks.slice(0,n0).concat(seq.flatMap(it=>it.bs));
}
function orientAdded(blocks,n0,meta){
if(!Array.isArray(blocks)||blocks.length<2||!meta||!meta.size)return blocks;
const whole=(b,k)=>!!k&&!!b.word&&!b.file&&b.label!==-2&&meta.has(k)&&!b.stitches.some(q=>q.ap||(q.pk!=null&&String(q.pk).split(":")[0].replace(/~\d+$/,"")!==k));
const canJoin=(A,B)=>A.label!==-2&&B.label!==-2&&A.color&&B.color&&A.color.join()===B.color.join()&&!A.file&&!B.file&&!A.stitches.some(q=>q.ap)&&!B.stitches.some(q=>q.ap)&&(B.word||A.word);
const keys=blocks.map(keyOfBlock),metas=blocks.map((b,k)=>whole(b,keys[k])?meta.get(keys[k]):null);
if(!metas.some(Boolean))return blocks;
const realOf=blocks.map(b=>b.stitches.filter(realSt)),ptsOf=realOf.map(S=>samplePts(S,64));
const wantIn=new Array(blocks.length).fill(null),wantOut=new Array(blocks.length).fill(null);
const closest=(P,Q)=>{let bd=Infinity,ba=null,bb=null;for(const a of P)for(const b of Q){const d=dist(a,b);if(d<bd){bd=d;ba=a;bb=b;}}return{d:bd,a:ba,b:bb};};
for(let k=0;k+1<blocks.length;k++){
const A=blocks[k],B=blocks[k+1],forced=!!B.cnj&&!!B.cnTo&&keys[k]===B.cnTo;
const mA=metas[k]&&(!metas[k].forcedOnly||forced)?metas[k]:null;
const mB=metas[k+1]&&(!metas[k+1].forcedOnly||forced)?metas[k+1]:null;
if((!mA&&!mB)||!canJoin(A,B))continue;
const PA=forced&&mA&&mA.forcedOnly?samplePts(realOf[k],256):ptsOf[k];
const PB=forced&&mB&&mB.forcedOnly?samplePts(realOf[k+1],256):ptsOf[k+1];
if(!PA.length||!PB.length)continue;
const any=closest(PA,PB);
if(!forced&&any.d>JOIN.close)continue;
let pOut,pIn;
if(mA){
let endA=null;
if(mA.ends){
const inEnd=wantIn[k]?closest([wantIn[k]],mA.ends).b.e:-1;
let bs=Infinity;
for(const a of mA.ends)for(const b of PB){
const d=dist(a,b),sc=d+(inEnd>=0&&a.e===inEnd?0.8:0);
if(sc<bs){bs=sc;endA={d,a,b};}
}
}
if(endA&&(endA.d<=JOIN.close||forced)&&endA.d<=any.d+1.5){pOut=endA.a;pIn=endA.b;}
else{pOut=any.a;pIn=any.b;}
}else{
pOut=realOf[k][realOf[k].length-1];
pIn=closest([pOut],PB).b;
}
if(mB&&mB.ends){
const dNow=dist(pOut,pIn),endB=closest([pOut],mB.ends);
if(endB.d<=dNow+0.8&&(endB.d<=JOIN.close||forced))pIn=endB.b;
}
if(mA)wantOut[k]=pOut;
if(mB)wantIn[k+1]=pIn;
}
const r2=v=>Math.round(v*20) / 20;
const innerTrims=b=>{let n=0;for(let i=0;i<b.stitches.length-1;i++)if(b.stitches[i].type==="trim")n++;return n+shownTravel([b]).length;};
for(let k=0;k<blocks.length;k++){
const m=metas[k],pIn=wantIn[k],pOut=wantOut[k];
if(!m||(!pIn&&!pOut))continue;
const S=realOf[k];if(!S.length)continue;
const curIn=S[0],curOut=S[S.length-1];
if((!pIn||dist(curIn,pIn)<=0.8)&&(!pOut||dist(curOut,pOut)<=0.8))continue;
const toL=q=>{if(!q)return null;const p=m.toLocal(q);return{x:r2(p.x),y:r2(p.y)};};
const shPin={...m.wd.shape,pin:{start:toL(pIn),end:toL(pOut)}};
const r=reuse(shapeStore,["shape",shPin,m.sst,m.wd.color],()=>digitizeShape(shPin,m.sst,m.wd.color));
if(!r||r.length!==1||!r[0].stitches.some(realSt)||innerTrims(r[0])>innerTrims(blocks[k]))continue;
const B=blocks[k],ox=m.ox,oy=m.oy,sp=m.sp,key=m.key;
blocks[k]={...B,stitches:r[0].stitches.map(q=>{const[x,y]=sp(q);return{...q,x:x+ox,y:y+oy,pk:key,rk:0};}),jumps:r[0].jumps||0,travel:r[0].travel||0};
}
return blocks;
}
function joinAdded(blocks,n0){
if(!Array.isArray(blocks)||blocks.length-n0<1||n0<0)return blocks;
const C=JOIN.cell;let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const b of blocks)for(const q of b.stitches)if(q.type==="stitch"){if(q.x<x0)x0=q.x;if(q.x>x1)x1=q.x;if(q.y<y0)y0=q.y;if(q.y>y1)y1=q.y;}
if(!isFinite(x0))return blocks;
const W=Math.floor((x1-x0) / C)+3,H=Math.floor((y1-y0) / C)+3;if(!(W*H<2e7))return blocks;
const left=new Float32Array(W*H),done=new Float32Array(W*H),cellAt=(x,y)=>Math.floor((y-y0) / C+1)*W+Math.floor((x-x0) / C+1);
const lay=(M,b,s)=>{let p=null;for(const q of b.stitches){if(q.type!=="stitch"){if(q.type!=="trim")p=q;else p=null;continue;}
if(p&&!q.travel){const d=dist(p,q),n=Math.max(1,Math.ceil(d / 0.25));for(let j=0;j<n;j++)M[cellAt(p.x+(q.x-p.x)*(j+0.5) / n,p.y+(q.y-p.y)*(j+0.5) / n)]+=s*d / n;}p=q;}};
for(const b of blocks)if(b.label!==-2)lay(left,b,1);
const area=9*C*C,densOf=M=>c=>(M[c-W-1]+M[c-W]+M[c-W+1]+M[c-1]+M[c]+M[c+1]+M[c+W-1]+M[c+W]+M[c+W+1]) / area;
const densL=densOf(left),densD=densOf(done);
for(let k=0;k<blocks.length;k++){
const B=blocks[k];
if(k>=1&&B.word&&B.label!==-2){
const A=blocks[k-1],forced=!!B.cnj&&!!B.cnTo&&keyOfBlock(A)===B.cnTo;
if(A.label!==-2&&A.color&&B.color&&A.color.join()===B.color.join()&&!A.file&&!B.file&&!B.stitches.some(q=>q.ap)&&!A.stitches.some(q=>q.ap)){
const pa=A.stitches.filter(realSt).pop(),i0=B.stitches.findIndex(realSt),pb=i0>=0?B.stitches[i0]:null;
const near=!!B.nj&&!!B.cnTo&&keyOfBlock(A)===B.cnTo&&pa&&pb&&dist(pa,pb)<=JOIN.near;
if(near||(pa&&pb&&dist(pa,pb)<=1)){linkBlocks(A,B,dist(pa,pb)>0.05?[pa,pb]:[pa],i0,true);}
else if(pa&&pb){const way=hiddenWay(pa,pb,{W,H,C,x0,y0,densL,densD,cellAt},forced)||(forced?[pa,pb]:null);if(way)linkBlocks(A,B,way,i0,forced,{densL,cellAt});}
}
}
if(B.label!==-2){lay(left,B,-1);lay(done,B,1);}
}
return blocks;
}
function hiddenWay(p,q,G,forced){
const{W,H,C,x0,y0,densL,densD,cellAt}=G;
const ok=c=>densL(c)>=JOIN.cover,sewn=c=>!ok(c)&&densD(c)>HIDE.sewn;
const cx=c=>(c%W-1+0.5)*C+x0,cy=c=>(((c / W)|0)-1+0.5)*C+y0;
const s=cellAt(p.x,p.y),t=cellAt(q.x,q.y),pad=Math.ceil(JOIN.pad / C);
const bx0=Math.max(1,Math.min(s%W,t%W)-pad),bx1=Math.min(W-2,Math.max(s%W,t%W)+pad),by0=Math.max(1,Math.min((s / W)|0,(t / W)|0)-pad),by1=Math.min(H-2,Math.max((s / W)|0,(t / W)|0)+pad);
const g=new Map(),from=new Map(),tx=t%W,ty=(t / W)|0;g.set(s,0);
const Hh=c=>Math.hypot(c%W-tx,((c / W)|0)-ty);
const hf=[],hc=[];
const push=(f,c)=>{let k=hf.length;hf.push(f);hc.push(c);while(k){const u=(k-1)>>1;if(hf[u]<=f)break;hf[k]=hf[u];hc[k]=hc[u];k=u;}hf[k]=f;hc[k]=c;};
const pop=()=>{const top=hc[0],lf=hf.pop(),lc=hc.pop(),n=hf.length;if(n){let k=0;for(;;){const l=2*k+1;if(l>=n)break;const r=l+1,m=r<n&&hf[r]<hf[l]?r:l;if(hf[m]>=lf)break;hf[k]=hf[m];hc[k]=hc[m];k=m;}hf[k]=lf;hc[k]=lc;}return top;};
push(Hh(s),s);
const closed=new Set();let pops=0;
while(hf.length){
const c=pop();if(closed.has(c))continue;closed.add(c);
if(c===t)break;if(++pops>80000)return null;
const x=c%W,y=(c / W)|0,gc=g.get(c);
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const xx=x+dx,yy=y+dy;if(xx<bx0||xx>bx1||yy<by0||yy>by1)continue;
const j=yy*W+xx;if(closed.has(j))continue;const step=ok(j)||j===t?1:sewn(j)?JOIN.over:JOIN.bare;
const ng=gc+step*(dx&&dy?1.414:1);
if(!g.has(j)||ng<g.get(j)){g.set(j,ng);from.set(j,c);push(ng+Hh(j),j);}}
}
if(!g.has(t))return null;
const cells=[];for(let c=t;c!==undefined;c=from.get(c))cells.push(c);cells.reverse();
let pts=[p,...cells.slice(1,-1).map(c=>({x:cx(c),y:cy(c)})),q];
pts=simplify(pts,C*0.6);
const segStat=(a,b)=>{const d=dist(a,b),n=Math.max(1,Math.ceil(d / (C*0.5)));let o=0,cov=0;for(let j=0;j<n;j++){const c=cellAt(a.x+(b.x-a.x)*(j+0.5) / n,a.y+(b.y-a.y)*(j+0.5) / n);if(sewn(c))o+=d / n;else if(ok(c))cov+=d / n;}return{o,cov};};
for(let i=1;i+1<pts.length;){
const c=cellAt(pts[i].x,pts[i].y),a=pts[i-1],b=pts[i],d=pts[i+1];
if(!ok(c)&&!sewn(c)&&(forced||dist(a,d)<=JOIN.bridge)){
const s0=segStat(a,b),s1=segStat(b,d),s2=segStat(a,d);
if(s2.o<=s0.o+s1.o+0.1&&(!forced||s2.cov>=s0.cov+s1.cov-0.5)){pts.splice(i,1);continue;}
}
i++;
}
let len=0,bareMM=0,overMM=0;
for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],d=dist(a,b),n=Math.max(1,Math.ceil(d / (C*0.5)));len+=d;
for(let j=0;j<n;j++){const c=cellAt(a.x+(b.x-a.x)*(j+0.5) / n,a.y+(b.y-a.y)*(j+0.5) / n);if(!ok(c)){if(sewn(c))overMM+=d / n;else bareMM+=d / n;}}}
if(len>JOIN.maxLen&&!forced)return null;
if((overMM>JOIN.show||bareMM>JOIN.gap||overMM+bareMM>JOIN.gap+0.8)&&!forced)return null;
return pts;
}
function linkBlocks(A,B,way,i0,own,G){
let z=A.stitches.length;while(z&&A.stitches[z-1].type==="trim")z--;A.stitches.length=z;
const first=B.stitches[i0],pk=first.pk!=null?{pk:first.pk}:{},rk=first.rk!=null?{rk:first.rk}:{};
for(let i=1;i<way.length;i++){const a=way[i-1],b=way[i],d=dist(a,b);
const bare=G&&d<=JOIN.bridge&&G.densL(G.cellAt((a.x+b.x) / 2,(a.y+b.y) / 2))<JOIN.cover;
const n=bare?1:Math.max(1,Math.ceil(d / JOIN.stitch));
for(let j=1;j<=n;j++)A.stitches.push({x:a.x+(b.x-a.x)*j / n,y:a.y+(b.y-a.y)*j / n,type:"stitch",ln:1,...(own?{}:{travel:true}),...pk,...rk});}
B.stitches=B.stitches.slice(i0);
if(B.jumps)B.jumps=Math.max(0,B.jumps-1);
}
const REUSE={on:true,hits:0,misses:0};
function fpOf(v){
let a=0x811c9dc5|0,b=0x01000193^0x5bd1e995;
const byte=c=>{a=Math.imul(a^c,16777619);b=Math.imul(b^c,0x5bd1e995);b^=b>>>13;};
const str=s=>{for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);byte(c&255);if(c>255)byte(c>>>8);}byte(0x1f);};
const F=new Float64Array(1),U=new Uint32Array(F.buffer);
const num=n=>{F[0]=n;byte(U[0]&255);byte((U[0]>>>8)&255);byte((U[0]>>>16)&255);byte(U[0]>>>24);byte(U[1]&255);byte((U[1]>>>8)&255);byte((U[1]>>>16)&255);byte(U[1]>>>24);};
const seen=new Set();
const go=x=>{
if(typeof x==="number"){byte(1);num(x);}
else if(typeof x==="string"){byte(2);str(x);}
else if(typeof x==="boolean")byte(x?3:4);
else if(x==null||typeof x==="function")byte(5);
else if(ArrayBuffer.isView(x)){byte(6);num(x.length);if(x instanceof Float32Array||x instanceof Float64Array)for(let i=0;i<x.length;i++)num(x[i]);else for(let i=0;i<x.length;i++){const v=x[i];a=Math.imul(a^v,16777619);b=Math.imul(b^(v+0x9e37),0x5bd1e995);b^=b>>>13;}}
else if(typeof x==="object"){
if(seen.has(x)){byte(7);return;}seen.add(x);
if(Array.isArray(x)){byte(8);num(x.length);for(const q of x)go(q);}
for(const k of Object.keys(x).sort()){if(Array.isArray(x)&& /^\d+$/.test(k))continue;const q=x[k];if(q===undefined||typeof q==="function")continue;str(k);go(q);}
byte(9);seen.delete(x);
}
};
go(v);return(a>>>0).toString(36)+"."+(b>>>0).toString(36);
}
function blocksCopy(bl){
const out=bl.map(b=>b&&Array.isArray(b.stitches)?{...b,stitches:Object.assign(b.stitches.map(q=>({...q})),extrasOf(b.stitches))}:b);
return Object.assign(out,extrasOf(bl));
}
function extrasOf(arr){const o={};for(const k of Object.keys(arr))if(!/^\d+$/.test(k))o[k]=arr[k];return o;}
function reuse(store,parts,make,keep){
if(!REUSE.on)return make();
const k=fpOf(parts),hit=store.get(k);
if(hit){REUSE.hits++;store.delete(k);store.set(k,hit);return blocksCopy(hit);}
REUSE.misses++;const v=make();if(!Array.isArray(v)||keep&&!keep(v))return v;
const c=blocksCopy(v);store.set(k,c);while(store.size>store.max)store.delete(store.keys().next().value);
if(REUSE.tap&&store===mainStore)REUSE.tap.push([k,c]);
return v;
}
const mainStore=Object.assign(new Map(),{max:2}),shapeStore=Object.assign(new Map(),{max:200});
function againRun(make){mainStore.clear();const tap=REUSE.tap=[];try{return{v:make(),tap};}finally{REUSE.tap=null;}}
function adoptStored(list){for(const[k,v]of list){mainStore.delete(k);mainStore.set(k,v);while(mainStore.size>mainStore.max)mainStore.delete(mainStore.keys().next().value);}}
REUSE.againRun=againRun;REUSE.adopt=adoptStored;
const layerStore=Object.assign(new Map(),{max:24,most:1.5e6,held:0}),gridStore=Object.assign(new Map(),{max:64});
REUSE.part={plans:0,planned:0,sews:0,sewn:0};
function fpBytes(a){
let x=0x811c9dc5|0,y=0x5bd1e995|0;const n=a.byteLength,n4=a.byteOffset%4?0:n>>2,B=new Uint8Array(a.buffer,a.byteOffset,n),W=n4?new Uint32Array(a.buffer,a.byteOffset,n4):null;
for(let i=0;i<n4;i++){const v=W[i];x=Math.imul(x^v,16777619);x^=x>>>15;y=Math.imul(y^(v+0x9e37),0x5bd1e995);y^=y>>>13;}
for(let i=n4*4;i<n;i++){const v=B[i];x=Math.imul(x^v,16777619);x^=x>>>15;y=Math.imul(y^(v+0x9e37),0x5bd1e995);y^=y>>>13;}
return n+"."+(x>>>0).toString(36)+"."+(y>>>0).toString(36);
}
function fpLabel(labels,label){
let x=0x811c9dc5|0,y=0x5bd1e995|0,v=0;const n=labels.length;
for(let i=0;i<n;i++){v=(v<<1)|(labels[i]===label?1:0);if((i&31)===31||i===n-1){x=Math.imul(x^v,16777619);x^=x>>>15;y=Math.imul(y^(v+0x9e37),0x5bd1e995);y^=y>>>13;v=0;}}
return n+"."+(x>>>0).toString(36)+"."+(y>>>0).toString(36);
}
function layerMemo(D){
const{st,give,w,h,pxmm,active,seam,textId,sh,drawnBy,drawnCut,cut,labels,laterOf,shapeId}=D;
if(!REUSE.on||!shapeId||st._probe||give||seam||textId||st.pin||(st.edits&&st.edits.length)||WALL.dbg||WALL.why||!WALL.units||!(WALL.on===true||(WALL.on==="cut"&&cut)))return null;
if(new Set(active.map(L=>L.label)).size!==active.length)return null;
const fps=new Map(),fa=a=>{let k=fps.get(a);if(k==null)fps.set(a,k=fpBytes(a));return k;};
const{_hint,_hintFast,_redoAll,shapeTypes,knockdown,order,...rest}=st;
const{dbg,why,dumpGrid,treeLog,...wall}=WALL;
const all=fpOf([w,h,pxmm,rest,ULK,wall,HIDE,FILL,TREE,PINHOLE,SEW_UNDER,RUN,LINE,cut?fa(cut.m):0]);
const cn=new Set((Array.isArray(shapeTypes)?shapeTypes:[]).filter(o=>o&&o.cn).map(o=>o.label));
return{
key(layer,li,m,mt,pos){
if(layer.vector||layer.isText||layer.appText||layer.appAll||layer.rows||cn.has(layer.label)||(drawnBy.get(li)||[]).length||drawnCut[li])return null;
const{color,bg,area,width,_was,thread,threadCode,picked,orig,enabled,strokeMM,sewnSatin,mergeInto,...lay}=layer;
const own=[];sh.skipped.forEach((r,k)=>{if(r.label===layer.label)own.push(k,sh.skippedIdx[k]);});
return fpOf([all,li,lay,fa(m),mt===m?0:fa(mt),fpLabel(labels,layer.label),cut?fa(laterOf[li].m):0,sh.force[li],sh.tuned[li],sh.bean[li],own,pos&&[pos.x,pos.y]]);
},
grid(li,mt,make){
const k=fpOf([all,fa(mt),fa(laterOf[li].m),((sh.tuned&&sh.tuned[li])||[]).map(t=>t.idx)]);let g=gridStore.get(k);
if(g){gridStore.delete(k);gridStore.set(k,g);return g;}
const[cost,cutCell]=make().grid();g=fpBytes(cost)+"/"+(cutCell?fpBytes(cutCell):0);
gridStore.set(k,g);while(gridStore.size>gridStore.max)gridStore.delete(gridStore.keys().next().value);
return g;
},
};
}
function layerFind(k,later,earlier){
const list=layerStore.get(k);if(!list)return null;
for(let j=0;j<list.length;j++){const e=list[j];let ok=true;for(let i=0;i<e.rd.length&&ok;i++)ok=later[e.rd[i]]===e.rv[i];
if(e.erd)for(let i=0;i<e.erd.length&&ok;i++)ok=(earlier?earlier[e.erd[i]]:0)===e.erv[i];
for(let i=0;i<e.bf.length&&ok;i+=3){const v=BF_KEPT.get(e.bf[i]);ok=v?v===e.bf[i+1]:e.bf[i+2];}
if(!ok)continue;
for(let i=0;i<e.bf.length;i+=3){const fk=e.bf[i],v=BF_KEPT.get(fk);
if(v){BF_KEPT.delete(fk);BF_KEPT.set(fk,v);}else{BF_KEPT.set(fk,e.bf[i+1]);while(BF_KEPT.size>400)BF_KEPT.delete(BF_KEPT.keys().next().value);}}
if(j){list.splice(j,1);list.unshift(e);}
layerStore.delete(k);layerStore.set(k,list);REUSE.part.plans++;return e;}
return null;
}
function layerDrop(e){e.gone=true;layerStore.held-=e.n;}
function layerKeep(k,e,shapeId,id0,lat,ear){
let n=0;for(let i=0;i<id0.length;i++)if(shapeId[i]!==id0[i])n++;
e.px=new Int32Array(n);e.pj=new Int32Array(n);n=0;for(let i=0;i<id0.length;i++)if(shapeId[i]!==id0[i]){e.px[n]=i;e.pj[n++]=shapeId[i]-e.base;}
n=0;for(let i=0;i<lat.seen.length;i++)if(lat.seen[i])n++;
e.rd=new Int32Array(n);e.rv=new Uint8Array(n);n=0;for(let i=0;i<lat.seen.length;i++)if(lat.seen[i]){e.rd[n]=i;e.rv[n++]=lat.m[i];}
if(ear&&ear.seen){
let en=0;for(let i=0;i<ear.seen.length;i++)if(ear.seen[i])en++;
if(en){e.erd=new Int32Array(en);e.erv=new Uint8Array(en);en=0;for(let i=0;i<ear.seen.length;i++)if(ear.seen[i]){e.erd[en]=i;e.erv[en++]=ear.m[i];}}
}
e.n=e.px.length*2+e.rd.length+(e.erd?e.erd.length:0)+e.bf.length;e.sews=new Map();if(e.plan&&e.plan.phases)for(const ph of e.plan.phases)for(const u of ph)for(const v of u.variants)for(const sg of v.segs)e.n+=sg.length;
const list=layerStore.get(k)||[];layerStore.delete(k);list.unshift(e);while(list.length>3)layerDrop(list.pop());
layerStore.set(k,list);layerStore.held+=e.n;REUSE.part.planned++;layerTrim();
return e;
}
function layerSewn(e,sk,s){
e.sews.set(sk,s);let n=s.st.length;REUSE.part.sewn++;
while(e.sews.size>4){const o=e.sews.keys().next().value;n-=e.sews.get(o).st.length;e.sews.delete(o);}
e.n+=n;if(!e.gone){layerStore.held+=n;layerTrim();}
}
function layerTrim(){while(layerStore.size>1&&(layerStore.size>layerStore.max||layerStore.held>layerStore.most)){const o=layerStore.keys().next().value;for(const x of layerStore.get(o))layerDrop(x);layerStore.delete(o);}}
function layerStitches(s,base){
const d=base-s.base,nm=new Map();
return s.st.map(q=>{const o={...q};if(d&&typeof o.pk==="string"&&o.pk[0]==="s"){let k=nm.get(o.pk);if(!k)nm.set(o.pk,k="s"+(+o.pk.slice(1)+d));o.pk=k;}return o;});
}
const SATIN_LONGEST=12;
function satinLimits(st){
if(!st)return st;
const off=st.satinSplit===false,m=off?SATIN_LONGEST:Math.min(SATIN_LONGEST,Math.max(3,+st.maxSatin||7));
if(st.maxSatin===m&&st.capSatin!=null)return st;
return{...st,maxSatin:m,capSatin:off?m:Math.min(m,5.9)};
}
function digitize(input){
input={...input,settings:satinLimits(input.settings||{})};
return hideTravel(withUnderlay(input.settings,()=>digitizeLv(input)),input.settings||{});
}
function digitizeLv(input){
const W=(input.words||[]).filter(wd=>wd&&(wd.shape||Array.isArray(wd.stitched)&&wd.stitched.length||wd.design&&wd.design.letters&&wd.design.letters.length));
let st=input.settings||{};const order=Array.isArray(st.order)&&st.order.length?st.order:null;
const SB=Array.isArray(input.stitched)&&input.stitched.length?input.stitched:null;
const one0=pinOnly(rowsLayer(input)?digitizeRows:digitizeOne);
const hint=st._hint||null,fast=!!st._hintFast;if(hint||fast){st={...st};delete st._hint;delete st._hintFast;input={...input,settings:st};}
const one=hint?inp=>one0({...inp,settings:{...inp.settings,_hint:hint,...(fast?{_hintFast:true}:{})}}):one0,good=v=>!v.worse;
const alone={...input,words:undefined,stitched:undefined,settings:st.knockdown?st:{...st,knockdown:null}};
if(!W.length&&!order&&!SB)return tagRuns(reuse(mainStore,["main",alone],()=>one(alone),good));
const mainIn={...input,words:undefined,stitched:undefined,settings:{...st,knockdown:null}};
let main=reuse(mainStore,["main",mainIn],()=>one(mainIn),good);
if(SB)main=withStitched(main,SB);
let out=main.slice();
const appW=[],wcols=[],orientMeta=new Map();
for(const wd of W){
const d=wd.design,ox=+wd.x||0,oy=+wd.y||0;
if(wd.stitched){
const k=+wd.k>0?+wd.k:1,key="W"+(wd.id!=null?wd.id:wd.label)+":",sp=spinFn(wd.r?wd.stitched.flatMap(b=>b&&b.stitches?b.stitches.filter(q=>q.type==="stitch").map(q=>({x:q.x*k,y:q.y*k})):[]):[],wd.r);
wd.stitched.forEach((b,j)=>{
if(!b||!b.stitches||!b.stitches.some(q=>q.type==="stitch"))return;
const label=wd.labels&&wd.labels[j]!=null?wd.labels[j]:wd.label,color=wd.colors&&wd.colors[j]||b.color||[0,0,0];
out.push({label,color,word:true,file:true,stitches:b.stitches.map(q=>{const[x,y]=sp({x:q.x*k,y:q.y*k});return{...q,x:x+ox,y:y+oy,pk:key+(q.pk!=null?q.pk:"i"+j)};})});
});
continue;
}
const sst=wd.shape&&wd.shape.pull!=null&&isFinite(wd.shape.pull)?{...st,pullComp:Math.max(0,Math.min(1,+wd.shape.pull))}:st;
const ap=wd.shape&&wd.shape.app?appliqueShape(wd.shape,sst,wd.color):null;
const r0=wd.shape&&!ap?reuse(shapeStore,["shape",wd.shape,sst,wd.color],()=>digitizeShape(wd.shape,sst,wd.color)):null;
const PG=d&&Array.isArray(wd.passes)&&wd.passes.length&&d.passes&&d.cmap&&d.cmap.length===d.labels.length?wd.passes:null;
const wlab=PG?(()=>{const o=new Int16Array(d.labels.length),cl=wd.cl||[],f=PG[0].label;for(let i=0;i<o.length;i++)o[i]=d.labels[i]<0?-1:d.cmap[i]>=0&&cl[d.cmap[i]]!=null?cl[d.cmap[i]]:f;return o;})():null;
const wlay=PG?PG.map((g,k)=>{const set=new Set(g.set);return{label:g.label,color:g.color||wd.color||[0,0,0],enabled:true,type:"satin",angle:"auto",isText:true,reading:true,script:wd.script,
vector:{...d,columns:k?undefined:d.columns,letters:d.letters.map(l=>({...l,segs:l.segs.filter(sg=>set.has(sg.pass))}))}};}):null;
const r=ap||(wd.shape?(wd.shape.start||wd.shape.end)?pinShape(wd,r0,sst):r0:digitizeOne({labels:wlab||d.labels,w:d.w,h:d.h,pxmm:d.pxmm,
layers:wlay||[{label:0,color:wd.color||[0,0,0],enabled:true,type:"satin",angle:"auto",isText:true,reading:true,vector:d,script:wd.script}],
settings:{...st,knockdown:null,lines:null,edits:undefined,shapeTypes:undefined,shapeMap:false,connectLetters:wd.connect!==false,connectGap:st.connectGap??6}}));
const key="W"+(wd.id!=null?wd.id:wd.label),turn=(((+wd.r||0)%360)+360)%360,sp=spinFn(turn?r.flatMap(b=>b.stitches.filter(q=>q.type==="stitch")):[],turn);
const openOrient=(wd.shape&&((wd.shape.kind==="path"&&(wd.shape.open||wd.shape.col))||wd.shape.line==="outline"));
const cnClosed=!openOrient&&wd.shape&&wd.shape.kind!=="smiley"&&wd.shape.line!=="run"&&wd.shape.line!=="bean"&&((wd.cnj&&wd.after!=null)||(wd.id!=null&&W.some(o=>o&&o.cnj&&o.after===wd.id)));
if(!ap&&wd.shape&&!wd.nj&&!wd.shape.start&&!wd.shape.end&&r.length===1&&(openOrient||cnClosed)){
const e0=openOrient?shapeEnds(wd.shape):null,ends=e0?e0.map(q=>{const[x,y]=sp(q);return{x:x+ox,y:y+oy,e:q.e};}):null;
const o0=sp({x:0,y:0}),u0=sp({x:1,y:0}),ca=u0[0]-o0[0],sa=u0[1]-o0[1];
const toLocal=q=>{const dx=q.x-ox-o0[0],dy=q.y-oy-o0[1];return turn?{x:dx*ca+dy*sa,y:-dx*sa+dy*ca}:{x:q.x-ox,y:q.y-oy};};
orientMeta.set(key,{wd,sst,ox,oy,turn,sp,key,ends,toLocal,forcedOnly:cnClosed});
}
for(const b of r)(ap?appW:out).push({...b,label:PG?b.label:wd.label,word:true,...(wd.cnj&&wd.after!=null?{cnj:1,cnTo:"W"+wd.after}:wd.nj&&wd.after!=null?{nj:1,cnTo:"W"+wd.after}:{}),stitches:b.stitches.map(q=>{const[x,y]=sp(q);return{...q,x:x+ox,y:y+oy,pk:key};})});
if(d&&r.columns&&!turn){const vc=[d.w*d.pxmm / 2-(d.org?d.org[0]:0)-ox,d.h*d.pxmm / 2-(d.org?d.org[1]:0)-oy];
for(const c of r.columns)wcols.push({...c,label:wd.label,word:1,vc,pts:c.pts.map(q=>q.map((v,k)=>Math.round((v+(k%2?oy:ox))*1000) / 1000))});}
}
if(st.cap&&!order&&W.length>1){
const capW=bl=>{const by=new Map();
for(const b of bl){const q=b.stitches.find(s=>s.pk!=null),k=q?String(q.pk).split(":")[0]:"?"+by.size;if(!by.has(k))by.set(k,[]);by.get(k).push(b);}
const items=[...by.values()].map(bs=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const b of bs)for(const s of b.stitches)if(s.type==="stitch"){if(s.x<x0)x0=s.x;if(s.x>x1)x1=s.x;if(s.y<y0)y0=s.y;if(s.y>y1)y1=s.y;}
return{bs,x0,y0,x1,y1};}),ok=items.filter(it=>isFinite(it.x0));
return capBands(ok,0).flatMap(it=>it.bs).concat(items.filter(it=>!isFinite(it.x0)).flatMap(it=>it.bs));};
const n0=main.length;out=out.slice(0,n0).concat(capW(out.slice(n0)));
if(appW.length>1)appW.splice(0,appW.length,...capW(appW));
}
if(!order&&!st.cap&&st.fewerTrims!==false)out=sequenceAdded(out,main.length,orientMeta);
if(appW.length){let k=0;while(k<out.length&&out[k].stitches.some(q=>q.ap))k++;out.splice(k,0,...appW);}
const aft=W.filter(wd=>wd.after!=null&&wd.id!=null);
if(aft.length){
const keyOf=b=>{const q=b.stitches.find(s=>s.pk!=null);return q?String(q.pk).split(":")[0]:null;};
for(let pass=0;pass<aft.length;pass++){let moved=false;
for(const wd of aft){
const me="W"+wd.id,to="W"+wd.after;if(me===to)continue;
const mine=out.filter(b=>keyOf(b)===me);if(!mine.length)continue;
const rest=out.filter(b=>!mine.includes(b));let at=-1;rest.forEach((b,j)=>{if(keyOf(b)===to)at=j;});if(at<0)continue;
const next=rest.slice(0,at+1).concat(mine,rest.slice(at+1));if(next.every((b,j)=>b===out[j]))continue;
out.splice(0,out.length,...next);moved=true;
}
if(!moved)break;
}
}
tagRuns(out);
if(order)out=orderPieces(out,order,{map:main.shapeMap||main.pieceMap,trimLong:st.trimLongJump??4,trimJumps:!!st.trimJumps,tie:st.tie||0.8});
out=appJoin(out);
if(st.fewerTrims!==false){out=orientAdded(out,main.length+appW.length,orientMeta);out=joinAdded(out,main.length+appW.length);}
const res=st.knockdown&&out.length?addKnockdown(out,st.knockdown):out;
for(const k of Object.keys(main))if(!/^\d+$/.test(k))res[k]=main[k];
if(wcols.length)res.columns=(main.columns||[]).concat(wcols);
return res;
}
function rowsLayer(input){return(input.layers||[]).find(L=>L&&L.enabled!==false&&Array.isArray(L.rows)&&L.rows.length>1&&L.rowMap&&L.rowMap.length===input.w*input.h)||null;}
function digitizeRows(input){
const L=rowsLayer(input),st=input.settings||{},{w,h,pxmm}=input,N=w*h;
const ids=L.rows.map((r,k)=>k);if(st.cap)ids.reverse();
let out=null,pmId=null,pmShapes=[],cols=[];
ids.forEach((k,n)=>{
const R=L.rows[k],lab=new Int16Array(N).fill(-1);let any=false;
const G=Array.isArray(R.groups)&&R.groups.length&&R.vector&&R.vector.passes?R:null;
if(G){for(let i=0;i<N;i++)if(L.rowMap[i]===k+1&&input.labels[i]>=G.base&&input.labels[i]<G.base+20){const c=G.cl[input.labels[i]-G.base];lab[i]=c!=null?c:G.groups[0].label;any=true;}}
else for(let i=0;i<N;i++)if(L.rowMap[i]===k+1&&input.labels[i]===L.label){lab[i]=L.label;any=true;}
if(!any)return;
const layer={...L,rows:undefined,rowMap:undefined,vector:R.vector||undefined,script:R.vector?!!R.script:undefined};
if(R.vector){layer.type="satin";layer.angle="auto";}
const layers=G?G.groups.map((g,j)=>{const set=new Set(g.set);return{...layer,label:g.label,color:g.color||L.color,vector:{...R.vector,columns:j?undefined:R.vector.columns,letters:R.vector.letters.map(l=>({...l,segs:l.segs.filter(sg=>set.has(sg.pass))}))}};}):[layer];
const eds=(st.edits||[]).filter(e=>e&&(!e.add||n===0));
const r=digitizeOne({...input,labels:lab,layers,settings:{...st,knockdown:null,order:undefined,edits:eds.length?eds:undefined}});
const off=pmShapes.length;
if(r.pieceMap){
if(!pmId)pmId=new Int32Array(N).fill(-1);
const id=r.pieceMap.id;for(let i=0;i<N;i++)if(id[i]>=0)pmId[i]=id[i]+off;
for(const s of r.pieceMap.shapes)pmShapes.push({...s,_row:k});
if(off)for(const b of r)for(const q of b.stitches)if(typeof q.pk==="string"&& /^s\d+$/.test(q.pk))q.pk="s"+(+q.pk.slice(1)+off);
}
if(r.columns)cols.push(...r.columns);
if(!out){out=r.slice();return;}
for(const b of r){
const j=out.length-1;
if(j<0||out[j].label!==b.label){out.push(b);continue;}
const A=out[j].stitches,l=A[A.length-1];
if(l&&l.type!=="trim")A.push({x:l.x,y:l.y,type:"trim",pk:l.pk,ln:1});
out[j]={...out[j],stitches:A.concat(b.stitches),jumps:(out[j].jumps||0)+(b.jumps||0)+1,travel:(out[j].travel||0)+(b.travel||0)};
}
});
if(!out)return digitizeOne({...input,layers:input.layers.map(x=>x===L?{...L,rows:undefined,rowMap:undefined}:x)});
const res=st.knockdown&&out.length?addKnockdown(out,st.knockdown):out;
if(cols.length)res.columns=cols;
if(pmId){res.pieceMap={w,h,pxmm,id:pmId,shapes:pmShapes};tagPieceKeys(res.pieceMap,st.textBands);}
return res;
}
const KNOCKDOWN={margin:3,close:3,spacing:1.8,stitchLen:4,angle:45,staggers:2,res:0.25,tie:0.8,label:-2};
function fillKdHoles(m,w,h,res,maxArea=900){
const N=w*h,ext=new Uint8Array(N),q=new Int32Array(N);
let head=0,tail=0;
const push0=i=>{if(!m[i]&&!ext[i]){ext[i]=1;q[tail++]=i;}};
for(let x=0;x<w;x++){push0(x);push0((h-1)*w+x);}
for(let y=1;y<h-1;y++){push0(y*w);push0(y*w+w-1);}
while(head<tail){
const i=q[head++],x=i%w;
if(x>0&&!m[i-1]&&!ext[i-1]){ext[i-1]=1;q[tail++]=i-1;}
if(x<w-1&&!m[i+1]&&!ext[i+1]){ext[i+1]=1;q[tail++]=i+1;}
if(i>=w&&!m[i-w]&&!ext[i-w]){ext[i-w]=1;q[tail++]=i-w;}
if(i+w<N&&!m[i+w]&&!ext[i+w]){ext[i+w]=1;q[tail++]=i+w;}
}
const maxPx=Math.floor(maxArea / (res*res)),seen=new Uint8Array(N);
for(let s=0;s<N;s++){
if(m[s]||ext[s]||seen[s])continue;
head=tail=0;seen[s]=1;q[tail++]=s;
while(head<tail){
const i=q[head++],x=i%w;
if(x>0&&!m[i-1]&&!ext[i-1]&&!seen[i-1]){seen[i-1]=1;q[tail++]=i-1;}
if(x<w-1&&!m[i+1]&&!ext[i+1]&&!seen[i+1]){seen[i+1]=1;q[tail++]=i+1;}
if(i>=w&&!m[i-w]&&!ext[i-w]&&!seen[i-w]){seen[i-w]=1;q[tail++]=i-w;}
if(i+w<N&&!m[i+w]&&!ext[i+w]&&!seen[i+w]){seen[i+w]=1;q[tail++]=i+w;}
}
if(tail<=maxPx)for(let k=0;k<tail;k++)m[q[k]]=1;
}
return m;
}
function addKnockdown(blocks,opts){
const o={...KNOCKDOWN,...opts},res=o.res;
const sewn=s=>s&&s.type==="stitch";
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const b of blocks)for(const s of b.stitches)if(sewn(s)){if(s.x<x0)x0=s.x;if(s.x>x1)x1=s.x;if(s.y<y0)y0=s.y;if(s.y>y1)y1=s.y;}
if(!isFinite(x0))return blocks;
const span=Math.min(x1-x0,y1-y0),closeR=Math.max(o.close,Math.min(8,span*0.16));
const pad=o.margin+closeR+1,gx=x0-pad,gy=y0-pad;
const gw=Math.ceil((x1-x0+2*pad) / res)+1,gh=Math.ceil((y1-y0+2*pad) / res)+1;
let m=new Uint8Array(gw*gh);
const R=0.5;
for(const b of blocks){
const st=b.stitches;
for(let i=1;i<st.length;i++){
const a=st[i-1],c=st[i];
if(!sewn(a)||!sewn(c))continue;
const dx=c.x-a.x,dy=c.y-a.y,L2=dx*dx+dy*dy;
if(L2>169)continue;
const ix0=Math.max(0,Math.floor((Math.min(a.x,c.x)-R-gx) / res)),ix1=Math.min(gw-1,Math.ceil((Math.max(a.x,c.x)+R-gx) / res));
const iy0=Math.max(0,Math.floor((Math.min(a.y,c.y)-R-gy) / res)),iy1=Math.min(gh-1,Math.ceil((Math.max(a.y,c.y)+R-gy) / res));
for(let iy=iy0;iy<=iy1;iy++)for(let ix=ix0;ix<=ix1;ix++){
const px=gx+(ix+0.5)*res,py=gy+(iy+0.5)*res;
const t=L2?Math.max(0,Math.min(1,((px-a.x)*dx+(py-a.y)*dy) / L2)):0;
const ex=a.x+dx*t-px,ey=a.y+dy*t-py;
if(ex*ex+ey*ey<=R*R)m[iy*gw+ix]=1;
}
}
}
m=closeMask(m,gw,gh,closeR / res);
m=dilate(m,gw,gh,o.margin / res);
m=fillKdHoles(m,gw,gh,res);
m=despeckle(m,gw,gh,Math.round(4 / (res*res)));
const islands=[];
for(const comp of components(m,gw,gh)){
const cw=comp.x1-comp.x0+3,ch=comp.y1-comp.y0+3,cm=new Uint8Array(cw*ch);
for(const i of comp.idx)cm[((i / gw|0)-comp.y0+1)*cw+(i%gw)-comp.x0+1]=1;
const ox=gx+(comp.x0-1)*res,oy=gy+(comp.y0-1)*res;
const chains=fillStitches(cm,cw,ch,res,{angle:o.angle,spacing:o.spacing,stitchLen:o.stitchLen,staggers:o.staggers,pull:0,ox,oy});
const inside=(p,q)=>{
const n=Math.max(1,Math.ceil(Math.hypot(q.x-p.x,q.y-p.y) / res));
for(let k=0;k<=n;k++){
const x=Math.floor((p.x+(q.x-p.x)*k / n-ox) / res),y=Math.floor((p.y+(q.y-p.y)*k / n-oy) / res);
if(x<0||y<0||x>=cw||y>=ch||!cm[y*cw+x])return false;
}
return true;
};
const step=2,rw=Math.ceil(cw / step),rh=Math.ceil(ch / step),rm=new Uint8Array(rw*rh),rmIn=new Uint8Array(rw*rh);
for(let ry=0;ry<rh;ry++)for(let rx=0;rx<rw;rx++){
let any=0,all=1;
for(let dy=0;dy<step;dy++)
for(let dx=0;dx<step;dx++){
const x=rx*step+dx,y=ry*step+dy;
if(x<cw&&y<ch&&cm[y*cw+x])any=1;else all=0;
}
rm[ry*rw+rx]=any;rmIn[ry*rw+rx]=all;
}
const route=(p,q)=>{
if(inside(p,q))return[q];
const clamp=(v,hi)=>Math.max(0,Math.min(hi-1,v));
const nearOn=(pt,g)=>{
const x0c=clamp(Math.floor((pt.x-ox) / (res*step)),rw),y0c=clamp(Math.floor((pt.y-oy) / (res*step)),rh);
if(g[y0c*rw+x0c])return y0c*rw+x0c;
for(let r=1;r<=4;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
const nx=x0c+dx,ny=y0c+dy;
if(nx>=0&&ny>=0&&nx<rw&&ny<rh&&g[ny*rw+nx])return ny*rw+nx;
}
return-1;
};
const bfs=g=>{
const si=nearOn(p,g),gi=nearOn(q,g);
if(si<0||gi<0)return null;
if(si===gi)return[];
const par=new Int32Array(rw*rh).fill(-1),q2=new Int32Array(rw*rh);
let hd=0,tl=0;par[si]=si;q2[tl++]=si;
while(hd<tl){
const u=q2[hd++];
if(u===gi)break;
const ux=u%rw,uy=(u / rw)|0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
if(!dx&&!dy)continue;
const nx=ux+dx,ny=uy+dy;
if(nx<0||ny<0||nx>=rw||ny>=rh)continue;
const v=ny*rw+nx;
if(par[v]>=0||!g[v])continue;
if(dx&&dy&&(!g[uy*rw+nx]||!g[ny*rw+ux]))continue;
par[v]=u;q2[tl++]=v;
}
}
if(par[gi]<0)return null;
const cells=[];
for(let u=gi;u!==si;u=par[u])cells.push(u);
cells.reverse();return cells;
};
const cells=bfs(rmIn)||bfs(rm);
if(!cells)return null;
if(!cells.length)return[q];
const pts2=[p];
for(let k=0;k<cells.length-1;k++){
const u=cells[k],ux=u%rw,uy=(u / rw)|0;
let px=ox+(ux*step+step*0.5)*res,py=oy+(uy*step+step*0.5)*res;
const cx0=clamp(Math.floor((px-ox) / res),cw),cy0=clamp(Math.floor((py-oy) / res),ch);
if(!cm[cy0*cw+cx0]){
outer:for(let dy=0;dy<step&&uy*step+dy<ch;dy++)
for(let dx=0;dx<step&&ux*step+dx<cw;dx++)
if(cm[(uy*step+dy)*cw+(ux*step+dx)]){px=ox+(ux*step+dx+0.5)*res;py=oy+(uy*step+dy+0.5)*res;break outer;}
}
pts2.push({x:px,y:py});
}
pts2.push(q);
const outPts=[];
let cur=0;
while(cur<pts2.length-1){
let far=pts2.length-1;
while(far>cur+1&&!inside(pts2[cur],pts2[far]))far--;
outPts.push(pts2[far]);
cur=far;
}
return outPts;
};
if(chains.length)islands.push({chains,inside,route,cx:ox+cw*res / 2,cy:oy+ch*res / 2});
}
if(!islands.length)return blocks;
const out=[],d=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const push=(p,type)=>out.push({x:p.x,y:p.y,type});
const lock=(p,q)=>{
const L=d(p,q)||1,ux=(q.x-p.x) / L,uy=(q.y-p.y) / L,nx=-uy,ny=ux,jog=0.4;
push({x:p.x+ux*o.tie+nx*jog,y:p.y+uy*o.tie+ny*jog},"stitch");
push({x:p.x+ux*o.tie-nx*jog,y:p.y+uy*o.tie-ny*jog},"stitch");
push(p,"stitch");
};
const maxLen=o.stitchLen+0.7;
const runTo=q=>{const p=out[out.length-1],n=Math.max(1,Math.ceil(d(p,q) / maxLen-1e-3));for(let j=1;j<=n;j++)push({x:p.x+(q.x-p.x)*j / n,y:p.y+(q.y-p.y)*j / n},"stitch");};
const tieOff=()=>{const a=out[out.length-1],b=out[out.length-2];if(a&&b)lock(a,b);};
const start=pts=>{push(pts[0],"move");push(pts[0],"stitch");lock(pts[0],pts[1]||pts[0]);};
let pos={x:x0,y:y1};
const left=islands.slice();
while(left.length){
let bi=0;for(let i=1;i<left.length;i++)if(d(pos,{x:left[i].cx,y:left[i].cy})<d(pos,{x:left[bi].cx,y:left[bi].cy}))bi=i;
const isl=left.splice(bi,1)[0],todo=isl.chains.slice();
let first=true;
while(todo.length){
let best=null;
todo.forEach((ch,ci)=>ch.forEach((pts,vi)=>{if(pts.length<2)return;const dd=d(pos,pts[0]),pen=!first&&!isl.inside(pos,pts[0])?12:0;if(!best||dd+pen<best.score)best={ci,vi,score:dd+pen};}));
if(!best)break;
const pts=todo.splice(best.ci,1)[0][best.vi];
if(!out.length)start(pts);
else if(!first){
const path=isl.route(pos,pts[0]);
if(path)for(const wp of path)runTo(wp);
else{tieOff();push(out[out.length-1],"trim");start(pts);}
}else{tieOff();push(out[out.length-1],"trim");start(pts);}
for(let k=1;k<pts.length;k++)runTo(pts[k]);
pos=pts[pts.length-1];first=false;
}
}
tieOff();
const l=out[out.length-1];out.push({x:l.x,y:l.y,type:"trim"});
const same=blocks[0].color&&o.color&&blocks[0].color.length===o.color.length&&blocks[0].color.every((v,i)=>v===o.color[i]);
if(same){
const b0=blocks[0];
return[{...b0,stitches:out.concat(b0.stitches),knock:out.length},...blocks.slice(1)];
}
return[{color:o.color,label:o.label,type:"knockdown",stitches:out,jumps:0,travel:0},...blocks];
}
function optimizeOrder(labels,w,h,pxmm,layerLabels,key){
if(key)return cached("oo|"+key+"|"+pxmm+"|"+layerLabels.join(","),()=>optimizeOrder(labels,w,h,pxmm,layerLabels)).slice();
const f=Math.max(1,Math.round(0.5 / pxmm)),gw=Math.ceil(w / f),gh=Math.ceil(h / f);
const minPx=Math.max(4,Math.round(1.5 / (pxmm*pxmm)));
const grids={},area={};
for(const l of layerLabels){
const m=despeckle(maskFor(labels,l),w,h,minPx),gr=new Uint8Array(gw*gh);
let a=0;
for(let i=0;i<m.length;i++)if(m[i]){gr[((i / w / f)|0)*gw+(((i%w) / f)|0)]=1;a++;}
grids[l]=gr;area[l]=a;
}
const pieces=(l,later)=>{
const ok=new Uint8Array(gw*gh);
for(let i=0;i<ok.length;i++)ok[i]=grids[l][i]||later.some(o=>grids[o][i])?1:0;
const seen=new Uint8Array(gw*gh),st=[];let n=0;
for(let s=0;s<ok.length;s++){
if(!grids[l][s]||seen[s])continue;
n++;seen[s]=1;st.push(s);
while(st.length){
const i=st.pop(),x=i%gw,y=(i / gw)|0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=gw||yy>=gh)continue;
const j=yy*gw+xx;if(ok[j]&&!seen[j]){seen[j]=1;st.push(j);}
}
}
}
return n;
};
const inSet=new Set(layerLabels),after=new Map();
const touch=new Map(),per=new Map();
const D4=[[1,0],[-1,0],[0,1],[0,-1]];
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
const a=labels[y*w+x];if(!inSet.has(a))continue;
for(const[dx,dy]of D4){
let xx=x+dx,yy=y+dy,b=xx<0||yy<0||xx>=w||yy>=h?-1:labels[yy*w+xx];
for(let t=0;t<4&&b===-3;t++){xx+=dx;yy+=dy;b=xx<0||yy<0||xx>=w||yy>=h?-1:labels[yy*w+xx];}
if(b===a)continue;
per.set(a,(per.get(a)||0)+1);
if(inSet.has(b)){const k=a+","+b;touch.set(k,(touch.get(k)||0)+1);}
}
}
const thick=l=>2*area[l] / Math.max(1,per.get(l)||0);
const isThin=l=>thick(l)*pxmm<3.5;
const fr=(a,b)=>(touch.get(a+","+b)||0) / Math.max(1,per.get(a)||0);
const across=(a,b)=>{
const D8=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.41],[1,-1,1.41],[-1,1,1.41],[-1,-1,1.41]],lim=Math.ceil(15 / pxmm),r=[];
for(let i=0;i<labels.length;i+=3){
if(labels[i]!==a)continue;
const x=i%w,y=(i / w)|0;let best=Infinity;
for(const[ux,uy,c]of D8){
let xx=x+ux,yy=y+uy,t=0;
while(t<lim&&xx>=0&&yy>=0&&xx<w&&yy<h&&labels[yy*w+xx]===b){t++;xx+=ux;yy+=uy;}
if(t>0&&t*c<best)best=t*c;
}
if(best<Infinity)r.push(best);
}
if(!r.length)return Infinity;
r.sort((p,q)=>p-q);return r[r.length>>1];
};
const has=(b,a)=>after.has(b)&&after.get(b).has(a);
const put=(b,a)=>{if(has(a,b)||has(b,a))return;if(!after.has(b))after.set(b,new Set());after.get(b).add(a);};
const pairs=[...touch].filter(([k])=>{const[a,b]=k.split(",").map(Number);return area[a]>0&&area[b]>0;})
.map(([k,c])=>{const[a,b]=k.split(",").map(Number);return{a,b,c,f:c / Math.max(1,per.get(a)||0)};})
.sort((p,q)=>q.f-p.f);
for(const{a,b,f}of pairs)if(f>0.5){
if(isThin(b)&&thick(b)<0.6*thick(a)&&(fr(b,a)>=0.4||(f>0.9&&across(a,b)<1.5*thick(b))))put(a,b);else put(b,a);
}
for(const{a,b,f}of pairs)if(f>0.3&&isThin(a)&&thick(a)<0.6*thick(b))put(b,a);
if(labels.includes(-3))for(const{a,b,c}of pairs){
if(c<0.25*per.get(a)&&(touch.get(b+","+a)||0)<0.25*per.get(b)&&thick(a)<0.6*thick(b))put(a,b);
}
const left=layerLabels.slice(),order=[];
while(left.length){
let best=null,bs=Infinity;
const broken=l=>left.filter(m=>m!==l&&has(l,m)).length;
const minB=Math.min(...left.map(broken));
for(const l of left){
if(broken(l)>minB)continue;
const score=pieces(l,order)*1e9+area[l];
if(score<bs){bs=score;best=l;}
}
order.unshift(best);left.splice(left.indexOf(best),1);
}
return order;
}
function breakAnalysis(blocks){
const cell=1.0,denseAt=8;
const pen=new Map(),key=(x,y)=>Math.round(x / cell)+","+Math.round(y / cell);
let sameHole=0,tiny=0,sharp=0,peakPen=0;
for(const b of blocks){
let prev=null,prev2=null;
for(const s of b.stitches){
if(s.type!=="stitch"){prev=null;prev2=null;continue;}
const k=key(s.x,s.y),c=(pen.get(k)||0)+1;pen.set(k,c);if(c>peakPen)peakPen=c;
if(prev){
const d=Math.hypot(s.x-prev.x,s.y-prev.y);
if(d<0.3)sameHole++;else if(d<0.5)tiny++;
if(prev2){
const ax=prev.x-prev2.x,ay=prev.y-prev2.y,bx=s.x-prev.x,by=s.y-prev.y;
const la=Math.hypot(ax,ay),lb=Math.hypot(bx,by);
if(la>1e-3&&lb>1e-3&&la<1.2&&lb<1.2&&(ax*bx+ay*by) / (la*lb)<-0.82)sharp++;
}
}
prev2=prev;prev=s;
}
}
let denseCells=0;for(const c of pen.values())if(c>denseAt)denseCells++;
const score=sameHole*5+denseCells*4+sharp*2+Math.round(tiny*0.3);
const rating=score<15?"Low":score<40?"Moderate":"High";
return{sameHole,tiny,sharp,peakPen,denseCells,breakScore:score,breakRating:rating};
}
const THREAD={TAKEUP:2.5,BOBBIN:0.38};
function pathReport(blocks){
let stitches=0,travelStitches=0,jumps=0,jumpMM=0,trims=0,colorMoveMM=0,cutMoveMM=0,travelMM=0,short=0,threadMM=0,prev=null,cut=true;
const perColor=blocks.map(b=>({color:b.color,label:b.label,type:b.type,stitches:0,threadMM:0}));
blocks.forEach((b,bi)=>{
for(const s of b.stitches){
if(s.type==="trim"){trims++;cut=true;continue;}
if(prev){
const d=Math.hypot(s.x-prev.x,s.y-prev.y);
if(s.type==="stitch"){stitches++;threadMM+=d+THREAD.TAKEUP;perColor[bi].stitches++;perColor[bi].threadMM+=d+THREAD.TAKEUP;if(s.travel){travelMM+=d;travelStitches++;}if(d<0.3)short++;}
else if(s.type==="jump"){if(cut)cutMoveMM+=d;else{jumps++;jumpMM+=d;}}
else colorMoveMM+=d;
}
if(s.type==="stitch")cut=false;
prev=s;
}
cut=true;
});
return{stitches,travelStitches,jumps,jumpMM,trims,colorMoveMM,cutMoveMM,travelMM,short,threadM:threadMM / 1000,bobbinM:threadMM*THREAD.BOBBIN / 1000,colors:blocks.length,perColor,...breakAnalysis(blocks)};
}
function stats(blocks){
let stitches=0,jumps=0,trims=0,minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
for(const b of blocks)for(const s of b.stitches){
if(s.type==="stitch")stitches++;else if(s.type==="jump")jumps++;else if(s.type==="trim")trims++;
if(s.type==="stitch"){minX=Math.min(minX,s.x);maxX=Math.max(maxX,s.x);minY=Math.min(minY,s.y);maxY=Math.max(maxY,s.y);}
}
return{stitches,jumps,trims,travel:blocks.reduce((n,b)=>n+(b.travel||0),0),colors:blocks.length,width:maxX-minX,height:maxY-minY};
}
function encodeTriple(dx,dy,kind){
let b0=0,b1=0,b2=0x03;
const bt=n=>{
const d=[];
for(let i=0;i<5;i++){let r=((n%3)+3)%3;if(r===2)r=-1;d.push(r);n=(n-r) / 3;}
return d;
};
const X=bt(dy),Y=bt(dx);
if(X[0]>0)b0|=0x01<<7;if(X[0]<0)b0|=0x01<<6;
if(X[1]>0)b1|=0x80;if(X[1]<0)b1|=0x40;
if(X[2]>0)b0|=0x20;if(X[2]<0)b0|=0x10;
if(X[3]>0)b1|=0x20;if(X[3]<0)b1|=0x10;
if(X[4]>0)b2|=0x20;if(X[4]<0)b2|=0x10;
if(Y[0]>0)b0|=0x01;if(Y[0]<0)b0|=0x02;
if(Y[1]>0)b1|=0x01;if(Y[1]<0)b1|=0x02;
if(Y[2]>0)b0|=0x04;if(Y[2]<0)b0|=0x08;
if(Y[3]>0)b1|=0x04;if(Y[3]<0)b1|=0x08;
if(Y[4]>0)b2|=0x04;if(Y[4]<0)b2|=0x08;
if(kind==="jump")b2|=0x80;
if(kind==="color")b2|=0xC0;
return[b0,b1,b2];
}
function writeDST(blocks,name){
const recs=[];
let px=0,py=0;
let minX=0,maxX=0,minY=0,maxY=0,count=0;
const move=(tx,ty,kind)=>{
while(true){
const dx=tx-px,dy=ty-py;
const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)) / 121));
const sx=Math.round(dx / n),sy=Math.round(dy / n);
recs.push(encodeTriple(sx,sy,n>1?"jump":kind));count++;
px+=sx;py+=sy;
minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);
if(n===1)break;
}
};
blocks.forEach((b,bi)=>{
if(bi>0){recs.push(encodeTriple(0,0,"color"));count++;}
for(const s of b.stitches){
const tx=Math.round(s.x*10),ty=Math.round(-s.y*10);
if(s.type==="trim"){
for(const[dx,dy]of[[2,2],[-4,-4],[2,2]]){recs.push(encodeTriple(dx,dy,"jump"));count++;}
continue;
}
move(tx,ty,s.type==="jump"||s.type==="move"?"jump":"stitch");
}
});
recs.push([0x00,0x00,0xF3]);count++;
const pad=(v,n)=>String(v).padStart(n," ");
let hdr="LA:"+(name||"design").slice(0,16).padEnd(16," ")+"\r"+
"ST:"+pad(count,7)+"\r"+"CO:"+pad(Math.max(0,blocks.length-1),3)+"\r"+
"+X:"+pad(maxX,5)+"\r"+"-X:"+pad(-minX,5)+"\r"+
"+Y:"+pad(maxY,5)+"\r"+"-Y:"+pad(-minY,5)+"\r"+
"AX:"+(px<0?"-":"+")+pad(Math.abs(px),5)+"\r"+"AY:"+(py<0?"-":"+")+pad(Math.abs(py),5)+"\r"+
"MX:+    0\r"+"MY:+    0\r"+"PD:******\r";
const out=new Uint8Array(512+recs.length*3);
out.fill(0x20,0,512);
for(let i=0;i<hdr.length;i++)out[i]=hdr.charCodeAt(i)&0x7f;
out[hdr.length]=0x1A;
recs.forEach((r,i)=>out.set(r,512+i*3));
return out;
}
// Ported from pyembroidery's writers (MIT License, Copyright (c) 2018 Tatarize), which are widely
const PEC_COLORS=[null,0x0e1f7c,0x0a55a3,0x008777,0x4b6baf,0xed171f,0xd15c00,0x913697,0xe49acb,0x915fac,0x9ed67d,0xe8a900,0xfeba35,0xffff00,0x70bc1f,0xba9800,0xa8a8a8,0x7d6f00,0xffffb3,0x4f5556,0x000000,0x0b3d91,0x770176,0x293133,0x2a1301,0xf64a8a,0xb27624,0xfcbbc5,0xfe370f,0xf0f0f0,0x6a1c8a,0xa8ddc4,0x2584bb,0xfeb343,0xfff36b,0xd0a660,0xd15400,0x66ba49,0x134a46,0x878787,0xd8ccc6,0x435607,0xfdd9de,0xf993bc,0x003822,0xb2afd4,0x686ab0,0xefe3b9,0xf73866,0xb54b64,0x132b1a,0xc70156,0xfe9e32,0xa8deeb,0x00673e,0x4e2990,0x2f7e20,0xffcccc,0xffd911,0x095ba6,0xf0f970,0xe3f35b,0xff9900,0xfff08d,0xffc8c8];
const JEF_COLORS=[null,0x000000,0xffffff,0xffff17,0xff6600,0x2f5933,0x237336,0x65c2c8,0xab5a96,0xf669a0,0xff0000,0xb1704e,0x0b2f84,0xe4c35d,0x481a05,0xac9cc7,0xfcf294,0xf999b7,0xfab381,0xc9a480,0x970533,0xa0b8cc,0x7fc21c,0xe5e5e5,0x889b9b,0x98d6bd,0xb2e1e3,0x368ba0,0x4f83ab,0x386a91,0x071650,0xf999a2,0xf9676b,0xe3311f,0xe2a188,0xb59474,0xe4cf99,0xffcb00,0xe1add4,0xc3007e,0x80004b,0x540571,0xb10525,0xcae0c0,0x899856,0x5c941a,0x003114,0x5dae94,0x4cbf8f,0x007772,0x595b61,0xfffff2,0xb15818,0xcb8a07,0x986c80,0x98692d,0x4d3419,0x4c330b,0x33200a,0x523a97,0x0d217e,0x1e77ac,0xb2dd53,0xf33689,0xde649e,0x984161,0x4c5612,0x4c881f,0xe4de79,0xcb8a1a,0xcba21c,0xff9805,0xfcb257,0xffe505,0xf0331f,0x1a842d,0x386cae,0xe3c4b4,0xe3ac81];
const ST=0,JU=1,TR=2,CO=3,EN=4;
function toCommands(blocks,maxStep,ox=0,oy=0){
const out=[];let px=0,py=0;
const go=(tx,ty,cmd)=>{
const dx=tx-px,dy=ty-py,n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)) / maxStep));
for(let i=1;i<=n;i++)out.push([Math.round(px+dx*i / n),Math.round(py+dy*i / n),cmd]);
px=tx;py=ty;
};
blocks.forEach((b,bi)=>{
if(bi>0)out.push([px,py,CO]);
for(const s of b.stitches){
if(s.type==="trim"){out.push([px,py,TR]);continue;}
go(Math.round(s.x*10)-ox,Math.round(s.y*10)-oy,s.type==="jump"||s.type==="move"?JU:ST);
}
});
out.push([px,py,EN]);
return out;
}
const rgbInt=c=>((Math.round(c[0])&255)<<16)|((Math.round(c[1])&255)<<8)|(Math.round(c[2])&255);
function colorDist(a,b){
const r1=(a>>16)&255,g1=(a>>8)&255,b1=a&255,r2=(b>>16)&255,g2=(b>>8)&255,b2=b&255;
const rm=Math.round((r1+r2) / 2),r=r1-r2,g=g1-g2,bb=b1-b2;
return(((512+rm)*r*r)>>8)+4*g*g+(((767-rm)*bb*bb)>>8);
}
function nearest(color,table){
let best=null,bd=Infinity;
table.forEach((t,i)=>{if(t==null)return;const d=colorDist(color,t);if(d<=bd){bd=d;best=i;}});
return best;
}
function bounds(cmds){
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const[x,y]of cmds){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
return[x0,y0,x1,y1];
}
function bytesOut(){
const a=[];
return{
a,u8:v=>a.push(v&255),i8:v=>a.push(v&255),
u16:v=>{a.push(v&255,(v>>8)&255);},u24:v=>{a.push(v&255,(v>>8)&255,(v>>16)&255);},
u32:v=>{a.push(v&255,(v>>8)&255,(v>>16)&255,(v>>>24)&255);},
f32:v=>{const b=new Uint8Array(new Float32Array([v]).buffer);a.push(...b);},
str:t=>{for(const ch of new TextEncoder().encode(t))a.push(ch);},
raw:arr=>{for(const v of arr)a.push(v&255);},
set16:(pos,v)=>{a[pos]=v&255;a[pos+1]=(v>>8)&255;},
set24:(pos,v)=>{a[pos]=v&255;a[pos+1]=(v>>8)&255;a[pos+2]=(v>>16)&255;},
set32:(pos,v)=>{a[pos]=v&255;a[pos+1]=(v>>8)&255;a[pos+2]=(v>>16)&255;a[pos+3]=(v>>>24)&255;},
bytes:()=>new Uint8Array(a),
};
}
function writeEXP(blocks){
const f=bytesOut();let xx=0,yy=0;
for(const[x,y,c]of toCommands(blocks,127)){
const dx=x-xx,dy=y-yy;xx+=dx;yy+=dy;
if(c===ST)f.raw([dx,-dy]);
else if(c===JU)f.raw([0x80,0x04,dx,-dy]);
else if(c===TR)f.raw([0x80,0x80,0x07,0x00]);
else if(c===CO)f.raw([0x80,0x01,0x00,0x00]);
}
return f.bytes();
}
function writeJEF(blocks){
const cmds=toCommands(blocks,127),f=bytesOut();
const threads=JEF_COLORS.slice(),palette=[];
let lastIdx=null,lastColor=null;
for(const b of blocks){
const col=rgbInt(b.color);
let idx=nearest(col,threads);
if(lastIdx===idx&&lastColor!==col){const keep=threads[idx];threads[idx]=null;idx=nearest(col,threads);threads[lastIdx]=keep;}
palette.push(idx);lastIdx=idx;lastColor=col;
}
const nColors=palette.length;
let points=1;
for(const[,,c]of cmds){if(c===ST)points+=1;else if(c===JU||c===CO)points+=2;}
const[x0,y0,x1,y1]=bounds(cmds),w=Math.round(x1-x0),h=Math.round(y1-y0);
const d=new Date(),p2=v=>String(v).padStart(2,"0");
f.u32(0x74+nColors*8);f.u32(0x14);
f.str(`${d.getFullYear()}${p2(d.getMonth()+1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`);
f.u8(0);f.u8(0);f.u32(nColors);f.u32(points);
f.u32(w<500&&h<500?1:w<1260&&h<1100?3:w<1400&&h<2000?2:w<2000&&h<2000?4:0);
const hw=Math.round(w / 2),hh=Math.round(h / 2);
f.u32(hw);f.u32(hh);f.u32(hw);f.u32(hh);
const edge=(ex,ey)=>{if(Math.min(ex,ey)>=0){f.u32(ex);f.u32(ey);f.u32(ex);f.u32(ey);}else{f.u32(-1);f.u32(-1);f.u32(-1);f.u32(-1);}};
edge(550-hw,550-hh);edge(250-hw,250-hh);edge(700-hw,1000-hh);edge(700-hw,1000-hh);
for(const t of palette)f.u32(t);
for(let i=0;i<nColors;i++)f.u32(0x0d);
let xx=0,yy=0;
for(const[x,y,c]of cmds){
const dx=x-xx,dy=y-yy;xx+=dx;yy+=dy;
if(c===ST)f.raw([dx,-dy]);
else if(c===CO)f.raw([0x80,0x01,dx,-dy]);
else if(c===JU)f.raw([0x80,0x02,dx,-dy]);
else if(c===EN)break;
}
f.raw([0x80,0x10]);
return f.bytes();
}
const PEC_BLANK=[0,0,0,0,0,0,240,255,255,255,255,15,8,0,0,0,0,16,4,0,0,0,0,32,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,2,0,0,0,0,64,4,0,0,0,0,32,8,0,0,0,0,16,240,255,255,255,255,15,0,0,0,0,0,0];
const pecBlank=()=>PEC_BLANK.slice();
function pecDraw(ext,pts,g,buffer){
const[l,t,r,b]=ext,W=48,H=38;
const sc=Math.min((W-buffer) / ((r-l)||1),(H-buffer) / ((b-t)||1));
const tx=-(r+l) / 2*sc+W / 2,ty=-(b+t) / 2*sc+H / 2;
for(const[x,y]of pts){
const gx=Math.floor(x*sc+tx),gy=Math.floor(y*sc+ty),i=gy*6+Math.floor(gx / 8);
if(gx>=0&&gy>=0&&i>=0&&i<g.length)g[i]|=1<<(gx%8);
}
}
function writePEC(f,cmds,colors,name){
f.str("LA:"+(name||"Untitled").slice(0,8).replace(/[^\x20-\x7e]/g,"_").padEnd(16," ")+"\r");
f.raw([0x20,0x20,0x20,0x20,0x20,0x20,0x20,0x20,0x20,0x20,0x20,0x20,0xff,0x00]);
f.u8(6);f.u8(38);
const table=PEC_COLORS.slice(),chart=new Array(table.length).fill(null);
for(const c of[...new Set(colors)]){const i=nearest(c,table);if(i==null)break;table[i]=null;chart[i]=c;}
const idx=colors.map(c=>nearest(c,chart));
if(idx.length){f.raw(new Array(12).fill(0x20));f.u8(idx.length-1);f.raw(idx);}
else f.raw([0x20,0x20,0x20,0x20,0x64,0x20,0x00,0x20,0x00,0x20,0x20,0x20,0xff]);
for(let i=idx.length;i<463;i++)f.u8(0x20);
const ext=bounds(cmds),start=f.a.length;
f.raw([0,0]);f.u24(0);f.raw([0x31,0xff,0xf0]);
f.u16(Math.round(ext[2]-ext[0]));f.u16(Math.round(ext[3]-ext[1]));f.u16(0x1e0);f.u16(0x1b0);
const val=(v,long,flag=0)=>{
if(!long&&v>-64&&v<63)f.u8(v&0x7f);
else{let w=(v&0x0fff)|0x8000|(flag<<8);f.u8((w>>8)&255);f.u8(w&255);}
};
let xx=0,yy=0,jumping=true,init=true,two=true;
for(const[x,y,c]of cmds){
const dx=x-xx,dy=y-yy;xx+=dx;yy+=dy;
if(c===ST){if(jumping){if(dx!==0&&dy!==0){val(0);val(0);}jumping=false;}val(dx);val(dy);}
else if(c===JU){jumping=true;const fl=init?0x10:0x20;val(dx,true,fl);val(dy,true,fl);}
else if(c===CO){if(jumping){val(0);val(0);jumping=false;}f.raw([0xfe,0xb0,two?2:1]);two=!two;}
else if(c===EN){f.u8(0xff);break;}
init=false;
}
f.set24(start+2,f.a.length-start);
const all=pecBlank();let run=[];
const flushAll=()=>{if(run.length)pecDraw(ext,run,all,4);run=[];};
for(const p of cmds){if(p[2]===ST)run.push(p);else flushAll();}
flushAll();f.raw(all);
let blk=[];
for(const p of cmds){
if(p[2]===ST)blk.push(p);
if(p[2]===CO){const g=pecBlank();pecDraw(ext,blk,g,5);f.raw(g);blk=[];}
}
{const g=pecBlank();pecDraw(ext,blk,g,5);f.raw(g);}
}
function writePES(blocks,name){
const cmds=toCommands(blocks,2047),colors=blocks.map(b=>rgbInt(b.color)),f=bytesOut();
f.str("#PES0001");
const pecAt=f.a.length;f.u32(0);
const[x0,y0,x1,y1]=bounds(cmds),cx=(x0+x1) / 2,cy=(y0+y1) / 2;
const left=x0-cx,top=y0-cy,right=x1-cx,bottom=y1-cy;
f.u16(1);f.u16(1);f.u16(1);f.u16(0xffff);f.u16(0);
f.u16(7);f.str("CEmbOne");
for(let i=0;i<8;i++)f.u16(0);
const width=right-left,height=bottom-top;
f.f32(1);f.f32(0);f.f32(0);f.f32(1);
f.f32(350+1300 / 2-width / 2);f.f32(100+height+1800 / 2-height / 2);
f.u16(1);f.u16(0);f.u16(0);f.u16(Math.trunc(width));f.u16(Math.trunc(height));
f.raw([0,0,0,0,0,0,0,0]);
const secAt=f.a.length;f.u16(0);
f.u16(0xffff);f.u16(0);
f.u16(7);f.str("CSewSeg");
const ax=left+cx,ay=bottom+cy;
let ci=0,code=nearest(colors[0]??0,PEC_COLORS),sx=0,sy=0,prev=-1,flag=-1,sections=0;
const log=[];
const groups=[];let cur=null;
for(const p of cmds){if(!cur||cur.c!==p[2]){cur={c:p[2],pts:[]};groups.push(cur);}cur.pts.push(p);}
for(const g of groups){
let seg;
if(g.c===JU){const last=g.pts[g.pts.length-1];seg=[[sx-ax,sy-ay],[last[0]-ax,last[1]-ay]];var fl=1;}
else if(g.c===CO){ci+=g.pts.length;code=nearest(colors[ci]??0,PEC_COLORS);continue;}
else if(g.c===ST){seg=g.pts.map(p=>{sx=p[0];sy=p[1];return[p[0]-ax,p[1]-ay];});fl=0;}
else continue;
if(flag!==-1)f.u16(0x8003);
flag=fl;
if(prev!==code){log.push([sections,code]);prev=code;}
f.u16(fl);f.u16(code);f.u16(seg.length);
for(const[x,y]of seg){f.u16(Math.trunc(x));f.u16(Math.trunc(y));}
sections++;
}
f.u16(log.length);
for(const[s,c]of log){f.u16(s);f.u16(c);}
f.set16(secAt,sections);
f.u16(0);f.u16(0);
f.set32(pecAt,f.a.length);
writePEC(f,toCommands(blocks,2047,x0,y0),colors,name);
return f.bytes();
}
function writeVP3(blocks){
const cmds=toCommands(blocks,127),a=[];
const u8=v=>a.push(v&255),u16=v=>a.push((v>>8)&255,v&255),u24=v=>a.push((v>>16)&255,(v>>8)&255,v&255);
const u32=v=>a.push((v>>>24)&255,(v>>16)&255,(v>>8)&255,v&255);
const s8=t=>{const b=new TextEncoder().encode(t);u16(b.length);for(const v of b)a.push(v);};
const s16=t=>{u16(t.length*2);for(const ch of t)u16(ch.charCodeAt(0));};
const hole=()=>{const at=a.length;u32(0);return at;};
const patch=at=>{const v=a.length-at-4;a[at]=(v>>>24)&255;a[at+1]=(v>>16)&255;a[at+2]=(v>>8)&255;a[at+3]=v&255;};
const groups=[];let cur=[];
for(const c of cmds){if(c[2]===CO){groups.push(cur);cur=[c];}else cur.push(c);}
groups.push(cur);
for(let i=0;i<groups.length;i++){
const g=groups[i],first=g.findIndex(c=>c[2]===ST);
let last=g.length-1;
while(last>=first&&last>=0&&g[last][2]!==ST)last--;
groups[i]=first<0?[]:g.slice(first,last+1);
}
const pts=cmds.filter(c=>c[2]===ST||c[2]===JU);
const[x0,y0,x1,y1]=pts.length?bounds(pts):[0,0,0,0];
const w=x1-x0,h=y1-y0,hw=w / 2,hh=h / 2,cx=x1-hw,cy=y1-hh,T=Math.trunc;
for(const ch of"%vsm%")u8(ch.charCodeAt(0));u8(0);
s16("Produced by     Software Ltd");
a.push(0,2,0);const fileEnd=hole();
s16("");
u32(T(x1*100));u32(T(y0*-100));u32(T(x0*100));u32(T(y1*-100));
u32(cmds.filter(c=>c[2]!==EN).length);u8(0);u8(groups.length);u8(12);u8(0);
u8(1);
a.push(0,3,0);const designEnd=hole();
u32(T(cx*100));u32(T(cy*-100));u8(0);u8(0);u8(0);
u32(T(hw)*-100);u32(T(hw)*100);u32(T(hh)*-100);u32(T(hh)*100);
u32(T(w)*100);u32(T(h)*100);
s16("");
a.push(0x64,0x64);u32(4096);u32(0);u32(0);u32(4096);
for(const ch of"xxPP")u8(ch.charCodeAt(0));a.push(1,0);
s16("Produced by     Software Ltd");
u16(groups.length);
groups.forEach((g,gi)=>{
a.push(0,5,0);const blockEnd=hole();
let fx=0,fy=0,lx=0,ly=0;
if(g.length){fx=g[0][0];fy=g[0][1];lx=g[g.length-1][0];ly=g[g.length-1][1];}
u32(T((fx-cx)*100));u32(T(-(fy-cy)*100));
const b=blocks[gi]||{},col=b.color?rgbInt(b.color):0;
a.push(1,0);u24(col);a.push(0,0,0,5,0x28);
s8(String(b.code||""));s8(String(b.name||"#"+col.toString(16).padStart(6,"0")));s8(String(b.brand||""));
u32(T((lx-fx)*100));u32(T(-(ly-fy)*100));
a.push(0,1,0);const stEnd=hole();
a.push(0x0a,0xf6,0);
let px=fx,py=fy,jumped=0,cut=false;
for(const[x,y,c]of g){
if(c===EN){if(!cut)a.push(0x80,3);break;}
if(c===TR){if(!cut)a.push(0x80,3);cut=true;continue;}
if(c===JU){jumped+=Math.hypot(x-px,y-py);px=x;py=y;continue;}
if(c!==ST)continue;
if(jumped>70&&!cut)a.push(0x80,3);
jumped=0;cut=false;px=x;py=y;
const dx=x-(g.lastX??fx),dy=y-(g.lastY??fy);g.lastX=x;g.lastY=y;
if(dx>=-127&&dx<=127&&dy>=-127&&dy<=127){u8(dx);u8(dy);}
else{a.push(0x80,1);u16(dx);u16(dy);a.push(0x80,2);}
}
if(g.length&&!cut)a.push(0x80,3);
patch(stEnd);
u8(0);
patch(blockEnd);
});
patch(designEnd);
patch(fileEnd);
return new Uint8Array(a);
}
function writeXXX(blocks){
const cmds=toCommands(blocks,123),f=bytesOut(),zeros=n=>{for(let i=0;i<n;i++)f.u8(0);};
const body=cmds.filter(c=>c[2]!==EN),last=cmds[cmds.length-1];
const[x0,y0,x1,y1]=bounds(cmds);
zeros(0x17);f.u32(body.length);zeros(0x0c);f.u32(blocks.length);f.u16(0);
f.u16(Math.trunc(x1-x0));f.u16(Math.trunc(y1-y0));
f.u16(last[0]);f.u16(-last[1]);f.u16(-x0);f.u16(y1);
zeros(0x42);f.u16(0);f.u16(0);zeros(0x73);f.u16(0x20);zeros(8);
const endAt=f.a.length;f.u32(0);
let xx=0,yy=0;
for(const[x,y,c]of body){
const dx=x-xx,dy=y-yy;xx=x;yy=y;
if(c===CO)f.raw([0x7f,0x08,dx,-dy]);
else if(c===TR)f.raw([0x7f,0x03,dx,-dy]);
else if(c===JU)f.raw([0x7f,0x01,dx,-dy]);
else if(c===ST){if(dx>-124&&dx<124&&dy>-124&&dy<124)f.raw([dx,-dy]);else{f.u8(0x7d);f.u16(dx);f.u16(-dy);}}
}
f.set32(endAt,f.a.length);
f.raw([0x7f,0x7f,0x02,0x14,0,0]);
for(const b of blocks){const c=b.color||[0,0,0];f.raw([0,c[0],c[1],c[2]]);}
for(let i=blocks.length;i<21;i++)f.u32(0);
f.u32(0xffffff00);f.raw([0,1]);
return f.bytes();
}
const FORMATS={dst:(b,n)=>writeDST(b,n),pes:writePES,jef:b=>writeJEF(b),exp:b=>writeEXP(b),vp3:b=>writeVP3(b),xxx:b=>writeXXX(b)};
function writeFormat(fmt,blocks,name){return(FORMATS[fmt]||FORMATS.dst)(blocks,name);}
function smoothLine(pts,step){
let r=resample(pts,step);
if(r.length>3){const o=[r[0]];for(let i=1;i<r.length-1;i++)o.push({x:(r[i-1].x+r[i].x+r[i+1].x) / 3,y:(r[i-1].y+r[i].y+r[i+1].y) / 3});o.push(r[r.length-1]);r=o;}
return r;
}
function offsetRails(center,halfW){
const n=center.length,A=[],B=[];
for(let i=0;i<n;i++){
const p=center[i],a=center[Math.max(0,i-1)],b=center[Math.min(n-1,i+1)];
let tx=b.x-a.x,ty=b.y-a.y;const L=Math.hypot(tx,ty)||1;tx /=L;ty /=L;
const nx=-ty,ny=tx;
A.push({x:p.x+nx*halfW,y:p.y+ny*halfW});B.push({x:p.x-nx*halfW,y:p.y-ny*halfW});
}
return[A,B];
}
function lineCorners(center,width){
const cl=cumLen(center),L=cl[cl.length-1],none={pts:center,cs:[],ring:false};if(!(L>2*width))return none;
const st=0.2,n=Math.max(4,Math.round(L / st)),P=[];for(let i=0;i<=n;i++)P.push(pointAt(center,cl,L*i / n));
const closed=dist(P[0],P[n])<0.3&&L>6*width,k=Math.max(3,Math.round(Math.min(1.2,Math.max(0.6,width*0.35)) / (L / n))),at=i=>closed?P[((i%n)+n)%n]:P[i];
const turn=i=>{if(!closed&&(i<k||i>n-k))return 0;const a=at(i-k),b=at(i),c=at(i+k);return Math.abs(Math.atan2((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x),(b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)));};
const T=P.map((_,i)=>turn(i)),C=[];for(let i=0;i<(closed?n:n+1);i++)if(T[i]>1.2){let top=true;for(let j=-k;j<=k&&top;j++){const q=closed?((i+j)%n+n)%n:i+j;if(q>=0&&q<=n&&j&&(T[q]>T[i]||T[q]===T[i]&&j<0))top=false;}if(top)C.push(i);}
if(!C.length)return none;
let Q=P.slice(),K=C;if(closed){Q=P.slice(0,n);const s=C[0];Q=Q.slice(s).concat(Q.slice(0,s));Q.push({...Q[0]});K=C.map(i=>i-s).filter(i=>i>0);}
const sharp=new Set(closed?[0,n,...K]:K),m=Q.length-1,G=i=>closed?Q[((i%m)+m)%m]:Q[Math.max(0,Math.min(m,i))];
const fix=new Map();for(const i of sharp){const a=G(i-3),b=G(i-1),c=G(i+1),d=G(i+3),ux=b.x-a.x,uy=b.y-a.y,vx=d.x-c.x,vy=d.y-c.y,cr=ux*vy-uy*vx;if(Math.abs(cr)>1e-6){const t=((c.x-b.x)*vy-(c.y-b.y)*vx) / cr,q={x:b.x+ux*t,y:b.y+uy*t};if(t>0&&dist(q,Q[i])<0.5)fix.set(i,q);}}
for(const[i,q]of fix)Q[i]=q;
for(let pass=0;pass<2;pass++){const c=Q.slice();Q=c.map((p,i)=>{let r=2;for(;r>0;r--){if(i-r<0||i+r>m)continue;let hit=false;for(let j=-r+1;j<r;j++)if(sharp.has(i+j))hit=true;if(!hit)break;}if(r<1||sharp.has(i))return p;let x=0,y=0;for(let j=-r;j<=r;j++){x+=c[i+j].x;y+=c[i+j].y;}return{x:x / (2*r+1),y:y / (2*r+1)};});}
return{pts:Q,cs:K.map(i=>Q[i]),ring:closed};
}
function satinLine(center,o){
o=o||{};if(!center||center.length<2)return[];
const width=Math.max(1,o.width||3),zig=o.spacing||0.4,pullMM=o.pull||0,maxLen=o.maxSatin||7,shortD=0.3,shortIn=0.15;
const cut=lineCorners(center,width),rr=cut.cs.length||cut.ring?openRails(cut.pts,cut.cs,width,zig / 2,14,cut.ring):null;
let pairs;
if(rr)pairs=rr.map(r=>[r.L,r.R]);
else{const c=smoothLine(center,Math.max(0.6,zig*1.5)),[A,B]=offsetRails(c,width / 2);pairs=railPairs(A,B,[],zig / 2);}
const comp=pairs.map(([a,b])=>insetPair([a,b],-pullMM));
const top=[];
comp.forEach((q,i)=>{
const side=i%2;let pt=q[side];
const prevSame=i>=2?comp[i-2][side]:null;
if(prevSame&&dist(prevSame,pt)<shortD){const z=q[1-side];pt={x:pt.x+(z.x-pt.x)*shortIn,y:pt.y+(z.y-pt.y)*shortIn};}
if(top.length){const pr=top[top.length-1],d=dist(pr,pt),nn=Math.ceil(d / maxLen);for(let j=1;j<nn;j++)top.push({x:pr.x+(pt.x-pr.x)*j / nn,y:pr.y+(pt.y-pr.y)*j / nn});}
top.push(pt);
});
const segs=[];
if(o.underlay!==false&&width>=2){const mid=pairs.map(([a,b])=>({x:(a.x+b.x) / 2,y:(a.y+b.y) / 2}));const walk=resample(mid,2.0);const w=walk.concat(walk.slice().reverse());w.under=true;segs.push(w);}
top.under=false;segs.push(top);
return segs;
}
function runLine(center,o){
o=o||{};if(!center||center.length<2)return[];
const sl=o.stitchLen||2.5,bean=o.bean||0;let pts=resample(center,sl);
if(bean>0){const b=[pts[0]];for(let i=1;i<pts.length;i++){for(let r=0;r<bean;r++)b.push(pts[i],pts[i-1]);b.push(pts[i]);}pts=b;}
pts.under=false;return[pts];
}
function rasterPoly(poly,pxmm,pad){
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const p of poly){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}
x0-=pad;y0-=pad;x1+=pad;y1+=pad;
const w=Math.max(1,Math.ceil((x1-x0) / pxmm)),h=Math.max(1,Math.ceil((y1-y0) / pxmm)),m=new Uint8Array(w*h);
const xs=poly.map(p=>(p.x-x0) / pxmm),ys=poly.map(p=>(p.y-y0) / pxmm);
for(let y=0;y<h;y++){const yc=y+0.5,xi=[];for(let i=0,j=poly.length-1;i<poly.length;j=i++)if((ys[i]>yc)!==(ys[j]>yc))xi.push(xs[i]+(yc-ys[i])*(xs[j]-xs[i]) / (ys[j]-ys[i]));xi.sort((a,b)=>a-b);for(let k=0;k+1<xi.length;k+=2)for(let x=Math.ceil(xi[k]);x<Math.floor(xi[k+1]);x++)if(x>=0&&x<w)m[y*w+x]=1;}
return{m,w,h,ox:x0,oy:y0};
}
function fillShape(poly,o){
o=o||{};if(!poly||poly.length<3)return[];
const pxmm=0.2,{m,w,h,ox,oy}=rasterPoly(poly,pxmm,0.5),angle=o.angle==null?45:o.angle,sp=o.spacing||0.25;
const segs=[];
if(o.underlay!==false){const um=ulErode(m,w,h,pxmm);fillStitches(um,w,h,pxmm,{angle:angle+90,spacing:ulSpacing(sp),stitchLen:ULK.len,pull:0,ox,oy}).forEach(v=>{v[0].under=true;segs.push(v[0]);});}
fillStitches(m,w,h,pxmm,{angle,spacing:sp,stitchLen:o.stitchLen||3,pull:o.pull||0,ox,oy}).forEach(v=>{v[0].under=false;segs.push(v[0]);});
return segs;
}
function inLine(a,b,c){
if(!a||!b||!c)return false;
const ux=b.x-a.x,uy=b.y-a.y,vx=c.x-b.x,vy=c.y-b.y,L=Math.hypot(ux,uy)*Math.hypot(vx,vy);
return L>1e-9&&(ux*vx+uy*vy) / L>-0.5;
}
function lineish(P){
if(P.some(q=>q&&q.edge))return false;
const Q=[];for(const q of P)if(q&&(!Q.length||Math.hypot(q.x-Q[Q.length-1].x,q.y-Q[Q.length-1].y)>0.02))Q.push(q);
if(Q.length<3)return true;
let turns=0;for(let i=2;i<Q.length;i++)if(!inLine(Q[i-2],Q[i-1],Q[i]))turns++;
return turns<0.85*(Q.length-2);
}
const segJogOf=(seg,end)=>lineish(end?seg.slice(-8):seg.slice(0,8))?0:0.4;
function assemble(groups,st){
st=st||{};
const tieLen=st.tie||0.8,tieLegs=st.tieLegs||2,trimLong=st.trimLongJump??4,maxConnect=st.maxConnect??1.5,stitchLen=st.stitchLen||3;
const blocks=[];let pos=null;
groups.forEach((grp,gi)=>{
const out=[],push=(p,type)=>out.push({x:p.x,y:p.y,type});
let jogNow=0.4;
const lock=(p,q)=>{
const d=dist(p,q)||1,ux=(q.x-p.x) / d,uy=(q.y-p.y) / d,nx=-uy,ny=ux,L=Math.min(tieLen,Math.max(0.7,d)),jog=jogNow;
const last=out[out.length-1],atP=last&&last.type==="stitch"&&Math.abs(last.x-p.x)<1e-3&&Math.abs(last.y-p.y)<1e-3;
if(!atP)push(p,"stitch");
for(let i=0;i<tieLegs;i++){push({x:p.x+ux*L+nx*jog,y:p.y+uy*L+ny*jog},"stitch");push({x:p.x+ux*L-nx*jog,y:p.y+uy*L-ny*jog},"stitch");push(p,"stitch");}
};
const lastDir=()=>{const a=out[out.length-2];return a?{x:a.x,y:a.y}:null;};
const runTo=(pts,maxLen)=>{for(let i=1;i<pts.length;i++){const p=pts[i-1],q=pts[i],n=Math.max(1,Math.ceil(dist(p,q) / maxLen-1e-3));for(let j=1;j<=n;j++)push({x:p.x+(q.x-p.x)*j / n,y:p.y+(q.y-p.y)*j / n},"stitch");if(q.edge)out[out.length-1].edge=true;}};
const sets=(grp.sets||[]).filter(s=>s&&s.length>=2),ordered=[];let at=pos;
while(sets.length){
let bi=0,bd=Infinity,rev=false;
sets.forEach((s,i)=>{const a=at?dist(at,s[0]):0,b=at?dist(at,s[s.length-1]):0;if(a<bd){bd=a;bi=i;rev=false;}if(b<bd){bd=b;bi=i;rev=true;}});
let s=sets.splice(bi,1)[0];if(rev){const r=s.slice().reverse();r.under=s.under;s=r;}ordered.push(s);at=s[s.length-1];
}
let cur=null;
for(const seg of ordered){
if(seg.length<2)continue;const first=seg[0];
if(!cur){push(first,"move");jogNow=segJogOf(seg);lock(first,seg[1]);}
else{const d=dist(cur,first);
if(d<=maxConnect)runTo([cur,first],stitchLen);
else{const prev=lastDir();if(prev)lock(cur,prev);if(d>trimLong)out.push({x:cur.x,y:cur.y,type:"trim"});push(first,"jump");jogNow=segJogOf(seg);lock(first,seg[1]);}
}
runTo(seg,stitchLen);cur=seg[seg.length-1];jogNow=segJogOf(seg,true);
}
if(cur){const prev=lastDir();if(prev)lock(cur,prev);}
pos=cur;
const minLen=st.minStitch??0.6,tol=0.2,maxPen=st.maxPen??Infinity,cs=0.8,sameHole=0.15;
const pen=new Map(),key=(x,y)=>Math.round(x / cs)+","+Math.round(y / cs);
const perp=(a,b,p)=>{const L=dist(a,b);if(L<1e-6)return dist(a,p);return Math.abs((b.x-a.x)*(a.y-p.y)-(a.x-p.x)*(b.y-a.y)) / L;};
const clean=[];let kept=null;
for(let i=0;i<out.length;i++){
const s=out[i];
if(s.type!=="stitch"){clean.push(s);kept=null;continue;}
if(!kept){clean.push(s);kept=s;pen.set(key(s.x,s.y),1);continue;}
let nxt=null;for(let j=i+1;j<out.length;j++){if(out[j].type==="stitch")nxt=out[j];break;}
const d=Math.hypot(s.x-kept.x,s.y-kept.y),k=key(s.x,s.y),over=(pen.get(k)||0)>=maxPen;
const back=nxt&&(s.x-kept.x)*(nxt.x-s.x)+(s.y-kept.y)*(nxt.y-s.y)<0;
const spike=back&&d<0.7&&Math.hypot(nxt.x-s.x,nxt.y-s.y)<1.2;
const gentle=nxt&&!s.edge&&d<0.5&&perp(kept,nxt,s)<0.4;
if(nxt&&(d<sameHole||spike||gentle||((d<minLen||over)&&perp(kept,nxt,s)<tol)))continue;
clean.push(s);kept=s;pen.set(k,(pen.get(k)||0)+1);
}
blocks.push({color:grp.color,label:grp.label??gi,type:grp.type||"fill",stitches:clean,jumps:0,travel:0});
});
blocks.forEach(b=>{const l=b.stitches[b.stitches.length-1];if(l&&l.type!=="trim")b.stitches.push({x:l.x,y:l.y,type:"trim"});});
return blocks;
}
const LINEART={
paperMin:200,
paperFrac:0.48,
inkMax:0.50,
chroma:60,
inkChroma:0.85,
accent:0.5,
paperOff:28,
paperOffFrac:0.04,
weak:32,
weakLen:3,
mid:70,
midLen:0.6,
thickFrac:0.06,
merge:0.4,
thinTo:1.0,
speck:0.25,
};
const FAINT={[-1]:{weak:55,weakLen:5,mid:95,midLen:1.2,speck:0.6},1:{weak:16,weakLen:1.2,mid:42,midLen:0.3,speck:0.08}};
function lineArt(o){
const t={...LINEART,...(FAINT[o.faint]||{})};
const sr=stripRuledRgba(o.rgba,o.w,o.h,o.hi);
const o1=sr?{...o,...sr}:o;
const r=lineArtOf(o1,t);if(r)return r;
const flat=evenLight(o1);if(!flat)return null;
const sr2=!sr?stripRuledRgba(flat.rgba,o1.w,o1.h,flat.hi):null;
return lineArtOf({...o1,...flat,...(sr2||{})},t);
}
function lineArtOf({rgba,w,h,pxmm,hi},t){
const n=w*h;if(n<64)return null;
const f=hi&&hi.rgba&&hi.w===w*(hi.f||1)&&hi.h===h*(hi.f||1)?hi.f||1:1,src=f>1?hi.rgba:rgba,W=w*f;
const L=new Float32Array(n),C=new Uint8Array(n),tone=new Float32Array(n),dk=new Uint8Array(n*3),clear=new Uint8Array(n);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
const j=y*w+x;let lo=256,ch=0,sum=0,cnt=0,r0=255,g0=255,b0=255;
for(let dy=0;dy<f;dy++)for(let dx=0;dx<f;dx++){
const i=((y*f+dy)*W+x*f+dx)*4;
if(src[i+3]<128)continue;
const r=src[i],g=src[i+1],b=src[i+2],l=0.299*r+0.587*g+0.114*b;
sum+=l;cnt++;
if(l<lo){lo=l;ch=Math.max(r,g,b)-Math.min(r,g,b);r0=r;g0=g;b0=b;}
}
if(!cnt){L[j]=256;tone[j]=256;clear[j]=1;dk[j*3]=dk[j*3+1]=dk[j*3+2]=255;continue;}
L[j]=lo;C[j]=ch;tone[j]=sum / cnt;dk[j*3]=r0;dk[j*3+1]=g0;dk[j*3+2]=b0;
}
const hist=new Uint32Array(257);for(let j=0;j<n;j++)hist[Math.min(256,Math.round(tone[j]))]++;
let acc=0,paper=255;for(let v=256;v>=0;v--){acc+=hist[v];if(acc>=n*0.35){paper=Math.min(255,v);break;}}
if(paper<LINEART.paperMin)return null;
let light=0;for(let v=Math.max(0,paper-LINEART.weak);v<=256;v++)light+=hist[v];
if(light<n*LINEART.paperFrac)return null;
let pc=0,pn=0;for(let j=0;j<n;j+=7)if(!clear[j]&&tone[j]>=paper-8){pn++;pc+=C[j]>LINEART.chroma?1:0;}
if(pn&&pc>pn*0.1)return null;
const weakAt=paper-t.weak,midAt=paper-t.mid;
let darkest=255;{const h2=new Uint32Array(257);let m=0;for(let j=0;j<n;j++)if(L[j]<weakAt){h2[Math.round(L[j])]++;m++;}if(!m)return null;let a=0;for(let v=0;v<=256;v++){a+=h2[v];if(a>=m*0.05){darkest=v;break;}}}
const strongAt=Math.min(weakAt-10,(paper+darkest) / 2);
const weak=new Uint8Array(n);let inkN=0,grey=0;
for(let j=0;j<n;j++)if(L[j]<weakAt){weak[j]=1;inkN++;if(C[j]<=LINEART.chroma)grey++;}
if(!inkN||inkN>n*LINEART.inkMax)return null;
const accentLim=Math.max(LINEART.accent,0.01*inkN*pxmm*pxmm);
const greyInk=grey>=inkN*LINEART.inkChroma&&(inkN-grey)*pxmm*pxmm<accentLim;
if(!greyInk){
let cx=0,cy=0,cn=0;
const hueRad=j=>{
const r=dk[j*3],g=dk[j*3+1],b=dk[j*3+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
if(d<1)return 0;
let h=mx===r?((g-b) / d)%6:mx===g?(b-r) / d+2:(r-g) / d+4;
return((h*60+360)%360)*Math.PI / 180;
};
for(let j=0;j<n;j++)if(weak[j]&&C[j]>45){const a=hueRad(j);cx+=Math.cos(a);cy+=Math.sin(a);cn++;}
if(cn<inkN*0.30)return null;
const h0=Math.atan2(cy,cx);let same=0,off=0;
for(let j=0;j<n;j++)if(weak[j]&&C[j]>45){
const a=hueRad(j),da=Math.abs(Math.atan2(Math.sin(a-h0),Math.cos(a-h0)));
if(da<=0.66)same++;
if(da>0.78)off++;
}
if(same<cn*0.88||off*pxmm*pxmm>=accentLim)return null;
}
const cand=new Uint8Array(n),ink=new Uint8Array(n),seen=new Uint8Array(n),minLen=t.weakLen / pxmm,midLen=t.midLen / pxmm;
const at=(x,y)=>x<0||y<0||x>=w||y>=h?256:L[y*w+x];
for(let j=0;j<n;j++){
if(tone[j]<strongAt){cand[j]=1;continue;}
if(!weak[j])continue;
const x=j%w,y=(j / w)|0,v=L[j];
if((v<=at(x-1,y)&&v<=at(x+1,y))||(v<=at(x,y-1)&&v<=at(x,y+1))||(v<=at(x-1,y-1)&&v<=at(x+1,y+1))||(v<=at(x+1,y-1)&&v<=at(x-1,y+1)))cand[j]=1;
}
for(let s=0;s<n;s++){
if(!cand[s]||seen[s])continue;
const comp=[s];seen[s]=1;let lo=256,x0=w,y0=h,x1=-1,y1=-1;
for(let q=0;q<comp.length;q++){
const i=comp[q],x=i%w,y=(i / w)|0;
if(L[i]<lo)lo=L[i];
if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;
const k=Y*w+X;if(cand[k]&&!seen[k]){seen[k]=1;comp.push(k);}
}
}
const len=Math.hypot(x1-x0,y1-y0);
if(lo<strongAt||len>=minLen||(lo<midAt&&len>=midLen))for(const i of comp)ink[i]=1;
}
{
const hystAt=paper-Math.max(13,Math.round(t.weak*0.58));
const bridgeAt=paper-Math.max(10,Math.round(t.weak*0.45));
const isRidge=j=>{
const x=j%w,y=(j / w)|0,v=L[j];
const ax=(a,b)=>v<=a&&v<=b&&Math.max(a,b)>=v+5;
return ax(at(x-1,y),at(x+1,y))||ax(at(x,y-1),at(x,y+1))||ax(at(x-1,y-1),at(x+1,y+1))||ax(at(x+1,y-1),at(x-1,y+1));
};
const inkNb=j=>{
const x=j%w,y=(j / w)|0;let c=0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
if(!dx&&!dy)continue;
const X=x+dx,Y=y+dy;if(X>=0&&Y>=0&&X<w&&Y<h&&ink[Y*w+X])c++;
}
return c;
};
const q=[];for(let j=0;j<n;j++)if(ink[j]&&inkNb(j)<=3)q.push(j);
for(let hq=0;hq<q.length;hq++){
const i=q[hq],x=i%w,y=(i / w)|0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
if(!dx&&!dy)continue;
const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;
const k=Y*w+X;
if(!ink[k]&&L[k]<hystAt&&isRidge(k)&&inkNb(k)<=3){ink[k]=1;q.push(k);}
}
}
const add=[];
for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
const j=y*w+x;
if(ink[j]||L[j]>=bridgeAt||inkNb(j)>4)continue;
if((ink[j-1]&&ink[j+1])||(ink[j-w]&&ink[j+w])||(ink[j-w-1]&&ink[j+w+1])||(ink[j-w+1]&&ink[j+w-1]))add.push(j);
}
for(const j of add)ink[j]=1;
}
const out=new Uint8Array(n);for(let j=0;j<n;j++)out[j]=ink[j]?0:1;
const D=distTo(out,w,h),half=LINE.upTo / 2 / pxmm;
let inkK=0,thick=0;for(let j=0;j<n;j++)if(ink[j]){inkK++;if(D[j]>half)thick++;}
if(!inkK||thick>inkK*LINEART.thickFrac)return null;
const ref=[0,0,0];let rk=0;
const edgePx=j=>{if(clear[j]||ink[j]||weak[j])return;const i=j*4;ref[0]+=rgba[i];ref[1]+=rgba[i+1];ref[2]+=rgba[i+2];rk++;};
for(let x=0;x<w;x++){edgePx(x);edgePx((h-1)*w+x);}for(let y=1;y<h-1;y++){edgePx(y*w);edgePx(y*w+w-1);}
if(rk){
for(let c=0;c<3;c++)ref[c] /=rk;
const Di=distTo(ink,w,h),far=2.5;
let off=0,tot=0;
for(let j=0;j<n;j+=2){
if(clear[j]||ink[j]||Di[j]<=far)continue;const i=j*4;tot++;
if(Math.hypot(rgba[i]-ref[0],rgba[i+1]-ref[1],rgba[i+2]-ref[2])>LINEART.paperOff)off++;
}
if(tot&&off>tot*LINEART.paperOffFrac)return null;
}
const r=LINEART.merge / pxmm,m=r>=0.75?closeMask(ink,w,h,r):ink;
if(m!==ink){
const invInk=new Uint8Array(n);for(let j=0;j<n;j++)invInk[j]=ink[j]?0:1;
const Dh=distTo(ink,w,h);
for(const hc of components(invInk,w,h)){
if(hc.x0===0||hc.y0===0||hc.x1===w-1||hc.y1===h-1||hc.idx.length<3)continue;
let dmax=0;for(const j of hc.idx)if(Dh[j]>dmax)dmax=Dh[j];
const diam=2*dmax*pxmm,area=hc.idx.length*pxmm*pxmm,effLen=diam>0.05?area / diam:0;
if(diam>=0.68&&effLen<=2.2*diam)for(const j of hc.idx)m[j]=0;
}
const R=Math.ceil(r)+1,thinD=LINEART.thinTo / 2 / pxmm;
for(let j=0;j<n;j++){
if(!m[j]||ink[j])continue;
const x=j%w,y=(j / w)|0;let dm=0;
for(let dy=-R;dy<=R&&dm<=thinD;dy++)for(let dx=-R;dx<=R;dx++){
const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=w||Y>=h)continue;
const k=Y*w+X;if(ink[k]&&D[k]>dm)dm=D[k];
}
if(dm>thinD)m[j]=0;
}
const mo=new Uint8Array(n);for(let j=0;j<n;j++)mo[j]=m[j]?0:1;
const Dm=distTo(mo,w,h),core=new Uint8Array(n);let any=false;
for(let j=0;j<n;j++)if(m[j]&&Dm[j]>half){core[j]=1;any=true;}
if(any){const Dc=distTo(core,w,h);for(let j=0;j<n;j++)if(m[j]&&!ink[j]&&Dc[j]<=half+r+1)m[j]=0;}
}
const keep=new Uint8Array(n),minPx=Math.max(2,Math.round(t.speck / (pxmm*pxmm)));
const dotMinPx=Math.max(2,Math.round(0.08 / (pxmm*pxmm)));
const comps=components8(m,w,h);
for(const c of comps){
if(c.idx.length>=minPx){for(const i of c.idx)keep[i]=1;continue;}
if(c.idx.length>=dotMinPx){
let lo=256;for(const i of c.idx)if(L[i]<lo)lo=L[i];
if(lo<strongAt)for(const i of c.idx)keep[i]=1;
}
}
const span=Math.max(40,paper-darkest),G=new Float32Array(n);
for(let j=0;j<n;j++)if(!clear[j]&&L[j]<paper-6)G[j]=Math.min(1,Math.max(0,(paper-L[j]) / span));
const traced=traceCenterlines({m:keep,G,w,h,pxmm});
const pr=[0,0,0],ir=[];let pk=0;
for(let j=0;j<n;j+=3){
if(clear[j])continue;
const i=j*4;
if(keep[j]&&L[j]<strongAt)ir.push([dk[j*3],dk[j*3+1],dk[j*3+2],L[j]]);
else if(!keep[j]&&tone[j]>=paper-8){pr[0]+=rgba[i];pr[1]+=rgba[i+1];pr[2]+=rgba[i+2];pk++;}
}
ir.sort((a,b)=>a[3]-b[3]);
const inkCol=ir.length?ir[(ir.length*0.3)|0].slice(0,3):[darkest,darkest,darkest];
const labels=new Int16Array(n);for(let j=0;j<n;j++)labels[j]=clear[j]?-1:keep[j]?1:0;
return{labels,palette:[pk?pr.map(v=>v / pk):[255,255,255],inkCol],bg:0,...(traced?{traced}:{})};
}
const EVEN={cell:4,top:0.9,minPaper:110,flat:12,fit:16,out:20,outFrac:0.12};
function evenLight({rgba,w,h,pxmm,hi}){
const n=w*h,Y=new Float32Array(n);
for(let j=0;j<n;j++){const i=j*4;if(rgba[i+3]<128)return null;Y[j]=0.299*rgba[i]+0.587*rgba[i+1]+0.114*rgba[i+2];}
const cs=Math.max(6,Math.round(EVEN.cell / pxmm)),gw=Math.ceil(w / cs),gh=Math.ceil(h / cs);if(gw*gh<16)return null;
const G=new Float32Array(gw*gh),hist=new Uint32Array(256);
for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
hist.fill(0);let m=0;
for(let y=gy*cs;y<Math.min(h,gy*cs+cs);y++)for(let x=gx*cs;x<Math.min(w,gx*cs+cs);x++){hist[Math.min(255,Y[y*w+x]|0)]++;m++;}
let a=0,v=0;for(;v<255;v++){a+=hist[v];if(a>=m*EVEN.top)break;}G[gy*gw+gx]=v;
}
let lo=255,top=0;for(const v of G){if(v<lo)lo=v;if(v>top)top=v;}
if(top-lo<EVEN.flat&&lo>=LINEART.paperMin)return null;
const X=i=>((i%gw)+0.5) / gw*2-1,Yc=i=>(((i / gw)|0)+0.5) / gh*2-1;
const terms=(x,y)=>[1,x,y,x*x,x*y,y*y,x*x*x,x*x*y,x*y*y,y*y*y],T=10;
const fit=use=>{
const A=Array.from({length:T},()=>new Float64Array(T+1));
for(let i=0;i<G.length;i++){if(!use[i])continue;const f=terms(X(i),Yc(i));for(let a=0;a<T;a++){for(let b=0;b<T;b++)A[a][b]+=f[a]*f[b];A[a][T]+=f[a]*G[i];}}
for(let c=0;c<T;c++){let p=c;for(let r=c+1;r<T;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];if(Math.abs(A[c][c])<1e-9)return null;
for(let r=0;r<T;r++)if(r!==c){const k=A[r][c] / A[c][c];for(let q=c;q<=T;q++)A[r][q]-=k*A[c][q];}}
return A.map((row,c)=>row[T] / row[c]);
};
const at=(co,x,y)=>terms(x,y).reduce((s,f,k)=>s+f*co[k],0);
let use=new Uint8Array(G.length).fill(1),co=fit(use);if(!co)return null;
use=G.map((v,i)=>Math.abs(v-at(co,X(i),Yc(i)))<=EVEN.out?1:0);
for(let i=0;i<G.length;i++)if(G[i]-at(co,X(i),Yc(i))>EVEN.out)return null;
let dropped=0;for(const u of use)if(!u)dropped++;
if(dropped>G.length*EVEN.outFrac)return null;
co=fit(use);if(!co)return null;
for(let i=0;i<G.length;i++)if(use[i]&&Math.abs(G[i]-at(co,X(i),Yc(i)))>EVEN.fit)return null;
const field=(x,y)=>Math.min(255,Math.max(EVEN.minPaper,at(co,x / w*2-1,y / h*2-1)));
for(let i=0;i<G.length;i++)if(at(co,X(i),Yc(i))<EVEN.minPaper)return null;
const lighten=(src,W,H,f)=>{
const out=new Uint8ClampedArray(src.length);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
const k=255 / field((x+0.5) / f,(y+0.5) / f),i=(y*W+x)*4;
if((0.299*src[i]+0.587*src[i+1]+0.114*src[i+2])*k>268)over++;
out[i]=src[i]*k;out[i+1]=src[i+1]*k;out[i+2]=src[i+2]*k;out[i+3]=src[i+3];
}
return out;
};
let over=0;
const f=hi&&hi.rgba&&hi.w===w*(hi.f||1)&&hi.h===h*(hi.f||1)?hi.f||1:1;
const lit=lighten(rgba,w,h,1);if(over>n*0.012)return null;
return{rgba:lit,hi:f>1?{...hi,rgba:lighten(hi.rgba,hi.w,hi.h,f)}:hi};
}
function lineArtProbe(rgba,w,h,pxmm){
const f=Math.max(1,Math.floor(Math.max(w,h) / 700)),w2=Math.floor(w / f),h2=Math.floor(h / f);if(w2<8||h2<8)return false;
const small=new Uint8ClampedArray(w2*h2*4),big=f>1?new Uint8ClampedArray(w2*f*h2*f*4):null;
for(let y=0;y<h2;y++)for(let x=0;x<w2;x++){const o=(y*w2+x)*4;let r=0,g=0,b=0;
for(let dy=0;dy<f;dy++)for(let dx=0;dx<f;dx++){const i=((y*f+dy)*w+x*f+dx)*4;r+=rgba[i];g+=rgba[i+1];b+=rgba[i+2];
if(big){const q=((y*f+dy)*w2*f+x*f+dx)*4;big[q]=rgba[i];big[q+1]=rgba[i+1];big[q+2]=rgba[i+2];big[q+3]=255;}}
const m=f*f;small[o]=r / m;small[o+1]=g / m;small[o+2]=b / m;small[o+3]=255;}
return!!lineArtOf({rgba:small,w:w2,h:h2,pxmm:pxmm*f,hi:big?{rgba:big,w:w2*f,h:h2*f,f}:null},LINEART);
}
function labelsKey(labels,w,h){
let a=0x811c9dc5,b=0x9747b28c;
for(let i=0;i<labels.length;i++){const v=labels[i]&0xffff;a=Math.imul(a^v,0x01000193);b=Math.imul(b^v,0x5bd1e995);b^=b>>>15;}
return w+"x"+h+":"+(a>>>0).toString(36)+"."+(b>>>0).toString(36);
}
const CACHE=[],CACHE_MAX=64;
function cached(key,fn){
for(let i=CACHE.length-1;i>=0;i--)if(CACHE[i][0]===key){const e=CACHE.splice(i,1)[0];CACHE.push(e);return e[1];}
const v=fn();CACHE.push([key,v]);if(CACHE.length>CACHE_MAX)CACHE.shift();return v;
}
function foldEdgeBlends(labels,palette,w,h,rgba){
const n=palette.length,area=new Array(n).fill(0);let tot=0;
for(let i=0;i<labels.length;i++)if(labels[i]>=0){area[labels[i]]++;tot++;}
if(!tot||n<3)return;
const big=area.map(a=>a>=tot*0.03);
const offSeg=(c,a,b)=>{
const ab=a.map((v,j)=>b[j]-v),ac=c.map((v,j)=>v-a[j]),L2=ab.reduce((s,v)=>s+v*v,0)||1;
const t=ab.reduce((s,v,j)=>s+v*ac[j],0) / L2;
return t<0.08||t>0.92?Infinity:Math.hypot(...ac.map((v,j)=>v-t*ab[j]));
};
const near2=(i,m)=>{
const x=i%w,y=(i / w)|0;
for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h&&labels[yy*w+xx]===m)return true;
}
return false;
};
const bandShare=(s,a,b)=>{let ns=0,both=0;for(let i=0;i<labels.length;i++)if(labels[i]===s){ns++;if(near2(i,a)&&near2(i,b))both++;}return ns?both / ns:0;};
const blend=new Uint8Array(n),band=new Array(n).fill(null);
const nearOther2=(i,s)=>{const x=i%w,y=(i / w)|0;
for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h&&labels[yy*w+xx]!==s)return true;}
return false;};
const solid=s=>{let c=0;for(let i=0;i<labels.length;i++)if(labels[i]===s&&!nearOther2(i,s)&&++c>=40)return true;return false;};
const bigs=[...Array(n).keys()].filter(s=>big[s]).sort((p,q)=>area[q]-area[p]);
for(const s of bigs)for(let a=0;a<n&&!blend[s];a++)for(let b=a+1;b<n;b++){
if(a===s||b===s||!big[a]||!big[b]||blend[a]||blend[b]||area[a]<=area[s]||area[b]<=area[s])continue;
if(offSeg(palette[s],palette[a],palette[b])<28&&(bandShare(s,a,b)>=0.75||(!solid(s)&&bandShare(s,a,b)>=0.5))){blend[s]=1;band[s]=[a,b];break;}
}
for(let s=0;s<n;s++){
if(big[s]||!area[s])continue;
for(let a=0;a<n&&!blend[s];a++)for(let b=a+1;b<n;b++)if(big[a]&&big[b]&&!blend[a]&&!blend[b]&&offSeg(palette[s],palette[a],palette[b])<28){if(!solid(s))blend[s]=1;break;}
}
const foldMixed=rgba?end=>{
const segDist=(r,g,b,A,B)=>{
const ab0=B[0]-A[0],ab1=B[1]-A[1],ab2=B[2]-A[2];
const ac0=r-A[0],ac1=g-A[1],ac2=b-A[2];
const t=Math.max(0,Math.min(1,(ab0*ac0+ab1*ac1+ab2*ac2) / (ab0*ab0+ab1*ab1+ab2*ab2||1)));
return Math.hypot(ac0-t*ab0,ac1-t*ab1,ac2-t*ab2);
};
const nb=[];
for(let s=0;s<n;s++){
if(big[s]||blend[s]||!area[s]||solid(s))continue;
let ok=0,miss=0;const maxMiss=area[s]*0.2;
for(let i=0;i<labels.length;i++){
if(labels[i]!==s)continue;
nb.length=0;
const x=i%w,y=(i / w)|0;
for(let dy=-2;dy<=2;dy++){
const yy=y+dy;if(yy<0||yy>=h)continue;
const row=yy*w;
for(let dx=-2;dx<=2;dx++){
const xx=x+dx;if(xx<0||xx>=w)continue;
const m=labels[row+xx];
if(m>=0&&m!==s&&end(m)&&!nb.includes(m))nb.push(m);
}
}
let hit=false;
if(nb.length>=2){
const r=rgba[i*4],g=rgba[i*4+1],b=rgba[i*4+2];
for(let p=0;p<nb.length&&!hit;p++)for(let q=p+1;q<nb.length;q++){
const a=nb[p],c=nb[q];
if((big[a]||big[c])&&segDist(r,g,b,palette[a],palette[c])<28){hit=true;break;}
}
}
if(hit)ok++;else if(++miss>maxMiss)break;
}
if(ok>=area[s]*0.8)blend[s]=1;
}
}:null;
if(foldMixed)foldMixed(m=>big[m]&&!blend[m]);
const onBigSeg=c=>{
for(let a=0;a<n;a++)if(big[a]&&!blend[a])for(let b=a+1;b<n;b++)if(big[b]&&!blend[b]&&offSeg(c,palette[a],palette[b])<28)return true;
return false;
};
const realEnd=palette.map((c,l)=>!blend[l]&&(big[l]||(area[l]>=tot*0.005&&!onBigSeg(c))));
for(let s=0;s<n;s++){
if(big[s]||blend[s]||!area[s]||solid(s))continue;
for(let a=0;a<n&&!blend[s];a++)for(let b=a+1;b<n;b++){
if(a===s||b===s||!realEnd[a]||!realEnd[b]||(!big[a]&&!big[b]))continue;
if(offSeg(palette[s],palette[a],palette[b])<28){blend[s]=1;break;}
}
}
if(foldMixed&&realEnd.some((v,l)=>v&&!big[l]))foldMixed(m=>realEnd[m]&&!blend[m]);
if(!blend.some(Boolean))return;
if(rgba&&band.some(Boolean)){
const next=labels.slice(),want=new Int32Array(labels.length).fill(-1);
for(let i=0;i<labels.length;i++){
const l=labels[i];if(l<0||!band[l])continue;
const[a,b]=band[l],A=palette[a],B=palette[b];let num=0,L2=0;
for(let j=0;j<3;j++){const d=B[j]-A[j];num+=d*(rgba[i*4+j]-A[j]);L2+=d*d;}
const tt=num / (L2||1),m=tt<0.5?a:b;
if(near2(i,m))next[i]=m;else if(Math.abs(tt-0.5)>0.15)want[i]=m;
}
const piece=(i,inSet)=>{const out=[i],seen=new Set(out);
for(let q=0;q<out.length;q++){const k=out[q],x=k%w,y=(k / w)|0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy,kk=yy*w+xx;
if((dx||dy)&&xx>=0&&yy>=0&&xx<w&&yy<h&&!seen.has(kk)&&inSet(kk)){seen.add(kk);out.push(kk);}}}
return out;};
const done=new Uint8Array(labels.length),size=new Map();
const sizeAt=k=>{if(size.has(k))return size.get(k);const c=next[k],p=piece(k,kk=>next[kk]===c&&want[kk]<0);
const n=p.length;for(const kk of p)size.set(kk,n);return n;};
for(let i=0;i<labels.length;i++){
if(want[i]<0||done[i])continue;
const m=want[i],p=piece(i,k=>want[k]===m&&!done[k]);let touches=false;
for(const k of p){done[k]=1;if(touches)continue;const x=k%w,y=(k / w)|0;
for(let dy=-1;dy<=1&&!touches;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy,kk=yy*w+xx;
if(xx>=0&&yy>=0&&xx<w&&yy<h&&want[kk]<0&&next[kk]===m&&sizeAt(kk)>=200){touches=true;break;}}}
if(!touches)for(const k of p)next[k]=m;
}
labels.set(next);
}
for(let pass=0;pass<12;pass++){
let left=0;const next=labels.slice();
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
const i=y*w+x,l=labels[i];if(l<0||!blend[l])continue;
const cnt=new Map();let best=-1,bc=0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;
const m=labels[yy*w+xx];if(m<0||blend[m])continue;
const c=(cnt.get(m)||0)+1;cnt.set(m,c);if(c>bc){bc=c;best=m;}
}
if(best>=0)next[i]=best;else left++;
}
labels.set(next);if(!left)break;
}
for(let i=0;i<labels.length;i++){
const l=labels[i];if(l<0||!blend[l])continue;
let bi=-1,bd=Infinity;
for(let m=0;m<n;m++)if(!blend[m]&&area[m]){const d=Math.hypot(...palette[m].map((v,j)=>v-palette[l][j]));if(d<bd){bd=d;bi=m;}}
labels[i]=bi;
}
}
function splitBackground(labels,palette,w,h,pxmm,cuts=true,hint=null){
const hasHint=Array.isArray(hint)&&hint.length>=3;
let bg=guessBackground(labels,w,h,true);
const dHint=l=>Math.hypot(palette[l][0]-hint[0],palette[l][1]-hint[1],palette[l][2]-hint[2]);
if(hasHint&&(bg<0||dHint(bg)>45)){
const onEdge=new Set();for(let x=0;x<w;x++){onEdge.add(labels[x]);onEdge.add(labels[(h-1)*w+x]);}for(let y=0;y<h;y++){onEdge.add(labels[y*w]);onEdge.add(labels[y*w+w-1]);}
let bd=45,match=-1;
for(const l of onEdge)if(l>=0){const d=dHint(l);if(d<bd){bd=d;match=l;}}
bg=match;
}
if(bg<0)return-1;
const seen=new Uint8Array(w*h),st=[];
const seed=i=>{if(labels[i]===bg&&!seen[i]){seen[i]=1;st.push(i);}};
for(let x=0;x<w;x++){seed(x);seed((h-1)*w+x);}
for(let y=0;y<h;y++){seed(y*w);seed(y*w+w-1);}
while(st.length){
const i=st.pop(),x=i%w,y=(i / w)|0;
if(x>0)seed(i-1);if(x<w-1)seed(i+1);if(y>0)seed(i-w);if(y<h-1)seed(i+w);
}
const rest=new Uint8Array(w*h);let any=false;
for(let i=0;i<labels.length;i++)if(labels[i]===bg&&!seen[i]){rest[i]=1;any=true;}
if(!any)return bg;
let others=0,fgArea=0,restArea=0;
if(!cuts){const area=new Map();for(let i=0;i<labels.length;i++){const l=labels[i];if(rest[i])restArea++;else if(l>=0&&l!==bg){area.set(l,(area.get(l)||0)+1);fgArea++;}}for(const a of area.values())if(a>=fgArea*0.02)others++;}
if(!cuts&&(others<1||(others===1&&fgArea<=restArea)))return bg;
const keep=cuts?despeckle(rest,w,h,Math.max(4,Math.round(2 / (pxmm*pxmm)))):outlinedPieces(labels,rest,seen,bg,w,h,pxmm,others>=2,others===1&&restArea>0&&fgArea>=1.8*restArea);
if(!keep.some(v=>v))return bg;
const nb=palette.length;palette.push(palette[bg].slice());
for(let i=0;i<labels.length;i++)if(labels[i]===bg&&!keep[i])labels[i]=nb;
return nb;
}
function hullArea(comp,w){
const rowMin=new Map(),rowMax=new Map();
for(const i of comp){
const x=i%w,y=(i / w)|0;
if(!rowMin.has(y)||x<rowMin.get(y))rowMin.set(y,x);
if(!rowMax.has(y)||x>rowMax.get(y))rowMax.set(y,x);
}
const pts=[];
for(const[y,x]of rowMin)pts.push([x,y]);
for(const[y,x]of rowMax)if(x!==rowMin.get(y))pts.push([x,y]);
if(pts.length<3)return comp.length;
pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
const lo=[],hi=[];
for(const p of pts){while(lo.length>=2&&cross(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(hi.length>=2&&cross(hi[hi.length-2],hi[hi.length-1],p)<=0)hi.pop();hi.push(p);}
const h=lo.slice(0,-1).concat(hi.slice(0,-1));
let a=0;
for(let i=0;i<h.length;i++){const p=h[i],q=h[(i+1)%h.length];a+=p[0]*q[1]-q[0]*p[1];}
return Math.max(comp.length,Math.abs(a)*0.5);
}
function hasInside(comp,rest,w,h,pxmm){
let x0=w,y0=h,x1=0,y1=0;for(const i of comp){const x=i%w,y=(i / w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
x0=Math.max(0,x0-1);y0=Math.max(0,y0-1);x1=Math.min(w-1,x1+1);y1=Math.min(h-1,y1+1);
const bw=x1-x0+1,bh=y1-y0+1,mine=new Uint8Array(bw*bh),seen=new Uint8Array(bw*bh),st=[];
for(const i of comp)mine[((i / w|0)-y0)*bw+(i%w)-x0]=1;
const seed=j=>{if(!mine[j]&&!seen[j]){seen[j]=1;st.push(j);}};
for(let x=0;x<bw;x++){seed(x);seed((bh-1)*bw+x);}for(let y=0;y<bh;y++){seed(y*bw);seed(y*bw+bw-1);}
while(st.length){const j=st.pop(),x=j%bw;if(x>0)seed(j-1);if(x<bw-1)seed(j+1);if(j>=bw)seed(j-bw);if(j<(bh-1)*bw)seed(j+bw);}
let n=0;for(let j=0;j<mine.length;j++)if(!mine[j]&&!seen[j])n++;
return n*pxmm*pxmm>=1;
}
function outlinedPieces(labels,rest,outer,bg,w,h,pxmm,multi=true,solidPlaque=false){
const keep=new Uint8Array(w*h),seen=new Uint8Array(w*h),sibs=[];
const inv=new Uint8Array(w*h);for(let i=0;i<inv.length;i++)inv[i]=rest[i]?0:1;
const d=distTo(inv,w,h);
const D8=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.41],[1,-1,1.41],[-1,1,1.41],[-1,-1,1.41]];
const D4=[[1,0],[-1,0],[0,1],[0,-1]];
const lim=Math.ceil(15 / pxmm);
for(let s=0;s<rest.length;s++){
if(!rest[s]||seen[s])continue;
const comp=[s],st=[s];seen[s]=1;let dm=0;
while(st.length){
const i=st.pop(),x=i%w;if(d[i]>dm)dm=d[i];
for(const j of[x>0?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<rest.length&&rest[j]&&!seen[j]){seen[j]=1;st.push(j);comp.push(j);}
}
const mm2=comp.length*pxmm*pxmm,across=2*dm*pxmm;
if(mm2<2||across<1)continue;
const solidNb=new Map(),th=[],restHits=[];
let rOut=0,rFg=0,rLim=0,rRest=0;
for(let q=0;q<comp.length;q++){
const i=comp[q],x=i%w,y=(i / w)|0;
if(d[i]>1.01)continue;
for(const[ux,uy]of D4){
const x1=x+ux,y1=y+uy,x2=x+2*ux,y2=y+2*uy;
if(x2<0||y2<0||x2>=w||y2>=h)continue;
const l1=labels[y1*w+x1],l2=labels[y2*w+x2];
if(l1>=0&&l1!==bg&&!rest[y1*w+x1]&&l2===l1)solidNb.set(l1,(solidNb.get(l1)||0)+1);
}
let best=Infinity,endType="",hitIdx=-1;
for(const[ux,uy,c]of D8){
let xx=x+ux,yy=y+uy;if(xx<0||yy<0||xx>=w||yy>=h)continue;
const l0=labels[yy*w+xx];if(l0<0||l0===bg||rest[yy*w+xx])continue;
let t=0;while(t<lim&&xx>=0&&yy>=0&&xx<w&&yy<h&&labels[yy*w+xx]===l0){t++;xx+=ux;yy+=uy;}
if(t*c<best){
best=t*c;hitIdx=-1;
if(t>=lim)endType="lim";
else if(xx<0||yy<0||xx>=w||yy>=h||outer[yy*w+xx])endType="out";
else if(rest[yy*w+xx]){endType="rest";hitIdx=yy*w+xx;}
else{
const nx=xx+ux,ny=yy+uy;
endType=nx<0||ny<0||nx>=w||ny>=h||outer[ny*w+nx]?"out":"fg";
}
}
}
if(isFinite(best)){
th.push(best*pxmm);
if(endType==="out")rOut++;else if(endType==="fg")rFg++;else if(endType==="lim")rLim++;
else{rRest++;if(hitIdx>=0)restHits.push(hitIdx);}
}
}
let sTot=0;for(const c of solidNb.values())sTot+=c;
let majorNb=0;for(const c of solidNb.values())if(c>=Math.max(4,sTot*0.12))majorNb++;
let ok=false;
if(multi&&majorNb>=2&&mm2>=3&&across>=1.2)ok=true;
else if((multi||solidPlaque)&&mm2>=5&&hasInside(comp,rest,w,h,pxmm))ok=true;
else if(th.length>=8){
th.sort((a,b)=>a-b);
const t25=th[th.length>>2],t50=th[th.length>>1],t75=th[(th.length*3)>>2];
const dEq=2*Math.sqrt(mm2 / Math.PI),rTot=rOut+rFg+rLim+rRest||1;
const outShare=rOut / rTot,fgShare=rFg / rTot,limShare=rLim / rTot,restShare=rRest / rTot;
const solidity=comp.length / hullArea(comp,w);
if(multi&&mm2>=20&&((across>=3&&across>=3*t50)||(across>=1.8&&dEq>=3.8*t50))){
const serifCounter=t25<0.65*t75&&mm2<20*t75*t75&&outShare>=0.7&&fgShare<0.15&&solidity>=0.85;
if(!serifCounter)ok=true;
}
else if(solidity<0.72&&mm2>=15&&across>=1.8&&(fgShare>=0.2||limShare>=0.2||t50>=5)&&(multi||outShare<=0.55))ok=true;
else if(mm2>=10&&across>=1.8&&((outShare<0.5&&t50>=1.2*across&&t25>=3.5)||(t50>=2*across&&t25>=6)))ok=true;
else if(mm2>=20&&across>=2.5&&outShare<=0.55&&restShare>=0.35&&t75>=3.5&&t50>=0.32*across)ok=true;
else if(solidPlaque&&mm2>=3&&outShare<=0.55&&(restShare+limShare)>=0.42)ok=true;
else if(mm2>=20&&across>=2.5&&restShare>=0.2&&t25>=3.5&&t50>=0.32*across)sibs.push({comp,restHits,rTot,minHit:0.2});
else if(solidPlaque&&mm2>=3&&restShare>=0.15)sibs.push({comp,restHits,rTot,minHit:0.15});
}
if(ok)for(const i of comp)keep[i]=1;
}
for(let pass=0;pass<2&&sibs.length;pass++){
let added=false;
for(let k=sibs.length-1;k>=0;k--){
const{comp,restHits,rTot,minHit}=sibs[k];let hits=0;
for(let q=0;q<restHits.length;q++)if(keep[restHits[q]])hits++;
if(hits>=rTot*minHit){for(const i of comp)keep[i]=1;sibs.splice(k,1);added=true;}
}
if(!added)break;
}
return keep;
}
function fixedLabels(rgba,w,h,fixed){
const palette=fixed.map(c=>c.slice(0,3)),labels=new Int32Array(w*h),cache=new Map();
for(let i=0;i<w*h;i++){
if(rgba[i*4+3]<128){labels[i]=-1;continue;}
const key=rgba[i*4]<<16|rgba[i*4+1]<<8|rgba[i*4+2];let l=cache.get(key);
if(l===undefined){let bd=Infinity;l=0;palette.forEach((c,j)=>{const d=(rgba[i*4]-c[0])**2+(rgba[i*4+1]-c[1])**2+(rgba[i*4+2]-c[2])**2;if(d<bd){bd=d;l=j;}});cache.set(key,l);}
labels[i]=l;
}
return{labels:smooth(smooth(labels,w,h,palette.length),w,h,palette.length),palette};
}
function analyze({rgba,w,h,k,pxmm,autoOrder,hi,bgHint,fixed,noBg,lines:wantLines,faint}){
const isFixed=Array.isArray(fixed)&&fixed.length>0;
const oneColor=!isFixed&&k===1;
const art=!isFixed&&!noBg&&!(k>1)?lineArt({rgba,w,h,pxmm,hi,faint}):null;
let{labels,palette}=art||(isFixed?fixedLabels(rgba,w,h,fixed):quantize(rgba,w,h,oneColor&&!noBg?2:k,pxmm));
const lines=hi&&!art&&!oneColor?detectLines(hi,w,h,pxmm):null;
const cuts=lines?cutLines(labels,palette,w,h,pxmm,lines):0;
if(!isFixed&&!art&&!oneColor)foldEdgeBlends(labels,palette,w,h,rgba);
let bg=art?0:isFixed||noBg?-1:splitBackground(labels,palette,w,h,pxmm,cuts>0,bgHint);
if(oneColor&&!noBg&&bg<0){({labels,palette}=quantize(rgba,w,h,1,pxmm));bg=-1;}
const key=labelsKey(labels,w,h);
const area=palette.map(()=>0);
let err=0,n=0;
for(let i=0;i<labels.length;i++){const l=labels[i];if(l<0)continue;area[l]++;const c=palette[l];err+=Math.abs(rgba[i*4]-c[0])+Math.abs(rgba[i*4+1]-c[1])+Math.abs(rgba[i*4+2]-c[2]);n++;}
const widths=palette.map((c,l)=>area[l]>0?typicalWidth(labels,w,h,l,pxmm,key):0);
let edges=0,pairs=0;
for(let y=0;y<h;y+=2)for(let x=0;x<w-1;x++){const a=labels[y*w+x],b=labels[y*w+x+1];if(a<0||b<0)continue;pairs++;if(a!==b)edges++;}
let order=null,orderFor=null;
if(autoOrder){
const on=palette.map((c,l)=>({label:l,bg:l===bg,area:area[l]})).filter(L=>L.area>0).sort((a,b)=>(a.bg-b.bg)||(b.area-a.area)).filter(L=>!L.bg).map(L=>L.label);
if(on.length>=2){orderFor=on;order=optimizeOrder(labels,w,h,pxmm,on,key);}
}
let lineN=0,lineN1=0,sewnN=0;const lineCols=[],lineCols1=[];
if(wantLines){
const bx=palette.map(()=>[w,h,-1,-1]);
for(let i=0;i<labels.length;i++){const l=labels[i];if(l<0)continue;const b=bx[l],x=i%w,y=(i / w)|0;if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(x>b[2])b[2]=x;if(y>b[3])b[3]=y;}
const f=pxmm<0.25?2:1,pm=pxmm*f,pad=Math.round(LINE.upTo / pxmm)+3;
palette.forEach((c,l)=>{
if(l===bg||!area[l])return;
const X0=Math.max(0,bx[l][0]-pad),Y0=Math.max(0,bx[l][1]-pad),cw=Math.ceil((Math.min(w-1,bx[l][2]+pad)-X0+1) / f),ch=Math.ceil((Math.min(h-1,bx[l][3]+pad)-Y0+1) / f),cm=new Uint8Array(cw*ch);
for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){let n=0;for(let dy=0;dy<f;dy++)for(let dx=0;dx<f;dx++){const X=x*f+dx+X0,Y=y*f+dy+Y0;if(X<w&&Y<h&&labels[Y*w+X]===l)n++;}if(2*n>=f*f)cm[y*cw+x]=1;}
const ls=lineSplit(cm,cw,ch,pm,LINE.upTo);let k=0,k1=0;for(const p of ls){k+=p.idx.length;if(p.W<=LINE.fineTo)k1+=p.idx.length;}
k=Math.min(area[l],k*f*f);k1=Math.min(k,k1*f*f);
lineN+=k;lineN1+=k1;sewnN+=area[l];if(k>=0.3*area[l])lineCols.push(l);if(k1>=0.3*area[l])lineCols1.push(l);
});
}
const lineFrac=sewnN?lineN / sewnN:0,lineFrac1=sewnN?lineN1 / sewnN:0;
return{labels,palette,bg,area,err,n,widths,edges,pairs,order,orderFor,key,lineFrac,lineCols,lineFrac1,lineCols1,...(art?{lineArt:true}:{}),...(art&&art.traced?{traced:art.traced}:{})};
}
function detectLines(hi,w,h,pxmm){
const f=hi.f||1,W=hi.w,H=hi.h,rgba=hi.rgba;
if(!rgba||W!==w*f||H!==h*f)return null;
const n=W*H,L=new Float32Array(n);
for(let i=0;i<n;i++)L[i]=rgba[i*4+3]<128?255:0.299*rgba[i*4]+0.587*rgba[i*4+1]+0.114*rgba[i*4+2];
const r=Math.max(1,Math.min(4,Math.ceil(0.3 / (pxmm / f))));
const k=2*r+1;
const filt=(src,isMax)=>{
const tmp=new Float32Array(n),out=new Float32Array(n);
const pad=isMax?-Infinity:Infinity;
const pass=(from,to,len,cnt,stride,step)=>{
const m=len+2*r,line=new Float32Array(m),g=new Float32Array(m),hh=new Float32Array(m);
for(let c=0;c<cnt;c++){
const base=c*stride;
for(let i=0;i<m;i++){const j=i-r;line[i]=j<0||j>=len?pad:from[base+j*step];}
if(isMax){
for(let i=0;i<m;i++)g[i]=i%k===0?line[i]:(g[i-1]>line[i]?g[i-1]:line[i]);
for(let i=m-1;i>=0;i--)hh[i]=(i%k===k-1||i===m-1)?line[i]:(hh[i+1]>line[i]?hh[i+1]:line[i]);
for(let i=0;i<len;i++){const a=hh[i],b=g[i+2*r];to[base+i*step]=a>b?a:b;}
}else{
for(let i=0;i<m;i++)g[i]=i%k===0?line[i]:(g[i-1]<line[i]?g[i-1]:line[i]);
for(let i=m-1;i>=0;i--)hh[i]=(i%k===k-1||i===m-1)?line[i]:(hh[i+1]<line[i]?hh[i+1]:line[i]);
for(let i=0;i<len;i++){const a=hh[i],b=g[i+2*r];to[base+i*step]=a<b?a:b;}
}
}
};
pass(src,tmp,W,H,W,1);pass(tmp,out,H,W,1,W);
return out;
};
const C=filt(filt(L,true),false);
const on=new Uint8Array(w*h),dark=new Float32Array(w*h).fill(256),col=new Uint8Array(w*h*3);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
const i=y*W+x;
if(rgba[i*4+3]<128||C[i]-L[i]<12)continue;
const j=((y / f)|0)*w+((x / f)|0);
on[j]=1;
if(L[i]<dark[j]){dark[j]=L[i];col[j*3]=rgba[i*4];col[j*3+1]=rgba[i*4+1];col[j*3+2]=rgba[i*4+2];}
}
return{on,col};
}
function cutLines(labels,palette,w,h,pxmm,lines){
const n=palette.length,area=new Array(n).fill(0);let tot=0;
for(let i=0;i<labels.length;i++)if(labels[i]>=0){area[labels[i]]++;tot++;}
if(!tot)return 0;
const solidPx=new Array(n).fill(0),minSolid=Math.max(25,Math.round(1.5 / (pxmm*pxmm)));
for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
const i=y*w+x,l=labels[i];if(l<0||area[l]>=tot*0.03||solidPx[l]>=minSolid)continue;
if(labels[i-1]===l&&labels[i+1]===l&&labels[i-w]===l&&labels[i+w]===l&&
labels[i-2]===l&&labels[i+2]===l&&labels[i-2*w]===l&&labels[i+2*w]===l&&
labels[i-w-1]===l&&labels[i-w+1]===l&&labels[i+w-1]===l&&labels[i+w+1]===l)solidPx[l]++;
}
const sig=area.map((a,l)=>a>=tot*0.03||solidPx[l]>=minSolid);
const{on,col}=lines;
const comp=new Int32Array(w*h).fill(-1),comps=[];
for(let s=0;s<on.length;s++){
if(!on[s]||comp[s]>=0)continue;
const idx=[s];comp[s]=comps.length;
for(let q=0;q<idx.length;q++){
const i=idx[q],x=i%w,y=(i / w)|0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;
const j=yy*w+xx;if(on[j]&&comp[j]<0){comp[j]=comps.length;idx.push(j);}
}
}
comps.push(idx);
}
const lum=c=>0.299*c[0]+0.587*c[1]+0.114*c[2];
const DIRS=[[1,0],[0,1],[1,1],[1,-1]];
const out=new Uint8Array(w*h);
{
const bg=guessBackground(labels,w,h,true),st=[];
const seed=i=>{if(bg>=0&&!out[i]&&!on[i]&&labels[i]===bg){out[i]=1;st.push(i);}};
for(let x=0;x<w;x++){seed(x);seed((h-1)*w+x);}
for(let y=0;y<h;y++){seed(y*w);seed(y*w+w-1);}
while(st.length){const i=st.pop(),x=i%w;if(x>0)seed(i-1);if(x<w-1)seed(i+1);if(i>=w)seed(i-w);if(i<(h-1)*w)seed(i+w);}
}
const nearOut=(x,y)=>{for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h&&out[yy*w+xx])return true;}return false;};
const sideHas=(x,y,ux,uy,X)=>{for(let t=1;t<=3;t++){const xx=x+ux*t,yy=y+uy*t;if(xx<0||yy<0||xx>=w||yy>=h)return false;const j=yy*w+xx;if(!on[j]&&labels[j]===X)return true;}return false;};
let cut=0;
const cutComp=new Uint8Array(comps.length);
for(let ci=0;ci<comps.length;ci++){
const idx=comps[ci];
const cs=idx.map(i=>[col[i*3],col[i*3+1],col[i*3+2]]).sort((a,b)=>lum(a)-lum(b));
const lc=cs[cs.length>>1];
let real=false;
for(let l=0;l<n;l++)if(sig[l]&&Math.hypot(lc[0]-palette[l][0],lc[1]-palette[l][1],lc[2]-palette[l][2])<60)real=true;
if(real)continue;
const mine=[];
for(const i of idx){
const own=labels[i];if(own<0)continue;
const x=i%w,y=(i / w)|0,cnt=new Map();let tc=0;
for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;
const j=yy*w+xx;if(on[j])continue;
const l=labels[j];if(l<0)continue;
cnt.set(l,(cnt.get(l)||0)+1);tc++;
}
let X=-1,bc=0;for(const[l,c]of cnt)if(c>bc){bc=c;X=l;}
if(X<0||bc*2<tc||!sig[X]||(own!==X&&sig[own]))continue;
if(DIRS.some(([ux,uy])=>sideHas(x,y,ux,uy,X)&&sideHas(x,y,-ux,-uy,X)))mine.push(i);
}
if(mine.length<idx.length*0.25)continue;
const inner=mine.filter(i=>!nearOut(i%w,(i / w)|0));
if(inner.length*pxmm<3||skelLength(inner,w)*pxmm<3)continue;
cutComp[ci]=1;
for(const i of mine){labels[i]=-3;cut++;}
}
if(!cut)return 0;
const thin=[];for(let i=0;i<labels.length;i++)if(labels[i]===-3)thin.push(i);
for(const i of thin)for(const j of[i+1,i+w])if(j<labels.length&&(j!==i+1||j%w)&&labels[j]>=0&&sig[labels[j]]){labels[j]=-3;cut++;}
const near=new Array(n).fill(0),left=new Array(n).fill(0);
for(let i=0;i<labels.length;i++){
const l=labels[i];if(l<0||sig[l])continue;
left[l]++;
const x=i%w,y=(i / w)|0;let nr=comp[i]>=0&&cutComp[comp[i]]===1;
for(let dy=-1;dy<=1&&!nr;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<w&&yy<h&&labels[yy*w+xx]===-3){nr=true;break;}}
if(nr)near[l]++;
}
const gone=palette.map((c,l)=>!sig[l]&&left[l]>0&&near[l]>=0.4*left[l]);
if(gone.some(Boolean))foldInto(labels,palette,w,h,gone);
return cut;
}
function skelLength(px,w){
const inS=new Map();px.forEach((p,k)=>inS.set(p,k));
const done=new Uint8Array(px.length),d=new Float64Array(px.length);
d.fill(Infinity);
const far=s=>{
const seen=[s];d[inS.get(s)]=0;
for(let q=0;q<seen.length;q++){
const i=seen[q],di=d[inS.get(i)],x=i%w;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
if(!dx&&!dy)continue;
if((dx<0&&x===0)||(dx>0&&x===w-1))continue;
const k=inS.get(i+dy*w+dx);if(k===undefined)continue;
const nd=di+(dx&&dy?1.41:1);if(nd<d[k]-1e-9){d[k]=nd;seen.push(px[k]);}
}
}
let b=s;for(const i of seen)if(d[inS.get(i)]>d[inS.get(b)])b=i;
const best=d[inS.get(b)];
for(const i of seen)d[inS.get(i)]=Infinity;
return[b,best,seen];
};
let sum=0;
for(let k=0;k<px.length;k++){
if(done[k])continue;
const[a,,piece]=far(px[k]);for(const i of piece)done[inS.get(i)]=1;
sum+=far(a)[1]+1;
}
return sum;
}
function foldInto(labels,palette,w,h,gone){
const n=palette.length;
for(let pass=0;pass<12;pass++){
let left=0;const next=labels.slice();
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
const i=y*w+x,l=labels[i];if(l<0||!gone[l])continue;
const cnt=new Map();let best=-1,bc=0;
for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=w||yy>=h)continue;
const m=labels[yy*w+xx];if(m<0||gone[m])continue;
const c=(cnt.get(m)||0)+1;cnt.set(m,c);if(c>bc){bc=c;best=m;}
}
if(best>=0)next[i]=best;else left++;
}
labels.set(next);if(!left)break;
}
for(let i=0;i<labels.length;i++){
const l=labels[i];if(l<0||!gone[l])continue;
let bi=-1,bd=Infinity;
for(let m=0;m<n;m++)if(!gone[m]){const d=Math.hypot(...palette[m].map((v,j)=>v-palette[l][j]));if(d<bd){bd=d;bi=m;}}
labels[i]=bi;
}
}
function rdThread(color,name,code,brand){return{color:color&0xffffff,name:name||null,code:code||null,brand:brand||null};}
function rdTableThread(t,brand){return t?rdThread(parseInt(t[0],16),t[1],t[2],brand):null;}
function rdSameThread(a,b){return!!a&&!!b&&a.color===b.color&&a.name===b.name&&a.code===b.code&&a.brand===b.brand;}
function rdBuf(bytes){
var u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),r={u:u,pos:0,len:u.length};
r.tell=function(){return r.pos;};
r.seek=function(n,whence){r.pos=whence===1?r.pos+n:n;};
r.has=function(n){return r.pos+n<=r.len;};
r.u8=function(){return r.has(1)?u[r.pos++]:null;};
r.u16le=function(){if(!r.has(2)){r.pos=r.len;return null;}var v=u[r.pos]|(u[r.pos+1]<<8);r.pos+=2;return v;};
r.u16be=function(){if(!r.has(2)){r.pos=r.len;return null;}var v=(u[r.pos]<<8)|u[r.pos+1];r.pos+=2;return v;};
r.u24le=function(){if(!r.has(3)){r.pos=r.len;return null;}var v=u[r.pos]|(u[r.pos+1]<<8)|(u[r.pos+2]<<16);r.pos+=3;return v;};
r.u24be=function(){if(!r.has(3)){r.pos=r.len;return null;}var v=(u[r.pos]<<16)|(u[r.pos+1]<<8)|u[r.pos+2];r.pos+=3;return v;};
r.u32le=function(){if(!r.has(4)){r.pos=r.len;return null;}var v=(u[r.pos]|(u[r.pos+1]<<8)|(u[r.pos+2]<<16))+u[r.pos+3]*16777216;r.pos+=4;return v;};
r.u32be=function(){if(!r.has(4)){r.pos=r.len;return null;}var v=u[r.pos]*16777216+((u[r.pos+1]<<16)|(u[r.pos+2]<<8)|u[r.pos+3]);r.pos+=4;return v;};
r.bytes=function(n){var s=Math.min(r.len,r.pos),e=Math.min(r.len,r.pos+n);r.pos=e;return u.subarray(s,e);};
r.str=function(n){var b=r.bytes(n),s="";for(var i=0;i<b.length;i++)s+=String.fromCharCode(b[i]);return s;};
r.str16=function(n){var b=r.bytes(n),s="";for(var i=0;i+1<b.length;i+=2)s+=String.fromCharCode((b[i]<<8)|b[i+1]);return s;};
return r;
}
function rdS8(b){return b>127?b-256:b;}
function rdS16(v){v&=0xffff;return v>0x7fff?v-0x10000:v;}
function rdS32(v){return v>0x7fffffff?v-0x100000000:v;}
function rdUtf8(s){try{return decodeURIComponent(escape(s));}catch(e){return s;}}
function rdPattern(){
var p={cmds:[],threads:[],meta:{},x:0,y:0};
p.abs=function(cmd,x,y){p.cmds.push([x,y,cmd]);p.x=x;p.y=y;};
p.rel=function(cmd,dx,dy){p.abs(cmd,p.x+(dx||0),p.y+(dy||0));};
p.stitch=function(dx,dy){p.rel(RD_ST,dx,dy);};
p.move=function(dx,dy){p.rel(RD_JU,dx,dy);};
p.trim=function(dx,dy){p.rel(RD_TR,dx,dy);};
p.colorChange=function(dx,dy){p.rel(RD_CO,dx,dy);};
p.stop=function(dx,dy){p.rel(RD_STOP,dx,dy);};
p.end=function(){p.rel(RD_EN,0,0);};
return p;
}
function rdInterpolateTrims(p,countMax,dist,clipping){
var s=p.cmds,i=-1,ie=s.length-1,x=0,y=0,count=0,start=0,jdx=0,jdy=0,jumping=false,trimmed=true;
while(i<ie){
i++;
var st=s[i],dx=st[0]-x,dy=st[1]-y,c=st[2];
x=st[0];y=st[1];
if(c===RD_ST){trimmed=false;jumping=false;}
else if(c===RD_CO||c===RD_TR){trimmed=true;jumping=false;}
if(c===RD_JU){
if(!jumping){jdx=0;jdy=0;count=0;start=i;jumping=true;}
count++;jdx+=dx;jdy+=dy;
if(!trimmed&&(count===countMax||(dist!=null&&(Math.abs(jdy)>dist||Math.abs(jdx)>dist)))){
var b=start>0?s[start-1]:[0,0];
s.splice(start,0,[b[0],b[1],RD_TR]);
start++;i++;ie++;trimmed=true;
}
if(clipping&&jdx===0&&jdy===0){s.splice(start,i+1-start);i=start-1;ie=s.length-1;}
}
}
}
function rdDuplicateColorAsStop(p){
var ti=0,init=true,last=null,s=p.cmds;
for(var k=0;k<s.length;k++){
var c=s[k][2];
if(c===RD_ST){
if(init){
if(ti>=p.threads.length)return;
if(last!=null&&ti!==0&&rdSameThread(p.threads[ti-1],p.threads[ti])){p.threads.splice(ti,1);s[last][2]=RD_STOP;}
else ti++;
init=false;
}
}else if(c===RD_CO){init=true;last=k;}
}
}
function rdDstDx(b0,b1,b2){
return((b2>>2)&1)*81-((b2>>3)&1)*81+((b1>>2)&1)*27-((b1>>3)&1)*27+((b0>>2)&1)*9-((b0>>3)&1)*9+
(b1&1)*3-((b1>>1)&1)*3+(b0&1)-((b0>>1)&1);
}
function rdDstDy(b0,b1,b2){
return-(((b2>>5)&1)*81-((b2>>4)&1)*81+((b1>>5)&1)*27-((b1>>4)&1)*27+((b0>>5)&1)*9-((b0>>4)&1)*9+
((b1>>7)&1)*3-((b1>>6)&1)*3+((b0>>7)&1)-((b0>>6)&1));
}
function rdDST(bytes){
var f=rdBuf(bytes),p=rdPattern(),hdr=f.bytes(512),start=0;
for(var i=0;i<hdr.length;i++){
if(hdr[i]!==13&&hdr[i]!==10)continue;
var line="";for(var k=start;k<i;k++)line+=String.fromCharCode(hdr[k]);
line=rdUtf8(line).trim();start=i;
if(line.length<=3)continue;
var key=line.slice(0,2).trim(),val=line.slice(3).trim();
if(key==="LA")p.meta.name=val;
else if(key==="TC"){var v=val.split(",").map(function(t){return t.trim();});var hex=(v[0]||"").replace("#","");p.threads.push(rdThread(parseInt(hex,16)||0,v[1],v[2]));}
else p.meta[key]=val;
}
var sequin=false;
while(f.has(3)){
var b0=f.u8(),b1=f.u8(),b2=f.u8(),dx=rdDstDx(b0,b1,b2),dy=rdDstDy(b0,b1,b2);
if((b2&0xf3)===0xf3)break;
else if((b2&0xc3)===0xc3)p.colorChange(dx,dy);
else if((b2&0x43)===0x43){p.move(dx,dy);sequin=!sequin;}
else if((b2&0x83)===0x83){if(sequin)p.stitch(dx,dy);else p.move(dx,dy);}
else p.stitch(dx,dy);
}
p.end();
rdInterpolateTrims(p,3,null,true);
return p;
}
function rdEXP(bytes){
var f=rdBuf(bytes),p=rdPattern();
while(f.has(2)){
var a=f.u8(),b=f.u8();
if(a!==0x80){p.stitch(rdS8(a),-rdS8(b));continue;}
var ctrl=b;
if(!f.has(2))break;
var x=rdS8(f.u8()),y=-rdS8(f.u8());
if(ctrl===0x80){p.trim();continue;}
if(ctrl===0x02){p.stitch(x,y);continue;}
if(ctrl===0x04){p.move(x,y);continue;}
if(ctrl===0x01){p.colorChange();if(x!==0||y!==0)p.move(x,y);continue;}
break;
}
p.end();
return p;
}
function rdJEF(bytes){
var f=rdBuf(bytes),p=rdPattern();
var offset=f.u32le();f.seek(20,1);
var n=f.u32le()||0;f.seek(88,1);
for(var i=0;i<n&&f.has(4);i++){
var idx=Math.abs(rdS32(f.u32le()));
p.threads.push(idx===0?null:rdTableThread(RD_JEF_THREADS[idx%RD_JEF_THREADS.length]||RD_JEF_THREADS[1],"Janome"));
}
f.seek(offset,0);
var ci=1;
while(f.has(2)){
var a=f.u8(),b=f.u8();
if(a!==0x80){p.stitch(rdS8(a),-rdS8(b));continue;}
var ctrl=b;
if(!f.has(2))break;
var x=rdS8(f.u8()),y=-rdS8(f.u8());
if(ctrl===0x02){p.move(x,y);continue;}
if(ctrl===0x01){
if(ci<p.threads.length&&p.threads[ci]===null){p.stop(0,0);p.threads.splice(ci,1);}
else{p.colorChange(0,0);ci++;}
continue;
}
break;
}
p.end();
p.threads=p.threads.map(function(t){return t||rdTableThread(RD_JEF_THREADS[1],"Janome");});
rdInterpolateTrims(p,null,30,true);
return p;
}
function rdXXX(bytes){
var f=rdBuf(bytes),p=rdPattern();
f.seek(0x27,0);
var n=f.u16le()||0;
f.seek(0x100,0);
while(true){
var b1=f.u8();if(b1===null)break;
if(b1===0x7d||b1===0x7e){var lx=f.u16le(),ly=f.u16le();if(ly===null)break;p.move(rdS16(lx),-rdS16(ly));continue;}
var b2=f.u8();if(b2===null)break;
if(b1!==0x7f){p.stitch(rdS8(b1),-rdS8(b2));continue;}
var b3=f.u8(),b4=f.u8();if(b4===null)break;
if(b2===0x01){p.move(rdS8(b3),-rdS8(b4));continue;}
if(b2===0x03){p.trim();var tx=rdS8(b3),ty=-rdS8(b4);if(tx!==0||ty!==0)p.move(tx,ty);continue;}
if(b2===0x08||(b2>=0x0a&&b2<=0x17)){p.colorChange();continue;}
if(b2===0x7f||b2===0x18)break;
}
p.end();
f.seek(2,1);
for(var i=0;i<n;i++){var c=f.u32be();if(c===null)break;p.threads.push(rdThread(c));}
return p;
}
function rdSigned12(b){b&=0xfff;return b>0x7ff?b-0x1000:b;}
function rdSigned7(b){return b>63?b-128:b;}
function rdPecStitches(f,p){
while(true){
var v1=f.u8(),v2=f.u8();
if(v2===null||(v1===0xff&&v2===0x00))break;
if(v1===0xfe&&v2===0xb0){f.seek(1,1);p.colorChange(0,0);continue;}
var jump=false,trim=false,x,y;
if(v1&0x80){
if(v1&0x20)trim=true;
if(v1&0x10)jump=true;
x=rdSigned12((v1<<8)|v2);
v2=f.u8();if(v2===null)break;
}else x=rdSigned7(v1);
if(v2&0x80){
if(v2&0x20)trim=true;
if(v2&0x10)jump=true;
var v3=f.u8();if(v3===null)break;
y=rdSigned12((v2<<8)|v3);
}else y=rdSigned7(v2);
if(jump)p.move(x,y);
else if(trim){p.trim();p.move(x,y);}
else p.stitch(x,y);
}
p.end();
}
function rdPec(f,p,chart){
f.seek(3,1);
var label=f.str(16).trim();if(label)p.meta.name=p.meta.name||label;
f.seek(0xf,1);
f.u8();f.u8();
f.seek(0xc,1);
var cc=f.u8();if(cc===null)return;
var colorBytes=f.bytes(cc+1),set=RD_PEC_THREADS,i;
if(!chart||!chart.length){for(i=0;i<colorBytes.length;i++)p.threads.push(rdTableThread(set[colorBytes[i]%set.length],"Brother"));}
else if(chart.length>=colorBytes.length){for(i=0;i<chart.length;i++)p.threads.push(chart[i]);}
else{
var map={};
for(i=0;i<colorBytes.length;i++){
var ix=colorBytes[i]%set.length,t=map[ix];
if(!t){t=chart.length?chart.shift():rdTableThread(set[ix],"Brother");map[ix]=t;}
p.threads.push(t);
}
}
f.seek(0x1d0-cc,1);
f.u24le();
f.seek(0x0b,1);
rdPecStitches(f,p);
}
function rdPesString(f){var n=f.u8();return n?rdUtf8(f.str(n)):null;}
function rdPesMeta(f,p){
var keys=["name","category","author","keywords","comments"];
for(var i=0;i<keys.length;i++){var v=rdPesString(f);if(v)p.meta[keys[i]]=v;}
}
function rdPesThreads(f,list){
if(f.u16le()||f.u16le()||f.u16le())return;
var n=f.u16le()||0;
for(var i=0;i<n&&f.pos<f.len;i++){
var code=rdPesString(f),color=f.u24be();f.seek(5,1);
var name=rdPesString(f),brand=rdPesString(f);rdPesString(f);
list.push(rdThread(color,name,code,brand));
}
}
var RD_PES_HEADERS={"#PES0050":[24,24],"#PES0055":[24,24],"#PES0056":[24,24],"#PES0060":[36,24],"#PES0070":[36,24],"#PES0080":[38,26]};
function rdPES(bytes){
var f=rdBuf(bytes),p=rdPattern(),chart=[],magic=f.str(8);
if(magic==="#PEC0001"){rdPec(f,p,chart);rdDuplicateColorAsStop(p);return p;}
var pecAt=f.u32le()||0;
try{
if(magic==="#PES0040"){f.seek(4,1);rdPesMeta(f,p);}
else if(RD_PES_HEADERS[magic]){var g=RD_PES_HEADERS[magic];f.seek(4,1);rdPesMeta(f,p);f.seek(g[0],1);rdPesString(f);f.seek(g[1],1);rdPesThreads(f,chart);}
else if(magic==="#PES0090"||magic==="#PES0100"){f.seek(4,1);rdPesMeta(f,p);f.seek(14,1);rdPesString(f);f.seek(magic==="#PES0090"?30:38,1);rdPesString(f);f.seek(34,1);rdPesThreads(f,chart);}
}catch(e){chart=[];}
f.seek(pecAt,0);
rdPec(f,p,chart);
rdDuplicateColorAsStop(p);
return p;
}
function rdVp3Skip(f){var n=f.u16be()||0;f.seek(n,1);}
function rdVp3Str8(f){var n=f.u16be()||0;return rdUtf8(f.str(n));}
function rdVP3(bytes){
var f=rdBuf(bytes),p=rdPattern();
f.seek(6,1);rdVp3Skip(f);f.seek(7,1);rdVp3Skip(f);f.seek(32,1);
var cx=rdS32(f.u32be()) / 100,cy=-(rdS32(f.u32be()) / 100);
f.seek(27,1);rdVp3Skip(f);f.seek(24,1);rdVp3Skip(f);
var n=f.u16be()||0;
for(var bi=0;bi<n&&f.pos<f.len;bi++){
f.seek(3,1);
var dist=f.u32be(),end=dist+f.tell();
var ax=rdS32(f.u32be()) / 100+cx,ay=-(rdS32(f.u32be()) / 100)+cy;
if(ax!==p.x||ay!==p.y)p.abs(RD_JU,ax,ay);
var colors=f.u8();f.u8();var col=0;
for(var m=0;m<colors;m++){col=f.u24be();f.u8();f.u16be();}
f.u8();f.u8();
var code=rdVp3Str8(f),name=rdVp3Str8(f),brand=rdVp3Str8(f);
p.threads.push(rdThread(col,name,code,brand));
f.seek(15,1);f.seek(3,1);
var bs=f.bytes(Math.max(0,end-f.tell())),i=0,sb=function(k){return rdS8(bs[k]);};
while(i<bs.length-1){
var x=sb(i),y=sb(i+1);i+=2;
if((x&0xff)!==0x80){p.stitch(x,y);continue;}
if(y===0x01){
if(i+4>bs.length)break;
x=rdS16((bs[i]<<8)|bs[i+1]);i+=2;
y=rdS16((bs[i]<<8)|bs[i+1]);i+=2;
p.stitch(x,y);i+=2;
}else if(y===0x03)p.trim();
}
f.seek(end,0);
if(bi+1<n)p.colorChange();
}
p.end();
return p;
}
var RD_READERS={dst:rdDST,pes:rdPES,pec:rdPES,jef:rdJEF,exp:rdEXP,vp3:rdVP3,xxx:rdXXX};
function rdToBlocks(p,opts){
opts=opts||{};
var blocks=[],ti=0,px=0,py=0,trimmed=true,fromFile=p.threads.length>0,cur;
var threadAt=function(i){
var t=p.threads[i];
if(t)return t;
var c=RD_PALETTE[i%RD_PALETTE.length];
return rdThread((c[0]<<16)|(c[1]<<8)|c[2]);
};
var open=function(t){
cur={color:[(t.color>>16)&255,(t.color>>8)&255,t.color&255],label:blocks.length,type:"import",stitches:[],jumps:0,travel:0};
if(t.name)cur.name=t.name;if(t.code)cur.code=t.code;if(t.brand)cur.brand=t.brand;
blocks.push(cur);cur.thread=t;
};
open(threadAt(0));
var add=function(x,y,type){cur.stitches.push({x:x / 10,y:y / 10,type:type});if(type==="jump")cur.jumps++;};
for(var k=0;k<p.cmds.length;k++){
var c=p.cmds[k],x=c[0],y=c[1],cmd=c[2];
if(cmd===RD_EN)break;
if(cmd===RD_ST){
if(opts.moveAfterTrim&&trimmed&&(x!==px||y!==py))add(x,y,"jump");
add(x,y,"stitch");trimmed=false;
}else if(cmd===RD_JU)add(x,y,"jump");
else if(cmd===RD_TR){if(!trimmed)add(px,py,"trim");trimmed=true;}
else if(cmd===RD_CO||cmd===RD_STOP){
var t=cmd===RD_CO?threadAt(++ti):cur.thread;
open(t);trimmed=true;
if(x!==px||y!==py)add(x,y,"jump");
}
px=x;py=y;
}
blocks=blocks.filter(function(b){return b.stitches.some(function(s){return s.type==="stitch";});});
blocks.forEach(function(b,i){
b.label=i;delete b.thread;
while(b.stitches.length&&b.stitches[b.stitches.length-1].type==="trim"&&i===blocks.length-1)b.stitches.pop();
});
if(opts.center){
var x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
blocks.forEach(function(b){b.stitches.forEach(function(s){if(s.type!=="stitch")return;x0=Math.min(x0,s.x);x1=Math.max(x1,s.x);y0=Math.min(y0,s.y);y1=Math.max(y1,s.y);});});
if(x0<=x1){var mx=Math.round((x0+x1)*5) / 10,my=Math.round((y0+y1)*5) / 10;blocks.forEach(function(b){b.stitches.forEach(function(s){s.x-=mx;s.y-=my;});});}
}
return{blocks:blocks,threadsFromFile:fromFile};
}
function sniff(bytes,filename){
var u=bytes?(bytes instanceof Uint8Array?bytes:new Uint8Array(bytes)):new Uint8Array(0);
var head="";for(var i=0;i<Math.min(8,u.length);i++)head+=String.fromCharCode(u[i]);
if(/^#PE[SC]\d{4}/.test(head))return"pes";
if(head.slice(0,6)==="%vsm%\0")return"vp3";
if(head.slice(0,3)==="LA:"&&u.length>=512)return"dst";
var m= /\.([a-z0-9]+)$/i.exec(filename||""),ext=m?m[1].toLowerCase():"";
if(ext==="pec")return"pes";
if(RD_READERS[ext])return ext;
if(u.length>=0x74){
var off=u[0]|(u[1]<<8)|(u[2]<<16),n=u[24]|(u[25]<<8);
if(u[3]===0&&u[4]===0x14&&u[5]===0&&off===0x74+n*8)return"jef";
}
if(u.length>0x100){var z=true;for(i=0;i<0x17;i++)if(u[i]){z=false;break;}if(z)return"xxx";}
return null;
}
function readFormat(fmt,bytes,opts){
opts=opts||{};
var u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
fmt=(fmt||sniff(u,opts.filename)||"").toLowerCase();
var reader=RD_READERS[fmt];
if(!reader)throw new Error("Unknown embroidery format: "+fmt);
var p=reader(u),r=rdToBlocks(p,{center:opts.center,moveAfterTrim:fmt==="vp3"});
var name=p.meta.name?String(p.meta.name).replace(/\0/g,"").trim():"";
var out={blocks:r.blocks,format:fmt,threadsFromFile:r.threadsFromFile};
if(name)out.name=name;
if(opts.commands)out.commands=p.cmds;
return out;
}
const FP_EXT=["pes","vp3","jef","xxx","exp","dst","pec"];
const FP_MAX={files:20000,inflate:6e6,letters:1500};
function zipList(bytes){
const u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),v=new DataView(u.buffer,u.byteOffset,u.byteLength),n=u.length;
let e=-1;for(let i=n-22;i>=0&&i>n-70000;i--)if(v.getUint32(i,true)===0x06054b50){e=i;break;}
if(e<0)throw new Error("not a zip");
const cnt=v.getUint16(e+10,true),out=[];let p=v.getUint32(e+16,true);
for(let k=0;k<cnt&&k<FP_MAX.files;k++){
if(p+46>n||v.getUint32(p,true)!==0x02014b50)break;
const fl=v.getUint16(p+8,true),how=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),us=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),at=v.getUint32(p+42,true);
const raw=u.subarray(p+46,p+46+nl);let name;try{name=new TextDecoder("utf-8",{fatal:true}).decode(raw);}catch(x){name=new TextDecoder("windows-1252").decode(raw);}
p+=46+nl+xl+cl;
if(/[\\/]$/.test(name))continue;
out.push({name:name.replace(/\\/g,"/"),read:async(cap=FP_MAX.inflate)=>{
if(fl&1)throw new Error("locked");if(at+30>n||v.getUint32(at,true)!==0x04034b50||us>cap)throw new Error("bad file");
const a=at+30+v.getUint16(at+26,true)+v.getUint16(at+28,true),d=u.subarray(a,a+cs);
if(how===0)return d;if(how!==8)throw new Error("packed another way");
const rd=new Blob([d]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(),parts=[];let len=0;
for(;;){const r=await rd.read();if(r.done)break;len+=r.value.length;if(len>cap){rd.cancel().catch(()=>{});throw new Error("too big");}parts.push(r.value);}
const o=new Uint8Array(len);let q=0;for(const b of parts){o.set(b,q);q+=b.length;}return o;
}});
}
return out;
}
function fpPieces(bytes,name,max=400){
const r=readFormat(null,bytes,{filename:name}),els=[],eb=[],th=[],hx=c=>"#"+c.map(v=>(v|0).toString(16).padStart(2,"0")).join("");let cur=null;
for(const b of r.blocks){
const t={hex:hx(b.color||[0,0,0]),name:b.name||null,code:b.code||null,brand:b.brand||null},l=th[th.length-1];
if(!l||l.hex!==t.hex)th.push(t);const k=th.length-1;
cur=null;for(const q of b.stitches){if(q.type!=="stitch"){cur=null;continue;}if(!cur){els.push(cur=[]);eb.push(k);}cur.push(q.x,q.y);}
}
const out=[],ci=[];els.forEach((e,i)=>{if(e.length<4)return;const p=out[out.length-1];if(p&&ci[ci.length-1]===eb[i]&&Math.hypot(p[p.length-2]-e[0],p[p.length-1]-e[1])<0.05)p.push(...e.slice(2));else{out.push(e);ci.push(eb[i]);}});
const b=fpBox(out);if(!out.length||!(b.x1-b.x0<max&&b.y1-b.y0<max&&Math.max(b.x1-b.x0,b.y1-b.y0)>0.3))throw new Error("no letter");
if(ci.length){const used=[...new Set(ci)].sort((a,c)=>a-c),m=new Map(used.map((v,i)=>[v,i]));out.ci=ci.map(v=>m.get(v));out.th=used.map(v=>th[v]);out.file=!!r.threadsFromFile;}
return out;
}
const fpBox=els=>{let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const e of els)for(let i=0;i<e.length;i+=2){x0=Math.min(x0,e[i]);x1=Math.max(x1,e[i]);y0=Math.min(y0,e[i+1]);y1=Math.max(y1,e[i+1]);}return{x0,y0,x1,y1};};
const fpR=v=>Math.round(v*100) / 100;
function fpLetter(els){const b=fpBox(els),L={els:els.map(e=>e.map((v,i)=>fpR(v-(i%2?b.y0:b.x0)))),w:fpR(b.x1-b.x0),h:fpR(b.y1-b.y0)};if(els.ci&&els.th){L.ci=els.ci.slice();L.th=els.th.map(t=>({...t}));if(!els.file)L.nofile=true;}return L;}
function fpThreads(g){const T=[],at=new Map();for(const c in g){const L=g[c];if(!L||!L.th||!L.ci)continue;for(const t of L.th)if(!at.has(t.hex)){at.set(t.hex,T.length);T.push({...t,...(L.nofile?{guess:true}:{})});}}return T.length>1?{T,at}:null;}
const FP_WORD={ampersand:"&",amp:"&",and:"&",period:".",dot:".",fullstop:".",stop:".",comma:",",question:"?",questionmark:"?",exclamation:"!",exclamationmark:"!",exclaim:"!",exclamationpoint:"!",apostrophe:"'",apos:"'",quote:'"',quotes:'"',quotation:'"',dash:"-",hyphen:"-",minus:"-",plus:"+",at:"@",atsign:"@",hash:"#",pound:"#",hashtag:"#",numbersign:"#",dollar:"$",percent:"%",asterisk:"*",slash:"/",forwardslash:"/",colon:":",semicolon:";",equals:"=",equal:"=",underscore:"_",leftparenthesis:"(",rightparenthesis:")",openparenthesis:"(",closeparenthesis:")",leftparen:"(",rightparen:")",zero:"0",one:"1",two:"2",three:"3",four:"4",five:"5",six:"6",seven:"7",eight:"8",nine:"9"};
const FP_UP= /^(upper|up|upr|uppercase|uppercases|uc|cap|caps|capital|capitals|big|majuscule|majuscules)$/i,FP_LO= /^(lower|lowercase|lowercases|lc|low|lw|lwr|sm|small|smalls|minuscule|minuscules)$/i,FP_NUM= /^(num|nums|number|numbers|numeral|numerals|digit|digits)$/i,FP_SKIP= /^(letter|letters|alphabet|alpha|font|fonts|embroidery|machine|design|designs|file|files|symbol|symbols|punctuation|punctuations|punct|special|pes|dst|jef|exp|vp3|xxx|hus|pec|sew|bx|format|formats|inch|inches|mm|size|sizes|case)$/i;
const FP_TAG={xs:"xs",xsm:"xs",xsmall:"xs",sm:"s",sml:"s",small:"s",med:"m",md:"m",medium:"m",lg:"l",lrg:"l",lge:"l",large:"l",big:"l",xl:"xl",xlg:"xl",xlarge:"xl"};
const fpTag=s=>{for(const t of fpToks(s))if(Object.hasOwn(FP_TAG,t.toLowerCase()))return FP_TAG[t.toLowerCase()];return"";};
const fpUntag=s=>s.replace(/[A-Za-z]+/g,(w,i)=>Object.hasOwn(FP_TAG,w.toLowerCase())&&!/[A-Za-z0-9]/.test(s[i-1]||"")?"":w);
const fpMM=(v,u)=>{const n=parseFloat(String(v).replace(/[_,]/,"."));return /^m/i.test(u)?n: /^c/i.test(u)?n*10:n*25.4;};
const FP_FR={"¼":.25,"½":.5,"¾":.75};
function fpSizes(s){
const out=[],push=(m,mm)=>{if(mm>=3&&mm<=400)out.push({mm:fpR(mm),rest:s.slice(0,m.index)+" "+s.slice(m.index+m[0].length)});};
{const m= /(\d+)[ _-]+(\d)[\/_-](\d)\s*[-_ ]?(?:inches|inch|in|")(?![a-z])/i.exec(s);if(m&&+m[3]>1&&+m[2]<+m[3])push(m,(+m[1]+m[2] / m[3])*25.4);}
for(const rx of[/(\d+[._,]\d+)\s*[-_ ]?(inches|inch|in|"|''|mm|cm)(?![a-z])/i, /(\d+)\s*[-_ ]?(inches|inch|in|"|''|mm|cm)(?![a-z])/i, /(?:^|[^\d])(\.\d+)\s*[-_ ]?(inches|inch|in|")(?![a-z])/i]){const m=rx.exec(s);if(m)push(m,fpMM(m[1],m[2]));}
{const m= /(\d*)([¼½¾])/.exec(s);if(m)push(m,((+m[1]||0)+FP_FR[m[2]])*25.4);}
{const m= /(?:^|[ _-])(half|quarter)[ _-]?inch/i.exec(s);if(m)push(m,m[1].toLowerCase()==="half"?12.7:6.35);}
out.push({mm:null,rest:s});return out;
}
const fpToks=s=>s.replace(/([a-z])([A-Z])(?=$|[^a-z])/g,"$1 $2").replace(/([A-Za-z]{2,})(\d+)/g,"$1 $2").split(/[\s_\-.()[\]{}+,~]+/).filter(Boolean);
function fpChar(rest,common,how){
const raw=rest.trim();let up=!!how.up,lo=!!how.lo;const one=[];
if([...raw].length===1)return{c:raw,up,lo};
for(const t of fpToks(raw)){
const k=t.toLowerCase();let m;
if(common.has(k))continue;
if(FP_UP.test(t)){up=true;lo=false;continue;}if(FP_LO.test(t)){lo=true;up=false;continue;}if(FP_NUM.test(t))continue;
if([...t].length===1){one.push({c:t});continue;}
if((m= /^(?:upper|uppercase|uc|cap|capital)([a-z])$/i.exec(t))||(m= /^([a-z])(?:upper|uppercase|uc|cap|caps)$/i.exec(t))){one.push({c:m[1],up:1});continue;}
if((m= /^(?:lower|lowercase|lc|small|sm)([a-z])$/i.exec(t))||(m= /^([a-z])(?:lower|lowercase|lc|sm)$/i.exec(t))){one.push({c:m[1],lo:1});continue;}
if((m= /^(?:num|number|digit|no)(\d)$/i.exec(t))||(m= /^0(\d)$/.exec(t))){one.push({c:m[1],weak:1});continue;}
if((m= /^([a-z])\1$/i.exec(t))){one.push({c:m[1],twin:t===k,weak:1});continue;}
if((m= /^([a-z])(\d{1,2})$/i.exec(t))){one.push({c:m[1],no:m[2]});continue;}
if(FP_WORD[k]){one.push({c:FP_WORD[k],weak:k.length<4});continue;}
}
const strong=one.filter(q=>!q.weak),L=strong.length?strong:one,al=L.filter(q=> /\p{L}/u.test(q.c));
const q=L.length===1?L[0]:al.length===1&&L.length===2?al[0]:null;
return q?{c:q.c,up:q.up?true:q.lo?false:up,lo:q.lo?true:q.up?false:lo,twin:!!q.twin,extra:L.length>1?L.find(z=>z!==q).c:q.no||""}:null;
}
const fpStem=p=>p.split("/").pop().replace(/\.[a-z0-9]+$/i,"");
function fpNames(paths){
const tags=paths.map(p=>fpTag(fpStem(p))||fpTag(p.split("/").slice(0,-1).join(" "))),many=t=>tags.filter(q=>q===t).length>paths.length*0.1;
if(new Set(tags.filter(many).filter(Boolean)).size<2)return fpNames1(paths);
const bare=fpNames1(paths.map(p=>p.split("/").map(fpUntag).join("/"))),word=paths.some(p=>fpToks(p).some(t=>(FP_UP.test(t)||FP_LO.test(t))&&!Object.hasOwn(FP_TAG,t.toLowerCase())));
const both=bare.some(q=>q.c&& /\p{Ll}/u.test(q.c))&&bare.filter(q=>q.c&& /\p{Lu}/u.test(q.c)).length>5&&bare.filter(q=>q.c&& /\p{Ll}/u.test(q.c)).length>5;
const sized=bare.map((q,i)=>({...q,path:paths[i],stem:fpStem(paths[i]),tag:tags[i]}));
if(word||both)return sized;
const plain=fpNames1(paths);return plain.map((q,i)=>({...q,alt:sized[i]}));
}
function fpNames1(paths){
const info=paths.map(p=>{const dirs=p.split("/").slice(0,-1);let mm=null,up=false,lo=false;const left=[];
for(const d of dirs){const R=fpSizes(d);if(R[0].mm)mm=R[0].mm;const T=fpToks(R[0].rest),u=T.some(t=>FP_UP.test(t)),l=T.some(t=>FP_LO.test(t));if(u!==l){up=u;lo=l;}left.push(T.filter(t=>!FP_UP.test(t)&&!FP_LO.test(t)&&!FP_NUM.test(t)&&!FP_SKIP.test(t)).join(" ").toLowerCase());}
return{path:p,stem:fpStem(p),dmm:mm,up,lo,dir:left.filter(Boolean).join("/")};});
const cnt=new Map();for(const f of info)for(const t of new Set(fpToks(fpSizes(f.stem)[0].rest).map(t=>t.toLowerCase())))cnt.set(t,(cnt.get(t)||0)+1);
const common=new Set([...cnt].filter(([t,n])=>n>Math.max(6,info.length*(t.length>1?0.4:0.8))&&!FP_UP.test(t)&&!FP_LO.test(t)).map(([t])=>t));
const groups=new Map();for(const f of info){const k=f.path.split("/").slice(0,-1).join("/");if(!groups.has(k))groups.set(k,[]);groups.get(k).push(f);}
for(const g of groups.values()){if(g.length<8)continue;const S=g.map(f=>fpSizes(f.stem)[0].rest.trim());let a=0,b=0;const s0=S[0];
while(a<s0.length&&S.every(s=>s[a]===s0[a]))a++;while(b<s0.length-a&&S.every(s=>s.length-b>a&&s[s.length-1-b]===s0[s0.length-1-b]))b++;
g.forEach((f,i)=>{f.mid=S[i].slice(a,S[i].length-b).replace(/^[\s_-]+|[\s_-]+$/g,"");});}
return info.map(f=>{
let best=null;const one=[...(f.mid||"")].length===1;
const dec= /\d[.,]\d+\s*-?(in|mm|cm|")/i.test(f.stem);
for(const r of fpSizes(f.stem)){if(dec&&r.mm!==fpSizes(f.stem)[0].mm)continue;const q=fpChar(r.rest,common,f);if(q&&(!best||(best.q.extra&&!q.extra)))best={q,mm:r.mm};}
if(!best&&one)best={q:{c:f.mid,up:f.up,lo:f.lo},mm:fpSizes(f.stem)[0].mm};
if(!best&&f.mid){const q=fpChar(f.mid,new Set(),f);if(q)best={q,mm:fpSizes(f.stem)[0].mm};}
const q=best&&best.q;let c=null;
if(q){c=q.up?q.c.toUpperCase():q.lo||q.twin?q.c.toLowerCase():q.c;if([...c].length!==1)c=q.c;}
return{path:f.path,stem:f.stem,c,mm:(best&&best.mm)||fpSizes(f.stem)[0].mm||f.dmm||null,dir:f.dir,extra:q&&q.extra||"",said:!!(q&&(q.up||q.lo||q.twin))};
});
}
function fpPick(files){
const ok=files.filter(f=>!/(^|\/)(__MACOSX(\/|$)|\.)/.test(f.name)),by={};
for(const f of ok){const x=(/\.([a-z0-9]+)$/i.exec(f.name)||[])[1];if(x)(by[x.toLowerCase()]=by[x.toLowerCase()]||[]).push(f);}
const max=Math.max(0,...FP_EXT.map(x=>(by[x]||[]).length)),ext=FP_EXT.find(x=>by[x]&&by[x].length>=max*0.8);
return{ext:ext||null,files:ext?by[ext].slice(0,FP_MAX.letters):[],bx:!!by.bx,ttf:!!(by.ttf||by.otf),zips:by.zip||[]};
}
const fpMed=a=>{const s=a.filter(v=>isFinite(v)).sort((x,y)=>x-y);return s.length?s[s.length>>1]:0;};
function fpCap(g){for(const set of["HIETLFXZNMKDBPR","ACGOSUVWY","0123456789","bdhkl"]){const v=[...set].map(c=>g[c]&&g[c].h).filter(Boolean);if(v.length>=2)return fpMed(v);}const all=Object.values(g).map(q=>q.h);return all.length?Math.max(...all):0;}
function fpSort(list){
if(list.some(q=>q.alt)){
const by={};for(const q of list)if(q.alt&&q.alt.c&&q.alt.tag)(by[q.alt.c.toLowerCase()]=by[q.alt.c.toLowerCase()]||[]).push(q.L.h);
const r=Object.values(by).filter(h=>h.length>1).map(h=>Math.max(...h) / Math.min(...h)),m=fpMed(r);
list=list.map(({alt,...q})=>r.length>4&&m>1.1&&r.filter(v=>Math.abs(v / m-1)<0.1).length>r.length*0.75?{...alt,L:q.L}:q);
}
const groups=new Map(),un=[];
for(const q of list){if(!q.c){un.push(q);continue;}const k=q.mm?"s"+q.mm:"d"+(q.tag||"")+"|"+q.dir+"|"+(/^\d+$/.test(q.extra)?q.extra:"");if(!groups.has(k))groups.set(k,{mm:q.mm||null,tag:q.tag||"",all:[]});groups.get(k).all.push(q);}
let G=[...groups.values()].map(gr=>{
const g={},twice=[];for(const q of gr.all)if(!g[q.c])g[q.c]=q.L;else twice.push(q);
for(const q of twice){const up=q.c.toUpperCase(),lo=q.c.toLowerCase(),alt=q.c===up?lo:up;if(!q.said&&up!==lo&&!g[alt]){const a=g[q.c],big=a.h>=q.L.h?a:q.L;g[up]=big;g[lo]=big===a?q.L:a;}else un.push(q);}
return{mm:gr.mm,tag:gr.tag,g};});
for(let ch=true;ch;){ch=false;for(let i=0;i<G.length&&!ch;i++)for(let j=i+1;j<G.length&&!ch;j++){const a=G[i],b=G[j];
if((a.mm&&b.mm&&a.mm!==b.mm)||a.tag!==b.tag||Object.keys(a.g).some(c=>b.g[c]))continue;
a.mm=a.mm||b.mm;Object.assign(a.g,b.g);G.splice(j,1);ch=true;}}
for(const s of G){s.cap=fpR(fpCap(s.g));s.mm=s.mm&&s.cap&&Math.abs(s.mm / s.cap-1)<0.2?s.mm:s.cap;}
G=G.filter(s=>s.mm>2).sort((a,b)=>a.mm-b.mm);
for(let i=G.length-1;i>0;i--)if(Math.abs(G[i].mm / G[i-1].mm-1)<0.03){const a=Object.keys(G[i-1].g).length>=Object.keys(G[i].g).length?G[i-1]:G[i],b=a===G[i]?G[i-1]:G[i];for(const c in b.g)if(!a.g[c])a.g[c]=b.g[c];G.splice(i-1,2,a);}
for(const q of un){let k=0,bd=Infinity;G.forEach((s,i)=>{const d=Math.abs(Math.log(q.mm?s.mm / q.mm:s.cap / Math.max(1,q.L.h)));if(d<bd){bd=d;k=i;}});q.size=k;}
return{sizes:G,un};
}
function fpZig(pts){
const V=[],D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),cos=(a,b,c)=>((b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)) / (D(a,b)*D(b,c)||1e-9);
for(let i=0;2*i+1<pts.length;i++){
const q={x:pts[2*i],y:pts[2*i+1],i},n=V.length,b=V[n-1],a=V[n-2];
if(b&&D(b,q)<0.02)continue;
if(a){const c=cos(a,b,q);if(c>0.4||(D(b,q)<0.5&&D(a,b)>1.2&&c>-0.8)){V[n-1]=q;continue;}}
V.push(q);
}
const n=V.length,M=V.map((q,i)=>i+1<n?{x:(q.x+V[i+1].x) / 2,y:(q.y+V[i+1].y) / 2}:q),out=[];
const rev=i=>{const a=V[i-1],b=V[i],c=V[i+1],l=D(a,b),m=D(b,c);return l<30&&m<30&&cos(a,b,c)<-0.5&&D(a,c)<Math.max(0.9,Math.min(1.9,0.5*Math.max(l,m)))&&D(M[i-1],M[i])<1.1;};
for(let i=1;i<n-1;){
if(!rev(i)){i++;continue;}
const s=i-1;let j=i,len=0;
for(;j<n-1&&rev(j);j++)if(j-s>8){const p=M[j-8],q=M[j-4],r=M[j];if((q.x-p.x)*(r.x-q.x)+(q.y-p.y)*(r.y-q.y)<-0.05)break;}
i=Math.max(j,i+1);if(j-s<8)continue;
for(let t=s;t+2<j;t++)len+=D(M[t],M[t+2]) / 2;
const adv=len / Math.max(1,j-s-2);if(len>=1&&adv>=0.05&&adv<=0.5)out.push(V.slice(s,j+1).map(q=>q.i));
}
return out;
}
const FP_ZIG=new WeakMap(),fpZigOf=el=>{let z=FP_ZIG.get(el);if(!z)FP_ZIG.set(el,z=fpZig(el.pts));return z;};
function fpZigEl(pts,v){
const at=i=>[pts[2*i],pts[2*i+1]],a=[],b=[],g=[];
v.forEach((i,j)=>{(j%2?b:a).push(...at(i));if(j%2)g.push([...at(v[j-1]),...at(i)]);});
return{t:"s",a,b,g,p:{}};
}
function fpZigMap(A0,B0,A1,B1){
const mids=(A,B)=>A.map((q,i)=>({x:(q.x+B[i].x) / 2,y:(q.y+B[i].y) / 2})),c0=cumLen(mids(A0,B0)),c1=cumLen(mids(A1,B1)),L0=c0[c0.length-1]||1,L1=c1[c1.length-1]||1;
const pair=t=>{const s=t*L1;let i=1;while(i<c1.length-1&&c1[i]<s)i++;const f=Math.max(0,Math.min(1,(s-c1[i-1]) / (c1[i]-c1[i-1]||1))),l=X=>({x:X[i-1].x+(X[i].x-X[i-1].x)*f,y:X[i-1].y+(X[i].y-X[i-1].y)*f});return[l(A1),l(B1)];};
const pg=A0.concat(B0.slice().reverse());
const move=q=>{
if(!nearPoly(q,pg,0.15))return q;
let k=0,f=0.5,bd=Infinity;A0.forEach((a,i)=>{const b=B0[i],vx=b.x-a.x,vy=b.y-a.y,u=Math.max(0,Math.min(1,((q.x-a.x)*vx+(q.y-a.y)*vy) / (vx*vx+vy*vy||1e-9))),d=Math.hypot(a.x+vx*u-q.x,a.y+vy*u-q.y);if(d<bd){bd=d;k=i;f=u;}});
const[a,b]=pair(c0[k] / L0);return{x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
};
const rows=(Q,v,dn,pull,max)=>{
const N=v.length-1,n0=Math.max(2,Math.round(N*L1 / L0*dn)),n=n0+(n0-N&1),T=[],out=[];
for(let j=0;j<=n;j++){const[a,b]=pair(j / n),w=dist(a,b)||1,s=j%2?b:a,o=j%2?a:b;T.push({x:s.x+(s.x-o.x) / w*pull,y:s.y+(s.y-o.y) / w*pull});}
for(let j=0;j<n;j++){
let r=Math.round(j*(N-1) / Math.max(1,n-1));if((r-j)%2)r+=r+1<N?1:-1;
const a=Q[v[r]],b=Q[v[r+1]],vx=b.x-a.x,vy=b.y-a.y,l2=vx*vx+vy*vy||1e-9,F=[0];
for(let i=v[r]+1;i<v[r+1];i++){const f=((Q[i].x-a.x)*vx+(Q[i].y-a.y)*vy) / l2;if(f>F[F.length-1]+0.05&&f<0.95)F.push(f);}
F.push(1);const w=dist(T[j],T[j+1]);
for(let i=0;i+1<F.length;i++){const m=Math.max(1,Math.ceil((F[i+1]-F[i])*w / max));for(let h=0;h<m;h++){const f=F[i]+(F[i+1]-F[i])*h / m;out.push({x:T[j].x+(T[j+1].x-T[j].x)*f,y:T[j].y+(T[j+1].y-T[j].y)*f});}}
}
out.push(T[n]);return out;
};
return{move,rows};
}
function fpScript(g){
let n=0,y=0;
for(const c of"adhilmnu"){const L=g[c];if(!L)continue;n++;const x=L.w-Math.max(0.25,L.w*0.06);let t=Infinity,b=-Infinity;for(const e of L.els)for(let i=0;i<e.length;i+=2)if(e[i]>=x){t=Math.min(t,e[i+1]);b=Math.max(b,e[i+1]);}const up=L.h-(t+b) / 2;if(b-t<L.h*0.35&&up>L.h*0.1&&up<L.h*0.78)y++;}
return n>=4&&y>=n*0.65;
}
function fpTops(g){
const H=s=>fpMed([...s].map(c=>g[c]&&g[c].h).filter(Boolean)),cap=fpCap(g)||10,xh=H("acenorsuvwx")||cap*0.65,asc=H("bdhkl")||cap,tops={};
for(const c in g){const h=g[c].h;let t=h;
if("gpqy".includes(c))t=h>xh*1.12?xh:h;
else if(c==="j"){const i=g.i?g.i.h:cap;t=h>i*1.08?i:h;}
else if(c==="f")t=h>asc*1.2?asc:h;
else if(c==="z")t=h>xh*1.35?xh:h;
else if(/\p{Lu}/u.test(c))t=h>cap*(/[JQ]/.test(c)?1.1:1.2)&& /^[JQGYZF]$/.test(c)?cap:h;
else if(c===","||c==="‚"||c==="„")t=Math.min(h,cap*0.16);
else if(c===";")t=g[":"]?g[":"].h:h*0.8;
else if("'\"`^*‘’“”°".includes(c))t=cap;
else if("-+~=<>–—•·".includes(c))t=cap*0.42+h / 2;
else if(c==="_")t=0;
else if("()[]{}|/\\@$".includes(c))t=h>cap*1.1?cap / 2+h / 2:h;
tops[c]=t;}
return{tops,cap,xh};
}
function fpFont(id,name,size,fix,script,space=0){
const{tops,cap}=fpTops(size.g),glyphs={},adv={},lsb={},u=size.mm,sp=Number.isFinite(+space)?+space:0,gap=(script?-0.035:0.08)*cap+sp*cap,TH=fpThreads(size.g);
for(const c in size.g){
const L=size.g[c],F=(fix&&fix[c])||{},up=L.up!=null?L.up:tops[c],dy=(F.dy||0)*u,dx=(F.dx||0)*u;let l=0,r=L.w;
if(L.h-up>cap*0.12){
let a=Infinity,b=-Infinity;for(const e of L.els)for(let i=0;i<e.length;i+=2)if(e[i+1]<up-cap*0.02){a=Math.min(a,e[i]);b=Math.max(b,e[i]);}
if(isFinite(a)&&b-a>L.w*0.2){l=a;r=b;}
}
glyphs[c]=L.els.map((e,k)=>({t:"r",pts:e.map((v,i)=>fpR(i%2?v-up+dy:v-l)),p:{stroke_method:"manual_stitch",fixed:true},...(TH?{ci:L.ci&&L.th&&L.th[L.ci[k]]?TH.at.get(L.th[L.ci[k]].hex):0}:{})}));
const net=Math.max((r-l)*0.25,r-l+gap+dx);
lsb[c]=fpR(dx);adv[c]=fpR(net+dx);
}
return{id,name,license:"",own:true,size:u,minScale:0.85,maxScale:1.15,leading:fpR(u*1.55),advDefault:fpR(u*0.6),advSpace:fpR((script?0.32:0.38)*cap),adv,kern:{},lsb,glyphs,...(TH?{threads:TH.T}:{})};
}
const FP_ROWS=["ABCDEFGHIJKLM","NOPQRSTUVWXYZ","abcdefghijklm","nopqrstuvwxyz","0123456789"];
function fpRow(els,n){
const it=els.map((e,i)=>({e,i,...fpBox([e])})).sort((a,b)=>a.x0-b.x0),cl=[];
for(const q of it){const c=cl[cl.length-1];if(c&&q.x0<=c.x1+0.05){c.x1=Math.max(c.x1,q.x1);c.it.push(q);}else cl.push({x1:q.x1,x0:q.x0,it:[q]});}
if(cl.length<n)return null;
const cut=new Set(cl.slice(1).map((c,i)=>({i:i+1,g:c.x0-cl[i].x1})).sort((a,b)=>b.g-a.g).slice(0,n-1).map(q=>q.i)),out=[];
cl.forEach((c,i)=>{if(!i||cut.has(i))out.push([]);out[out.length-1].push(...c.it);});
return out.map(l=>l.sort((a,b)=>a.i-b.i).map(q=>q.e));
}
function fpRows(files){
const F=files.slice().sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})),left=FP_ROWS.slice(),g={};let got=0;
for(const f of F){
const m= /(?:^|[^A-Za-z0-9])([A-Za-z0-9]) ?[-_ ]?(?:to)?[-_ ]? ?([A-Za-z0-9])(?:$|[^A-Za-z0-9])/.exec(fpStem(f.name));
let row=m&&left.find(r=>r[0]===m[1]&&r[r.length-1]===m[2]);
if(!row)row=left.find(r=>{const L=fpRow(f.els,r.length);if(!L)return false;const c=L.map(e=>{const b=fpBox(e);return b.x1-b.x0;}),gap=L.slice(1).map((e,i)=>fpBox(e).x0-fpBox(L[i]).x1);return Math.max(...c)<6*fpMed(c)&&Math.min(...gap)>0.4;});
const L=row&&fpRow(f.els,row.length);if(!L)continue;
left.splice(left.indexOf(row),1);got++;
const base=fpMed([...row].map((c,i)=>"gjpqyfQJz".includes(c)?NaN:fpBox(L[i]).y1));
[...row].forEach((c,i)=>{const q=fpLetter(L[i]),b=fpBox(L[i]);q.up=fpR(base-b.y0);g[c]=q;});
}
if(!got)return null;const cap=fpR(fpCap(g));return{sizes:[{mm:cap,cap,g}],un:[]};
}
const OPS={
digitize:a=>{const blocks=digitize(a);return{value:{blocks,report:pathReport(blocks)}};},
again:a=>{const{v:blocks,tap}=againRun(()=>digitize(a));return{value:{blocks,report:pathReport(blocks)},stored:tap};},
analyze:a=>{const r=analyze(a);return{value:r,transfer:[r.labels.buffer]};},
paperClean:a=>{const r=paperClean(a.rgba,a.w,a.h,{mm:a.mm});return{value:r,transfer:r?[r.rgba.buffer]:[]};},
};
let wkUrl=null,wkBroken=false,wkSeq=0;
const counts={worker:0,here:0,cancelled:0,adopted:0};
const canWork=()=>typeof Worker!=="undefined"&&typeof Blob!=="undefined"&&typeof URL!=="undefined"&&!!URL.createObjectURL&&typeof document!=="undefined";
const FAST_MS=400,FAST_EDIT_MS=2000;
const kindOf=(op,args)=>op==="digitize"&&args&&args.settings&&args.settings._hintFast?"fast":op;
function makeLane(){
let wk=null,current=null,inflight=null,sent=0;const lastMs={};
function runHere(job){
if(current===job)current=null;
counts.here++;
let v;try{v=OPS[job.op==="again"?"digitize":job.op](job.args).value;}catch(e){job.reject(e);return;}
job.resolve(v);
}
function stop(){if(wk){try{wk.terminate();}catch(e){}wk=null;}inflight=null;}
function workerFailed(){
wkBroken=true;stop();
const j=current;if(j&&(j.sent||j.queued))runHere(j);
}
function startWorker(){
if(wk||wkBroken||!canWork())return wk;
try{
if(!wkUrl)wkUrl=URL.createObjectURL(new Blob(["("+stitchKitEngine.toString()+")(self);\n"],{type:"text/javascript"}));
wk=new Worker(wkUrl);
}catch(e){wkBroken=true;wk=null;return null;}
wk.onmessage=e=>{
const d=e.data;if(!d)return;
if(inflight&&d.id===inflight.id){if(d.ms!=null)lastMs[inflight.kind]=d.ms;inflight=null;}
const j=current;
if(j&&j.queued&&!inflight){j.queued=false;if(!post(j))runHere(j);return;}
if(!j||d.id!==j.id)return;
if(!d.ok){runHere(j);return;}
current=null;counts.worker++;j.resolve(d.result);
};
wk.onerror=e=>{if(e&&e.preventDefault)e.preventDefault();workerFailed();};
wk.onmessageerror=()=>workerFailed();
return wk;
}
function post(job){try{wk.postMessage({id:job.id,op:job.op,args:job.args});job.sent=true;inflight=job;return true;}catch(e){return false;}}
function run(op,args){
sent++;
const kind=kindOf(op,args);
if(current){const old=current;current=null;counts.cancelled++;old.reject({cancelled:true});}
if(wk&&inflight){
const f=inflight,soon=f.op===op&&(f.kind==="fast"?lastMs.fast<FAST_EDIT_MS:lastMs[f.kind]<FAST_MS);
if(!soon)stop();
}
return new Promise((resolve,reject)=>{
const job={id:++wkSeq,op,args,kind,resolve,reject,sent:false};
current=job;
const w=startWorker();
if(w){
if(inflight){job.queued=true;return;}
if(post(job))return;
}
setTimeout(()=>{if(current===job)runHere(job);},0);
});
}
function cancel(){
if(wk&&inflight)stop();
if(current){const old=current;current=null;counts.cancelled++;old.reject({cancelled:true});}
}
function tell(msg,transfer,to){if(!wk||wk!==to)return false;try{wk.postMessage(msg,transfer||[]);return true;}catch(e){return false;}}
const idle=()=>{if(!current&&!inflight)stop();};
return{run,cancel,tell,idle,running:()=>!!wk,worker:()=>startWorker(),busy:()=>!!current,sent:()=>sent};
}
const mainLane=makeLane(),sideLane=makeLane(),againLane=makeLane();
const runAsync=(op,args)=>{againLane.cancel();return mainLane.run(op,args);},sideAsync=(op,args)=>sideLane.run(op,args);
const reports=typeof WeakMap!=="undefined"?new WeakMap():null;
function digitizeAsync(input){return runAsync("digitize",input).then(r=>{if(reports)reports.set(r.blocks,r.report);return r.blocks;});}
let link=null;
function linkUp(){
const m=mainLane.worker(),a=againLane.worker();if(!m||!a||typeof MessageChannel==="undefined")return null;
if(link&&link.m===m&&link.a===a)return link;
try{const ch=new MessageChannel(),id=++wkSeq;
if(!mainLane.tell({op:"link",t:id},[ch.port1],m)||!againLane.tell({op:"link",t:id},[ch.port2],a))return link=null;
return link={id,m,a};
}catch(e){return link=null;}
}
const AGAIN_IDLE=30000;let againIdle=0;
function digitizeAgainAsync(input){
const at=mainLane.sent(),L=linkUp();clearTimeout(againIdle);
return againLane.run("again",input).then(r=>{
againIdle=setTimeout(againLane.idle,AGAIN_IDLE);
if(r.stored!=null&&L&&link===L&&mainLane.sent()===at&&!mainLane.busy()&&mainLane.tell({op:"adopt",t:r.stored,link:L.id},null,L.m))counts.adopted++;
if(reports)reports.set(r.blocks,r.report);return r.blocks;
});
}
function analyzeAsync(input){return runAsync("analyze",input);}
// Ported from pyembroidery's readers (MIT License, Copyright (c) 2018 Tatarize). No dependencies; works in
var RD_ST=0,RD_JU=1,RD_TR=2,RD_CO=3,RD_EN=4,RD_STOP=5;
var RD_PALETTE=[[0,0,0],[237,23,31],[10,85,163],[0,135,119],[255,217,17],[145,54,151],[254,158,50],
[102,186,73],[42,19,1],[168,168,168],[246,74,138],[37,132,187],[208,166,96],[19,74,70],[240,240,240]];
var RD_PEC_THREADS=[null,["0e1f7c","Prussian Blue","1"],["0a55a3","Blue","2"],["008777","Teal Green","3"],["4b6baf","Cornflower Blue","4"],["ed171f","Red","5"],["d15c00","Reddish Brown","6"],["913697","Magenta","7"],["e49acb","Light Lilac","8"],["915fac","Lilac","9"],["9ed67d","Mint Green","10"],["e8a900","Deep Gold","11"],["feba35","Orange","12"],["ffff00","Yellow","13"],["70bc1f","Lime Green","14"],["ba9800","Brass","15"],["a8a8a8","Silver","16"],["7d6f00","Russet Brown","17"],["ffffb3","Cream Brown","18"],["4f5556","Pewter","19"],["000000","Black","20"],["0b3d91","Ultramarine","21"],["770176","Royal Purple","22"],["293133","Dark Gray","23"],["2a1301","Dark Brown","24"],["f64a8a","Deep Rose","25"],["b27624","Light Brown","26"],["fcbbc5","Salmon Pink","27"],["fe370f","Vermilion","28"],["f0f0f0","White","29"],["6a1c8a","Violet","30"],["a8ddc4","Seacrest","31"],["2584bb","Sky Blue","32"],["feb343","Pumpkin","33"],["fff36b","Cream Yellow","34"],["d0a660","Khaki","35"],["d15400","Clay Brown","36"],["66ba49","Leaf Green","37"],["134a46","Peacock Blue","38"],["878787","Gray","39"],["d8ccc6","Warm Gray","40"],["435607","Dark Olive","41"],["fdd9de","Flesh Pink","42"],["f993bc","Pink","43"],["003822","Deep Green","44"],["b2afd4","Lavender","45"],["686ab0","Wisteria Violet","46"],["efe3b9","Beige","47"],["f73866","Carmine","48"],["b54b64","Amber Red","49"],["132b1a","Olive Green","50"],["c70156","Dark Fuchsia","51"],["fe9e32","Tangerine","52"],["a8deeb","Light Blue","53"],["00673e","Emerald Green","54"],["4e2990","Purple","55"],["2f7e20","Moss Green","56"],["ffcccc","Flesh Pink","57"],["ffd911","Harvest Gold","58"],["095ba6","Electric Blue","59"],["f0f970","Lemon Yellow","60"],["e3f35b","Fresh Green","61"],["ff9900","Orange","62"],["fff08d","Cream Yellow","63"],["ffc8c8","Applique","64"]];
var RD_JEF_THREADS=[null,["000000","Black","002"],["ffffff","White","001"],["ffff17","Yellow","204"],["ff6600","Orange","203"],["2f5933","Olive Green","219"],["237336","Green","226"],["65c2c8","Sky","217"],["ab5a96","Purple","208"],["f669a0","Pink","201"],["ff0000","Red","225"],["b1704e","Brown","214"],["0b2f84","Blue","207"],["e4c35d","Gold","003"],["481a05","Dark Brown","205"],["ac9cc7","Pale Violet","209"],["fcf294","Pale Yellow","210"],["f999b7","Pale Pink","211"],["fab381","Peach","212"],["c9a480","Beige","213"],["970533","Wine Red","215"],["a0b8cc","Pale Sky","216"],["7fc21c","Yellow Green","218"],["e5e5e5","Silver Gray","220"],["889b9b","Gray","221"],["98d6bd","Pale Aqua","227"],["b2e1e3","Baby Blue","228"],["368ba0","Powder Blue","229"],["4f83ab","Bright Blue","230"],["386a91","Slate Blue","231"],["071650","Navy Blue","232"],["f999a2","Salmon Pink","233"],["f9676b","Coral","234"],["e3311f","Burnt Orange","235"],["e2a188","Cinnamon","236"],["b59474","Umber","237"],["e4cf99","Blond","238"],["ffcb00","Sunflower","239"],["e1add4","Orchid Pink","240"],["c3007e","Peony Purple","241"],["80004b","Burgundy","242"],["540571","Royal Purple","243"],["b10525","Cardinal Red","244"],["cae0c0","Opal Green","245"],["899856","Moss Green","246"],["5c941a","Meadow Green","247"],["003114","Dark Green","248"],["5dae94","Aquamarine","249"],["4cbf8f","Emerald Green","250"],["007772","Peacock Green","251"],["595b61","Dark Gray","252"],["fffff2","Ivory White","253"],["b15818","Hazel","254"],["cb8a07","Toast","255"],["986c80","Salmon","256"],["98692d","Cocoa Brown","257"],["4d3419","Sienna","258"],["4c330b","Sepia","259"],["33200a","Dark Sepia","260"],["523a97","Violet Blue","261"],["0d217e","Blue Ink","262"],["1e77ac","Sola Blue","263"],["b2dd53","Green Dust","264"],["f33689","Crimson","265"],["de649e","Floral Pink","266"],["984161","Wine","267"],["4c5612","Olive Drab","268"],["4c881f","Meadow","269"],["e4de79","Mustard","270"],["cb8a1a","Yellow Ocher","271"],["cba21c","Old Gold","272"],["ff9805","Honey Dew","273"],["fcb257","Tangerine","274"],["ffe505","Canary Yellow","275"],["f0331f","Vermilion","202"],["1a842d","Bright Green","206"],["386cae","Ocean Blue","222"],["e3c4b4","Beige Gray","223"],["e3ac81","Bamboo","224"]];
const asyncStats=()=>({...counts,broken:wkBroken,running:mainLane.running()});
function reportFor(blocks){let r=reports&&reports.get(blocks);if(!r){r=pathReport(blocks);if(reports)reports.set(blocks,r);}return r;}
if(typeof WorkerGlobalScope!=="undefined"&&root instanceof WorkerGlobalScope&&typeof root.postMessage==="function"){
let port=null,portId=0,held=null,waitFor=null,waitTimer=0;const later=[],ADOPT_WAIT=2000;
const take=adoptStored;
const resume=()=>{waitFor=null;clearTimeout(waitTimer);while(later.length&&waitFor==null){const x=later.shift();handle(x.d,x.ports);}};
const handle=(d,ports)=>{
const{id,op,args}=d||{};
if(waitFor!=null){later.push({d,ports});return;}
if(op==="link"){if(port)port.close();port=ports&&ports[0]||null;portId=d.t;held=null;
if(port)port.onmessage=e=>{const m=e.data;if(!m||m.link!==portId)return;held=m;if(waitFor!=null&&m.t===waitFor){take(m.stored);held=null;resume();}};
return;}
if(op==="adopt"){if(d.link!==portId)return;if(held&&held.t===d.t){take(held.stored);held=null;}else{waitFor=d.t;waitTimer=setTimeout(resume,ADOPT_WAIT);}return;}
let r;const t0=Date.now();
try{r=OPS[op](args);}catch(err){root.postMessage({id,op,ok:false,error:String((err&&err.stack)||err)});return;}
const ms=Date.now()-t0;
if(r.stored){let t=null;if(port&&r.stored.length)try{port.postMessage({t:id,link:portId,stored:r.stored});t=id;}catch(e){}r.value.stored=t;}
root.postMessage({id,op,ok:true,ms,result:r.value},r.transfer||[]);
};
root.onmessage=e=>handle(e.data,e.ports);
}
const MULTI={margin:3,mark:3,overlap:10,comp:1,baste:6};
function alignColor(first){
const f=first?rgbInt(first):0,fp=nearest(f,PEC_COLORS),fj=nearest(f,JEF_COLORS);
for(const c of[[168,168,168],[10,85,163],[228,154,203],[237,23,31]]){
const n=rgbInt(c);if(nearest(n,PEC_COLORS)!==fp&&nearest(n,JEF_COLORS)!==fj)return c;
}
return[168,168,168];
}
function alignStitches(hx,hy){
const a=Math.round(Math.min(3,hx / 4,hy / 4)*10) / 10,h=Math.round(a*5) / 10;
return[
{x:-hx,y:-hy+a,type:"jump"},{x:-hx,y:-hy+a,type:"stitch"},{x:-hx+h,y:-hy+h,type:"stitch"},{x:-hx+a,y:-hy,type:"stitch"},
{x:-hx+a,y:-hy,type:"trim"},
{x:hx,y:hy-a,type:"jump"},{x:hx,y:hy-a,type:"stitch"},{x:hx-h,y:hy-h,type:"stitch"},{x:hx-a,y:hy,type:"stitch"},
];
}
function basteStitches(hx,hy,openTop,openBot){
const st=[],step=MULTI.baste,c=Math.round(Math.min(6,hx / 4,hy / 4)*10) / 10;
const run=pts=>{
if(st.length)st.push({x:st[st.length-1].x,y:st[st.length-1].y,type:"trim"});
st.push({x:pts[0][0],y:pts[0][1],type:"jump"},{x:pts[0][0],y:pts[0][1],type:"stitch"});
for(let k=0;k+1<pts.length;k++){
const[ax,ay]=pts[k],[bx,by]=pts[k+1],l=Math.hypot(bx-ax,by-ay),n=Math.max(1,Math.ceil(l / step));
for(let j=1;j<=n;j++)st.push({x:Math.round((ax+(bx-ax)*j / n)*10) / 10,y:Math.round((ay+(by-ay)*j / n)*10) / 10,type:"stitch"});
}
};
if(!openTop&&!openBot)run([[-hx,-hy+c],[-hx+c,-hy],[hx-c,-hy],[hx,-hy+c],[hx,hy-c],[hx-c,hy],[-hx+c,hy],[-hx,hy-c],[-hx,-hy+c]]);
else if(!openTop&&openBot)run([[-hx,hy],[-hx,-hy+c],[-hx+c,-hy],[hx-c,-hy],[hx,-hy+c],[hx,hy]]);
else if(openTop&&!openBot)run([[-hx,-hy],[-hx,hy-c],[-hx+c,hy],[hx-c,hy],[hx,hy-c],[hx,-hy]]);
else{run([[-hx,-hy],[-hx,hy]]);run([[hx,-hy],[hx,hy]]);}
return st;
}
function alignBlock(fw,fh,bl,opts={}){
let mx=0,my=0;
for(const b of bl)for(const s of b.stitches)if(s.type==="stitch"){mx=Math.max(mx,Math.abs(s.x));my=Math.max(my,Math.abs(s.y));}
const hx=Math.round(Math.min(fw / 2-0.5,Math.max(fw / 2-MULTI.mark,mx))*10) / 10;
const hy=Math.round(Math.min(fh / 2-0.5,Math.max(fh / 2-MULTI.mark,my))*10) / 10;
const baste=!!opts.baste;
return{
color:alignColor(bl[0]&&bl[0].color),label:-3,type:"align",align:true,baste,
name:baste?"Hoop basting (skip or remove)":"Hoop alignment (skip)",code:"",brand:"",
stitches:baste?basteStitches(hx,hy,!!opts.openTop,!!opts.openBot):alignStitches(hx,hy),
};
}
function clampCross(q,p,fLo,fHi){
if(p.y>=fLo&&p.y<=fHi)return p;
const lim=p.y<fLo?fLo:fHi,dy=p.y-q.y;
if(Math.abs(dy)<1e-6)return{...p,y:lim};
const t=Math.max(0,Math.min(1,(lim-q.y) / dy));
return{...p,x:q.x+(p.x-q.x)*t,y:lim};
}
function cutLock(a,b,atStart){
const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy);
if(l<0.05)return[];
const t=Math.min(0.45,0.5 / l),mid={...a,x:a.x+dx*t,y:a.y+dy*t};
return atStart?[{...a},mid]:[mid,{...a}];
}
function hoopPlan(H,hoop,m=MULTI.margin){
const fh=hoop.field[1],n=hoop.n,sep=hoop.sep;
const pos=Array.from({length:n},(_,i)=>(i-(n-1) / 2)*sep),lo=i=>pos[i]-fh / 2+m,hi=i=>pos[i]+fh / 2-m;
const top=-H / 2,bot=H / 2;let use=null;
const sets=[];for(let bits=1;bits<1<<n;bits++){const c=[];for(let i=0;i<n;i++)if(bits>>i&1)c.push(i);sets.push(c);}
const ok=c=>lo(c[0])<=top+1e-6&&hi(c[c.length-1])>=bot-1e-6&&c.every((u,j)=>!j||hi(c[j-1])-lo(u)>=MULTI.overlap-1e-6);
const off=c=>Math.abs((c[0]+c[c.length-1]) / 2-(n-1) / 2)+c.reduce((t,u)=>t+Math.abs(u-(n-1) / 2),0)*1e-3;
for(let k=1;k<=n&&!use;k++){const ks=sets.filter(c=>c.length===k&&ok(c)).sort((a,b)=>off(a)-off(b));if(ks.length)use=ks[0];}
if(!use)use=pos.map((_,i)=>i);
const bands=[];for(let j=0;j+1<use.length;j++)bands.push([Math.max(lo(use[j+1]),top),Math.min(hi(use[j]),bot)]);
return{pos,lo,hi,use,bands,fits:H<=hi(n-1)-lo(0)};
}
function splitHoop(blocks,hoop,o={}){
const[fw,fh]=hoop.field,n=hoop.n,sep=hoop.sep,m=o.margin!=null?o.margin:MULTI.margin;
const ov=o.comp!=null?o.comp:MULTI.comp;
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const b of blocks)for(const s of b.stitches)if(s.type==="stitch"){if(s.x<x0)x0=s.x;if(s.x>x1)x1=s.x;if(s.y<y0)y0=s.y;if(s.y>y1)y1=s.y;}
if(!isFinite(x0))return null;
const cx=(x0+x1) / 2,cy=(y0+y1) / 2,H=y1-y0,W=x1-x0;
const P=hoopPlan(H,hoop,m),pos=P.pos,lo=P.lo,hi=P.hi,use=P.use,top=-H / 2,bot=H / 2;
const warn=[];
if(W>fw-2*m)warn.push("wide");
if(H>hi(n-1)-lo(0))warn.push("long");
const runs=[];
blocks.forEach((b,bi)=>{
let cur=null,tv=null;
const end=()=>{if(cur&&cur.pts.length)runs.push(cur);cur=null;};
for(const s of b.stitches){
if(s.type!=="stitch"){end();tv=null;continue;}
const p={...s,x:s.x-cx,y:s.y-cy};
if(s.travel){if(cur){end();tv=[];}if(tv)tv.push(p);continue;}
if(!cur){cur={bi,ri:runs.length,tv,pts:[],y0:Infinity,y1:-Infinity};tv=null;}
cur.pts.push(p);if(p.y<cur.y0)cur.y0=p.y;if(p.y>cur.y1)cur.y1=p.y;
}
end();
});
const given=o.cutsAt?o.cutsAt.map(c=>c-cy):o.cuts;
const valid=given&&given.length===use.length-1&&given.every((c,j)=>c>=P.bands[j][0]-0.5&&c<=P.bands[j][1]+0.5);
const cuts=valid?given.slice():[];
for(let j=cuts.length;j+1<use.length;j++){
const[a0,b0]=P.bands[j],pad=b0-a0>=2*ov+1?ov:0,a=a0+pad,b=b0-pad;
let best=(a+b) / 2,bc=Infinity;
for(let c=a;c<=b+1e-6;c+=0.5){
let k=0,w=0;
for(const r of runs)if(r.y0<c&&r.y1>c){
if(!use.some(u=>r.y0>=lo(u)&&r.y1<=hi(u)))k+=r.pts.length;
else w++;
}
const score=k*1000+w*10+Math.abs(c-(a+b) / 2)*0.01;
if(score<bc){bc=score;best=c;}
}
cuts.push(best);
}
const zone=y=>{let z=0;while(z<cuts.length&&y>cuts[z])z++;return z;};
const fits=(r,z)=>r.y0>=lo(use[z])&&r.y1<=hi(use[z]);
const parts=use.map(()=>blocks.map(()=>[]));
let cut=0,pieces=0;
for(const r of runs){
const zc=zone((r.y0+r.y1) / 2);
let z=fits(r,zc)?zc:-1;
for(let d=1;z<0&&d<use.length;d++){if(zc-d>=0&&fits(r,zc-d))z=zc-d;else if(zc+d<use.length&&fits(r,zc+d))z=zc+d;}
if(z>=0){parts[z][r.bi].push({pts:r.pts,ri:r.ri,tv:r.tv});continue;}
cut++;
let segs=0;
for(let z=0;z<use.length;z++){
const py=pos[use[z]],fLo=py-fh / 2+1,fHi=py+fh / 2-1;
const a=z?cuts[z-1]-ov:-Infinity,b=z<cuts.length?cuts[z]+ov:Infinity,inZ=p=>p.y>=a&&p.y<=b;
let seg=null,cutStart=false;
const pushSeg=(s,cStart,cEnd)=>{
if(s.length<2)return;
if(cStart)s=cutLock(s[0],s[1],true).concat(s);
if(cEnd)s=s.concat(cutLock(s[s.length-1],s[s.length-2],false));
parts[z][r.bi].push({pts:s,ri:-1});segs++;
};
for(let i=0;i<r.pts.length;i++){
const p=r.pts[i];
if(inZ(p)){
if(!seg){cutStart=i>0;seg=i?[clampCross(p,r.pts[i-1],fLo,fHi)]:[];}
seg.push(p);
}else if(seg){
seg.push(clampCross(seg[seg.length-1],p,fLo,fHi));
pushSeg(seg,cutStart,true);seg=null;cutStart=false;
}
}
if(seg)pushSeg(seg,cutStart,false);
}
pieces+=Math.max(0,segs-1);
}
const rawOut=use.map((u,z)=>{
const py=pos[u],bl=[];
blocks.forEach((b,bi)=>{
const segs=parts[z][bi];if(!segs.length)return;
const st=[];
let last=null;
for(const g of segs){
const join=last&&last.ri>=0&&g.ri===last.ri+1&&g.tv&&g.tv.every(p=>p.y>=lo(u)&&p.y<=hi(u));
if(join)for(const p of g.tv)st.push({...p,y:p.y-py});
else{if(st.length)st.push({x:st[st.length-1].x,y:st[st.length-1].y,type:"trim"});st.push({...g.pts[0],y:g.pts[0].y-py,type:"jump"});}
for(const p of g.pts)st.push({...p,y:p.y-py});
last=g;
}
const nb={...b,stitches:st};bl.push(nb);
});
return{pos:u,letter:String.fromCharCode(97+u),y:py,blocks:bl};
}).filter(p=>p.blocks.length);
const out=rawOut.map((p,idx)=>{
if(o.align!==false){
p.blocks.unshift(alignBlock(fw,fh,p.blocks,{baste:!!o.baste,openTop:idx>0,openBot:idx+1<rawOut.length}));
}
return p;
});
return{parts:out,cuts,cutsAt:cuts.map(c=>c+cy),cut,pieces,warn,center:{x:cx,y:cy},positions:use};
}
function hoopTestParts(hoop){
const[fw,fh]=hoop.field,n=hoop.n,sep=hoop.sep,out=[];
const hx=Math.round((fw / 2-MULTI.mark)*10) / 10,hy=Math.round((fh / 2-MULTI.mark)*10) / 10;
for(let i=0;i<n;i++){
const py=(i-(n-1) / 2)*sep,st=alignStitches(hx,hy),line=(a,b)=>{const l=Math.hypot(b.x-a.x,b.y-a.y),k=Math.max(1,Math.ceil(l / 2.5));for(let j=0;j<=k;j++)st.push({x:a.x+(b.x-a.x)*j / k,y:a.y+(b.y-a.y)*j / k,type:"stitch"});};
const jump=p=>{if(st.length)st.push({...st[st.length-1],type:"trim"});st.push({...p,type:"jump"});};
const c=12,bx=Math.min(fw / 2-5,hx-3),by=Math.min(fh / 2-5,30,hy-3);
jump({x:-c,y:0});line({x:-c,y:0},{x:c,y:0});
jump({x:0,y:-c});line({x:0,y:-c},{x:0,y:c});
for(let k=0;k<=i;k++){const x=(k-i / 2)*4;jump({x,y:c+4});line({x,y:c+4},{x,y:c+10});}
for(let j=0;j<n;j++){const y=(j-(n-1) / 2)*sep-py;if(Math.abs(y)>hy-3)continue;jump({x:-bx,y});line({x:-bx,y},{x:-bx+20,y});jump({x:bx-20,y});line({x:bx-20,y},{x:bx,y});}
jump({x:-bx,y:-by});line({x:-bx,y:-by},{x:-bx,y:by});
out.push({pos:i,letter:String.fromCharCode(97+i),y:py,blocks:[{color:[0,0,0],name:"Black",code:"900",stitches:st}]});
}
return out;
}
const api={__reuse:REUSE,splitHoop,hoopPlan,hoopTestParts,zipList,fpPick,fpNames,fpPieces,fpLetter,fpSort,fpScript,fpFont,fpZig,fpRows,fpTops,FP_ROWS,spinFn,svgRead,svgBuild,svgNodes,svgPathSubs,svgTransform,svgColor,xmlTree,fillSpacing,appliqueSVG,appliqueShape,appJoin,loopRails,loopFromNodes,shapeMask,shapeOutline,SHAPES,pathCurve,readFormat,sniffFormat:sniff,importPieces,THREAD,WALL,startEnd,orderPieces,tagRuns,knotDisp,bendWorst,curveJoin,nodeCurve,nodeWarp,nodeList,shapesOf,analyze,cleanArt,artCheck,paperClean,detectLines,cutLines,splitBackground,analyzeAsync,digitizeAsync,digitizeAgainAsync,asyncStats,reportFor,runAsync,sideAsync,foldEdgeBlends,labelsKey,addKnockdown,pathReport,breakAnalysis,fontDesign,stitchText,layoutText,quantize,guessBackground,digitize,stats,writeDST,writePES,writeJEF,writeEXP,writeVP3,writeXXX,writeFormat,typicalWidth,optimizeOrder,satinLine,runLine,fillShape,assemble,fontLine,runPath,lineSplit,runLines,LINE,shownTravel};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.StitchKit=api;
})(this);
