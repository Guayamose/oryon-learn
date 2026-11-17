/** CDF binomial con suma logarítmica para evitar subdesbordamiento. */
export function binomialCdf(k:number,n:number,p:number){
  if(k>=n||p<=0)return 1;
  if(p>=1)return 0;
  const lp=Math.log(p), lq=Math.log1p(-p);
  let term=n*lq, total=term;
  for(let j=1;j<=k;j++){
    term+=Math.log(n-j+1)-Math.log(j)+lp-lq;
    const m=Math.max(total,term);total=m+Math.log(Math.exp(total-m)+Math.exp(term-m));
  }
  return Math.min(1,Math.exp(total));
}
export function exactUpper(k:number,n:number,delta:number){
  if(k>=n)return 1;
  let lo=0,hi=1;
  for(let i=0;i<55;i++){const mid=(lo+hi)/2;if(binomialCdf(k,n,mid)>delta)lo=mid;else hi=mid;}
  return (lo+hi)/2;
}
export function upperBounds(k:number,n:number,delta:number){
  const p=k/n, log=Math.log(2/delta), varSample=n/(n-1)*p*(1-p);
  return {hoeffding:Math.min(1,p+Math.sqrt(Math.log(1/delta)/(2*n))),
    bernstein:Math.min(1,p+Math.sqrt(2*varSample*log/n)+7*log/(3*(n-1))),exact:exactUpper(k,n,delta)};
}
