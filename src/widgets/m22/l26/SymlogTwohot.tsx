import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';

const symlog=(x:number)=>Math.sign(x)*Math.log1p(Math.abs(x));
const symexp=(x:number)=>Math.sign(x)*Math.expm1(Math.abs(x));
const support=Array.from({length:17},(_,i)=>symexp(-4+i*.5));
function encode(y:number){
  const z=Math.max(support[0],Math.min(support[support.length-1],y));
  let upper=support.findIndex(v=>v>=z);if(upper<1)upper=1;
  const lower=upper-1,frac=(z-support[lower])/(support[upper]-support[lower]);
  const v=Array(17).fill(0);v[lower]=1-frac;v[upper]=frac;return {v,z,lower,upper};
}
export default function SymlogTwohot({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [transformed,setTransformed]=useState(2),[prediction,setPrediction]=useState(0),[centralLogit,setCentralLogit]=useState(0);
  const target=symexp(transformed),coded=encode(target);
  const logits=Array(17).fill(0);logits[8]=centralLogit;
  const max=Math.max(...logits),exp=logits.map(v=>Math.exp(v-max)),sum=exp.reduce((a,b)=>a+b,0);
  const probabilities=exp.map(v=>v/sum);
  const ce=-coded.v.reduce((s,v,i)=>s+(v? v*Math.log(probabilities[i]):0),0);
  const grad=probabilities[8]-coded.v[8];
  const direct=.5*(prediction-target)**2,transformedLoss=.5*(prediction-symlog(target))**2;
  const series=useMemo(()=>Array.from({length:161},(_,i)=>{
    const v=-20+i*.25;return {v,plain:v,compressed:symlog(v)};
  }),[]);
  return <Widget locale={locale} hint={en ? "Scalar prediction and central logit are distinct parameters; their losses do not share units." : "La predicción escalar y el logit central son parámetros distintos; sus pérdidas no comparten unidades."}
    onReset={()=>{setTransformed(2);setPrediction(0);setCentralLogit(0);}}
    controls={<><Slider label={en ? "Target on symlog scale" : "Objetivo en escala symlog"} value={transformed} min={-6} max={6} step={.1} onChange={setTransformed} />
      <Slider label={en ? "Scalar prediction" : "Predicción escalar"} value={prediction} min={-5} max={5} step={.1} onChange={setPrediction} />
      <Slider label="Logit central" value={centralLogit} min={-4} max={4} step={.1} onChange={setCentralLogit} /></>}
    readouts={<><Readout label={en ? "Original target" : "Objetivo original"} value={num(target,2)} />
      <Readout label={en ? "Direct MSE: loss / gradient" : "MSE directa: pérdida / gradiente"} value={num(direct,2)+' / '+num(prediction-target,2)} />
      <Readout label={en ? "Symlog MSE: loss / gradient" : "MSE symlog: pérdida / gradiente"} value={num(transformedLoss,2)+' / '+num(prediction-symlog(target),2)} />
      <Readout label={en ? "Two-hot: loss / central gradient" : "Two-hot: pérdida / gradiente central"} value={num(ce,2)+' / '+num(grad,3)} />
      <Readout label={en ? "Target within support" : "Objetivo dentro del soporte"} value={num(coded.z,2)} /></>}>
    <LineChart series={[{name:en?"Identity":"Identidad",points:series.map(p=>[p.v,p.plain] as [number,number]),color:'var(--ink-2)'},
      {name:'symlog',points:series.map(p=>[p.v,p.compressed] as [number,number]),color:'var(--viz-1)'}]}
      x={{label:en?"original value":"valor original",domain:[-20,20]}} y={{label:en?"transformation":"transformación"}} height={220} />
    <LineChart series={[{name:'Two-hot',points:support.map((v,i)=>[i,coded.v[i]] as [number,number]),color:'var(--viz-2)'},
      {name:en?"Predicted softmax":"Softmax predicha",points:support.map((v,i)=>[i,probabilities[i]] as [number,number]),color:'var(--viz-1)'}]}
      x={{label:en?"support index":"índice de soporte",domain:[0,16]}} y={{label:en?"weight":"peso"}} height={210} />
  </Widget>;
}

