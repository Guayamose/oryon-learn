export type Law={E:number;A:number;B:number;alpha:number;beta:number};
export const HOFFMANN:Law={E:1.69,A:406.4,B:410.7,alpha:.34,beta:.28};
export function loss(law:Law,N:number,D:number){return law.E+law.A*N**(-law.alpha)+law.B*D**(-law.beta);}
export function optimal(law:Law,C:number){
 const N=Math.exp((Math.log(law.alpha*law.A/(law.beta*law.B))+law.beta*Math.log(C/6))/(law.alpha+law.beta));
 return {N,D:C/(6*N),L:loss(law,N,C/(6*N))};
}
export function matchedSchedule(t:number,horizon:number){return .5*(1+Math.cos(Math.PI*Math.min(1,Math.max(0,t/horizon))));}
export function scheduleSurrogate(N:number,D:number,horizon:number,strength:number){return loss(HOFFMANN,N,D)+strength*(1e9/N)**.4*matchedSchedule(D,horizon);}
export function optimalOnGrid(C:number,strength:number,horizon:number){
 let bestN=1e8,bestLoss=Infinity;
 for(let i=0;i<=120;i++){const N=10**(8+3*i/120),D=C/(6*N),value=scheduleSurrogate(N,D,horizon,strength);if(value<bestLoss){bestN=N;bestLoss=value;}}
 return {N:bestN,D:C/(6*bestN),L:bestLoss};
}
