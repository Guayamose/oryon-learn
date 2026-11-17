/** Modelos discretos para los interactivos. Todos los valores son calculados, no datos observados. */
export const mm=(a:number,b:number)=>a*b>0 ? Math.sign(a)*Math.min(Math.abs(a),Math.abs(b)) : 0;
export function slopes(u:number[], limiter:string) {
  const n=u.length;
  return u.map((v,i)=>{
    const a=v-u[(i+n-1)%n], b=u[(i+1)%n]-v;
    if(limiter==='first')return 0;
    if(limiter==='minmod')return mm(a,b);
    if(limiter==='superbee'){const p=mm(2*a,b),q=mm(a,2*b);return Math.abs(p)>Math.abs(q)?p:q;}
    return mm((a+b)/2,mm(2*a,2*b));
  });
}
export function scalarEuler(u:number[],nu:number,method:string,limiter:string) {
  const n=u.length;
  if(method==='upwind')return u.map((v,i)=>v-nu*(v-u[(i+n-1)%n]));
  if(method==='lax-wendroff')return u.map((v,i)=>v-nu*(u[(i+1)%n]-u[(i+n-1)%n])/2+nu*nu*(u[(i+1)%n]-2*v+u[(i+n-1)%n])/2);
  if(method==='beam-warming')return u.map((v,i)=>v-nu*(3*v-4*u[(i+n-1)%n]+u[(i+n-2)%n])/2+nu*nu*(v-2*u[(i+n-1)%n]+u[(i+n-2)%n])/2);
  const s=slopes(u,limiter), f=u.map((v,i)=>v+s[i]/2);
  return u.map((v,i)=>v-nu*(f[i]-f[(i+n-1)%n]));
}
export function linearAdvection(method:string,limiter:string,nu:number,steps:number,n=100) {
  let u:number[]=Array.from({length:n},(_,i)=>i>=20 && i<40 ? 1 : 0);
  for(let k=0;k<steps;k++) {
    if(method!=='muscl'){u=scalarEuler(u,nu,method,limiter);continue;}
    const u1=scalarEuler(u,nu,method,limiter), q=scalarEuler(u1,nu,method,limiter);
    const u2=u.map((v,i)=>.75*v+.25*q[i]), r=scalarEuler(u2,nu,method,limiter);
    u=u.map((v,i)=>v/3+2*r[i]/3);
  }
  const shift=(nu*steps/n)%1;
  const exact=Array.from({length:n},(_,i)=>{
    const a=i/n,b=(i+1)/n;
    return [-1,0,1,2,3].reduce((sum,k)=>sum+Math.max(0,Math.min(b,.4+shift+k)-Math.max(a,.2+shift+k)),0)*n;
  });
  return {u,exact};
}

/** Flujo de Godunov de tráfico, f(rho)=rho(1-rho). */
export function trafficFlux(l:number,r:number) {
  const fl=l*(1-l),fr=r*(1-r);
  return l<=r ? Math.min(fl,fr) : (r<=.5 && l>=.5 ? .25 : Math.max(fl,fr));
}
export function trafficFromArray(initial:number[],steps:number,nu=.4) {
  const n=initial.length; let u=initial.slice();
  for(let k=0;k<steps;k++){
    const face=Array.from({length:n+1},(_,j)=>trafficFlux(u[Math.max(0,j-1)],u[Math.min(n-1,j)]));
    u=u.map((v,i)=>v-nu*(face[i+1]-face[i]));
  }
  return {u,time:steps*nu/n};
}
export function traffic(left:number,right:number,steps:number,n=120,nu=.4) {
  const result=trafficFromArray(Array.from({length:n},(_,i)=>i<n/2?left:right),steps,nu);
  const {u,time}=result;
  const exact=Array.from({length:n},(_,i)=>{
    const xi=((i+.5)/n-.5)/Math.max(time,1e-12);
    if(left<right){const shock=1-left-right;return xi<shock?left:right;}
    const al=1-2*left,ar=1-2*right;
    return xi<al?left:xi>ar?right:(1-xi)/2;
  });
  return {u,exact,time};
}

type U=[number,number];
const swFlux=(u:U):U=>[u[1],u[1]*u[1]/u[0]+u[0]*u[0]/2];
function swFace(l:U,r:U,method:string):U {
  const fl=swFlux(l),fr=swFlux(r),ul=l[1]/l[0],ur=r[1]/r[0],cl=Math.sqrt(l[0]),cr=Math.sqrt(r[0]);
  if(method==='rusanov') {const a=Math.max(Math.abs(ul)+cl,Math.abs(ur)+cr);return [(fl[0]+fr[0]-a*(r[0]-l[0]))/2,(fl[1]+fr[1]-a*(r[1]-l[1]))/2];}
  const sl=Math.min(ul-cl,ur-cr),sr=Math.max(ul+cl,ur+cr);
  if(sl>=0)return fl;if(sr<=0)return fr;
  return [(sr*fl[0]-sl*fr[0]+sl*sr*(r[0]-l[0]))/(sr-sl),(sr*fl[1]-sl*fr[1]+sl*sr*(r[1]-l[1]))/(sr-sl)];
}
/** Aguas someras, Euler FV, paredes reflectantes y CFL 0.35. */
export function dam(left:number,right:number,method:string,tf:number,n=100) {
  let u:U[]=Array.from({length:n},(_,i)=>[i<n/2?left:right,0]); let time=0,steps=0; const dx=1/n;
  while(time<tf && steps<1000){
    const max=Math.max(...u.map(v=>Math.abs(v[1]/v[0])+Math.sqrt(v[0]))),dt=Math.min(tf-time,.35*dx/max);
    const flux=Array.from({length:n+1},(_,j)=>{
      const l:U=j===0?[u[0][0],-u[0][1]]:u[j-1];
      const r:U=j===n?[u[n-1][0],-u[n-1][1]]:u[j];return swFace(l,r,method);
    });
    u=u.map((v,i)=>[v[0]-dt/dx*(flux[i+1][0]-flux[i][0]),v[1]-dt/dx*(flux[i+1][1]-flux[i][1])]);
    time+=dt;steps++;
  }
  return {u,time,steps,mass:u.reduce((s,v)=>s+v[0],0)*dx};
}
