type V=[number,number,number];
const add=(a:V,b:V,s=1):V=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
const f=(x:V):V=>[10*(x[1]-x[0]),x[0]*(28-x[2])-x[1],x[0]*x[1]-8*x[2]/3];
function rk(x:V,dt=.01):V{const a=f(x),b=f(add(x,a,dt/2)),c=f(add(x,b,dt/2)),d=f(add(x,c,dt));return [0,1,2].map(i=>x[i]+dt*(a[i]+2*b[i]+2*c[i]+d[i])/6) as V;}
function path(x:V,steps:number){const arr:V[]=[x];for(let i=0;i<steps;i++)arr.push(rk(arr[i]));return arr;}
export function windowFit(steps:number){
 const truth=path([1,1,1],steps),xb:V=[-1,2,3],times=Array.from({length:5},(_,i)=>Math.round((i+1)*steps/5)),obs=times.map(t=>truth[t][0]);
 const cost=(x:V)=>{const tr=path(x,steps);return .5*x.reduce((s,v,i)=>s+(v-xb[i])**2/9,0)+.5*times.reduce((s,t,i)=>s+(tr[t][0]-obs[i])**2,0);};
 const states:V[]=[xb];const costs=[cost(xb)];let x=xb;
 for(let k=0;k<24;k++){
  const h=1e-4,g=x.map((_,i)=>{const p=[...x] as V,m=[...x] as V;p[i]+=h;m[i]-=h;return (cost(p)-cost(m))/(2*h);}) as V;
  const norm=g.reduce((s,v)=>s+v*v,0);let step=.1,trial=x,J=costs[costs.length-1];
  while(step>1e-8){trial=add(x,g,-step);const c=cost(trial);if(c<=J-1e-4*step*norm){J=c;break;}step/=2;}
  if(step<=1e-8)trial=x;states.push(trial);costs.push(J);x=trial;
 }
 return {truth,obs,times,states,costs,path:(x:V)=>path(x,steps)};
}
