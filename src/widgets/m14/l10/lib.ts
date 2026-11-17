import {rng} from '@/widgets/kit';
export type Model={pi:number[],A:number[][],B:number[][]};
export function infer(m:Model,y:number[]){
 const K=m.pi.length,T=y.length, f:number[][]=[],c:number[]=[],back:number[][]=[],delta:number[][]=[];
 let r=m.pi.map((p,j)=>p*m.B[j][y[0]]);c.push(r.reduce((a,b)=>a+b,0));f.push(r.map(v=>v/c[0]));
 delta.push(m.pi.map((p,j)=>Math.log(p)+Math.log(m.B[j][y[0]])));back.push(Array(K).fill(0));
 for(let t=1;t<T;t++){
  r=m.pi.map((_,j)=>m.B[j][y[t]]*f[t-1].reduce((s,v,i)=>s+v*m.A[i][j],0));c.push(r.reduce((a,b)=>a+b,0));f.push(r.map(v=>v/c[t]));
  const row:number[]=[],ptr:number[]=[];for(let j=0;j<K;j++){const scores=delta[t-1].map((v,i)=>v+Math.log(m.A[i][j]));const best=Math.max(...scores);ptr.push(scores.indexOf(best));row.push(best+Math.log(m.B[j][y[t]]));}delta.push(row);back.push(ptr);
 }
 const b=Array.from({length:T},()=>Array(K).fill(1));
 for(let t=T-2;t>=0;t--)for(let i=0;i<K;i++)b[t][i]=m.A[i].reduce((s,a,j)=>s+a*m.B[j][y[t+1]]*b[t+1][j],0)/c[t+1];
 const gamma=f.map((v,t)=>{const w=v.map((x,i)=>x*b[t][i]),z=w.reduce((a,q)=>a+q,0);return w.map(x=>x/z);});
 const path=Array(T).fill(0);path[T-1]=delta[T-1].indexOf(Math.max(...delta[T-1]));for(let t=T-2;t>=0;t--)path[t]=back[t+1][path[t+1]];
 return {f,gamma,path,delta,back,c,loglik:c.reduce((s,x)=>s+Math.log(x),0)};
}
export function casinoModel(p=.05,q=.1):Model{return {pi:[.5,.5],A:[[1-p,p],[q,1-q]],B:[[1/6,1/6,1/6,1/6,1/6,1/6],[.1,.1,.1,.1,.1,.5]]};}
export function simulate(m:Model,n:number,seed:number){const r=rng(seed);const choose=(p:number[])=>{let u=r.uniform();for(let i=0;i<p.length;i++){u-=p[i];if(u<0)return i;}return p.length-1;};let z=choose(m.pi);const states:number[]=[],obs:number[]=[];for(let t=0;t<n;t++){if(t>0)z=choose(m.A[z]);states.push(z);obs.push(choose(m.B[z]));}return {states,obs};}
export const forbiddenBase:Model={
 pi:[.28883733115986127,.3618258016135744,.34933686722656443],
 A:[[.9229078133977677,.07709218660223224,0],[.7901014736924977,.13270760147656863,.07719092483093361],[0,.43302192272407936,.5669780772759206]],
 B:[[.6508965815498732,.34910341845012677],[.46155974388741694,.538440256112583],[.3093665053306391,.6906334946693609]]
};
export const forbiddenY=[0,1,1,1,0,1,1];
export function forbiddenModel(eps:number):Model{const a=forbiddenBase.A;return {...forbiddenBase,A:[[(1-eps)*a[0][0],(1-eps)*a[0][1],eps],a[1],[eps,(1-eps)*a[2][1],(1-eps)*a[2][2]]]};}
export function pathLog(m:Model,y:number[],z:number[]){let s=Math.log(m.pi[z[0]])+Math.log(m.B[z[0]][y[0]]);for(let t=1;t<y.length;t++)s+=Math.log(m.A[z[t-1]][z[t]])+Math.log(m.B[z[t]][y[t]]);return s;}
