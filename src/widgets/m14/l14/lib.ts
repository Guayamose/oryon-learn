import {rng} from '@/widgets/kit';
export type V=[number,number];export type M=[[number,number],[number,number]];
export const wrap=(x:number)=>((x+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
export function points(m:V,P:M,alpha:number,beta:number,kappa:number){
 const c=alpha*alpha*(2+kappa);if(c<=0)throw Error('2+κ debe ser positivo');
 const a=Math.sqrt(c*P[0][0]),b=c*P[1][0]/a,d=Math.sqrt(Math.max(0,c*P[1][1]-b*b));
 const X:V[]=[m,[m[0]+a,m[1]+b],[m[0],m[1]+d],[m[0]-a,m[1]-b],[m[0],m[1]-d]];
 const wm=[(c-2)/c,1/(2*c),1/(2*c),1/(2*c),1/(2*c)],wc=[wm[0]+1-alpha*alpha+beta,...wm.slice(1)];
 return {X,wm,wc};
}
export function ut(m:V,P:M,alpha:number,beta:number,kappa:number,f:(x:V)=>V){
 const p=points(m,P,alpha,beta,kappa),Y=p.X.map(f),mean:V=[0,0];
 for(let i=0;i<Y.length;i++)for(let j=0;j<2;j++)mean[j]+=p.wm[i]*Y[i][j];
 const cov:M=[[0,0],[0,0]];for(let k=0;k<Y.length;k++)for(let i=0;i<2;i++)for(let j=0;j<2;j++)cov[i][j]+=p.wc[k]*(Y[k][i]-mean[i])*(Y[k][j]-mean[j]);
 return {...p,Y,mean,cov};
}
export function eigmin(P:M){return (P[0][0]+P[1][1]-Math.hypot(P[0][0]-P[1][1],2*P[0][1]))/2;}
export function ellipse(m:V,P:M,scale=2.448):V[]{const a=Math.sqrt(Math.max(P[0][0],0)),b=a>0?P[1][0]/a:0,d=Math.sqrt(Math.max(P[1][1]-b*b,0));return Array.from({length:101},(_,i)=>{const t=i*2*Math.PI/100;return [m[0]+scale*a*Math.cos(t),m[1]+scale*(b*Math.cos(t)+d*Math.sin(t))];});}
export function polar(s:number){
 const m:V=[4,0],P:M=[[.25**2,0],[0,s*s]],f=(v:V):V=>[v[0]*Math.cos(v[1]),v[0]*Math.sin(v[1])],res=ut(m,P,.7,2,0,f),rand=rng(33);
 const cloud=Array.from({length:500},()=>f([4+.25*rand.normal(),s*rand.normal()]));
 const ekfMean:V=[4,0],ekfP:M=[[.25**2,0],[0,16*s*s]];
 const exactMean=4*Math.exp(-s*s/2);
 return {res,cloud,ekfMean,ekfP,exactMean};
}
function chol2(P:M):M{const a=Math.sqrt(P[0][0]),b=P[1][0]/a,c=Math.sqrt(P[1][1]-b*b);return [[a,0],[b,c]];}
const dyn=(x:V,dt:number):V=>[wrap(x[0]+dt*x[1]),x[1]-dt*(Math.sin(x[0])+.1*x[1])];
const diff=(a:V,b:V):V=>[wrap(a[0]-b[0]),a[1]-b[1]];
function propagate(x:V,P:M,dt:number,mode:'EKF'|'UKF'):{m:V,p:M}{
 const Q:M=[[.0001,0],[0,.0004]];
 if(mode==='EKF'){
  const F:M=[[1,dt],[-dt*Math.cos(x[0]),1-.1*dt]],a=F[0][0]*P[0][0]+F[0][1]*P[1][0],b=F[0][0]*P[0][1]+F[0][1]*P[1][1],c=F[1][0]*P[0][0]+F[1][1]*P[1][0],d=F[1][0]*P[0][1]+F[1][1]*P[1][1];
  return {m:dyn(x,dt),p:[[a*F[0][0]+b*F[0][1]+Q[0][0],a*F[1][0]+b*F[1][1]],[c*F[0][0]+d*F[0][1],c*F[1][0]+d*F[1][1]+Q[1][1]]]};
 }
 const sp=points(x,P,.6,2,0),V=sp.X.map(z=>dyn(z,dt)),anchor=dyn(x,dt),m:V=[wrap(anchor[0]+V.reduce((s,z,i)=>s+sp.wm[i]*wrap(z[0]-anchor[0]),0)),V.reduce((s,z,i)=>s+sp.wm[i]*z[1],0)],p:M=[[Q[0][0],0],[0,Q[1][1]]];
 for(let k=0;k<V.length;k++){const z=diff(V[k],m);for(let i=0;i<2;i++)for(let j=0;j<2;j++)p[i][j]+=sp.wc[k]*z[i]*z[j];}
 return {m,p};
}
function pendulumUpdate(x:V,P:M,y:number,mode:'EKF'|'UKF'):{m:V,p:M}{
 const R=.2**2;let ym=0,S=R,C:V=[0,0];
 if(mode==='EKF'){const h=Math.cos(x[0]);ym=Math.sin(x[0]);S+=h*h*P[0][0];C=[P[0][0]*h,P[1][0]*h];}
 else{const sp=points(x,P,.6,2,0),ys=sp.X.map(z=>Math.sin(z[0]));ym=ys.reduce((s,v,i)=>s+sp.wm[i]*v,0);for(let k=0;k<ys.length;k++){const d=diff(sp.X[k],x),e=ys[k]-ym;S+=sp.wc[k]*e*e;C[0]+=sp.wc[k]*d[0]*e;C[1]+=sp.wc[k]*d[1]*e;}}
 const K:V=[C[0]/S,C[1]/S],m:V=[wrap(x[0]+K[0]*(y-ym)),x[1]+K[1]*(y-ym)],p:M=[[P[0][0]-K[0]*C[0],P[0][1]-K[0]*C[1]],[P[1][0]-K[1]*C[0],P[1][1]-K[1]*C[1]]];p[0][1]=p[1][0]=(p[0][1]+p[1][0])/2;
 return {m,p};
}
export function pendulum(dt:number,sigma:number){
 const r=rng(55),N=80,truth:number[]=[],trueStates:V[]=[],observations:number[]=[],ekf:number[]=[],ukf:number[]=[],neesE:number[]=[],neesU:number[]=[];
 let z:V=[.8,0],me:V=[.7,0],mu:V=[.7,0],Pe:M=[[sigma*sigma,0],[0,.09]],Pu:M=[[sigma*sigma,0],[0,.09]];
 for(let t=0;t<N;t++){
  z=dyn(z,dt);z=[wrap(z[0]+.01*r.normal()),z[1]+.02*r.normal()];const y=Math.sin(z[0])+.2*r.normal();
  const a=propagate(me,Pe,dt,'EKF'),b=propagate(mu,Pu,dt,'UKF'),e=pendulumUpdate(a.m,a.p,y,'EKF'),u=pendulumUpdate(b.m,b.p,y,'UKF');me=e.m;Pe=e.p;mu=u.m;Pu=u.p;
  const metric=(m:V,P:M)=>{const v=diff(m,z),det=P[0][0]*P[1][1]-P[0][1]*P[1][0];return (v[0]**2*P[1][1]-2*v[0]*v[1]*P[0][1]+v[1]**2*P[0][0])/det;};
  truth.push(z[0]);trueStates.push([...z] as V);observations.push(y);ekf.push(me[0]);ukf.push(mu[0]);neesE.push(metric(me,Pe));neesU.push(metric(mu,Pu));
 }
 return {truth,trueStates,observations,ekf,ukf,neesE,neesU};
}
