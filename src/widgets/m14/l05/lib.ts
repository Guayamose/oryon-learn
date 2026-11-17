import {rng} from '@/widgets/kit';
const spins=[-1,1];
const norm=(a:number[])=>{const s=a[0]+a[1];return s>0?[a[0]/s,a[1]/s]:[.5,.5];};
export function chainMessages(evidence:number[],J=.8){
 const n=evidence.length,m=new Map<string,number[]>(),key=(i:number,j:number)=>`${i},${j}`;
 for(let i=0;i<n-1;i++){m.set(key(i,i+1),[.5,.5]);m.set(key(i+1,i),[.5,.5]);}
 const unary=(i:number,s:number)=>evidence[i]===0||evidence[i]===s?1:0;
 const belief=()=>Array.from({length:n},(_,i)=>{const v=spins.map((s,k)=>unary(i,s)*(i?m.get(key(i-1,i))![k]:1)*(i<n-1?m.get(key(i+1,i))![k]:1));return norm(v)[1];});
 const history=[belief()];
 const send=(i:number,j:number)=>{const other=2*i-j;const incoming=other>=0&&other<n?m.get(key(other,i))!:[1,1];const out=spins.map(t=>spins.reduce((s,x,k)=>s+Math.exp(J*x*t)*unary(i,x)*incoming[k],0));m.set(key(i,j),norm(out));history.push(belief());};
 for(let i=0;i<n-1;i++)send(i,i+1);for(let i=n-1;i>0;i--)send(i,i-1);
 const exact=Array(n).fill(0);let z=0;
 for(let code=0;code<2**n;code++){const s=Array.from({length:n},(_,i)=>(code>>i&1)?1:-1);if(s.some((v,i)=>evidence[i]!==0&&evidence[i]!==v))continue;let energy=0;for(let i=0;i<n-1;i++)energy+=J*s[i]*s[i+1];const w=Math.exp(energy);z+=w;for(let i=0;i<n;i++)if(s[i]===1)exact[i]+=w;}
 return {history,exact:exact.map(v=>v/z)};
}
export function isingRun(J:number,damping:number,steps=40){
 const n=3,N=9,h=[.12,-.08,.03,-.05,.14,-.1,.04,-.02,.08],edges:[number,number][]=[];
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const v=j*n+i;if(i<n-1)edges.push([v,v+1]);if(j<n-1)edges.push([v,v+n]);}
 const neighbors=Array.from({length:N},()=>[] as number[]);edges.forEach(([a,b])=>{neighbors[a].push(b);neighbors[b].push(a);});
 const r=rng(1),key=(a:number,b:number)=>`${a},${b}`;let messages=new Map<string,number[]>();
 neighbors.forEach((ns,i)=>ns.forEach(j=>{const p=.4+.2*r.uniform();messages.set(key(i,j),[p,1-p]);}));
 const beliefs=()=>neighbors.map((ns,i)=>{const q=spins.map((s,k)=>Math.exp(h[i]*s)*ns.reduce((z,j)=>z*messages.get(key(j,i))![k],1));return norm(q)[1];});
 const history=[beliefs()],changes=[0];
 for(let it=0;it<steps;it++){const next=new Map<string,number[]>();let change=0;neighbors.forEach((ns,i)=>ns.forEach(j=>{const out=spins.map(t=>spins.reduce((sum,s,k)=>sum+Math.exp(h[i]*s+J*s*t)*ns.filter(v=>v!==j).reduce((z,v)=>z*messages.get(key(v,i))![k],1),0));const proposal=norm(out),old=messages.get(key(i,j))!,mix=proposal.map((v,k)=>damping*old[k]+(1-damping)*v);change=Math.max(change,...mix.map((v,k)=>Math.abs(v-old[k])));next.set(key(i,j),mix);}));messages=next;history.push(beliefs());changes.push(change);}
 let Z=0;const exact=Array(N).fill(0);
 for(let code=0;code<2**N;code++){const s=Array.from({length:N},(_,i)=>(code>>i&1)?1:-1),energy=s.reduce((z,v,i)=>z+h[i]*v,0)+J*edges.reduce((z,[a,b])=>z+s[a]*s[b],0),w=Math.exp(energy);Z+=w;s.forEach((v,i)=>{if(v===1)exact[i]+=w;});}
 return {history,changes,exact:exact.map(v=>v/Z)};
}
export function viterbi(observed:number[],J=.8,error=.15){
 const n=observed.length,score:number[][]=[],back:number[][]=[];
 score.push(spins.map(s=>Math.log(s===observed[0]?1-error:error)));back.push([0,0]);
 for(let i=1;i<n;i++){const row:number[]=[],b:number[]=[];for(const s of spins){const c=spins.map((t,j)=>score[i-1][j]+J*t*s),a=c[1]>c[0]?1:0;row.push(c[a]+Math.log(s===observed[i]?1-error:error));b.push(a);}score.push(row);back.push(b);}
 const path=Array(n).fill(0);let state=score[n-1][1]>score[n-1][0]?1:0;for(let i=n-1;i>=0;i--){path[i]=spins[state];if(i>0)state=back[i][state];}
 return {score,back,path};
}
export function checkMatrix(){const m=12,k=24,n=36,H=Array.from({length:m},()=>Array(n).fill(0)),r=rng(7),used=new Set<string>();for(let j=0;j<k;j++){let cols:number[],key:string;do{const set=new Set<number>();while(set.size<3)set.add(r.int(0,m-1));cols=[...set].sort((a,b)=>a-b);key=cols.join(',');}while(used.has(key));used.add(key);for(const i of cols)H[i][j]=1;}for(let i=0;i<m;i++)H[i][k+i]=1;return H;}
export function encode(bits:number[],H:number[][]){return [...bits,...H.map(row=>row.slice(0,bits.length).reduce((s,v,i)=>s+v*bits[i],0)%2)];}
export function decode(received:number[],H:number[][],p:number,iterations=12){
 const m=H.length,n=received.length,checks=H.map(row=>row.flatMap((v,i)=>v?[i]:[])),neighbors=Array.from({length:n},(_,i)=>H.flatMap((row,a)=>row[i]?[a]:[]));
 const channel=received.map(b=>(1-2*b)*Math.log((1-p)/p)),q=H.map(row=>row.map((v,i)=>v?channel[i]:0)),r=H.map(row=>row.map(()=>0));
 let bits=received.slice();const history=[bits.slice()],syndrome=[H.reduce((s,row)=>s+row.reduce((z,v,i)=>z+v*bits[i],0)%2,0)];
 if(syndrome[0]===0)return {history,syndrome};
 for(let t=0;t<iterations;t++){
  for(let a=0;a<m;a++)for(const i of checks[a]){let z=1;for(const j of checks[a])if(j!==i)z*=Math.tanh(q[a][j]/2);z=Math.max(-1+1e-12,Math.min(1-1e-12,z));r[a][i]=2*Math.atanh(z);}
  const post=channel.map((v,i)=>v+neighbors[i].reduce((s,a)=>s+r[a][i],0));bits=post.map(v=>v<0?1:0);history.push(bits.slice());const bad=H.reduce((s,row)=>s+row.reduce((z,v,i)=>z+v*bits[i],0)%2,0);syndrome.push(bad);
  if(bad===0)break;for(let a=0;a<m;a++)for(const i of checks[a])q[a][i]=post[i]-r[a][i];
 }
 return {history,syndrome};
}
export function channelExperiment(p:number,seed:number,blocks=48){
 const H=checkMatrix(),r=rng(seed);let raw=0,decoded=0,blockErrors=0;let first:{truth:number[],received:number[],history:number[][],syndrome:number[]}|null=null;
 for(let b=0;b<blocks;b++){const u=Array.from({length:24},()=>r.uniform()<.5?1:0),truth=encode(u,H),received=truth.map(x=>x^(r.uniform()<p?1:0)),run=decode(received,H,p),last=run.history[run.history.length-1];raw+=truth.reduce((s,x,i)=>s+Number(x!==received[i]),0);decoded+=truth.reduce((s,x,i)=>s+Number(x!==last[i]),0);blockErrors+=Number(truth.some((x,i)=>x!==last[i]));if(b===0)first={truth,received,...run};}
 return {first:first!,raw:raw/(blocks*36),ber:decoded/(blocks*36),bler:blockErrors/blocks,blocks};
}
