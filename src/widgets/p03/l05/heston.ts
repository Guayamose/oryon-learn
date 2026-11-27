export type C = [number,number];
export type Params = {v0:number;theta:number;kappa:number;xi:number;rho:number};
export const add=(a:C,b:C):C=>[a[0]+b[0],a[1]+b[1]];
export const sub=(a:C,b:C):C=>[a[0]-b[0],a[1]-b[1]];
export const mul=(a:C,b:C):C=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
export const scale=(a:C,s:number):C=>[a[0]*s,a[1]*s];
export const div=(a:C,b:C):C=>{const d=b[0]*b[0]+b[1]*b[1];return [(a[0]*b[0]+a[1]*b[1])/d,(a[1]*b[0]-a[0]*b[1])/d]};
export const exp=(a:C):C=>{const r=Math.exp(a[0]);return [r*Math.cos(a[1]),r*Math.sin(a[1])]};
export const log=(a:C):C=>[Math.log(Math.hypot(...a)),Math.atan2(a[1],a[0])];
export const sqrt=(a:C):C=>{const r=Math.hypot(...a);return [Math.sqrt(Math.max(0,(r+a[0])/2)),Math.sign(a[1]||1)*Math.sqrt(Math.max(0,(r-a[0])/2))]};
const ONE:C=[1,0], I:C=[0,1];
export function parts(u:C,p:Params){
 const iu=mul(I,u), beta=sub([p.kappa,0],scale(iu,p.rho*p.xi));
 const d=sqrt(add(mul(beta,beta),scale(add(mul(u,u),iu),p.xi*p.xi)));
 const g=div(sub(beta,d),add(beta,d));return {beta,d,g};
}
export function characteristic(u:C,T:number,p:Params):C {
 const {beta,d,g}=parts(u,p), e=exp(scale(d,-T));
 const denom=sub(ONE,mul(g,e));
 const C=scale(sub(scale(sub(beta,d),T),scale(log(div(denom,sub(ONE,g))),2)),p.kappa*p.theta/(p.xi*p.xi));
 const D=div(mul(scale(sub(beta,d),1/(p.xi*p.xi)),sub(ONE,e)),denom);
 return exp(add(C,scale(D,p.v0)));
}
export function logArguments(u:number,T:number,p:Params){
 const {d,g}=parts([u,0],p), e=exp(scale(d,-T));
 const stable=div(sub(ONE,mul(g,e)),sub(ONE,g));
 const inverse=div(ONE,g), old=div(sub(ONE,mul(inverse,exp(scale(d,T)))),sub(ONE,inverse));
 return {stable,old};
}
const cdf=(x:number)=>{const sign=x<0?-1:1,z=Math.abs(x)/Math.SQRT2,t=1/(1+.3275911*z);const erf=1-((((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-z*z);return (1+sign*erf)/2};
function black(K:number,T:number,vol:number){const s=vol*Math.sqrt(T),d1=Math.log(100/K)/s+s/2;return 100*cdf(d1)-K*cdf(d1-s)}
export function cosPricer(T:number,p:Params,N=256,L=3){
 const a=-L,b=L, arr:{u:number;re:number;im:number}[]=[];
 for(let j=0;j<N;j++){
  const u=j*Math.PI/(b-a), chi=(Math.cos(u*(0-a))+u*Math.sin(u*(0-a))-Math.exp(a))/(1+u*u);
  const psi=j===0?-a:Math.sin(u*(0-a))/u;
  let H=2/(b-a)*(psi-chi);if(j===0)H*=.5;
  const coeff=scale(mul(characteristic([u,0],T,p),exp([0,-a*u])),H);
  arr.push({u,re:coeff[0],im:coeff[1]});
 }
 return (K:number)=>{
  const x=Math.log(100/K);let put=0;
  for(const q of arr)put+=Math.cos(x*q.u)*q.re-Math.sin(x*q.u)*q.im;
  return K*put+100-K;
 };
}
export function implied(K:number,T:number,price:number){
 if(!Number.isFinite(price)||price<=Math.max(100-K,0)||price>=100)return NaN;
 let lo=.0001,hi=4;
 for(let i=0;i<40;i++){const m=(lo+hi)/2;if(black(K,T,m)<price)lo=m;else hi=m;}
 return (lo+hi)/2;
}
