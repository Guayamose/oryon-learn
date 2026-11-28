import { useState } from 'react';
import { Widget, Slider, LineChart, Readout, num } from '@/widgets/kit';
import { exactVote } from './voteMath';

const curves=Array.from({length:50},(_,i)=>{
  const n=2*i+1;
  return {n,easy:exactVote(n,[0.7,0.3,0]),hard:exactVote(n,[0.45,0.55,0])};
});

export default function MixtureVote({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [easy,setEasy]=useState(0.5);
  const points=curves.map(c=>[c.n,easy*c.easy+(1-easy)*c.hard] as [number,number]);
  const best=points.reduce((a,b)=>b[1]>a[1]?b:a);
  return <Widget locale={locale} layout="bottom" hint={en ? "Independent binary model: p=0.70 for easy problems and p=0.45 for hard ones. Odd sample sizes up to 99 are shown; these are not model measurements." : "Modelo binario independiente: en los fáciles p=0.70 y en los difíciles p=0.45. Se muestran tamaños impares hasta 99, no una medición de un modelo."} onReset={()=>setEasy(0.5)}
    controls={<Slider label={en ? "Proportion of easy problems" : "Proporción de problemas fáciles"} value={easy} min={0} max={1} step={0.05} onChange={setEasy} />}
    readouts={<><Readout label={en ? "Best N shown" : "Mejor N mostrado"} value={String(best[0])} /><Readout label={en ? "Maximum accuracy shown" : "Acierto máximo mostrado"} value={num(best[1],3)} /><Readout label={en ? "Limit as N grows" : "Límite cuando N crece"} value={num(easy,2)} /></>}>
    <LineChart series={[{name:(en ? 'Mixture' : 'Mezcla'),points,color:'var(--viz-2)'}]} x={{label:(en ? 'N (odd; logarithmic scale)' : 'N (impar; escala logarítmica)'),domain:[1,99],log:true}} y={{label:(en ? 'Mean accuracy' : 'Precisión media'),domain:[0,1]}} marker={best[0]} />
  </Widget>;
}
