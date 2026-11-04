export type UtilityKind = 'linear' | 'log' | 'exp';
export function utility(x:number,kind:UtilityKind,alpha:number) {
  if(kind==='linear') return x;
  if(kind==='log') return Math.log1p(x);
  return -Math.expm1(-alpha*x);
}
export function lottery(x1:number,x2:number,p:number,kind:UtilityKind,alpha:number) {
  const mean=p*x1+(1-p)*x2;
  const expected=p*utility(x1,kind,alpha)+(1-p)*utility(x2,kind,alpha);
  const certain=kind==='linear'?mean:kind==='log'?Math.expm1(expected):-Math.log1p(-expected)/alpha;
  return {mean,expected,certain,premium:mean-certain};
}
export type Policy = 'parchear'|'esperar';
export function policy(prior:number,cost:number,damage:number): {action:Policy;value:number} {
  const patch=-cost,wait=-prior*damage;
  return patch>wait?{action:'parchear',value:patch}:{action:'esperar',value:wait};
}
export function decision(prior:number,cost:number,damage:number,sensitivity:number,specificity:number,testCost:number) {
  const plus=prior*sensitivity+(1-prior)*(1-specificity),minus=1-plus;
  const posteriorPlus=plus>0 ? prior*sensitivity/plus : null;
  const posteriorMinus=minus>0 ? prior*(1-sensitivity)/minus : null;
  const positive=posteriorPlus===null?null:policy(posteriorPlus,cost,damage);
  const negative=posteriorMinus===null?null:policy(posteriorMinus,cost,damage);
  const testValue=-testCost+(positive?plus*positive.value:0)+(negative?minus*negative.value:0);
  const patchValue=-cost,waitValue=-prior*damage;
  const options=[{name:'esperar',value:waitValue},{name:'parchear',value:patchValue},{name:'hacer test',value:testValue}];
  const best=options.reduce((prev,next)=>next.value>prev.value?next:prev);
  return {plus,minus,posteriorPlus,posteriorMinus,positive,negative,testValue,patchValue,waitValue,best};
}
