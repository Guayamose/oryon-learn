export function N(x:number) {
  const a=Math.abs(x), t=1/(1+.2316419*a), phi=Math.exp(-a*a/2)/Math.sqrt(2*Math.PI);
  const tail=phi*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>=0?1-tail:tail;
}
export function call(S:number,K:number,r:number,q:number,sigma:number,T:number) {
  if(T<=0)return Math.max(S-K,0);
  if(sigma<=0)return Math.max(S*Math.exp(-q*T)-K*Math.exp(-r*T),0);
  const a=sigma*Math.sqrt(T),d1=(Math.log(S/K)+(r-q+.5*sigma*sigma)*T)/a,d2=d1-a;
  return S*Math.exp(-q*T)*N(d1)-K*Math.exp(-r*T)*N(d2);
}
export function delta(S:number,K:number,r:number,sigma:number,T:number){
  if(T<=0)return S>K?1:0;
  return N((Math.log(S/K)+(r+.5*sigma*sigma)*T)/(sigma*Math.sqrt(T)));
}
