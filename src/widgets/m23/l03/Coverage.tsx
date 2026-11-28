import { useState } from 'react';
import { Widget, Slider, LineChart, Readout, num } from '@/widgets/kit';
import { campaign } from './campaignData';

export default function Coverage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [alpha,setAlpha]=useState(1), [beta,setBeta]=useState(3), [k,setK]=useState(8);
  const n=64, counts=campaign.map(paths=>paths.filter(p=>p[0]===0).length);
  let missing=1, empiricalMissing=counts.map(()=>1);
  const betaPoints:[number,number][]=[], empiricalPoints:[number,number][]=[];
  for(let i=1;i<=n;i++) {
    missing *= (beta+i-1)/(alpha+beta+i-1);
    empiricalMissing = empiricalMissing.map((v,j)=>v*Math.max(0,(n-counts[j]-i+1)/(n-i+1)));
    betaPoints.push([i,1-missing]); empiricalPoints.push([i,1-empiricalMissing.reduce((a,b)=>a+b,0)/counts.length]);
  }
  return <Widget locale={locale} layout="bottom" hint={en ? "Beta is hypothetical; the empirical curve averages 200 problems with 64 samples each. The reference and extractor define each success." : "Beta es hipotética; la curva empírica promedia 200 problemas con 64 muestras por problema. La referencia y el extractor definen cada acierto."} onReset={()=>{setAlpha(1);setBeta(3);setK(8);}}
    controls={<><Slider label={en ? "Alpha" : "Alfa"} value={alpha} min={0.2} max={5} step={0.1} onChange={setAlpha} /><Slider label="Beta" value={beta} min={0.2} max={10} step={0.1} onChange={setBeta} /><Slider label={en ? "Number of samples k" : "Número de muestras k"} value={k} min={1} max={n} step={1} onChange={setK} /></>}
    readouts={<><Readout label={en ? "Hypothetical coverage" : "Cobertura hipotética"} value={num(betaPoints[k-1][1],3)} /><Readout label={en ? "Mean over 200 problems" : "Media de 200 problemas"} value={num(empiricalPoints[k-1][1],3)} /><Readout label={en ? "Samples per problem" : "Muestras por problema"} value="64" /></>}>
    <LineChart series={[{name:(en ? 'Beta model' : 'Modelo Beta'),points:betaPoints,color:'var(--viz-1)'},{name:(en ? '200 real problems' : '200 problemas reales'),points:empiricalPoints,color:'var(--viz-2)'}]} x={{label:(en ? 'k (logarithmic scale)' : 'k (escala logarítmica)'),domain:[1,n],log:true}} y={{label:(en ? 'Coverage' : 'Cobertura'),domain:[0,1]}} marker={k} />
  </Widget>;
}
