export type Group = {label:0|1;pt:number;count:number};
// Distribución hipotética explícita, no medición de un detector.
export const groups:Group[]=[
  {label:0,pt:.995,count:70000},{label:0,pt:.95,count:20000},{label:0,pt:.75,count:7000},{label:0,pt:.4,count:2000},
  {label:1,pt:.3,count:300},{label:1,pt:.6,count:400},{label:1,pt:.9,count:300},
];

export function loss(pt:number,gamma:number,alphaWeight:number):number {
  return -alphaWeight*(1-pt)**gamma*Math.log(pt);
}

// z es el logit de clase positiva, pt = sigmoid((2y−1)z).
export function gradLogit(pt:number,gamma:number,alphaWeight:number,label:0|1):number {
  const sign=label===1?1:-1;
  return alphaWeight*sign*(1-pt)**gamma*(gamma*pt*Math.log(pt)-(1-pt));
}

export type Metric='loss'|'grad';
export function contribution(pt:number,gamma:number,alpha:number,label:0|1,metric:Metric):number {
  const weight=label===1?alpha:1-alpha;
  return metric==='loss'?loss(pt,gamma,weight):Math.abs(gradLogit(pt,gamma,weight,label));
}

export function histogram(gamma:number,alpha:number,metric:Metric) {
  const bins=Array.from({length:10},()=>({positive:0,negative:0,positiveCount:0,negativeCount:0}));
  for(const item of groups) {
    const bin=bins[Math.min(9,Math.floor(item.pt*10))];
    const value=item.count*contribution(item.pt,gamma,alpha,item.label,metric);
    if(item.label===1) {bin.positive+=value;bin.positiveCount+=item.count;}
    else {bin.negative+=value;bin.negativeCount+=item.count;}
  }
  return bins;
}
