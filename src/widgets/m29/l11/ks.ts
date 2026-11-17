import c from './coeff.json';
const n=64,cos=Array.from({length:n},(_,j)=>Array.from({length:n},(_,k)=>Math.cos(2*Math.PI*j*k/n))),sin=Array.from({length:n},(_,j)=>Array.from({length:n},(_,k)=>Math.sin(2*Math.PI*j*k/n)));
type Complex={re:number[],im:number[]};
function dft(v:Complex,inverse=false):Complex{
 const re=Array(n).fill(0) as number[],im=Array(n).fill(0) as number[],sign=inverse?1:-1,scale=inverse?1/n:1;
 for(let k=0;k<n;k++)for(let j=0;j<n;j++){re[k]+=(v.re[j]*cos[j][k]-sign*v.im[j]*sin[j][k])*scale;im[k]+=(sign*v.re[j]*sin[j][k]+v.im[j]*cos[j][k])*scale;}
 return {re,im};
}
const sum=(a:Complex,b:Complex,x:number[],y:number[]):Complex=>({re:a.re.map((v,i)=>x[i]*v+y[i]*b.re[i]),im:a.im.map((v,i)=>x[i]*v+y[i]*b.im[i])});
const scale=(a:Complex,x:number[]):Complex=>({re:a.re.map((v,i)=>v*x[i]),im:a.im.map((v,i)=>v*x[i])});
const add=(a:Complex,b:Complex):Complex=>({re:a.re.map((v,i)=>v+b.re[i]),im:a.im.map((v,i)=>v+b.im[i])});
export function initial():Complex{const re=Array.from({length:n},(_,i)=>Math.cos(2*Math.PI*i/n)*(1+Math.sin(2*Math.PI*i/n)));return dft({re,im:Array(n).fill(0)});}
export function values(v:Complex):number[]{return dft(v,true).re;}
export function spectrum(v:Complex):[number,number][]{return Array.from({length:32},(_,k)=>[k,Number(Math.log10(Math.max(1e-14,Math.hypot(v.re[k],v.im[k])/n)).toFixed(5))]);}
export function advance(v:Complex,dealias:boolean):Complex{
 const mask=Array.from({length:n},(_,i)=>i!==n/2&&(!dealias||Math.abs(i<n/2?i:i-n)<n/3)?1:0);
 const nonlinear=(v0:Complex):Complex=>{const u=values(scale(v0,mask));const f=dft({re:u.map(x=>x*x),im:Array(n).fill(0)});return {re:f.im.map((x,i)=>.5*c.k[i]*x*mask[i]),im:f.re.map((x,i)=>-.5*c.k[i]*x*mask[i])};};
 const Nv=nonlinear(v),a=sum(v,Nv,c.E2,c.Q),Na=nonlinear(a),b=sum(v,Na,c.E2,c.Q),Nb=nonlinear(b);
 const twice=add(scale(Nb,Array(n).fill(2)),scale(Nv,Array(n).fill(-1))),cc=sum(a,twice,c.E2,c.Q),Nc=nonlinear(cc);
 const out=add(add(scale(v,c.E),scale(Nv,c.f1)),add(scale(add(Na,Nb),c.f2.map(x=>2*x)),scale(Nc,c.f3)));
 return scale(out,mask);
}
