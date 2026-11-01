export type ScheduleName='lineal'|'coseno';
export function makeSchedule(name:ScheduleName,T=1000){
  const beta=Array(T+1).fill(0),abar=Array(T+1).fill(1);
  const cosine=(t:number)=>Math.cos(((t/T+.008)/(1+.008))*Math.PI/2)**2;
  for(let t=1;t<=T;t++){
    beta[t]=name==='lineal' ? .0001+(t-1)*(.02-.0001)/(T-1) : Math.min(.999,1-cosine(t)/cosine(t-1));
    abar[t]=abar[t-1]*(1-beta[t]);
  }
  return {T,beta,abar};
}
export function posterior(t:number,beta:number[],abar:number[]){
  const a=1-beta[t],denom=1-abar[t];
  return {c0:Math.sqrt(abar[t-1])*beta[t]/denom,ct:Math.sqrt(a)*(1-abar[t-1])/denom,variance:beta[t]*(1-abar[t-1])/denom};
}
