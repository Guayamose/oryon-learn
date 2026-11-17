import { rng } from '@/widgets/kit';
export const N=32, TAU=.04;
type Complex={re:number,im:number};
export const freq=(k:number,n=N)=>Math.min(k,n-k);
export const sigma=(k:number,n=N)=>Math.exp(-TAU*freq(k,n)**2);
export function dft(x:number[]):Complex[]{const n=x.length,sc=1/Math.sqrt(n);return Array.from({length:n},(_,k)=>{let re=0,im=0;for(let j=0;j<n;j++){const a=2*Math.PI*k*j/n;re+=x[j]*Math.cos(a);im-=x[j]*Math.sin(a);}return {re:re*sc,im:im*sc};});}
export function idft(x:Complex[]):number[]{const n=x.length,sc=1/Math.sqrt(n);return Array.from({length:n},(_,j)=>{let re=0;for(let k=0;k<n;k++){const a=2*Math.PI*k*j/n;re+=x[k].re*Math.cos(a)-x[k].im*Math.sin(a);}return re*sc;});}
export const multiply=(a:Complex[],f:(k:number)=>number)=>a.map((v,k)=>({re:v.re*f(k),im:v.im*f(k)}));
export const truthAt=(t:number)=>.15+(t>=.17&&t<.37?.8:0)+(t>=.55&&t<.72?.48:0);
/** Modelo directo: difusión periódica espectral en malla fina, remuestreada en la malla inversa. */
export function model(noise=.02){
  const fine=Array.from({length:128},(_,i)=>truthAt(i/128));
  const blurred=idft(multiply(dft(fine),k=>sigma(k,128)));
  const trueX=Array.from({length:N},(_,i)=>truthAt(i/N)), clean=Array.from({length:N},(_,i)=>blurred[4*i]);
  const random=rng(730);const eps=Array.from({length:N},()=>noise*random.normal());
  return {truth:trueX,clean,b:clean.map((v,i)=>v+eps[i]),eps};
}
export const points=(a:number[]):[number,number][]=>(a.map((v,i)=>[i/N,v]));
export function tsvd(b:number[],cut:number){return idft(multiply(dft(b),k=>freq(k)<=cut?1/sigma(k):0));}
export function tik(b:number[],lambda:number,order=0){return idft(multiply(dft(b),k=>{const s=sigma(k),d=order?4*Math.sin(Math.PI*k/N)**2:1;return s/(s*s+lambda*lambda*d);}));}
export function forward(x:number[]){return idft(multiply(dft(x),k=>sigma(k)));}
export const norm=(v:number[])=>Math.sqrt(v.reduce((s,x)=>s+x*x,0));
export function metrics(b:number[],lambda:number,noise:number){
  const x=tik(b,lambda), residual=norm(forward(x).map((v,i)=>v-b[i])), xn=norm(x);
  const trace=Array.from({length:N},(_,k)=>{const s=sigma(k);return s*s/(s*s+lambda*lambda);}).reduce((a,c)=>a+c,0);
  return {lambda,x,residual,xn,gcv:residual*residual/(N-trace)**2,disc:Math.abs(residual-Math.sqrt(N)*noise)};
}
export function path(b:number[],noise:number){
  const all=Array.from({length:81},(_,i)=>metrics(b,10**(-4+i*4/80),noise));
  const minBy=(f:(a:ReturnType<typeof metrics>)=>number)=>all.reduce((a,c)=>f(c)<f(a)?c:a);
  const disc=minBy(x=>x.disc),gcv=minBy(x=>x.gcv);
  let best=all[1], bestCurv=-Infinity;
  for(let i=1;i<all.length-1;i++){
    const p=all.slice(i-1,i+2).map(q=>[Math.log(q.residual),Math.log(q.xn)]);
    const a=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]),b1=Math.hypot(p[2][0]-p[1][0],p[2][1]-p[1][1]),c=Math.hypot(p[2][0]-p[0][0],p[2][1]-p[0][1]);
    const cross=(p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[1][1]-p[0][1])*(p[2][0]-p[0][0]);
    const curv=2*Math.abs(cross)/(a*b1*c);
    if(Number.isFinite(curv)&&curv>bestCurv){bestCurv=curv;best=all[i];}
  }
  return {all,disc,gcv,corner:best};
}
export function tv(b:number[],lambda:number,iterations=100,rho=1){
  const bh=dft(b);let z=Array(N).fill(0),u=Array(N).fill(0),x=Array(N).fill(0),primal=0,dual=0;
  for(let iter=0;iter<iterations;iter++){
    const v=z.map((value,i)=>value-u[i]),dt=v.map((value,i)=>v[(i+N-1)%N]-value),dh=dft(dt);
    x=idft(bh.map((v,k)=>{const s=sigma(k),den=s*s+rho*4*Math.sin(Math.PI*k/N)**2;return {re:(s*v.re+rho*dh[k].re)/den,im:(s*v.im+rho*dh[k].im)/den};}));
    const dx=x.map((value,i)=>x[(i+1)%N]-value);
    const old=z;z=dx.map((value,i)=>{const q=value+u[i];return Math.sign(q)*Math.max(0,Math.abs(q)-lambda/rho);});
    u=u.map((value,i)=>value+dx[i]-z[i]);
    primal=norm(dx.map((value,i)=>value-z[i]));
    const dz=z.map((value,i)=>value-old[i]);dual=rho*norm(dz.map((value,i)=>dz[(i+N-1)%N]-value));
  }
  return {x,primal,dual};
}
