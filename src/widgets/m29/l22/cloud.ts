import {rng} from '@/widgets/kit';
type P=[number,number];
const cov=(a:P[],m:P):[number,number,number]=>{let p=0,q=0,r=0;for(const z of a){p+=(z[0]-m[0])**2;q+=(z[0]-m[0])*(z[1]-m[1]);r+=(z[1]-m[1])**2;}return [p/(a.length-1),q/(a.length-1),r/(a.length-1)];};
const mean=(a:P[]):P=>[a.reduce((s,z)=>s+z[0],0)/a.length,a.reduce((s,z)=>s+z[1],0)/a.length];
export function cloud(observation:number,noise:number){
 const random=rng(71),N=60;
 const prior:P[]=Array.from({length:N},()=>{const x=random.normal(),y=random.normal();return [x+.35*(y*y-1),.8*y];});
 const m=mean(prior),P=cov(prior,m),K:P=[P[0]/(P[0]+noise*noise),P[1]/(P[0]+noise*noise)],post:P=[m[0]+K[0]*(observation-m[0]),m[1]+K[1]*(observation-m[0])];
 const stochastic:P[]=prior.map(z=>{const d=observation+noise*random.normal()-z[0];return [z[0]+K[0]*d,z[1]+K[1]*d];});
 const v=prior.map(z=>(z[0]-m[0])/(Math.sqrt(N-1)*noise)),v2=v.reduce((s,x)=>s+x*x,0),coef=v2>1e-15?(1/Math.sqrt(1+v2)-1)/v2:0;
 const av:P=[prior.reduce((s,z,i)=>s+(z[0]-m[0])*v[i],0),prior.reduce((s,z,i)=>s+(z[1]-m[1])*v[i],0)];
 const etkf:P[]=prior.map((z,i)=>[post[0]+z[0]-m[0]+coef*av[0]*v[i],post[1]+z[1]-m[1]+coef*av[1]*v[i]]);
 let total=0,sx=0,sy=0,sxx=0,sxy=0,syy=0;const n=161,lo=-5,dx=10/(n-1);
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){const x=lo+i*dx,y=lo+j*dx,oldY=y/.8,oldX=x-.35*(oldY*oldY-1),w=Math.exp(-.5*(oldX*oldX+oldY*oldY+(x-observation)**2/(noise*noise)));total+=w;sx+=w*x;sy+=w*y;sxx+=w*x*x;sxy+=w*x*y;syy+=w*y*y;}
 const grid:P=[sx/total,sy/total],gridP:[number,number,number]=[sxx/total-grid[0]**2,sxy/total-grid[0]*grid[1],syy/total-grid[1]**2];
 return {prior,stochastic,etkf,grid,gridP,post,etkfP:cov(etkf,mean(etkf)),stochasticP:cov(stochastic,mean(stochastic))};
}
export function ellipse(m:P,P:[number,number,number]):P[]{const a=Math.sqrt(Math.max(P[0],0)),b=a>0?P[1]/a:0,c=Math.sqrt(Math.max(P[2]-b*b,0));return Array.from({length:101},(_,i)=>{const t=2*Math.PI*i/100;return [m[0]+2.448*a*Math.cos(t),m[1]+2.448*(b*Math.cos(t)+c*Math.sin(t))];});}
