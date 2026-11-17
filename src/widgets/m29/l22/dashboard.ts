import {rng} from '@/widgets/kit';
import {gc} from './localization';
function f(x:number[],forcing:number){const n=x.length;return x.map((v,i)=>(x[(i+1)%n]-x[(i+n-2)%n])*x[(i+n-1)%n]-v+forcing);}
const add=(x:number[],a:number[],c:number)=>x.map((v,i)=>v+c*a[i]);
function rk(x:number[],forcing:number){const dt=.05,a=f(x,forcing),b=f(add(x,a,dt/2),forcing),c=f(add(x,b,dt/2),forcing),d=f(add(x,c,dt),forcing);return x.map((v,i)=>v+dt*(a[i]+2*b[i]+2*c[i]+d[i])/6);}
export function dashboard(N:number,radius:number,inflation:number,stride:number,bias:number){
 const random=rng(19),n=40;let truth=Array.from({length:n},()=>8+.1*random.normal());
 for(let t=0;t<400;t++)truth=rk(truth,8);
 let E=Array.from({length:N},()=>truth.map(v=>v+random.normal())),rows:{rmse:number,spread:number}[]=[];
 for(let cycle=0;cycle<30;cycle++){
  for(let t=0;t<4;t++){truth=rk(truth,8);E=E.map(x=>rk(x,8+bias));}
  let m=Array.from({length:n},(_,i)=>E.reduce((s,x)=>s+x[i],0)/N);
  E=E.map(x=>x.map((v,i)=>m[i]+inflation*(v-m[i])));
  for(let j=0;j<n;j+=stride){
   const y=truth[j]+random.normal(),obsNoise=Array.from({length:N},()=>random.normal());
   m=Array.from({length:n},(_,i)=>E.reduce((s,x)=>s+x[i],0)/N);
   const anomaly=E.map(x=>x[j]-m[j]),variance=anomaly.reduce((s,v)=>s+v*v,0)/(N-1)+1;
   const gain=Array.from({length:n},(_,i)=>{const distance=Math.min(Math.abs(i-j),n-Math.abs(i-j));return gc(distance,radius)*E.reduce((s,x,k)=>s+(x[i]-m[i])*anomaly[k],0)/((N-1)*variance);});
   E=E.map((x,k)=>{const residual=y+obsNoise[k]-x[j];return x.map((v,i)=>v+gain[i]*residual);});
  }
  m=Array.from({length:n},(_,i)=>E.reduce((s,x)=>s+x[i],0)/N);
  const rmse=Math.sqrt(m.reduce((s,v,i)=>s+(v-truth[i])**2,0)/n),spread=Math.sqrt(E.reduce((s,x)=>s+x.reduce((v,a,i)=>v+(a-m[i])**2,0),0)/(n*(N-1)));
  rows.push({rmse,spread});
  if(!Number.isFinite(rmse)||rmse>1e4)break;
 }
 return rows;
}
