/** Precios CRR y árbol americano pequeño, sin números aleatorios. */
export function crr(S:number,K:number,r:number,q:number,sigma:number,T:number,n:number,kind:'call'|'put',american=false) {
  const dt=T/n, u=Math.exp(sigma*Math.sqrt(dt)), d=1/u, p=(Math.exp((r-q)*dt)-d)/(u-d), disc=Math.exp(-r*dt);
  if(!(p>0 && p<1)) return NaN;
  const payoff=(s:number)=>Math.max(kind==='call'?s-K:K-s,0);
  const v=Array.from({length:n+1},(_,j)=>payoff(S*Math.pow(u,2*j-n)));
  for(let i=n-1;i>=0;i--)for(let j=0;j<=i;j++){
    const continuation=disc*(p*v[j+1]+(1-p)*v[j]);
    v[j]=american?Math.max(continuation,payoff(S*Math.pow(u,2*j-i))):continuation;
  }
  return v[0];
}
/** Aproximación de la CDF normal; error pequeño frente a la resolución de la figura. */
export function normalCdf(x:number) {
  const a=Math.abs(x), t=1/(1+.2316419*a);
  const density=Math.exp(-a*a/2)/Math.sqrt(2*Math.PI);
  const tail=density*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>=0?1-tail:tail;
}
export function bsPut(S:number,K:number,r:number,q:number,sigma:number,T:number) {
  const v=sigma*Math.sqrt(T), d1=(Math.log(S/K)+(r-q+.5*sigma*sigma)*T)/v,d2=d1-v;
  return K*Math.exp(-r*T)*normalCdf(-d2)-S*Math.exp(-q*T)*normalCdf(-d1);
}
