export const cdf=(x:number)=>{const sign=x<0?-1:1,z=Math.abs(x)/Math.sqrt(2),t=1/(1+.3275911*z),erf=1-(((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t)*Math.exp(-z*z);return (1+sign*erf)/2};
export function ppf(p:number){let lo=-10,hi=10;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(cdf(m)<p)lo=m;else hi=m}return (lo+hi)/2}
export function maxZ(n:number){return n<=1?0:(1-.5772156649)*ppf(1-1/n)+.5772156649*ppf(1-1/(n*Math.E))}
export function psr(sr:number,n:number,skew:number,kurt:number,base:number){const v=1-skew*sr+(kurt-1)*sr*sr/4;return v>0?cdf((sr-base)*Math.sqrt(n-1)/Math.sqrt(v)):NaN}
export function normal(seed:number){let s=seed>>>0;const u=()=>{s=(1664525*s+1013904223)>>>0;return (s+.5)/4294967296};return ()=>Math.sqrt(-2*Math.log(u()))*Math.cos(2*Math.PI*u())}
