import { N, call, delta } from '../l11/math';
export { N, call, delta };
export type Greek='delta'|'gamma'|'vega'|'theta'|'rho';
export function greeks(S:number,K:number,r:number,sigma:number,T:number){
  const a=sigma*Math.sqrt(T),d1=(Math.log(S/K)+(r+.5*sigma*sigma)*T)/a,d2=d1-a,phi=Math.exp(-d1*d1/2)/Math.sqrt(2*Math.PI);
  return {delta:N(d1),gamma:phi/(S*a),vega:S*phi*Math.sqrt(T),theta:-S*phi*sigma/(2*Math.sqrt(T))-r*K*Math.exp(-r*T)*N(d2),rho:K*T*Math.exp(-r*T)*N(d2)};
}
export function rng(seed:number){let state=seed>>>0,spare:number|null=null;const uniform=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+.5)/4294967296;};return {uniform,normal:()=>{if(spare!==null){const z=spare;spare=null;return z;}const a=Math.sqrt(-2*Math.log(uniform())),b=2*Math.PI*uniform();spare=a*Math.sin(b);return a*Math.cos(b);}};}
