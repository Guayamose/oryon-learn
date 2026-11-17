import { rng, type Vec2 } from '@/widgets/kit';

export type Matrix = number[][];
/** Mercado gaussiano factorial por periodo: correlación común 0.2 y momentos conocidos. */
export function market(n:number,t:number,seed:number) {
  const gen=rng(seed), mu=Array.from({length:n},(_,i)=>.04+.08*i/(n-1));
  const sigma=mu.map((_,i)=>.10+.15*i/(n-1));
  const cov=sigma.map((a,i)=>sigma.map((b,j)=>a*b*(i===j?1:.2)));
  const X=Array.from({length:t},()=>{const common=gen.normal();return mu.map((m,i)=>m+sigma[i]*(Math.sqrt(.2)*common+Math.sqrt(.8)*gen.normal()));});
  const mean=mu.map((_,i)=>X.reduce((s,row)=>s+row[i],0)/t);
  const sample=cov.map((row,i)=>row.map((_,j)=>X.reduce((s,r)=>s+(r[i]-mean[i])*(r[j]-mean[j]),0)/(t-1)));
  return {mu,cov,X,mean,sample};
}
export function solve(a:Matrix,b:number[]):number[]|null {
  const m=a.map((row,i)=>[...row,b[i]]), n=b.length;
  for(let k=0;k<n;k++) {let p=k;for(let i=k+1;i<n;i++) if(Math.abs(m[i][k])>Math.abs(m[p][k])) p=i;
    if(Math.abs(m[p][k])<1e-14) return null; [m[k],m[p]]=[m[p],m[k]];
    const d=m[k][k];for(let j=k;j<=n;j++)m[k][j]/=d;
    for(let i=0;i<n;i++)if(i!==k){const f=m[i][k];for(let j=k;j<=n;j++)m[i][j]-=f*m[k][j];}}
  return m.map(row=>row[n]);
}
export const dot=(x:number[],y:number[])=>x.reduce((s,v,i)=>s+v*y[i],0);
export function mv(w:number[],mu:number[],cov:Matrix):Vec2 {
  const variance=w.reduce((s,v,i)=>s+v*dot(cov[i],w),0);
  return [Math.sqrt(Math.max(0,variance)),dot(w,mu)];
}
export function frontierWeights(mu:number[],cov:Matrix,m:number):number[]|null {
  const one=mu.map(()=>1),x=solve(cov,one),y=solve(cov,mu); if(!x || !y)return null;
  const A=dot(one,x),B=dot(one,y),C=dot(mu,y),D=A*C-B*B;
  if(D<=1e-12)return null;
  return x.map((v,i)=>((C-B*m)*v+(A*m-B)*y[i])/D);
}

/** Autovalores de una matriz simétrica por rotaciones de Jacobi. */
export function eigenvalues(a:Matrix):number[] {
  const m=a.map(row=>[...row]), n=m.length;
  for(let iter=0;iter<12*n*n;iter++) {
    let p=0,q=1,big=0;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(m[i][j])>big){big=Math.abs(m[i][j]);p=i;q=j;}
    if(big<1e-10)break;
    const angle=.5*Math.atan2(2*m[p][q],m[q][q]-m[p][p]), c=Math.cos(angle),s=Math.sin(angle);
    const pp=m[p][p],qq=m[q][q],pq=m[p][q];
    for(let i=0;i<n;i++)if(i!==p && i!==q){const ip=m[i][p],iq=m[i][q];m[i][p]=m[p][i]=c*ip-s*iq;m[i][q]=m[q][i]=s*ip+c*iq;}
    m[p][p]=c*c*pp-2*c*s*pq+s*s*qq; m[q][q]=s*s*pp+2*c*s*pq+c*c*qq; m[p][q]=m[q][p]=0;
  }
  return m.map((row,i)=>Math.max(0,row[i])).sort((a,b)=>a-b);
}
