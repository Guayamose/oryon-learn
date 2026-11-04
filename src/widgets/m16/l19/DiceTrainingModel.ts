export type Method='ce'|'dice';
export type Group={feature:number;label:0|1;weight:number};
export type Frame={step:number;w:number;b:number;loss:number;iou:number;accuracy:number;tp:number;fp:number;fn:number;highFeatureProb:number;lowFeatureProb:number};
export const steps=200, epsilon=1e-6;

// Distribución de cuatro grupos. La característica 1 es compartida por clases.
export function groups(prevalence:number):Group[] {
  return [
    {feature:1,label:1,weight:.6*prevalence}, {feature:-.2,label:1,weight:.4*prevalence},
    {feature:1,label:0,weight:.2*(1-prevalence)}, {feature:-.2,label:0,weight:.8*(1-prevalence)},
  ];
}
function sigmoid(z:number):number {return z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));}
function softplus(z:number):number {return Math.max(z,0)+Math.log1p(Math.exp(-Math.abs(z)));}

export function compute(w:number,b:number,prevalence:number,method:Method) {
  const data=groups(prevalence), probabilities=data.map(item=>sigmoid(w*item.feature+b));
  const predictionMass=data.reduce((sum,item,i)=>sum+item.weight*probabilities[i],0);
  const intersection=data.reduce((sum,item,i)=>sum+item.weight*item.label*probabilities[i],0);
  const numerator=2*intersection+epsilon, denominator=predictionMass+prevalence+epsilon;
  const loss=method==='dice'?1-numerator/denominator:data.reduce((sum,item)=>sum+item.weight*(softplus(w*item.feature+b)-item.label*(w*item.feature+b)),0);
  let dw=0,db=0,tp=0,fp=0,fn=0,tn=0;
  for(let i=0;i<data.length;i++) {
    const item=data[i],p=probabilities[i];
    const dz=method==='ce'?item.weight*(p-item.label):item.weight*(numerator-2*item.label*denominator)/(denominator*denominator)*p*(1-p);
    dw+=dz*item.feature;db+=dz;
    if(p>=.5 && item.label) tp+=item.weight;
    else if(p>=.5) fp+=item.weight;
    else if(item.label) fn+=item.weight;
    else tn+=item.weight;
  }
  const union=tp+fp+fn;
  return {loss,dw,db,tp,fp,fn,iou:union>0?tp/union:1,accuracy:tp+tn,highFeatureProb:probabilities[0],lowFeatureProb:probabilities[1]};
}

export function trajectory(prevalence:number,method:Method,rate:number):Frame[] {
  let w=0,b=-2;
  return Array.from({length:steps+1},(_,step)=>{
    const result=compute(w,b,prevalence,method);
    const frame={step,w,b,loss:result.loss,iou:result.iou,accuracy:result.accuracy,tp:result.tp,fp:result.fp,fn:result.fn,highFeatureProb:result.highFeatureProb,lowFeatureProb:result.lowFeatureProb};
    w-=rate*result.dw;b-=rate*result.db;
    return frame;
  });
}
