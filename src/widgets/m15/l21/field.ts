import data from './phase-map.json';

export type Activation='tanh'|'relu'|'gelu';
/** Aproximación suave de Φ usada para GELU; contrastada con scipy.special.ndtr. */
function cdf(x:number){
  const a=Math.abs(x)/Math.SQRT2,t=1/(1+.3275911*a);
  const polynomial=(((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t);
  const erf=1-polynomial*Math.exp(-a*a);
  return .5*(1+(x<0?-erf:erf));
}
function phi(x:number,activation:Activation){return activation==='tanh'?Math.tanh(x):activation==='relu'?Math.max(0,x):x*cdf(x);}
/** Mapa y derivada de correlación calculados con cuadratura gaussiana. */
export function correlation(c:number,q:number,sw2:number,sb2:number,activation:Activation='tanh') {
  const z=data.gauss_nodes,w=data.gauss_weights;
  const rho=Math.max(-1,Math.min(1,c)),root=Math.sqrt(Math.max(0,1-rho*rho)),sq=Math.sqrt(q);
  if(activation==='relu')return {value:Math.max(-1,Math.min(1,(sw2/(2*Math.PI))*(root+(Math.PI-Math.acos(rho))*rho)+sb2/q)),derivative:sw2/(2*Math.PI)*(Math.PI-Math.acos(rho))};
  let value=0,derivative=0;
  for(let i=0;i<z.length;i++){
    const x=sq*z[i],u=phi(x,activation),du=activation==='tanh'?1-u*u:cdf(x)+x*Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
    for(let j=0;j<z.length;j++){
      const y=sq*(rho*z[i]+root*z[j]),v=phi(y,activation);
      const weight=w[i]*w[j];
      value+=weight*u*v;derivative+=weight*du*(activation==='tanh'?1-v*v:cdf(y)+y*Math.exp(-y*y/2)/Math.sqrt(2*Math.PI));
    }
  }
  return {value:Math.max(-1,Math.min(1,(sw2*value+sb2)/q)),derivative:sw2*derivative};
}

export function orbit(q:number,sw2:number,sb2:number,initial:number,iterations:number,activation:Activation='tanh'){
  const values=[initial];
  for(let i=0;i<iterations;i++) values.push(correlation(values.at(-1)!,q,sw2,sb2,activation).value);
  return values;
}
