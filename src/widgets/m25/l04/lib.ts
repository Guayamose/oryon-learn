import { eigSym, laplacian, type Edge } from '@/widgets/m25/l02/lib';
import { base, bridges } from '@/widgets/m25/l03/lib';

export const positions = [[.10,.22],[.25,.13],[.25,.36],[.10,.48],[.68,.22],[.83,.13],[.83,.36],[.68,.48]];
export function graph(count:number) { return [...base,...bridges.slice(0,count)]; }
export function adjacency(n:number, edges:Edge[]) {
  const a:number[][]=Array.from({length:n},()=>Array(n).fill(0));
  for(const [u,v,w] of edges){a[u][v]+=w;a[v][u]+=w;}
  return a;
}
export function step(p:number[], a:number[][], lazy=false) {
  const n=p.length, q=Array(n).fill(0);
  for(let u=0;u<n;u++){const d=a[u].reduce((s,v)=>s+v,0); for(let v=0;v<n;v++)q[v]+=p[u]*(lazy?.5:1)*a[u][v]/d; if(lazy)q[u]+=.5*p[u];}
  return q;
}
export function stationary(a:number[][]){const d=a.map(row=>row.reduce((s,x)=>s+x,0)),s=d.reduce((x,y)=>x+y,0);return d.map(x=>x/s);}
export function gap(a:number[][]){const d=a.map(row=>row.reduce((s,x)=>s+x,0));const m=a.map((row,i)=>row.map((x,j)=>(i===j?1:0)-x/Math.sqrt(d[i]*d[j])));return eigSym(m).values[1]/2;}
export function ppr(a:number[][], seed:number, alpha:number){let p=Array(a.length).fill(0);p[seed]=1;for(let k=0;k<10000;k++){const t=step(p,a);const next=t.map((x,i)=>(1-alpha)*x+(i===seed?alpha:0));if(next.reduce((s,x,i)=>s+Math.abs(x-p[i]),0)<1e-12)return next;p=next;}throw new Error('PageRank no convergió');}
export function push(a:number[][], seed:number, alpha:number, eps:number){const n=a.length,p=Array(n).fill(0),r=Array(n).fill(0),seen=new Set<number>();r[seed]=1;let iter=0;while(iter++<100000){const u=r.findIndex((x,i)=>x>eps*a[i].reduce((s,v)=>s+v,0));if(u<0)break;const x=r[u];r[u]=0;p[u]+=alpha*x;const d=a[u].reduce((s,v)=>s+v,0);for(let v=0;v<n;v++)if(a[u][v])r[v]+=(1-alpha)*x*a[u][v]/d;seen.add(u);}return {p,r,touched:seen};}
export function heat(edges:Edge[], source:number, t:number){const {values,vectors}=eigSym(laplacian(8,edges));const coeff=vectors.map(v=>v[source]);const decayed=coeff.map((c,k)=>c*Math.exp(-t*values[k]));const y=Array.from({length:8},(_,i)=>vectors.reduce((s,v,k)=>s+decayed[k]*v[i],0));const groups:{lambda:number,before:number,after:number}[]=[];for(let k=0;k<values.length;k++){const lambda=Math.round(values[k]*1e8)/1e8;let group=groups.find(g=>g.lambda===lambda);if(!group){group={lambda,before:0,after:0};groups.push(group);}group.before+=coeff[k]**2;group.after+=decayed[k]**2;}groups.sort((a,b)=>a.lambda-b.lambda);return {y,groups:groups.map(g=>({...g,before:Math.sqrt(g.before),after:Math.sqrt(g.after)}))};}

/** Eliminación para matrices pequeñas positivas definidas, con pivoteo parcial. */
export function solve(matrix:number[][], rhs:number[]){const a=matrix.map((row,i)=>[...row,rhs[i]]), n=rhs.length;for(let k=0;k<n;k++){let p=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;[a[k],a[p]]=[a[p],a[k]];if(Math.abs(a[k][k])<1e-12)throw new Error('sistema singular');for(let i=k+1;i<n;i++){const c=a[i][k]/a[k][k];for(let j=k;j<=n;j++)a[i][j]-=c*a[k][j];}}const x=Array(n).fill(0);for(let i=n-1;i>=0;i--){let v=a[i][n];for(let j=i+1;j<n;j++)v-=a[i][j]*x[j];x[i]=v/a[i][i];}return x;}
