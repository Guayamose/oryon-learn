import {reference,pool} from './covariance_asset';
export function gc(distance:number,radius:number){const q=Math.abs(distance)/radius;if(q>=2)return 0;if(q<=1)return 1-5*q*q/3+5*q**3/8+q**4/2-q**5/4;return Math.max(0,4-5*q+5*q*q/3+5*q**3/8-q**4/2+q**5/12-2/(3*q));}
export function matrices(N:number,radius:number){
 const n=40,means=Array.from({length:n},(_,i)=>pool.slice(0,N).reduce((s,a)=>s+a[i],0)/N);
 const raw=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>pool.slice(0,N).reduce((s,a)=>s+(a[i]-means[i])*(a[j]-means[j]),0)/(N-1)));
 const localized=raw.map((row,i)=>row.map((v,j)=>v*gc(Math.min(Math.abs(i-j),n-Math.abs(i-j)),radius)));
 const error=(a:number[][])=>Math.sqrt(a.reduce((s,row,i)=>s+row.reduce((t,v,j)=>t+(v-reference[i][j])**2,0),0)/(n*n));
 return {reference,raw,localized,rawError:error(raw),localizedError:error(localized)};
}
