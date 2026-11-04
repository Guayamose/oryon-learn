export type UtilityFamily='cara'|'crra';
export type UtilityResult={mean:number;variance:number;certainty:number;premium:number;pratt:number;absolute:number;relative:number};

// Evaluación estable incluso cerca de cero, sin restar cosh(z)−1.
function logCosh(z:number){const s=Math.sinh(z/2);return Math.log1p(2*s*s);}

/** Ũ(x)=[U(x)−U(media)]/U'(media): afinidad positiva, misma elección. */
export function normalizedUtility(x:number,mean:number,family:UtilityFamily,parameter:number){
  if(family==='cara')return parameter===0?x-mean:-Math.expm1(-parameter*(x-mean))/parameter;
  const q=1-parameter,logRatio=Math.log(x/mean);
  return Math.abs(q)<1e-12?mean*logRatio:mean*Math.expm1(q*logRatio)/q;
}

export function utilityLottery(low:number,high:number,family:UtilityFamily,parameter:number):UtilityResult{
  if(!Number.isFinite(low)||!Number.isFinite(high)||low<=0||high<low||!Number.isFinite(parameter)||parameter<0)throw Error('Lotería o aversión inválidas');
  const mean=(low+high)/2,half=(high-low)/2,variance=half*half;
  const absolute=family==='cara'?parameter:parameter/mean,relative=mean*absolute;
  let certainty:number;
  if(family==='cara')certainty=parameter===0?mean:mean-logCosh(parameter*half)/parameter;
  else {
    const q=1-parameter,logLow=Math.log(low),logHigh=Math.log(high),logMean=(logLow+logHigh)/2,logHalf=(logHigh-logLow)/2;
    certainty=Math.exp(logMean+(Math.abs(q)<1e-12?0:logCosh(q*logHalf)/q));
  }
  return {mean,variance,certainty,premium:mean-certainty,pratt:.5*absolute*variance,absolute,relative};
}
