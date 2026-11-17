import { N, call, rng } from '../l12/math';
export { N, call, rng };
export function geoPrice(S:number,K:number,r:number,sigma:number,T:number,n:number){
  const mean=Math.log(S)+(r-.5*sigma*sigma)*T*(n+1)/(2*n),v=sigma*sigma*T*(n+1)*(2*n+1)/(6*n*n),a=Math.sqrt(v);
  return Math.exp(-r*T)*(Math.exp(mean+v/2)*N((mean-Math.log(K)+v)/a)-K*N((mean-Math.log(K))/a));
}
export function stats(x:number[]){const mean=x.reduce((a,b)=>a+b,0)/x.length,sd=Math.sqrt(x.reduce((a,b)=>a+(b-mean)**2,0)/(x.length-1));return {mean,se:sd/Math.sqrt(x.length),variance:sd*sd};}
