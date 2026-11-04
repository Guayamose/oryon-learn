import { rng } from '@/widgets/kit';

type Observation = { x:number; w:number; y:number };
export type HonestInterval = { estimate:number; se:number; low:number; high:number; truth:number; treated:number; control:number };
type Leaves = [HonestInterval,HonestInterval];
export type HonestExample = { cut:number; selected:number; train:Leaves; test:Leaves };
export type HonestResult = { example:HonestExample|null; valid:number; skipped:number; honestCoverage:number; reuseCoverage:number; honestBias:number; reuseBias:number; honestMCSE:number; reuseMCSE:number; cuts:number[] };

const thresholds=[.2,.35,.5,.65,.8];
function truth(cut:number,side:number) {
  return side===0 ? Math.max(0,cut-.5)/cut : (1-Math.max(cut,.5))/(1-cut);
}
function leaves(data:Observation[],cut:number): Leaves|null {
  const groups=Array.from({length:4},()=>({n:0,sum:0,square:0}));
  for(const v of data) {const side=Number(v.x>=cut),cell=groups[2*side+v.w];cell.n++;cell.sum+=v.y;cell.square+=v.y*v.y;}
  const result: HonestInterval[]=[];
  for(let side=0;side<2;side++) {
    const control=groups[2*side],treated=groups[2*side+1];
    if(control.n<5||treated.n<5)return null;
    const mean0=control.sum/control.n,mean1=treated.sum/treated.n;
    const v0=Math.max(0,(control.square-control.sum**2/control.n)/(control.n-1));
    const v1=Math.max(0,(treated.square-treated.sum**2/treated.n)/(treated.n-1));
    const estimate=mean1-mean0,se=Math.sqrt(v1/treated.n+v0/control.n);
    result.push({estimate,se,low:estimate-1.95996398454*se,high:estimate+1.95996398454*se,truth:truth(cut,side),treated:treated.n,control:control.n});
  }
  return result as Leaves;
}

/** Criterio didáctico: maximiza separación entre los efectos de ambas hojas. */
export function honestSimulation(seed:number,n:number,sigma:number,repetitions:number):HonestResult {
  const random=rng(seed);
  const sample=()=>Array.from({length:n},()=>{const x=random.uniform(),w=Number(random.uniform()<.5),epsilon=random.normal(0,sigma);return {x,w,y:.5*x+w*Number(x>=.5)+epsilon};});
  let example:HonestExample|null=null,valid=0,honestCovered=0,reuseCovered=0,honestError=0,reuseError=0;
  const cuts=thresholds.map(()=>0);
  for(let r=0;r<repetitions;r++) {
    const train=sample(),test=sample();
    let best: {cut:number; index:number; value:Leaves; score:number}|null=null;
    for(let index=0;index<thresholds.length;index++) {
      const cut=thresholds[index],value=leaves(train,cut);if(!value)continue;
      const score=Math.abs(value[0].estimate-value[1].estimate);
      if(!best||score>best.score)best={cut,index,value,score};
    }
    if(!best)continue;
    const chosen=best;
    const independent=leaves(test,chosen.cut);if(!independent)continue;
    const selected=Number(chosen.value[1].estimate>chosen.value[0].estimate);
    const h=independent[selected],u=chosen.value[selected];
    valid++;cuts[chosen.index]++;
    honestCovered+=Number(h.low<=h.truth&&h.truth<=h.high);
    reuseCovered+=Number(u.low<=u.truth&&u.truth<=u.high);
    honestError+=h.estimate-h.truth;reuseError+=u.estimate-u.truth;
    if(!example)example={cut:chosen.cut,selected,train:chosen.value,test:independent};
  }
  const honestCoverage=valid?honestCovered/valid:0,reuseCoverage=valid?reuseCovered/valid:0;
  return {example,valid,skipped:repetitions-valid,honestCoverage,reuseCoverage,honestBias:valid?honestError/valid:0,reuseBias:valid?reuseError/valid:0,
    honestMCSE:valid?Math.sqrt(honestCoverage*(1-honestCoverage)/valid):0,reuseMCSE:valid?Math.sqrt(reuseCoverage*(1-reuseCoverage)/valid):0,cuts};
}
