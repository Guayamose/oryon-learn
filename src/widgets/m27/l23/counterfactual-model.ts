export type Types={never:number;benefit:number;harm:number;always:number;pn:number;pns:number};
export function coupling(p0:number,p1:number,alignment:'same'|'opposite'):Types{
  const both=alignment==='same'?Math.min(p0,p1):Math.max(0,p0+p1-1);
  const benefit=Math.max(0,p1-both),harm=Math.max(0,p0-both),never=Math.max(0,1-p0-p1+both);
  return {never,benefit,harm,always:both,pn:benefit/p1,pns:benefit};
}
export function necessityBounds(p0:number,p1:number):[number,number]{
  return [Math.max(0,p1-p0)/p1,Math.min(1,(1-p0)/p1)];
}
export function mediation(alpha:number,beta:number,gamma:number,delta:number,mu=.5){
  const pureDirect=beta+delta*mu,totalIndirect=(gamma+delta)*alpha;
  const pureIndirect=gamma*alpha,totalDirect=beta+delta*(mu+alpha);
  return {total:pureDirect+totalIndirect,pureDirect,totalIndirect,pureIndirect,totalDirect,
    controlled:[0,1,2].map(m=>beta+delta*m)};
}
