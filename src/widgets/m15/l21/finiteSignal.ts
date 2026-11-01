import { rng } from '@/widgets/kit';

const width=64,depth=100;
const generator=rng(21211);
const matrices=Array.from({length:depth},()=>Float64Array.from({length:width*width},()=>generator.normal()));
const biases=Array.from({length:depth},()=>Float64Array.from({length:width},()=>generator.normal()));
const input=Float64Array.from({length:width},()=>generator.normal());
const outputDirection=Float64Array.from({length:width},()=>generator.normal());

/** Una red fija y su producto jacobiano transpuesto medido de salida a entrada. */
export function finiteGradient(sw2:number,sb2:number,qStar:number){
  const q0=qStar>0?qStar:1;
  const norm=Math.hypot(...input), weightScale=Math.sqrt(sw2/width),biasScale=Math.sqrt(sb2);
  let a=Float64Array.from(input,x=>x*Math.sqrt(width*q0)/norm);
  const activations:Float64Array[]=[];
  for(let layer=0;layer<depth;layer++){
    const next=new Float64Array(width),w=matrices[layer],bias=biases[layer];
    for(let j=0;j<width;j++){
      let sum=biasScale*bias[j];
      for(let i=0;i<width;i++)sum+=weightScale*w[j*width+i]*a[i];
      next[j]=Math.tanh(sum);
    }
    activations.push(next);a=next;
  }
  const vnorm=Math.hypot(...outputDirection);
  let v=Float64Array.from(outputDirection,x=>x/vnorm);
  const result:[number,number][]=[[0,1]];
  for(let layer=depth-1;layer>=0;layer--){
    const previous=new Float64Array(width),w=matrices[layer],hidden=activations[layer];
    for(let j=0;j<width;j++){
      const delta=v[j]*(1-hidden[j]*hidden[j]);
      for(let i=0;i<width;i++)previous[i]+=weightScale*w[j*width+i]*delta;
    }
    v=previous;
    const normValue=Math.hypot(...v);
    result.push([depth-layer,Number.isFinite(normValue)?normValue:NaN]);
  }
  return {points:result,q0};
}
