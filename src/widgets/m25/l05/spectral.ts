import { eigSym } from '@/widgets/m25/l02/lib';

/** SBM simétrico con p_in=a/n, p_out=b/n y dos bloques de igual tamaño. */
export function sbm(n:number,a:number,b:number,seed:number){
  let state=seed>>>0;const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
  const rows:number[][]=Array.from({length:n},()=>[]);let m=0;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(random()<((i<n/2)===(j<n/2)?a:b)/n){rows[i].push(j);rows[j].push(i);m++;}
  return {rows,m};
}

type Operator=(x:Float64Array)=>Float64Array;
function dot(a:Float64Array,b:Float64Array){let sum=0;for(let i=0;i<a.length;i++)sum+=a[i]*b[i];return sum;}

/** Ritz por Lanczos con reortogonalización completa; sin prometer convergencia. */
export function ritz(n:number,op:Operator,which:'second-largest'|'second-smallest',steps=60){
 let q=Float64Array.from({length:n},(_,i)=>Math.sin((i+1)*1.2345)+Math.cos((i+1)*.5432));let norm=Math.sqrt(dot(q,q));q=q.map(x=>x/norm);
 const basis:Float64Array[]=[], diagonal:number[]=[], off:number[]=[];let previous=new Float64Array(n),beta=0,lastBeta=0;
 for(let k=0;k<steps;k++){
   basis.push(q);const z=op(q);for(let i=0;i<n;i++)z[i]-=beta*previous[i];const alpha=dot(q,z);diagonal.push(alpha);for(let i=0;i<n;i++)z[i]-=alpha*q[i];
   for(const v of basis){const c=dot(v,z);for(let i=0;i<n;i++)z[i]-=c*v[i];}
   lastBeta=Math.sqrt(dot(z,z));if(lastBeta<1e-11)break;off.push(lastBeta);previous=q;beta=lastBeta;q=z.map(x=>x/beta);
 }
 const size=diagonal.length,T=Array.from({length:size},(_,i)=>Array.from({length:size},(_,j)=>i===j?diagonal[i]:j===i+1?off[i]:i===j+1?off[j]:0));
 const e=eigSym(T),index=which==='second-largest'?size-2:1,weights=e.vectors[index],vector=new Float64Array(n);
 for(let k=0;k<size;k++)for(let i=0;i<n;i++)vector[i]+=weights[k]*basis[k][i];
 const residual=lastBeta*Math.abs(weights[size-1]);return {vector,value:e.values[index],residual};
}

export function compare(a:number,b:number,seed:number){
 const n=2000,{rows,m}=sbm(n,a,b,seed),degree=rows.map(r=>r.length),mean=2*m/n,r=Math.sqrt(mean);
 const adjacency:Operator=x=>Float64Array.from(rows,ns=>ns.reduce((s,j)=>s+x[j],0));
 const normalized:Operator=x=>Float64Array.from(rows,(ns,i)=>degree[i]===0?0:ns.reduce((s,j)=>s+x[j]/Math.sqrt(degree[i]*degree[j]),0));
 const bethe:Operator=x=>{const ax=adjacency(x);return Float64Array.from(x,(v,i)=>(r*r-1+degree[i])*v-r*ax[i]);};
 const score=(v:Float64Array)=>{let correct=0;for(let i=0;i<n;i++)if((v[i]>=0)===(i<n/2))correct++;return Math.max(correct,n-correct)/n;};
 const methods=[ritz(n,adjacency,'second-largest'),ritz(n,normalized,'second-largest'),ritz(n,bethe,'second-smallest')];
 return {m,mean,scores:methods.map(x=>score(x.vector)),residuals:methods.map(x=>x.residual),values:methods.map(x=>x.value)};
}
