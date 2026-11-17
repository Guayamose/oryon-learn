import {rng} from '@/widgets/kit';
type Vec=number[];
const add=(a:Vec,b:Vec,c:number)=>a.map((v,i)=>v+c*b[i]);
function field(x:Vec){const n=x.length;return x.map((v,i)=>(x[(i+1)%n]-x[(i+n-2)%n])*x[(i+n-1)%n]-v+8);}
function jt(x:Vec,w:Vec){const n=x.length,out=w.map(v=>-v);for(let i=0;i<n;i++){out[(i+n-1)%n]+=(x[(i+1)%n]-x[(i+n-2)%n])*w[i];out[(i+1)%n]+=x[(i+n-1)%n]*w[i];out[(i+n-2)%n]-=x[(i+n-1)%n]*w[i];}return out;}
function step(x:Vec,dt:number){const a=field(x),s2=add(x,a,dt/2),b=field(s2),s3=add(x,b,dt/2),c=field(s3),s4=add(x,c,dt),d=field(s4);return {x:x.map((v,i)=>v+dt*(a[i]+2*b[i]+2*c[i]+d[i])/6),cache:[x,s2,s3,s4]};}
function adjoint(cache:Vec[],w:Vec,dt:number){
 let bx=[...w],b1=w.map(v=>dt*v/6),b2=w.map(v=>dt*v/3),b3=w.map(v=>dt*v/3);
 const b4=w.map(v=>dt*v/6),d=jt(cache[3],b4);bx=add(bx,d,1);b3=add(b3,d,dt);
 const c=jt(cache[2],b3);bx=add(bx,c,1);b2=add(b2,c,dt/2);
 const b=jt(cache[1],b2);bx=add(bx,b,1);b1=add(b1,b,dt/2);
 return add(bx,jt(cache[0],b1),1);
}
type Obs={t:number,indices:number[],y:number[],variance:number};
function trajectory(x:Vec,steps:number,dt:number){const states=[x],caches:Vec[][]=[];for(let t=0;t<steps;t++){const r=step(states[t],dt);states.push(r.x);caches.push(r.cache);}return {states,caches};}
export function objective(x:Vec,xb:Vec,obs:Obs[],steps:number,dt:number){
 const {states,caches}=trajectory(x,steps,dt),inject=states.map(a=>a.map(()=>0));
 let val=.125*x.reduce((s,v,i)=>s+(v-xb[i])**2,0);
 for(const o of obs)for(let j=0;j<o.indices.length;j++){const i=o.indices[j],e=states[o.t][i]-o.y[j];val+=.5*e*e/o.variance;inject[o.t][i]+=e/o.variance;}
 let a=inject[steps];for(let t=steps-1;t>=0;t--)a=add(adjoint(caches[t],a,dt),inject[t],1);
 return {val,grad:a.map((v,i)=>v+(x[i]-xb[i])/4)};
}
function minimize(xb:Vec,obs:Obs[],steps:number,dt:number){
 let x=[...xb],iterations=0;const first=objective(x,xb,obs,steps,dt).val;
 for(;iterations<35;iterations++){const o=objective(x,xb,obs,steps,dt),norm=o.grad.reduce((s,v)=>s+v*v,0);if(norm<1e-8)break;
  let rate=.5,candidate=x;while(rate>1e-7){candidate=add(x,o.grad,-rate);if(objective(candidate,xb,obs,steps,dt).val<=o.val-1e-4*rate*norm)break;rate/=2;}
  if(rate<=1e-7)break;x=candidate;
 }
 return {x,iterations,first,last:objective(x,xb,obs,steps,dt).val};
}
export function twin(stride:number,frequency:number,noise:number){
 const n=20,dt=.05,window=4,random=rng(47);let truth=Array.from({length:n},()=>8+.1*random.normal());
 truth=trajectory(truth,250,dt).states[250];let a3=truth.map(x=>x+random.normal()),a4=[...a3];
 const rows:{truth:Vec,observations:Obs[],a3:Vec,a4:Vec,e3:number,e4:number,first:number,last:number,iterations:number}[]=[];
 for(let cycle=0;cycle<8;cycle++){
  const real=trajectory(truth,window,dt).states,indices=Array.from({length:Math.ceil(n/stride)},(_,j)=>j*stride).filter(i=>i<n),obs:Obs[]=[];
  for(let t=frequency;t<=window;t+=frequency)obs.push({t,indices,y:indices.map(i=>real[t][i]+noise*random.normal()),variance:noise*noise});
  const fit=minimize(a4,obs,window,dt);a4=trajectory(fit.x,window,dt).states[window];
  for(let t=1;t<=window;t++){a3=step(a3,dt).x;const o=obs.find(q=>q.t===t);if(o)for(let j=0;j<o.indices.length;j++){const i=o.indices[j];a3[i]+=4/(4+o.variance)*(o.y[j]-a3[i]);}}
  truth=real[window];const rmse=(a:Vec)=>Math.sqrt(a.reduce((s,v,i)=>s+(v-truth[i])**2,0)/n);
  rows.push({truth:[...truth],observations:obs,a3:[...a3],a4:[...a4],e3:rmse(a3),e4:rmse(a4),first:fit.first,last:fit.last,iterations:fit.iterations});
 }
 return rows;
}
