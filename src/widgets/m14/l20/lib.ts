import { chol,forward,back,dot,kernel } from '../l16/lib';

const k=kernel('rbf',1,1), sigmoid=(z:number)=>1/(1+Math.exp(-z));
const normal=(z:number)=>Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
const zs=Array.from({length:121},(_,i)=>-6+i*.1);
const weights=zs.map(z=>normal(z)*.1);
export const solve=(a:number[][],b:number[])=>{const l=chol(a);return back(l,forward(l,b));};
export function inverse(a:number[][]){const n=a.length,l=chol(a);const cols=Array.from({length:n},(_,j)=>back(l,forward(l,Array.from({length:n},(_,i)=>+(i===j)))));return cols.map((_,i)=>cols.map(c=>c[i]));}
const mul=(a:number[][],v:number[])=>a.map(r=>dot(r,v));
export function tilted(m:number,v:number,y:number){const z=zs.map(t=>m+Math.sqrt(v)*t),w=z.map((x,i)=>weights[i]*sigmoid((2*y-1)*x));const norm=w.reduce((a,b)=>a+b,0);const mean=dot(w,z)/norm;const variance=dot(w,z.map(x=>(x-mean)**2))/norm;return {mean,variance,norm};}
export type ClassFit={ki:number[][],mean:number[],cov:number[][],site?:{m:number,v:number,mt:number,vt:number,y:number}};
export function fitClass(xs:number[],ys:number[],method:'laplace'|'ep',siteIndex=0,sweeps=15):ClassFit{
 const n=xs.length,K=xs.map((x,i)=>xs.map((y,j)=>k(x,y)+(i===j?1e-6:0))),ki=inverse(K);
 if(method==='laplace'){
  let f=Array(n).fill(0),cov=K;
  for(let t=0;t<25;t++){const p=f.map(sigmoid),w=p.map(x=>x*(1-x));const A=ki.map((r,i)=>r.map((a,j)=>a+(i===j?w[i]:0)));cov=inverse(A);const g=ys.map((y,i)=>y-p[i]-dot(ki[i],f));const delta=mul(cov,g);f=f.map((x,i)=>x+delta[i]);if(Math.max(...delta.map(Math.abs))<1e-7)break;}
  return {ki,mean:f,cov};
 }
 let tau=Array(n).fill(0),nu=Array(n).fill(0),site={m:0,v:1,mt:0,vt:1,y:ys[siteIndex]};
 for(let t=0;t<sweeps;t++) for(let i=0;i<n;i++){
  const A=ki.map((r,j)=>r.map((a,q)=>a+(j===q?tau[j]:0))),cov=inverse(A),mean=mul(cov,nu);
  const v=1/(1/cov[i][i]-tau[i]),m=v*(mean[i]/cov[i][i]-nu[i]);const h=tilted(m,v,ys[i]);
  tau[i]=.5*tau[i]+.5*(1/h.variance-1/v);nu[i]=.5*nu[i]+.5*(h.mean/h.variance-m/v);
  if(i===siteIndex)site={m,v,mt:h.mean,vt:h.variance,y:ys[i]};
 }
 const cov=inverse(ki.map((r,i)=>r.map((a,j)=>a+(i===j?tau[i]:0))));return {ki,mean:mul(cov,nu),cov,site};
}
export function predictClass(xs:number[],test:number[],fit:ClassFit){
 const alpha=mul(fit.ki,fit.mean);
 return test.map(x=>{const cross=xs.map(y=>k(x,y)),a=mul(fit.ki,cross),m=dot(cross,alpha),v=Math.max(0,1-dot(cross,a)+dot(a,mul(fit.cov,a)));const prob=dot(weights,zs.map(z=>sigmoid(m+Math.sqrt(v)*z)));return {m,v,prob};});
}
