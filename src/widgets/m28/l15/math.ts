import { N, call } from '../l11/math';
export { N, call };
export type SVI={a:number;b:number;rho:number;m:number;s:number};
export function svi(k:number,p:SVI){const z=k-p.m,v=Math.sqrt(z*z+p.s*p.s);return {w:p.a+p.b*(p.rho*z+v),wk:p.b*(p.rho+z/v),wkk:p.b*p.s*p.s/(v*v*v)};}
export function gfun(k:number,w:number,wk:number,wkk:number){return (1-k*wk/(2*w))**2-.25*wk*wk*(1/w+.25)+.5*wkk;}
export function density(k:number,w:number,wk:number,wkk:number){if(!(w>0))return NaN;const d2=-k/Math.sqrt(w)-Math.sqrt(w)/2;return Math.exp(-d2*d2/2)/Math.sqrt(2*Math.PI)/(100*Math.exp(k)*Math.sqrt(w))*gfun(k,w,wk,wkk);}
export function bsTotal(K:number,w:number){if(w<=0)return Math.max(100-K,0);const a=Math.sqrt(w),d1=(Math.log(100/K)+w/2)/a;return 100*N(d1)-K*N(d1-a);}
