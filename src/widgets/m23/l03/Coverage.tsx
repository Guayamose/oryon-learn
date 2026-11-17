import { useState } from 'react';
import { Widget, Slider, LineChart, Readout, num } from '@/widgets/kit';
import { campaign } from './campaignData';

export default function Coverage() {
  const [alpha,setAlpha]=useState(1), [beta,setBeta]=useState(3), [k,setK]=useState(8);
  const n=64, counts=campaign.map(paths=>paths.filter(p=>p[0]===0).length);
  let missing=1, empiricalMissing=counts.map(()=>1);
  const betaPoints:[number,number][]=[], empiricalPoints:[number,number][]=[];
  for(let i=1;i<=n;i++) {
    missing *= (beta+i-1)/(alpha+beta+i-1);
    empiricalMissing = empiricalMissing.map((v,j)=>v*Math.max(0,(n-counts[j]-i+1)/(n-i+1)));
    betaPoints.push([i,1-missing]); empiricalPoints.push([i,1-empiricalMissing.reduce((a,b)=>a+b,0)/counts.length]);
  }
  return <Widget layout="bottom" hint="Beta es hipotética; la curva empírica promedia 200 problemas con 64 muestras por problema. La referencia y el extractor definen cada acierto." onReset={()=>{setAlpha(1);setBeta(3);setK(8);}}
    controls={<><Slider label="Alfa" value={alpha} min={0.2} max={5} step={0.1} onChange={setAlpha} /><Slider label="Beta" value={beta} min={0.2} max={10} step={0.1} onChange={setBeta} /><Slider label="Número de muestras k" value={k} min={1} max={n} step={1} onChange={setK} /></>}
    readouts={<><Readout label="Cobertura hipotética" value={num(betaPoints[k-1][1],3)} /><Readout label="Media de 200 problemas" value={num(empiricalPoints[k-1][1],3)} /><Readout label="Muestras por problema" value="64" /></>}>
    <LineChart series={[{name:'Modelo Beta',points:betaPoints,color:'var(--viz-1)'},{name:'200 problemas reales',points:empiricalPoints,color:'var(--viz-2)'}]} x={{label:'k (escala logarítmica)',domain:[1,n],log:true}} y={{label:'Cobertura',domain:[0,1]}} marker={k} />
  </Widget>;
}
