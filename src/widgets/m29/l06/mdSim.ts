export type Vec=[number,number];
export function random(seed:number){let s=seed>>>0;return ()=>{s=(s+0x6d2b79f5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};}
function normal(r:()=>number){return Math.sqrt(-2*Math.log(Math.max(r(),1e-15)))*Math.cos(2*Math.PI*r());}
const L=15,N=144,rc=2.5;
const image=(d:number)=>d-L*Math.floor(d/L+.5);
export function forces(x:Vec[]){
 const f=x.map(()=>[0,0] as Vec);let U=0,virial=0;const shift=4*(rc**-12-rc**-6);
 for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){
  const dx=image(x[i][0]-x[j][0]),dy=image(x[i][1]-x[j][1]),r2=dx*dx+dy*dy;
  if(r2<rc*rc){if(r2<.04)throw Error('partículas demasiado próximas');const z=1/r2,z6=z**3,z12=z6*z6,c=24*(2*z12-z6)*z,fx=c*dx,fy=c*dy;
   f[i][0]+=fx;f[i][1]+=fy;f[j][0]-=fx;f[j][1]-=fy;U+=4*(z12-z6)-shift;virial+=dx*fx+dy*fy;}
 }
 return {f,U,virial};
}
export function initialise(){
 const r=random(2026),x:Vec[]=[],v:Vec[]=[];
 for(let i=0;i<N;i++){x.push([(i%12+.5)*L/12,(Math.floor(i/12)+.5)*L/12]);v.push([normal(r)*Math.sqrt(.7),normal(r)*Math.sqrt(.7)]);}
 const mean:Vec=[v.reduce((s,p)=>s+p[0],0)/N,v.reduce((s,p)=>s+p[1],0)/N];v.forEach(p=>{p[0]-=mean[0];p[1]-=mean[1]});
 return {x,v,r,time:0};
}
export type Sim=ReturnType<typeof initialise>;
export function step(sim:Sim,temp:number,dt=.003,gamma=1){
 let {x,v}=sim;const a=forces(x).f,c=Math.exp(-gamma*dt),noise=Math.sqrt(temp*(1-c*c));
 for(let i=0;i<N;i++){for(let k=0;k<2;k++){v[i][k]+=.5*dt*a[i][k];x[i][k]=(x[i][k]+.5*dt*v[i][k]+L)%L;v[i][k]=c*v[i][k]+noise*normal(sim.r);x[i][k]=(x[i][k]+.5*dt*v[i][k]+L)%L;}}
 const b=forces(x).f;for(let i=0;i<N;i++)for(let k=0;k<2;k++)v[i][k]+=.5*dt*b[i][k];sim.time+=dt;
}
export function measure(sim:Sim){
 const {U,virial}=forces(sim.x),K=.5*sim.v.reduce((s,v)=>s+v[0]*v[0]+v[1]*v[1],0);
 const counts=Array(25).fill(0) as number[];
 for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){const r=Math.hypot(image(sim.x[i][0]-sim.x[j][0]),image(sim.x[i][1]-sim.x[j][1]));if(r<L/2)counts[Math.floor(r/(L/2)*25)]++;}
 const rdf=counts.map((n,i)=>{const lo=i*L/50,hi=(i+1)*L/50,expected=.5*N*(N-1)*Math.PI*(hi*hi-lo*lo)/(L*L);return [(lo+hi)/2,n/expected] as [number,number];});
 return {energy:K+U,temp:K/N,pressure:(2*K+virial)/(2*L*L),rdf};
}
export {L,N};
