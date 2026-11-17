import {rng,r2} from '@/widgets/kit';
export type Point={x:number,y:number,label:number};
const rand=rng(102);
export const initial:Point[]=Array.from({length:24},(_,i)=>{const label=i%2,offset=label?1:-1;return {x:r2(offset+.55*rand.normal()),y:r2(.45*offset+.75*rand.normal()),label};});
export const sigmoid=(z:number)=>1/(1+Math.exp(-z));
function solve(A:number[][],b:number[]){
 const n=b.length,M=A.map((row,i)=>[...row,b[i]]);
 for(let j=0;j<n;j++){let k=j;for(let i=j+1;i<n;i++)if(Math.abs(M[i][j])>Math.abs(M[k][j]))k=i;[M[j],M[k]]=[M[k],M[j]];const d=M[j][j];if(Math.abs(d)<1e-12)throw Error('matriz singular');for(let t=j;t<=n;t++)M[j][t]/=d;for(let i=0;i<n;i++)if(i!==j){const v=M[i][j];for(let t=j;t<=n;t++)M[i][t]-=v*M[j][t];}}
 return M.map(row=>row[n]);
}
export function fit(points:Point[],alpha=1){
 let w=[0,0,0],H:number[][]=[];
 const loss=(v:number[])=>.5*alpha*v.reduce((s,z)=>s+z*z,0)+points.reduce((s,p)=>{const z=v[0]+v[1]*p.x+v[2]*p.y;return s+Math.max(z,0)+Math.log1p(Math.exp(-Math.abs(z)))-p.label*z;},0);
 for(let it=0;it<60;it++){
  const grad=w.map(v=>alpha*v);H=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>i===j?alpha:0));
  for(const p of points){const x=[1,p.x,p.y],q=sigmoid(x.reduce((s,v,j)=>s+v*w[j],0)),r=q*(1-q);for(let i=0;i<3;i++){grad[i]+=(q-p.label)*x[i];for(let j=0;j<3;j++)H[i][j]+=r*x[i]*x[j];}}
  const d=solve(H,grad);if(Math.max(...d.map(Math.abs))<1e-9)break;let rate=1;const before=loss(w);while(rate>1e-10&&loss(w.map((v,i)=>v-rate*d[i]))>before-1e-4*rate*grad.reduce((s,v,i)=>s+v*d[i],0))rate/=2;if(rate<=1e-10)break;w=w.map((v,i)=>v-rate*d[i]);
 }
 H=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>i===j?alpha:0));
 for(const p of points){const x=[1,p.x,p.y],q=sigmoid(x.reduce((s,v,j)=>s+v*w[j],0)),r=q*(1-q);for(let i=0;i<3;i++)for(let j=0;j<3;j++)H[i][j]+=r*x[i]*x[j];}
 const columns=[0,1,2].map(i=>solve(H,[0,1,2].map(j=>i===j?1:0)));const cov=columns[0].map((_,i)=>columns.map(c=>c[i]));
 return {w,cov};
}
export function prediction(x:number,y:number,w:number[],cov:number[][],bayes:boolean){const v=[1,x,y],mu=v.reduce((s,z,i)=>s+z*w[i],0),variance=v.reduce((s,z,i)=>s+z*v.reduce((a,t,j)=>a+cov[i][j]*t,0),0);return sigmoid(mu/(bayes?Math.sqrt(1+Math.PI*variance/8):1));}
export function contours(fn:(x:number,y:number)=>number,level:number){
 const seg:[number,number][][]=[],n=28,h=6/n;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=-3+i*h,y=-3+j*h,pts:[[number,number],[number,number],[number,number],[number,number]]=[[x,y],[x+h,y],[x+h,y+h],[x,y+h]],v=pts.map(p=>fn(...p)-level),cuts:[number,number][]=[];
  for(let k=0;k<4;k++){const l=(k+1)%4;if((v[k]<0)!==(v[l]<0)){const t=v[k]/(v[k]-v[l]);cuts.push([pts[k][0]+t*(pts[l][0]-pts[k][0]),pts[k][1]+t*(pts[l][1]-pts[k][1])]);}}
  if(cuts.length>=2)seg.push([cuts[0],cuts[1]]);if(cuts.length===4)seg.push([cuts[2],cuts[3]]);
 }
 return seg;
}
export function samples(mean:number[],cov:number[][],count:number){
 const L=Array.from({length:3},()=>Array(3).fill(0));for(let i=0;i<3;i++)for(let j=0;j<=i;j++){let s=cov[i][j];for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];L[i][j]=i===j?Math.sqrt(Math.max(s,0)):s/L[j][j];}
 const r=rng(42);return Array.from({length:count},()=>{const z=[r.normal(),r.normal(),r.normal()];return mean.map((v,i)=>v+z.reduce((a,t,j)=>a+L[i][j]*t,0));});
}
export function boundary(w:number[]):[number,number][]{
 const [a,b,c]=w,pts:[number,number][]=[];
 if(Math.abs(c)>1e-10)for(const x of [-3,3]){const y=-(a+b*x)/c;if(y>=-3&&y<=3)pts.push([x,y]);}
 if(Math.abs(b)>1e-10)for(const y of [-3,3]){const x=-(a+c*y)/b;if(x>-3&&x<3)pts.push([x,y]);}
 return pts.slice(0,2);
}
