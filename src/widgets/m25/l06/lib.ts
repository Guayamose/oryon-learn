import { eigSym, laplacian, type Edge } from '@/widgets/m25/l02/lib';
import { base, bridges, n } from '@/widgets/m25/l03/lib';
export const edges=[...base,bridges[0]],L=laplacian(n,edges),spectrum=eigSym(L),lmax=spectrum.values[n-1];
export const positions=[[.12,.2],[.3,.13],[.3,.38],[.12,.48],[.68,.2],[.86,.13],[.86,.38],[.68,.48]];
export const mv=(A:number[][],x:number[])=>A.map(row=>row.reduce((s,v,j)=>s+v*x[j],0));
export function spectral(x:number[],g:(v:number)=>number){return x.map((_,i)=>spectrum.vectors.reduce((s,u,k)=>s+u[i]*g(spectrum.values[k])*u.reduce((a,v,j)=>a+v*x[j],0),0));}
export function coefficients(g:(v:number)=>number,K:number,max:number){const N=128;return Array.from({length:K+1},(_,k)=>{let sum=0;for(let j=0;j<N;j++){const theta=Math.PI*(j+.5)/N;sum+=g((Math.cos(theta)+1)*max/2)*Math.cos(k*theta);}return (k===0?1:2)*sum/N;});}
export function cheb(x:number[],c:number[],max:number){const apply=(v:number[])=>mv(L,v).map((y,i)=>2*y/max-v[i]);let t0=[...x],out=t0.map(v=>c[0]*v);if(c.length===1)return out;let t1=apply(t0);out=out.map((v,i)=>v+c[1]*t1[i]);for(let k=2;k<c.length;k++){const t2=apply(t1).map((v,i)=>2*v-t0[i]);out=out.map((v,i)=>v+c[k]*t2[i]);t0=t1;t1=t2;}return out;}
export function polyEval(c:number[],z:number){let a=1,value=c[0];if(c.length===1)return value;let b=z;value+=c[1]*b;for(let k=2;k<c.length;k++){const v=2*z*b-a;value+=c[k]*v;a=b;b=v;}return value;}
export function distances(source:number,edgesIn:Edge[]=edges){const d=Array(n).fill(Infinity),queue=[source];d[source]=0;while(queue.length){const u=queue.shift()!;for(const [a,b] of edgesIn){const v=a===u?b:b===u?a:-1;if(v>=0&&d[v]===Infinity){d[v]=d[u]+1;queue.push(v);}}}return d;}
