/** U uniforme en [0,1], con P independiente de U y D=1{U≤P}. */
export function mte(u:number,slope:number,curve:number) {
  return 1+slope*(u-.5)+curve*((u-.5)**2-1/12);
}
function primitives(u:number,slope:number,curve:number):[number,number] {
  const c0=1-slope/2+curve/6,c1=slope-curve,c2=curve;
  return [c0*u+c1*u*u/2+c2*u**3/3,c0*u*u/2+c1*u**3/3+c2*u**4/4];
}
export function mteAverage(lo:number,hi:number,slope:number,curve:number) {
  if(lo<0||hi>1||hi<=lo)throw new Error('Se necesita 0 ≤ lo < hi ≤ 1');
  return (primitives(hi,slope,curve)[0]-primitives(lo,slope,curve)[0])/(hi-lo);
}
/** P es uniforme en [lo,hi]; densidades normalizadas de U para los cuatro estimandos. */
export function mteWeights(u:number,lo:number,hi:number) {
  if(lo<0||hi>1||hi<=lo)throw new Error('Soporte no válido');
  const mean=(lo+hi)/2;
  const chance=u<=lo?1:u>=hi?0:(hi-u)/(hi-lo);
  return {ate:1,att:chance/mean,atu:(1-chance)/(1-mean),late:u>=lo&&u<=hi?1/(hi-lo):0};
}
export function mteEffects(lo:number,hi:number,slope:number,curve:number) {
  if(lo<0||hi>1||hi<=lo)throw new Error('Soporte no válido');
  const f=(u:number)=>primitives(u,slope,curve),[a0,a1]=f(lo),[b0,b1]=f(hi),[z0]=f(0),[one0]=f(1),mean=(lo+hi)/2;
  const weightedAtt=(a0-z0)+(hi*(b0-a0)-(b1-a1))/(hi-lo);
  const weightedAtu=((b1-a1)-lo*(b0-a0))/(hi-lo)+(one0-b0);
  return {ate:one0-z0,att:weightedAtt/mean,atu:weightedAtu/(1-mean),late:(b0-a0)/(hi-lo),treated:mean};
}
/** Un instrumento binario aleatorizado con P(Z=0)=lo y P(Z=1)=hi. */
export function binaryInstrument(lo:number,hi:number,slope:number,curve:number) {
  const firstStage=hi-lo,itt=primitives(hi,slope,curve)[0]-primitives(lo,slope,curve)[0];
  if(lo<0||hi>1||firstStage<=0)throw new Error('Instrumento sin primera etapa positiva');
  return {firstStage,itt,wald:itt/firstStage,ate:primitives(1,slope,curve)[0]};
}
